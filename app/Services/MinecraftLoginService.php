<?php

namespace App\Services;

use App\Exceptions\MinecraftApiUnreachableException;
use App\Exceptions\MinecraftLoginException;
use App\Models\User;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Str;

/**
 * The Minecraft-based login (docs/dashboard-login.md in the mod repo): confirm in game, or the
 * single-use link from /dashboard. This class talks to the mod as the SERVER caller, turns its
 * answers into plain outcomes or MinecraftLoginExceptions, and keeps the local `users` row in
 * step with the identity the mod vouches for. It never logs anyone in: the controllers do that,
 * so admin 2FA stays in their hands.
 */
class MinecraftLoginService
{
    /** Visitor-facing text per error code. */
    public const MESSAGES = [
        'not_online' => 'That player is not online on the server. Join the server first, then try again.',
        'no_access' => 'This Minecraft account does not have dashboard access.',
        'invalid_or_expired' => 'This login link is not valid any more. Type /dashboard in game to get a new one.',
        'rate_limited' => 'Too many attempts. Wait a minute and try again.',
        'unreachable' => 'The Minecraft server cannot be reached right now. Try again in a moment, or log in with your password.',
        'not_set_up' => 'This dashboard is not connected to the Minecraft server yet. Ask an admin to finish the setup.',
        'conflict' => 'This Minecraft account clashes with a different dashboard account. Ask an admin to fix it.',
        'unknown' => 'Something went wrong while logging in. Try again.',
    ];

    public function __construct(private MinecraftApiService $mc, private ConfigService $config) {}

    /**
     * Ask the player in game to confirm a login from the website.
     *
     * @return array{requestId: string, matchCode: string, expiresIn: int}
     *
     * @throws MinecraftLoginException
     */
    public function start(string $minecraftName, ?string $clientIp): array
    {
        $answer = $this->call(fn () => $this->mc->startLoginConfirmation($minecraftName, $clientIp));

        if ($answer['status'] >= 400) {
            throw $this->errorFor($answer);
        }

        $body = $answer['body'];
        if (empty($body['requestId']) || empty($body['matchCode'])) {
            throw $this->error('unknown');
        }

        return [
            'requestId' => (string) $body['requestId'],
            'matchCode' => (string) $body['matchCode'],
            'expiresIn' => (int) ($body['expiresIn'] ?? 120),
        ];
    }

    /**
     * Where a pending confirm request stands. `confirmed` carries the local user (created or
     * updated from the identity); the mod gives that answer only once.
     *
     * @return array{status: 'pending'|'denied'|'expired'|'confirmed', user?: User}
     *
     * @throws MinecraftLoginException
     */
    public function status(string $requestId): array
    {
        $answer = $this->call(fn () => $this->mc->loginConfirmationStatus($requestId));

        // 404 or 410 for an unknown request id is the same as "ran out".
        if (in_array($answer['status'], [404, 410], true)) {
            return ['status' => 'expired'];
        }

        if ($answer['status'] >= 400) {
            throw $this->errorFor($answer);
        }

        $body = $answer['body'];

        if (isset($body['identity']) && is_array($body['identity'])) {
            return ['status' => 'confirmed', 'user' => $this->userFromIdentity($body['identity'])];
        }

        $status = $body['status'] ?? null;

        return ['status' => in_array($status, ['pending', 'denied', 'expired'], true) ? $status : 'expired'];
    }

    /**
     * Spend the token from the in-game link and return the local user it belongs to.
     *
     * @throws MinecraftLoginException
     */
    public function redeem(string $token): User
    {
        $answer = $this->call(fn () => $this->mc->redeemLoginLink($token));

        if ($answer['status'] >= 400) {
            throw $this->errorFor($answer);
        }

        $identity = $answer['body']['identity'] ?? null;
        if (! is_array($identity)) {
            throw $this->error('unknown');
        }

        return $this->userFromIdentity($identity);
    }

