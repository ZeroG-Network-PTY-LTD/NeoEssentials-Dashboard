<?php

namespace App\Http\Controllers;

use App\Http\Controllers\Auth\TwoFactorAuthenticationController;
use App\Http\Requests\ProfileUpdateRequest;
use App\Services\TwoFactorAuthentication;
use Illuminate\Contracts\Auth\MustVerifyEmail;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\Redirect;
use Inertia\Inertia;
use Inertia\Response;

class ProfileController extends Controller
{
    /**
     * Display the user's profile form.
     */
    public function edit(Request $request, TwoFactorAuthentication $twoFactor): Response
    {
        $user = $request->user();
        $enabled = $user->hasEnabledTwoFactorAuthentication();
        // Setup started but not confirmed yet: the only time the secret (as QR code and as
        // the manual entry key) is ever sent to the browser.
        $pending = ! $enabled && $user->two_factor_secret !== null;

        return Inertia::render('Profile/Edit', [
            'mustVerifyEmail' => $user instanceof MustVerifyEmail,
            'status' => session('status'),
            'twoFactor' => [
                'enabled' => $enabled,
                'pending' => $pending,
                'required' => $user->isAdmin(),
                'qrCode' => $pending ? $twoFactor->qrCodeDataUri($user) : null,
                'setupKey' => $pending ? $user->two_factor_secret : null,
                // Present only on the one request right after codes were generated.
                'recoveryCodes' => session(TwoFactorAuthenticationController::RECOVERY_CODES_FLASH),
                'recoveryCodesRemaining' => $enabled ? $twoFactor->remainingRecoveryCodes($user) : null,
            ],
            // The optional password for logging in while not in game. Only Minecraft-linked
            // accounts manage it through the mod; hasPassword null means "not known yet".
            'minecraftPassword' => [
                'managed' => $user->mc_uuid !== null,
                'hasPassword' => $user->mod_has_password,
            ],
        ]);
    }

    /**
     * Update the user's profile information.
     */
    public function update(ProfileUpdateRequest $request): RedirectResponse
    {
        $request->user()->fill($request->validated());

        if ($request->user()->isDirty('email')) {
            $request->user()->email_verified_at = null;
        }

        $request->user()->save();

        return Redirect::route('profile.edit');
    }

    /**
     * Delete the user's account.
     */
    public function destroy(Request $request): RedirectResponse
    {
        $request->validate([
            'password' => ['required', 'current_password'],
        ]);

        $user = $request->user();

        Auth::logout();

        $user->delete();

        $request->session()->invalidate();
        $request->session()->regenerateToken();

        return Redirect::to('/');
    }
}
