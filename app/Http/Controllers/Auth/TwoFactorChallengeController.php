<?php

namespace App\Http\Controllers\Auth;

use App\Http\Controllers\Controller;
use App\Services\TwoFactorAuthentication;
use Illuminate\Auth\Events\Lockout;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\RateLimiter;
use Illuminate\Validation\ValidationException;
use Inertia\Inertia;
use Inertia\Response;

/**
 * Second step of logging in for accounts with confirmed 2FA. The first step (password via
 * AuthenticatedSessionController, or Discord via DiscordAuthController) only parks the account
 * id in the session, see TwoFactorAuthentication::startChallenge(); this is the only place
 * such an account actually gets logged in.
 */
class TwoFactorChallengeController extends Controller
{
    /** Failed codes allowed per account per minute before the challenge locks for a while. */
    private const MAX_ATTEMPTS = 5;

    /** Attempts allowed per account per hour, on top of the per-minute limit. */
    private const MAX_ATTEMPTS_PER_HOUR = 20;

    public function __construct(private TwoFactorAuthentication $twoFactor) {}

    /**
     * Display the two-factor challenge view.
     */
    public function create(Request $request): Response|RedirectResponse
    {
        if (! $this->twoFactor->pendingUser($request)) {
            return redirect()->route('login');
        }

        return Inertia::render('Auth/TwoFactorChallenge');
    }

    /**
     * Check the submitted TOTP code or recovery code and finish logging in.
     */
    public function store(Request $request): RedirectResponse
    {
        $user = $this->twoFactor->pendingUser($request);

        if (! $user) {
            return redirect()->route('login')->with('error', 'Your login attempt expired. Please log in again.');
        }

        $request->validate([
            'code' => ['nullable', 'string', 'max:16'],
            'recovery_code' => ['nullable', 'string', 'max:64'],
        ]);

        $field = $request->filled('recovery_code') ? 'recovery_code' : 'code';

        // Keyed by account, not by IP or session: getting a fresh session only takes a new
        // password login, so a per-session limit would not slow down someone who already
        // has the password. Two budgets: a short one against bursts, and a longer one so a
        // patient attacker cannot keep guessing at 5 per minute all day.
        $limits = [
            'two-factor-challenge|'.$user->getKey() => [self::MAX_ATTEMPTS, 60],
            'two-factor-challenge-hourly|'.$user->getKey() => [self::MAX_ATTEMPTS_PER_HOUR, 3600],
        ];

        // Already locked out: refuse without counting, so hammering a locked account does
        // not keep pushing the hourly counter up.
        foreach ($limits as $key => [$max]) {
            if (RateLimiter::tooManyAttempts($key, $max)) {
                $this->lockout($request, $key, $field);
            }
        }

        // Count the attempt BEFORE checking the code. Checking first and counting only failures
        // lets parallel requests all pass the check above before any of them is counted;
        // hit() increments atomically and returns the new count, so whichever request goes
        // over the budget is refused even if they all arrived at the same moment.
        foreach ($limits as $key => [$max, $decay]) {
            if (RateLimiter::hit($key, $decay) > $max) {
                $this->lockout($request, $key, $field);
            }
        }

        $valid = $field === 'recovery_code'
            ? $this->twoFactor->useRecoveryCode($user, (string) $request->input('recovery_code'))
            : $this->twoFactor->verify($user, (string) $request->input('code'));

        if (! $valid) {
            throw ValidationException::withMessages([
                $field => $field === 'recovery_code'
                    ? 'The provided recovery code was invalid.'
                    : 'The provided two-factor authentication code was invalid.',
            ]);
        }

        foreach (array_keys($limits) as $key) {
            RateLimiter::clear($key);
        }

        $remember = $this->twoFactor->pendingRemember($request);
        $this->twoFactor->clearChallenge($request);

        Auth::login($user, $remember);

        $request->session()->regenerate();

        if ($field === 'recovery_code') {
            $remaining = $this->twoFactor->remainingRecoveryCodes($user);
            $request->session()->flash('error', $remaining === 0
                ? 'You have used your last recovery code. Generate new ones on your Profile page now.'
                : "Recovery code used. {$remaining} remaining: consider generating new ones on your Profile page.");
        }

        return redirect()->intended(route('dashboard', absolute: false));
    }

    /**
     * @throws ValidationException always
     */
    private function lockout(Request $request, string $throttleKey, string $field): never
    {
        event(new Lockout($request));

        $seconds = RateLimiter::availableIn($throttleKey);

        throw ValidationException::withMessages([
            $field => trans('auth.throttle', [
                'seconds' => $seconds,
                'minutes' => ceil($seconds / 60),
            ]),
        ]);
    }
}
