<?php

namespace App\Http\Middleware;

use App\Models\User;
use App\Services\MinecraftApiService;
use Illuminate\Http\Request;
use Inertia\Middleware;

class HandleInertiaRequests extends Middleware
{
    /**
     * The root template that is loaded on the first page visit.
     *
     * @var string
     */
    protected $rootView = 'app';

    /**
     * Determine the current asset version.
     */
    public function version(Request $request): ?string
    {
        return parent::version($request);
    }

    /**
     * Define the props that are shared by default.
     *
     * @return array<string, mixed>
     */
    public function share(Request $request): array
    {
        return [
            ...parent::share($request),
            'auth' => [
                'user' => $this->sharedUser($request->user()),
            ],
            'flash' => [
                'success' => fn () => $request->session()->get('success'),
                'error' => fn () => $request->session()->get('error'),
                // Full composer/npm/git command output from the last self-update
                // attempt — deliberately separate from success/error (which drive
                // the small toast) since this can be several KB of log text; only
                // the Updates page renders it.
                'updateLog' => fn () => $request->session()->get('updateLog'),
            ],
            // Reflects the outcome of whatever mod-API call this same request's
            // controller already made — see MinecraftApiService::isReachable().
            // Wrapped defensively: this must never be the thing that breaks a
            // page render (e.g. test suites that mock MinecraftApiService
            // without stubbing this one extra method shouldn't have to).
            'apiReachable' => function () use ($request) {
                if (!$request->user()) {
                    return true;
                }

                try {
                    return app(MinecraftApiService::class)->isReachable();
                } catch (\Throwable $e) {
                    return true;
                }
            },
            // Drives whether the sidebar shows the "Permissions" link at all. When the mod is
            // using an external plugin (LuckPerms, FTB Ranks, ...) instead of its own internal
            // groups, the internal permission API is inert — showing the nav item would just
            // lead to a page with nothing to manage, and could confuse an operator into thinking
            // this dashboard controls permissions when LuckPerms actually does. Defaults to false
            // (show the link) on any failure/uncertainty, so a transient API outage doesn't make
            // navigation flicker — the Permissions page itself already shows its own
            // unavailable/external-system state once you're on it.
            'permissionsUsingExternal' => function () use ($request) {
                if (!$request->user()) {
                    return false;
                }

                try {
                    return (bool) (app(MinecraftApiService::class)->permissionOverview()['usingExternal'] ?? false);
                } catch (\Throwable $e) {
                    return false;
                }
            },
            // Drives the sidebar's "<name> · <mc version>" line under the logo, which used to
            // be a hardcoded "survival · 1.21.1" string that never reflected the real server.
            // Null on any failure/no-session — DashboardLayout falls back to just not showing
            // the line rather than a stale/wrong placeholder.
            'serverProfile' => function () use ($request) {
                if (!$request->user()) {
                    return null;
                }

                try {
                    return app(MinecraftApiService::class)->serverProfile();
                } catch (\Throwable $e) {
                    return null;
                }
            },
        ];
    }

    /**
     * The exact set of User fields the frontend reads (keep in sync with the
     * User interface in resources/js/types/index.d.ts). This is an explicit
     * allow-list on purpose: serializing the whole model would ship every new
     * column to the browser on every page unless someone remembered to add it
     * to #[Hidden], and this repo (and its JS bundle) is public.
     *
     * @return array<string, mixed>|null
     */
    protected function sharedUser(?User $user): ?array
    {
        if ($user === null) {
            return null;
        }

        return [
            'id' => $user->id,
            'name' => $user->name,
            'email' => $user->email,
            'email_verified_at' => $user->email_verified_at?->toJSON(),
            'role' => $user->role,
            'discord_id' => $user->discord_id,
            'mc_uuid' => $user->mc_uuid,
            'mc_username' => $user->mc_username,
            'permissions' => $user->permissions,
        ];
    }
}
