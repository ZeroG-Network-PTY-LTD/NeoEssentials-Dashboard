<?php

namespace App\Services;

use App\Models\User;
use BaconQrCode\Renderer\Image\SvgImageBackEnd;
use BaconQrCode\Renderer\ImageRenderer;
use BaconQrCode\Renderer\RendererStyle\RendererStyle;
use BaconQrCode\Writer;
use Illuminate\Auth\SessionGuard;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use PragmaRX\Google2FA\Google2FA;

/**
 * TOTP two-factor authentication (RFC 6238, the same codes Google Authenticator, Authy,
 * 1Password etc. produce) plus single-use recovery codes.
 *
 * Login flow: a correct password (LoginRequest) or a successful Discord OAuth callback
 * (DiscordAuthController) for an account with confirmed 2FA never calls Auth::login().
 * Instead startChallenge() parks the account id in the session and sends the visitor to
 * /two-factor-challenge, and only TwoFactorChallengeController logs them in, once a valid
 * code or recovery code has been supplied.
 */
class TwoFactorAuthentication
{
    /** Session key holding the half-finished login: ['id' => int, 'remember' => bool, 'expires_at' => int]. */
    public const SESSION_KEY = 'two_factor.login';

    /** How long a password/Discord login stays valid while waiting for its second factor. */
    public const CHALLENGE_TTL_SECONDS = 600;

    public const RECOVERY_CODE_COUNT = 8;

    /** Accept the previous and next 30-second step too, to tolerate clock drift on the phone. */
    private const WINDOW = 1;

    /** How long an accepted time step is remembered. Comfortably longer than WINDOW allows a code to live. */
    private const USED_CODE_TTL_SECONDS = 300;

    public function __construct(private Google2FA $engine) {}

    public function generateSecretKey(): string
    {
        return $this->engine->generateSecretKey(32);
    }

    /** otpauth:// URL an authenticator app imports, either scanned from the QR code or typed in. */
    public function otpauthUrl(User $user): string
    {
        return $this->engine->getQRCodeUrl(
            (string) config('app.name'),
            $user->email,
            (string) $user->two_factor_secret,
        );
    }

    /**
     * The setup QR code as a data: URI, so the page can show it in a plain <img> instead of
     * injecting raw SVG markup into the DOM.
     */
    public function qrCodeDataUri(User $user): string
    {
        $writer = new Writer(new ImageRenderer(new RendererStyle(192, 1), new SvgImageBackEnd));

        return 'data:image/svg+xml;base64,'.base64_encode($writer->writeString($this->otpauthUrl($user)));
    }

    /**
     * Check a 6-digit TOTP code against the user's secret. A code that was already accepted
     * once (or any code from an earlier time step) is rejected, so a code seen over someone's
     * shoulder or replayed from a captured request cannot be used a second time.
     *
     * The "last used step" read below is only a fast filter: two parallel requests can both
     * read it before either writes it. What actually makes a code single-use is the
     * Cache::add() on a key for the exact step that matched, which only one request can win
     * (add() is atomic on every cache store Laravel ships).
     */
    public function verify(User $user, string $code): bool
    {
        $code = preg_replace('/\s+/', '', $code) ?? '';

        if ($user->two_factor_secret === null || ! preg_match('/^\d{6}$/', $code)) {
            return false;
        }

        $lastUsedKey = 'two-factor-last-used:'.$user->id;

        // Passing a non-null "old" time step (0 when nothing was used yet) makes the library
        // return the exact step the code matched, which is what has to be remembered: with
        // the drift window that can be a step ahead of the server's current one.
        $timestamp = $this->engine->verifyKeyNewer(
            $user->two_factor_secret,
            $code,
            (int) Cache::get($lastUsedKey, 0),
            self::WINDOW,
        );

        if (! is_int($timestamp)) {
            return false;
        }

        if (! Cache::add($this->usedStepKey($user, $timestamp), true, now()->addSeconds(self::USED_CODE_TTL_SECONDS))) {
            return false;
        }

        Cache::put(
            $lastUsedKey,
            max($timestamp, (int) Cache::get($lastUsedKey, 0)),
            now()->addSeconds(self::USED_CODE_TTL_SECONDS),
        );

        return true;
    }

    /** Forget replay-protection state, used when 2FA is turned off for an account. */
    public function forgetUsedCodes(User $user): void
    {
        Cache::forget('two-factor-last-used:'.$user->id);

        // The per-step keys cannot be listed, but only the steps around "now" can still
        // matter (older ones expire on their own), so a fresh setup right after disabling is
        // not refused just because its first code falls in the same 30-second step.
        $current = $this->engine->getTimestamp();
        for ($step = $current - self::WINDOW - 1; $step <= $current + self::WINDOW + 1; $step++) {
            Cache::forget($this->usedStepKey($user, $step));
        }
    }

