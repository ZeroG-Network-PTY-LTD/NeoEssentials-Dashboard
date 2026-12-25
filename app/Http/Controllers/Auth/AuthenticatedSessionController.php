<?php

namespace App\Http\Controllers\Auth;

use App\Http\Controllers\Controller;
use App\Http\Requests\Auth\LoginRequest;
use App\Services\MinecraftApiService;
use App\Services\TwoFactorAuthentication;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\Route;
use Inertia\Inertia;
use Inertia\Response;

class AuthenticatedSessionController extends Controller
{
    /**
     * Display the login view.
     */
    public function create(MinecraftApiService $mc): Response
    {
        return Inertia::render('Auth/Login', [
            'canResetPassword' => Route::has('password.request'),
            'status' => session('status'),
            // The Discord button only shows when the server has Discord login turned on. A mod
            // that is down or not paired just hides it; the login page must never fail for that.
            'discordEnabled' => $this->discordLoginEnabled($mc),
        ]);
    }

    private function discordLoginEnabled(MinecraftApiService $mc): bool
    {
        // Cached so a mod that is down does not make every visit to the login page wait on
        // timeouts (a failure is remembered for a short time only).
        return Cache::remember('login:discord_enabled', 15, function () use ($mc) {
            try {
                return (bool) ($mc->discordAuthConfig()['enabled'] ?? false);
            } catch (\Throwable) {
                return false;
            }
        });
    }

    /**
     * Handle an incoming authentication request.
     */
    public function store(LoginRequest $request, TwoFactorAuthentication $twoFactor): RedirectResponse
    {
        $user = $request->authenticate();

        // Correct password, but the account has 2FA: don't log in yet, the
        // challenge page does that once the second factor checks out.
        if ($user->hasEnabledTwoFactorAuthentication()) {
            return $twoFactor->startChallenge($request, $user, $request->shouldRemember());
        }

        Auth::login($user, $request->shouldRemember());

        $request->session()->regenerate();

        return redirect()->intended(route('dashboard', absolute: false));
    }

    /**
     * Destroy an authenticated session.
     */
    public function destroy(Request $request): RedirectResponse
    {
        Auth::guard('web')->logout();

        $request->session()->invalidate();

        $request->session()->regenerateToken();

        return redirect('/');
    }
}
