<?php

namespace App\Http\Controllers\Auth;

use App\Http\Controllers\Controller;
use App\Services\TwoFactorAuthentication;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Redirect;
use Illuminate\Validation\ValidationException;

/**
 * Profile page 2FA management: start setup, confirm it with a first code, regenerate recovery
 * codes, and turn it off again. Freshly generated recovery codes are flashed to the session
 * exactly once (ProfileController::edit hands them to the page) and are not recoverable after.
 */
class TwoFactorAuthenticationController extends Controller
{
    /** Session flash key for the plaintext recovery codes right after they are generated. */
    public const RECOVERY_CODES_FLASH = 'twoFactorRecoveryCodes';

    public function __construct(private TwoFactorAuthentication $twoFactor) {}

    /**
     * Start setup: generate a new secret. 2FA is not active until confirm() succeeds, so an
     * abandoned setup never locks anyone out.
     */
    public function store(Request $request): RedirectResponse
    {
        $user = $request->user();

        if ($user->hasEnabledTwoFactorAuthentication()) {
            return Redirect::route('profile.edit')->with('error', 'Two-factor authentication is already enabled.');
        }

        $user->forceFill([
            'two_factor_secret' => $this->twoFactor->generateSecretKey(),
            'two_factor_recovery_codes' => null,
            'two_factor_confirmed_at' => null,
        ])->save();

        return Redirect::route('profile.edit');
    }

    /**
     * Finish setup by proving the authenticator app produces valid codes.
     */
    public function confirm(Request $request): RedirectResponse
    {
        $request->validate([
            'code' => ['required', 'string', 'max:16'],
        ]);

        $user = $request->user();

        if ($user->two_factor_secret === null || $user->hasEnabledTwoFactorAuthentication()) {
            return Redirect::route('profile.edit');
        }

        if (! $this->twoFactor->verify($user, $request->string('code')->toString())) {
            throw ValidationException::withMessages([
                'code' => 'The provided two-factor authentication code was invalid.',
            ]);
        }

        $user->forceFill(['two_factor_confirmed_at' => now()])->save();
        $codes = $this->twoFactor->replaceRecoveryCodes($user);

        // Sessions that logged in before 2FA existed never passed a second factor.
        $this->twoFactor->invalidateOtherSessions($request, $user);

        return Redirect::route('profile.edit')
            ->with(self::RECOVERY_CODES_FLASH, $codes)
            ->with('success', 'Two-factor authentication is now enabled.');
    }

    /**
     * Replace all recovery codes (old ones stop working immediately).
     */
    public function regenerateRecoveryCodes(Request $request): RedirectResponse
    {
        $user = $request->user();

        if (! $user->hasEnabledTwoFactorAuthentication()) {
            return Redirect::route('profile.edit');
        }

        $this->confirmIdentity($request);

        $codes = $this->twoFactor->replaceRecoveryCodes($user);

        // Regenerating usually means the old codes may have leaked, so whoever used one of
        // them to get in should not stay logged in elsewhere either.
        $this->twoFactor->invalidateOtherSessions($request, $user);

        return Redirect::route('profile.edit')
            ->with(self::RECOVERY_CODES_FLASH, $codes)
            ->with('success', 'New recovery codes generated. The old ones no longer work.');
    }

    /**
     * Turn 2FA off, or cancel a setup that was never confirmed. Turning off confirmed 2FA
     * needs the current password or a current authenticator code; cancelling an unconfirmed
     * setup does not, since it was never protecting anything yet.
     */
    public function destroy(Request $request): RedirectResponse
    {
        $user = $request->user();
        $wasEnabled = $user->hasEnabledTwoFactorAuthentication();

        if ($wasEnabled) {
            $this->confirmIdentity($request);
        }

        $user->forceFill([
            'two_factor_secret' => null,
            'two_factor_recovery_codes' => null,
            'two_factor_confirmed_at' => null,
        ])->save();

        $this->twoFactor->forgetUsedCodes($user);

        return Redirect::route('profile.edit')->with('success', $wasEnabled
            ? 'Two-factor authentication has been disabled.'
            : 'Two-factor authentication setup cancelled.');
    }

    /**
     * Re-check who is at the keyboard before a sensitive 2FA change: either the current
     * password or a valid code from the authenticator app. The code alternative exists for
     * accounts created through Discord login, whose password is a random string nobody
     * knows (DiscordAuthController); without it they could never turn 2FA off or get new
     * recovery codes. The code goes through the same single-use check as at login.
     *
     * @throws ValidationException
     */
    private function confirmIdentity(Request $request): void
    {
        $request->validate([
            'password' => ['nullable', 'string'],
            'code' => ['nullable', 'string', 'max:16'],
        ]);

        if ($request->filled('password')) {
            $request->validate([
                'password' => ['required', 'current_password'],
            ]);

            return;
        }

        if ($request->filled('code')) {
            if (! $this->twoFactor->verify($request->user(), $request->string('code')->toString())) {
                throw ValidationException::withMessages([
                    'code' => 'The provided two-factor authentication code was invalid.',
                ]);
            }

            return;
        }

        throw ValidationException::withMessages([
            'password' => 'Enter your current password or a code from your authenticator app.',
        ]);
    }
}