    /**
     * Log out every other device after a security-relevant change (2FA confirmed, recovery
     * codes regenerated): a new remember token invalidates all "remember me" cookies, and
     * with the database session driver every other session row of the account is deleted.
     * The session making this request stays logged in, and keeps its remember-me cookie if
     * it had one.
     */
    public function invalidateOtherSessions(Request $request, User $user): void
    {
        $user->setRememberToken(Str::random(60));
        $user->save();

        $guard = Auth::guard();

        if ($guard instanceof SessionGuard && $request->cookies->has($guard->getRecallerName())) {
            // Same value format SessionGuard writes itself: id|token|password hash.
            $guard->getCookieJar()->queue($guard->getCookieJar()->forever(
                $guard->getRecallerName(),
                $user->getAuthIdentifier().'|'.$user->getRememberToken().'|'.$user->getAuthPassword(),
            ));
        }

        if (config('session.driver') === 'database') {
            DB::connection(config('session.connection'))
                ->table((string) config('session.table', 'sessions'))
                ->where('user_id', $user->getAuthIdentifier())
                ->where('id', '!=', $request->session()->getId())
                ->delete();
        }
    }

    private function usedStepKey(User $user, int $timestep): string
    {
        return 'two-factor-used:'.$user->id.':'.$timestep;
    }

    /**
     * Replace the user's recovery codes with a fresh set and return the plaintext codes. Only
     * SHA-256 hashes are stored, so this return value is the one and only time the plaintext
     * exists; the caller has to show it to the user right away.
     *
     * @return list<string>
     */
    public function replaceRecoveryCodes(User $user): array
    {
        $codes = [];
        for ($i = 0; $i < self::RECOVERY_CODE_COUNT; $i++) {
            $codes[] = Str::random(10).'-'.Str::random(10);
        }

        $user->forceFill([
            'two_factor_recovery_codes' => array_map($this->hashRecoveryCode(...), $codes),
        ])->save();

        return $codes;
    }

    /**
     * Consume one recovery code. Returns false if it does not match any remaining code. The
     * row is locked for the read-modify-write so two parallel requests cannot both spend the
     * same code (on databases that support row locks).
     */
    public function useRecoveryCode(User $user, string $code): bool
    {
        $hash = $this->hashRecoveryCode($code);

        $used = DB::transaction(function () use ($user, $hash) {
            $fresh = User::query()->lockForUpdate()->find($user->id);
            $remaining = $fresh?->two_factor_recovery_codes ?? [];

            foreach ($remaining as $index => $stored) {
                if (is_string($stored) && hash_equals($stored, $hash)) {
                    unset($remaining[$index]);
                    $fresh->forceFill(['two_factor_recovery_codes' => array_values($remaining)])->save();

                    return true;
                }
            }

            return false;
        });

        if ($used) {
            $user->refresh();
        }

        return $used;
    }

    public function remainingRecoveryCodes(User $user): int
    {
        return count($user->two_factor_recovery_codes ?? []);
    }

    /**
     * Park a password-verified (or Discord-verified) account until it passes the challenge.
     * The account is deliberately NOT logged in at this point, not even briefly: nothing that
     * authenticates the guard runs before TwoFactorChallengeController has seen a valid code.
     */
    public function startChallenge(Request $request, User $user, bool $remember): RedirectResponse
    {
        $request->session()->regenerate();

        $request->session()->put(self::SESSION_KEY, [
            'id' => $user->getKey(),
            'remember' => $remember,
            'expires_at' => now()->addSeconds(self::CHALLENGE_TTL_SECONDS)->getTimestamp(),
        ]);

        return redirect()->route('two-factor.login');
    }

    /**
     * The account waiting on this session's challenge, or null if there is none, it expired,
     * or the account no longer has 2FA turned on (in which case the whole login restarts).
     */
    public function pendingUser(Request $request): ?User
    {
        $pending = $request->session()->get(self::SESSION_KEY);

        if (! is_array($pending) || ! isset($pending['id'], $pending['expires_at'])) {
            return null;
        }

        if ((int) $pending['expires_at'] < now()->getTimestamp()) {
            $request->session()->forget(self::SESSION_KEY);

            return null;
        }

        $user = User::find($pending['id']);

        return $user?->hasEnabledTwoFactorAuthentication() ? $user : null;
    }

    public function pendingRemember(Request $request): bool
    {
        return (bool) ($request->session()->get(self::SESSION_KEY)['remember'] ?? false);
    }

    public function clearChallenge(Request $request): void
    {
        $request->session()->forget(self::SESSION_KEY);
    }

    private function hashRecoveryCode(string $code): string
    {
        return hash('sha256', trim($code));
    }
}
