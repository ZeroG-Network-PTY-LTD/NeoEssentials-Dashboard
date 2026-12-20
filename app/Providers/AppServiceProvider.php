<?php

namespace App\Providers;

use App\Models\User;
use App\Services\InstallService;
use Illuminate\Cache\RateLimiting\Limit;
use Illuminate\Support\Facades\Event;
use Illuminate\Support\Facades\Gate;
use Illuminate\Support\Facades\RateLimiter;
use Illuminate\Support\Facades\URL;
use Illuminate\Support\Facades\Vite;
use Illuminate\Support\ServiceProvider;
use SocialiteProviders\Discord\DiscordExtendSocialite;
use SocialiteProviders\Manager\SocialiteWasCalled;

class AppServiceProvider extends ServiceProvider
{
    /**
     * Register any application services.
     */
    public function register(): void
    {
        //
    }

    /**
     * Bootstrap any application services.
     */
    public function boot(): void
    {
        Vite::prefetch(concurrency: 3);

        $this->forceHttpsInProduction();

        $this->registerDashboardGates();
        $this->registerRateLimiters();

        // Socialite has no built-in Discord driver — socialiteproviders/discord registers
        // itself via this event, the standard wiring for every socialiteproviders/* package.
        Event::listen(SocialiteWasCalled::class, DiscordExtendSocialite::class.'@handle');
    }

    /**
     * In production, when APP_URL is https, every generated URL (redirects,
     * asset(), Vite tags, signed links) is forced to https even if the
     * request reached PHP as plain http, e.g. behind a proxy that does not
     * forward X-Forwarded-Proto. Local/testing environments are untouched so
     * `php artisan serve` on http://localhost keeps working.
     *
     * Only once the app is installed (or the current request already arrived
     * over https): an operator often runs the /install wizard over plain http
     * before TLS exists, and forcing https then would send every wizard
     * form and redirect to a URL that does not answer yet. Any failure while
     * deciding (no database yet, unreadable storage) leaves the scheme alone
     * instead of breaking boot.
     */
    private function forceHttpsInProduction(): void
    {
        try {
            if (! $this->app->isProduction() || ! str_starts_with(strtolower((string) config('app.url')), 'https://')) {
                return;
            }

            $requestIsSecure = $this->app->bound('request') && $this->app['request']->isSecure();

            if ($requestIsSecure || $this->app->make(InstallService::class)->isInstalled()) {
                URL::forceScheme('https');
            }
        } catch (\Throwable $e) {
            // Reporting can fail this early too (e.g. unwritable log); never let it escape.
            try {
                report($e);
            } catch (\Throwable) {
            }
        }
    }

    /**
     * Backs the throttle:commands-run middleware on POST /dashboard/commands/run
     * (routes/web.php) — 20 commands/minute per authenticated user, not per-IP,
     * so a compromised/careless session can't hammer the mod's console but
     * multiple admins behind the same NAT/proxy don't throttle each other.
     */
    private function registerRateLimiters(): void
    {
        RateLimiter::for('commands-run', fn ($request) => Limit::perMinute(20)->by($request->user()?->id));

        // Login routes (routes/auth.php), per visitor IP. These sit in front of the mod's own
        // limits (confirm/start 5 per IP and 3 per name per minute) and LoginRequest's
        // per-account limiter, so the mod is not the only line of defence.
        RateLimiter::for('minecraft-login-start', fn ($request) => Limit::perMinute(5)->by($request->ip()));
        // The browser polls every 2 seconds for up to 2 minutes (about 60 requests).
        RateLimiter::for('minecraft-login-status', fn ($request) => Limit::perMinute(90)->by($request->ip()));
        RateLimiter::for('minecraft-login-redeem', fn ($request) => Limit::perMinute(10)->by($request->ip()));
        RateLimiter::for('login-password', fn ($request) => Limit::perMinute(20)->by($request->ip()));

        // Profile page 2FA management (routes/auth.php). Separate named limiters so each
        // action gets its own 6/minute budget per account; the throttle middleware prefixes
        // the key with the limiter name, so the budgets never mix.
        foreach (['two-factor-confirm', 'two-factor-recovery-codes', 'two-factor-disable'] as $name) {
            RateLimiter::for($name, fn ($request) => Limit::perMinute(6)->by($request->user()?->id ?: $request->ip()));
        }
    }

