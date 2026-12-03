<?php

namespace App\Http\Controllers\Auth;

use App\Http\Controllers\Controller;
use App\Services\MinecraftApiService;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Hash;
use Illuminate\Validation\Rules\Password;
use Illuminate\Validation\ValidationException;

class PasswordController extends Controller
{
    public function __construct(private MinecraftApiService $mc)
    {
    }

    /**
     * Update the user's password.
     */
    public function update(Request $request): RedirectResponse
    {
        $validated = $request->validate([
            'current_password' => ['required', 'current_password'],
            'password' => ['required', Password::defaults(), 'confirmed'],
        ]);

        $user = $request->user();

        // For a mod-linked account, LoginRequest::authenticate() treats the mod's own
        // /api/auth/login check as authoritative and has no local fallback for it — so if we
        // only updated the local hash below, the next login with the "new" password would
        // fail against the (unchanged) mod password and lock the user out of their own
        // account. Change it on the mod side first; only touch the local copy once that
        // succeeds, and surface a mod-side rejection (wrong old password there, unreachable,
        // etc.) as a real validation error instead of reporting local-only success.
        if ($user->mod_username !== null) {
            try {
                $this->mc->changePassword($user->mod_username, $validated['current_password'], $validated['password']);
            } catch (\Throwable $e) {
                throw ValidationException::withMessages([
                    'current_password' => $e->getMessage(),
                ]);
            }
        }

        $user->update([
            'password' => Hash::make($validated['password']),
        ]);

        return back();
    }
}
