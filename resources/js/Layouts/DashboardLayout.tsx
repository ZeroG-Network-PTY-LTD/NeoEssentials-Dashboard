import { PropsWithChildren, useEffect, useState } from 'react';
import { ArrowLeft, Ban, Coins, DatabaseBackup, Flag, LayoutGrid, Lock, LucideIcon, MapPin, MessageCircle, Package, RefreshCw, ScrollText, Search, Send, Settings, ShieldCheck, Sparkles, Terminal, UserCog, Users } from 'lucide-react';
import { Link, router, usePage } from '@inertiajs/react';
import { PageProps } from '@/types';
import { isMcLiveAvailable, useMcLiveStatus } from '@/lib/useMcLive';
import { SiteHeader, SkipLink, RulerFooter } from '@/Components/Station/Shell';
import { StateWord } from '@/Components/Station/Status';
import { Toast } from '@/Components/Station/Notice';
import { PlayerHead } from '@/Components/Station/Frames';
import { roleCode } from '@/Components/Station/codes';

type DashboardPageProps = PageProps<{
  apiReachable?: boolean;
  permissionsUsingExternal?: boolean;
  serverProfile?: { serverName: string | null; minecraftVersion: string | null } | null;
}>;

function FlashToast() {
  const { props } = usePage<DashboardPageProps>();
  // Captured into local state the moment a non-null flash is seen, instead of deriving render
  // output directly from props.flash every render. Laravel flash messages are one-request-only:
  // the very next request (e.g. a background reload some pages trigger right after their own
  // mutation, or simply React re-rendering this shared layout for an unrelated prop change) sees
  // an already-cleared session and comes back with flash.error/success back to null. If the
  // toast derived straight from props, that follow-up render can null it out before the browser
  // ever paints the frame that had it. Confirmed live: the server-sent response body correctly
  // contained flash.error, but the toast never appeared in the DOM. Local state holds onto
  // whatever was last seen until its own 5s timer or a manual dismiss clears it, so a later
  // props update reverting to null can't erase a message that hasn't been shown yet.
  const [toast, setToast] = useState<{ message: string; isError: boolean } | null>(null);

  useEffect(() => {
    const message = props.flash?.success ?? props.flash?.error ?? null;
    if (!message) return;
    setToast({ message, isError: !props.flash?.success && !!props.flash?.error });
  }, [props.flash?.success, props.flash?.error]);

  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(() => setToast(null), 5000);
    return () => clearTimeout(timer);
  }, [toast]);

  if (!toast) return null;

  return (
    <Toast tone={toast.isError ? 'err' : 'ok'} onDismiss={() => setToast(null)}>
      {toast.message}
    </Toast>
  );
}

type NavItem = { label: string; href: string; code: string; icon: LucideIcon };

// Monochrome line icon beside each nav code (stroke follows the link colour).
const NavIcon = ({ icon: Icon }: { icon: LucideIcon }) => <Icon className="navrail-icon" size={16} strokeWidth={1.75} aria-hidden="true" />;

