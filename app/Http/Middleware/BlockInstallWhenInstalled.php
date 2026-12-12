<?php

namespace App\Http\Middleware;

use App\Services\InstallService;
use Closure;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

/**
 * Locks the whole /install wizard once storage/installed.lock exists.
 *
 * Applied to the entire install route group (routes/install.php) so that no
 * single controller method can forget the check: the wizard runs outside the
 * 'auth' middleware and its steps rewrite .env, run migrations and re-pair the
 * dashboard to a Minecraft server, so leaving any one of them reachable on a
 * live install would let an anonymous visitor take the dashboard over.
 *
 * Behaviour once installed:
 * - GET/HEAD: redirect to '/', matching what the wizard's own per-method
 *   checks already did, so a stale bookmark to /install lands somewhere useful.
 * - Every other method (POST etc.): 404, since there is no legitimate reason
 *   to submit a wizard step after installation and nothing should run.
 *
 * Before installation this middleware is a no-op.
 */
class BlockInstallWhenInstalled
{
    public function handle(Request $request, Closure $next): Response
    {
        if (! app(InstallService::class)->isInstalled()) {
            return $next($request);
        }

        if ($request->isMethod('GET') || $request->isMethod('HEAD')) {
            return redirect('/');
        }

        abort(404);
    }
}