    /**
     * Find (by mc_uuid, else mod_username) or create the local user for an identity the mod
     * vouches for, and bring mc_username, mod_username, role and tab permissions up to date.
     *
     * $password is only passed by the password login, which also keeps a bcrypt copy for the
     * "mod is down" fallback in LoginRequest; accounts made through Minecraft get an unusable
     * random password. $email is only passed when the mod knows a real one.
     *
     * Mass assignment ($fillable) deliberately excludes the identity columns and role, so they
     * are set by direct assignment, never from request input.
     *
     * @param  array<string, mixed>  $identity  { username, mcUuid, mcUsername, role, hasPassword }
     *
     * @throws MinecraftLoginException
     */
    public function userFromIdentity(array $identity, ?string $email = null, ?string $password = null): User
    {
        $username = trim((string) ($identity['username'] ?? ''));
        $mcUuid = ! empty($identity['mcUuid']) ? (string) $identity['mcUuid'] : null;
        $mcName = ! empty($identity['mcUsername']) ? (string) $identity['mcUsername'] : null;

        if ($username === '') {
            throw $this->error('unknown');
        }

        $user = $mcUuid ? User::where('mc_uuid', $mcUuid)->first() : null;
        $user ??= User::where('mod_username', $username)->first();

        // The same mod account name is already tied to a different Minecraft account here.
        // Never hand an existing dashboard account to another player.
        if ($user && $mcUuid && $user->mc_uuid !== null && $user->mc_uuid !== $mcUuid) {
            throw $this->error('conflict', 409);
        }

        $isNew = $user === null;
        $user ??= new User;

        $user->mod_username = $username;
        if ($mcUuid) {
            $user->mc_uuid = $mcUuid;
        }
        if ($mcName) {
            $user->mc_username = $mcName;
        }
        if (array_key_exists('hasPassword', $identity)) {
            $user->mod_has_password = (bool) $identity['hasPassword'];
        }

        $lookupName = $mcName ?? $username;
        $user->role = strtoupper((string) ($identity['role'] ?? '')) === 'ADMIN'
            ? 'admin'
            : $this->config->resolveLocalRole($lookupName);
        $user->permissions = $this->config->resolveLocalPermissions($lookupName);

        if ($isNew) {
            $user->name = $username;
            $user->email = $this->freeEmail($email, $username, $mcUuid);
            // Proven in game, there is no mailbox to verify.
            $user->email_verified_at = now();
            $user->password = Hash::make($password ?? Str::random(40));
        } else {
            if ($email && ! User::where('email', $email)->where('id', '!=', $user->id)->exists()) {
                $user->email = $email;
            }
            if ($password !== null) {
                $user->password = Hash::make($password);
            }
        }

        $user->save();

        return $user;
    }

    /** The email column is NOT NULL and unique, so accounts without one get a placeholder. */
    private function freeEmail(?string $email, string $username, ?string $mcUuid): string
    {
        $candidates = array_filter([$email, Str::lower($username).'@mod.local', $mcUuid ? $mcUuid.'@mod.local' : null]);

        foreach ($candidates as $candidate) {
            if (! User::where('email', $candidate)->exists()) {
                return $candidate;
            }
        }

        return Str::uuid().'@mod.local';
    }

    /**
     * @param  callable(): array{status: int, body: array<string, mixed>}  $call
     * @return array{status: int, body: array<string, mixed>}
     *
     * @throws MinecraftLoginException
     */
    private function call(callable $call): array
    {
        try {
            return $call();
        } catch (MinecraftApiUnreachableException) {
            throw $this->error('unreachable', 503);
        } catch (\RuntimeException) {
            // MinecraftApiService::serviceToken(): not paired yet.
            throw $this->error('not_set_up', 503);
        }
    }

    /** Map the mod's refusal (status, plus the error word in the body) to one of our codes. */
    private function errorFor(array $answer): MinecraftLoginException
    {
        $word = $answer['body']['error'] ?? $answer['body']['code'] ?? null;

        $code = match (true) {
            $word === 'not_online' || $answer['status'] === 404 => 'not_online',
            $word === 'no_access' || $answer['status'] === 403 => 'no_access',
            $word === 'invalid_or_expired' || $answer['status'] === 400 => 'invalid_or_expired',
            $answer['status'] === 429 => 'rate_limited',
            default => 'unknown',
        };

        return $this->error($code, match (true) {
            $answer['status'] >= 500 => 502,
            $code === 'invalid_or_expired' => 400,
            $code === 'no_access' => 403,
            $code === 'rate_limited' => 429,
            default => 422,
        });
    }

    private function error(string $code, int $status = 422): MinecraftLoginException
    {
        return new MinecraftLoginException($code, self::MESSAGES[$code], $status);
    }
}