    /**
     * Backs the can:players.kick / players.ban / players.mute / economy.manage /
     * console.run middleware used by routes/web.php's dashboard route group.
     * Deliberately simple (this app doesn't depend on Spatie Laravel Permission
     * or any other package) — 'admin' can do everything these gate, 'moderator'
     * gets the lighter-touch mute action but not kick/ban/economy/console, which
     * have a higher blast radius if a moderator account is compromised or
     * careless. Adjust freely per-deployment; these are just sane defaults.
     */
    private function registerDashboardGates(): void
    {
        Gate::define('players.kick', fn (User $user) => $user->isAdmin());
        Gate::define('players.ban', fn (User $user) => $user->isAdmin());
        Gate::define('players.mute', fn (User $user) => $user->isAdmin() || $user->role === 'moderator');
        // Same tier as kick/ban — changing a player's game mode has a comparable blast
        // radius (e.g. handing out creative mode) if a compromised/careless account uses it.
        Gate::define('players.gamemode', fn (User $user) => $user->isAdmin());
        // Teleport/heal (PlayerController, /dashboard/players/{uuid}/...) had no gate at
        // all here despite sitting right next to kick/ban/mute/gamemode above — the mod
        // requires its own admin session for both (PlayerEndpoint's isAdmin() checks on
        // handleTeleport()/handleHeal()), so mirror that here too. Note this app talks to
        // the mod through one shared service API key, not a per-user token, so the mod's
        // own admin check can't tell our users apart — this gate is the only thing that
        // actually stops a non-admin dashboard account from teleporting/healing any player.
        Gate::define('players.teleport', fn (User $user) => $user->isAdmin());
        // Every mutating route on the per-player profile page (fly/god/feed/speed/nickname,
        // freeze/vanish/jail, give/effect/spawnmob/burn/lightning/kill, sudo/clearinventory/
        // ptime/pweather, unban/unmute/notes/warns) — the mod requires its own admin session
        // for every one of these (PlayerEndpoint/ModerationEndpoint's isAdmin() checks), so
        // one shared gate mirrors that instead of inventing a dozen near-identical gates.
        Gate::define('players.profile.manage', fn (User $user) => $user->isAdmin());
        Gate::define('economy.manage', fn (User $user) => $user->isAdmin());
        Gate::define('console.run', fn (User $user) => $user->isAdmin());

        // Managing the MOD's own dashboard accounts (UserManagementEndpoint) is
        // admin-only on the mod side too — mirror that restriction here so a
        // moderator never even sees the option in this app, rather than letting
        // them hit it and get a 403 back from the mod itself.
        Gate::define('mod-users.manage', fn (User $user) => $user->isAdmin());

        // Discord status/events are readable by any logged-in account, but
        // clearing the event log, sending a test message, and editing the
        // account-linking auth config are admin-only on the mod side
        // (DiscordEndpoint) — mirror that here.
        Gate::define('discord.manage', fn (User $user) => $user->isAdmin());

        // Every write in PermissionEndpoint requires the mod's own admin
        // session (self-escalation risk otherwise) — mirror that here too.
        Gate::define('permissions.manage', fn (User $user) => $user->isAdmin());

        // Player-filed reports (in-game /report) — viewing/reviewing the queue requires the
        // mod's admin session (ModerationEndpoint). Filing one (POST /reports) is deliberately
        // NOT behind this gate — see routes/web.php, it's open to any logged-in account.
        Gate::define('reports.manage', fn (User $user) => $user->isAdmin());

        // IP-level bans/mutes — broader and more severe than a per-player punishment (affects
        // anyone sharing that address), so admin-only, matching the mod's own admin-only gate
        // on every /api/moderation/ip{ban,mute}* route.
        Gate::define('ip-moderation.manage', fn (User $user) => $user->isAdmin());

        // Jail cell management (create/remove by coordinates) — admin-only, matching the
        // mod's own admin-only gate on every /api/moderation/jail-location* route. Separate
        // from jailing/unjailing a specific player, which stays on players.profile.manage.
        Gate::define('jails.manage', fn (User $user) => $user->isAdmin());

        // Server warp create/delete and every player-warp route (list/delete someone else's
        // personal warp) require admin on the mod side (WarpsEndpoint: any non-GET method,
        // and the whole /players/* sub-path even on GET) — mirror that here. Reading server
        // warps stays open to any logged-in account, same as the mod's own GET.
        Gate::define('warps.manage', fn (User $user) => $user->isAdmin());

        // Hologram create/update/delete/spawn/despawn/visibility toggle require admin on the
        // mod side (HologramEndpoint: any non-GET method) — mirror that here. Reading the
        // hologram list stays open to any logged-in account, same as the mod's own GET.
        Gate::define('holograms.manage', fn (User $user) => $user->isAdmin());

        // BackupEndpoint/CloudStorageEndpoint gate every mutating route behind
        // admin on the mod side; status/list/file-browsing stay readable by
        // any logged-in account.
        Gate::define('backups.manage', fn (User $user) => $user->isAdmin());

        // Self-update (git pull + rebuild, or upload an installer/updater
        // zip) can overwrite this app's own code — admin-only, no mod-side
        // equivalent to mirror since this is Laravel-app-specific.
        Gate::define('updates.manage', fn (User $user) => $user->isAdmin());

        // Discord OAuth app credentials, the MC API connection, and the
        // mod-account sync trigger — all admin-only, Laravel-app-specific
        // (no mod-side equivalent to mirror).
        Gate::define('configuration.manage', fn (User $user) => $user->isAdmin());
    }
}
