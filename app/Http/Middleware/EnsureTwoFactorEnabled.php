<?php

namespace App\Http\Middleware;

use Closure;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

/**
 * Admin accounts can run console commands, restore backups, change permissions and apply
 * self-updates, so a stolen admin password alone must not be enough. Admins without confirmed
 * 2FA are sent to the Profile page to set it up before any admin-capable route works.
 * Moderators may turn 2FA on but are not forced to.
 *
 * Only applied to /dashboard/* and the /lookup management routes (routes/web.php). Profile,
 * the 2FA setup routes, logout and the login challenge sit outside those groups, so this can
 * never redirect into a loop.
 */
class EnsureTwoFactorEnabled
{
    public const MESSAGE = 'Admin accounts must turn on two-factor authentication before using the dashboard. Set it up in the Two-Factor Authentication section below.';

    public function handle(Request $request, Closure $next): Response
    {
        $user = $request->user();

        if ($user && $user->isAdmin() && ! $user->hasEnabledTwoFactorAuthentication()) {
            if ($request->expectsJson()) {
                return response()->json(['message' => self::MESSAGE], 403);
            }

            return redirect()->route('profile.edit')->with('error', self::MESSAGE);
        }

        return $next($request);
    }
}