export default function DashboardLayout({ children }: PropsWithChildren) {
  const { url, props } = usePage<DashboardPageProps>();
  const reachable = props.apiReachable ?? true;
  const permissionsUsingExternal = props.permissionsUsingExternal ?? false;
  const serverProfile = props.serverProfile ?? null;
  // Reverb isn't configured at all on shared/cPanel installs (see resources/js/app.tsx). In
  // that case there's nothing to show a connection status for, so the readout only renders once
  // it's actually possible to be live.
  const liveAvailable = isMcLiveAvailable();
  const isLive = useMcLiveStatus();
  const user = props.auth.user;
  const isAdmin = user.role === 'admin';
  // Mirrors the mod's own internal dashboard's can() helper (webdashboard-ui/src/lib/auth.tsx):
  // reads this account's per-tab grants (resolved server-side from webDashboard.groupPermissions
  // for their in-game primary group, see ConfigService::resolveLocalPermissions()) rather than
  // this app's own admin/moderator role, which has no concept of a per-tab CUSTOM grant. A
  // moderator with no matching group-permission entry sees nothing extra, exactly the same as
  // before this feature existed, since every existing `isAdmin ? [...] : []` nav gate below now
  // reads `isAdmin || can('<tab>')`.
  const can = (tab: string, write = false) => {
    const entry = user.permissions?.find((t) => t.tab === tab);
    if (!entry) return false;
    return write ? entry.canWrite : entry.canRead;
  };
  // Mirrors EnsureAccountLinked's server-side gate exactly (admins exempt). Every /dashboard/*
  // route already redirects to Profile for anyone failing this, so the nav below just needs to
  // stay consistent with what's actually reachable rather than dead-ending on a redirect.
  const isLinked = isAdmin || (!!user.mc_uuid && !!user.discord_id);

  const nav: NavItem[] = !isLinked ? [] : [
    { label: 'Overview', href: route('dashboard'), code: 'OVW', icon: LayoutGrid },
    { label: 'Players', href: route('dashboard.players.index'), code: 'PLR', icon: Users },
    { label: 'Economy', href: route('dashboard.economy.index'), code: 'ECO', icon: Coins },
    { label: 'Warps', href: route('dashboard.warps.index'), code: 'WRP', icon: MapPin },
    { label: 'Kits', href: route('dashboard.kits.index'), code: 'KIT', icon: Package },
    { label: 'Holograms', href: route('dashboard.holograms.index'), code: 'HLG', icon: Sparkles },
    { label: 'Discord', href: route('dashboard.discord.index'), code: 'DSC', icon: MessageCircle },
    // Hidden when the mod is deferring to an external permission plugin (LuckPerms, FTB
    // Ranks, ...): this dashboard's internal group/user editor would have nothing to manage
    // and would just clash with whatever the external plugin is actually doing.
    ...(permissionsUsingExternal ? [] : [{ label: 'Permissions', href: route('dashboard.permissions.index'), code: 'PRM', icon: ShieldCheck }]),
    { label: 'Backups', href: route('dashboard.backups.index'), code: 'BAK', icon: DatabaseBackup },
    { label: 'Commands', href: route('dashboard.commands.index'), code: 'CMD', icon: Terminal },
    { label: 'Logs', href: route('dashboard.logs.index'), code: 'LOG', icon: ScrollText },
    // Filing a report is open to everyone (matches the in-game /report command, whose
    // permission node is granted to every player by default). Reviewing the queue is
    // staff-only, same as /reports and /reviewreport in-game: separate nav item below.
    { label: 'Report', href: route('dashboard.reports.create'), code: 'RPT', icon: Send },
    // Reviewing player reports requires the mod's admin session (ModerationEndpoint):
    // same admin-only gate as Users/Updates/Configuration below, hidden rather than 403ing.
    ...(isAdmin || can('moderation') ? [{ label: 'Reports', href: route('dashboard.reports.index'), code: 'RVW', icon: Flag }] : []),
    // IP-level bans/mutes are admin-only: broader/more severe than per-player
    // moderation (affects anyone sharing that address), same gate as Reports.
    ...(isAdmin || can('moderation') ? [{ label: 'IP Bans', href: route('dashboard.ip-bans.index'), code: 'IPB', icon: Ban }] : []),
    // Jail cell management (create/remove by coordinates): admin-only, matching the
    // in-game /setjail permission node. Jailing/unjailing a specific PLAYER into an
    // existing cell stays on the player profile panel, not here.
    ...(isAdmin || can('moderation') ? [{ label: 'Jails', href: route('dashboard.jails.index'), code: 'JAL', icon: Lock }] : []),
    // Mod dashboard account management is admin-only (mirrors the mod's own
    // UserManagementEndpoint): hide the link entirely for moderators rather
    // than showing a dead end that 403s. CUSTOM-style group-permission grants
    // (webDashboard.groupPermissions) can also unlock this, same as every other
    // gate in this list that now reads `isAdmin || can('<tab>')`.
    ...(isAdmin || can('users') ? [{ label: 'Users', href: route('dashboard.users.index'), code: 'USR', icon: UserCog }] : []),
    // Self-update is entirely admin-gated server-side (can:updates.manage):
    // hide the link for moderators too rather than showing a dead end.
    ...(isAdmin ? [{ label: 'Updates', href: route('dashboard.updates.index'), code: 'UPD', icon: RefreshCw }] : []),
    // Discord OAuth app / MC API / account sync: same admin-only gate
    // (can:configuration.manage) as Users and Updates above.
    ...(isAdmin ? [{ label: 'Configuration', href: route('dashboard.configuration.index'), code: 'CFG', icon: Settings }] : []),
  ];

  const isActive = (href: string) => url.startsWith(new URL(href, window.location.origin).pathname);
  const logout = () => router.post(route('logout'));

  const serverLine = [serverProfile?.serverName, serverProfile?.minecraftVersion].filter(Boolean).join(' · ');

  const status = (
    <>
      <StateWord
        tone={reachable ? 'ok' : 'down'}
        code={reachable ? 'API OK' : 'API DOWN'}
        srLabel={reachable ? 'API connected' : 'API unreachable'}
      />
      {/* Only shown on installs that ran `php artisan reverb:install` (VPS/Docker). On
          shared/cPanel hosting liveAvailable is false and this renders nothing, matching
          the dashboard's pre-Phase-1 behavior exactly. */}
      {liveAvailable && (
        <StateWord
          tone={isLive ? 'ok' : 'off'}
          code={isLive ? 'LIVE' : 'LINKING'}
          srLabel={isLive ? 'Live updates' : 'Connecting to live updates'}
        />
      )}
    </>
  );

  // Player lookup + back to site, below the tool list (rail) or inside the menu sheet (rows).
  const toolLinks = (linkClass: 'navrail-link' | 'row navrail-row') => (
    <>
      <Link href={route('lookup')} className={linkClass}>
        <NavIcon icon={Search} />
        <span className="navrail-code" aria-hidden="true">LKP</span>
        <span>Player lookup</span>
      </Link>
      <Link href="/" className={linkClass}>
        <NavIcon icon={ArrowLeft} />
        <span className="navrail-code" aria-hidden="true">←</span>
        <span>Back to site</span>
      </Link>
    </>
  );

  const account = (
    <div className="flex flex-col gap-3">
      <Link href={route('profile.edit')} className="account-link -mx-1 self-start" title="Account settings">
        <PlayerHead uuid={user.mc_uuid} size={28} />
        <span className="min-w-0">
          <span className="block truncate text-[14px] font-semibold text-ink">{user.name}</span>
          <span className="code-micro block text-ink-2">{roleCode(user.role)} · {user.role}</span>
        </span>
      </Link>
      <div className="flex flex-wrap gap-2">
        <Link href={route('profile.edit')} className="btn btn-secondary btn-sm">
          Account settings
        </Link>
        <button type="button" onClick={logout} className="btn btn-ghost btn-sm">
          Log out
        </button>
      </div>
    </div>
  );

  const menu = (
    <nav aria-label="Dashboard">
      {serverLine && <p className="readout border-b border-rule px-4 py-3 text-ink-2">{serverLine}</p>}
      <div className="rows">
        {nav.map(({ label, href, code, icon }) => {
          const active = isActive(href);
          return (
            <Link key={label} href={href} className="row navrail-row" aria-current={active ? 'page' : undefined}>
              <NavIcon icon={icon} />
                      <span className="navrail-code" aria-hidden="true">{code}</span>
              <span>{label}</span>
            </Link>
          );
        })}
        {toolLinks('row navrail-row')}
      </div>
      <div className="flex flex-col gap-4 px-4 py-4">
        <div className="flex flex-wrap items-center gap-4">{status}</div>
        {account}
      </div>
    </nav>
  );

  return (
    <div className="station-shell">
      <SkipLink />
      <SiteHeader
        brandHref="/"
        brandLabel="NeoEssentials dashboard, back to site"
        brandTitle="Back to site"
        meta={serverLine ? <span className="header-readout truncate">{serverLine}</span> : undefined}
        clock
        menu={menu}
        menuBreakpoint="lg"
      >
        <div className="hidden items-center gap-4 sm:flex">{status}</div>
        <span className="nav-sep hidden lg:block" aria-hidden="true" />
        <Link href={route('profile.edit')} className="account-link hidden lg:inline-flex" title="Account settings">
          <PlayerHead uuid={user.mc_uuid} size={20} />
          <span className="max-w-[16ch] truncate">{user.name}</span>
        </Link>
      </SiteHeader>

      <div className="wrap flex-1 pt-8">
        <div data-density="compact" className="lg:grid lg:grid-cols-[212px_minmax(0,1fr)] lg:gap-10">
          <aside className="hidden lg:block">
            <nav aria-label="Dashboard" className="navrail">
              <div className="navrail-group">
                {nav.map(({ label, href, code, icon }) => {
                  const active = isActive(href);
                  return (
                    <Link key={label} href={href} className="navrail-link" aria-current={active ? 'page' : undefined}>
                      <NavIcon icon={icon} />
                      <span className="navrail-code" aria-hidden="true">{code}</span>
                      <span>{label}</span>
                    </Link>
                  );
                })}
              </div>
              <div className="navrail-group">{toolLinks('navrail-link')}</div>
              <div className="navrail-group px-3">{account}</div>
            </nav>
          </aside>

          <main id="main" className="station-content min-w-0">
            {children}
          </main>
        </div>
      </div>

      <RulerFooter note="Powered by NeoEssentials" />
      <FlashToast />
    </div>
  );
}
