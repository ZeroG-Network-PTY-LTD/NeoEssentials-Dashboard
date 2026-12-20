<?php

namespace App\Http\Controllers\Auth;

use App\Exceptions\MinecraftLoginException;
use App\Http\Controllers\Controller;
use App\Http\Requests\Auth\MinecraftLoginStartRequest;
use App\Models\User;
use App\Services\MinecraftLoginService;
use App\Services\TwoFactorAuthentication;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\Log;
use Illuminate\Support\Facades\RateLimiter;
use Inertia\Inertia;
use Symfony\Component\HttpFoundation\Response;

/**
 * "Log in with Minecraft", the two ways in (docs/dashboard-login.md in the mod repo):
 *
 *  - from the website: the visitor types a Minecraft name, the player confirms in game, the
 *    browser polls until the mod says confirmed (start() then status());
 *  - from the game: the /dashboard chat link opens GET /login/minecraft?token=... (redeem()).
 *
 * Neither path trusts the browser: the mod, called with the paired API key, says who the
 * player is, and only then is the local user signed in. A user with 2FA is parked on the
 * challenge page first, same as the password and Discord logins.
 */
class MinecraftLoginController extends Controller
{
    private const SESSION_KEY = 'minecraft_login';

    public function __construct(
        private MinecraftLoginService $login,
        private TwoFactorAuthentication $twoFactor,
    ) {}

    /** POST /login/minecraft/start: ask the player in game to confirm. */
    public function start(MinecraftLoginStartRequest $request): JsonResponse
    {
        $name = $request->string('minecraft_name')->toString();

        // The mod rate-limits too (per IP and per name); this is our own line in front of it.
        // The per-IP limit is the route's throttle middleware, see AppServiceProvider.
        $nameKey = 'minecraft-login-name:'.mb_strtolower($name);
        if (RateLimiter::tooManyAttempts($nameKey, 3)) {
            return $this->error(new MinecraftLoginException(
                'rate_limited',
                MinecraftLoginService::MESSAGES['rate_limited'],
                429,
            ));
        }
        RateLimiter::hit($nameKey, 60);

        try {
            $result = $this->login->start($name, $request->ip());
        } catch (MinecraftLoginException $e) {
            return $this->error($e);
        }

        // Remember which request belongs to THIS browser: status() only ever asks the mod about
        // the request id kept here, never one the browser could supply.
        $request->session()->put(self::SESSION_KEY, [
            'request_id' => $result['requestId'],
            'expires_at' => now()->addSeconds($result['expiresIn'] + 10)->getTimestamp(),
        ]);

        return response()->json([
            'matchCode' => $result['matchCode'],
            'expiresIn' => $result['expiresIn'],
        ]);
    }

    /** GET /login/minecraft/status: polled every 2 seconds while the code is showing. */
    public function status(Request $request): JsonResponse
    {
        $pending = $request->session()->get(self::SESSION_KEY);

        if (! is_array($pending) || (int) ($pending['expires_at'] ?? 0) < now()->getTimestamp()) {
            $request->session()->forget(self::SESSION_KEY);

            return response()->json(['status' => 'expired']);
        }

        try {
            $result = $this->login->status($pending['request_id']);
        } catch (MinecraftLoginException $e) {
            // A refusal ends the request; an unreachable mod may be a blip, so keep it pending.
            if ($e->errorCode !== 'unreachable') {
                $request->session()->forget(self::SESSION_KEY);
            }

            return $this->error($e);
        }

        if ($result['status'] !== 'confirmed') {
            if ($result['status'] !== 'pending') {
                $request->session()->forget(self::SESSION_KEY);
            }

            return response()->json(['status' => $result['status']]);
        }

        $request->session()->forget(self::SESSION_KEY);

        $redirect = $this->signIn($request, $result['user']);

        return response()->json([
            'status' => 'confirmed',
            'redirect' => $redirect,
        ]);
    }

    /** GET /login/minecraft?token=: the link from the in-game /dashboard command. */
    public function redeem(Request $request): Response|RedirectResponse
    {
        $token = $request->query('token');

        if (! is_string($token) || $token === '' || strlen($token) > 256) {
            return $this->errorPage('invalid_or_expired', MinecraftLoginService::MESSAGES['invalid_or_expired'], 400);
        }

        try {
            $user = $this->login->redeem($token);
        } catch (MinecraftLoginException $e) {
            Log::info('Minecraft login link refused', ['code' => $e->errorCode, 'ip' => $request->ip()]);

            return $this->errorPage($e->errorCode, $e->getMessage(), $e->httpStatus);
        }

        return redirect($this->signIn($request, $user));
    }

    /**
     * Sign the user in, or park them on the two-factor challenge when they have 2FA. Returns the
     * URL to go to next. The session id is regenerated either way (startChallenge() does it
     * itself), so nothing set before login survives into the signed-in session.
     */
    private function signIn(Request $request, User $user): string
    {
        // Someone already signed in who opens another player's link: end that session first,
        // otherwise the guest-only challenge page would bounce them back to the dashboard.
        if (Auth::check()) {
            Auth::guard('web')->logout();
        }

        if ($user->hasEnabledTwoFactorAuthentication()) {
            $this->twoFactor->startChallenge($request, $user, remember: false);

            return route('two-factor.login', absolute: false);
        }

        Auth::login($user);
        $request->session()->regenerate();

        return $request->session()->pull('url.intended', route('dashboard', absolute: false));
    }

    private function error(MinecraftLoginException $e): JsonResponse
    {
        return response()->json(['status' => 'error', 'code' => $e->errorCode, 'message' => $e->getMessage()], $e->httpStatus);
    }

    private function errorPage(string $code, string $message, int $status): Response
    {
        return Inertia::render('Auth/MinecraftLoginError', ['code' => $code, 'message' => $message])
            ->toResponse(request())
            ->setStatusCode($status);
    }
}
