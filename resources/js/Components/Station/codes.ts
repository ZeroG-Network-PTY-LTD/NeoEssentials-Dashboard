/**
 * Ground Station display codes for the Minecraft domain. Display layer only: API values,
 * status names and payloads stay exactly as the mod sends them; these maps only decide
 * which 3-letter code, label and lamp a state is drawn with.
 *
 * Every key of STATUS_CODE has a matching `--st-*` token and `[data-status]` rule in
 * resources/css/app.css (both themes, the no-JS fallback and print).
 */

export type StationStatus =
    | 'online'
    | 'offline'
    | 'afk'
    | 'banned'
    | 'muted'
    | 'jailed'
    | 'warned'
    | 'kicked'
    | 'lifted'
    | 'pending'
    | 'reviewed'
    | 'dismissed'
    | 'join'
    | 'leave'
    | 'command'
    | 'chat'
    | 'death';

export const STATUS_CODE: Record<StationStatus, string> = {
    online: 'ONL',
    offline: 'OFF',
    afk: 'AFK',
    banned: 'BAN',
    muted: 'MUT',
    jailed: 'JAL',
    warned: 'WRN',
    kicked: 'KCK',
    lifted: 'LFT',
    pending: 'PND',
    reviewed: 'REV',
    dismissed: 'DSM',
    join: 'JON',
    leave: 'LVE',
    command: 'CMD',
    chat: 'CHT',
    death: 'DTH',
};

export const STATUS_LABEL: Record<StationStatus, string> = {
    online: 'Online',
    offline: 'Offline',
    afk: 'Away',
    banned: 'Banned',
    muted: 'Muted',
    jailed: 'Jailed',
    warned: 'Warned',
    kicked: 'Kicked',
    lifted: 'Lifted',
    pending: 'Pending',
    reviewed: 'Reviewed',
    dismissed: 'Dismissed',
    join: 'Join',
    leave: 'Leave',
    command: 'Command',
    chat: 'Chat',
    death: 'Death',
};

/** States drawn with a tick instead of a lamp square. */
export const CHECK_STATUSES: readonly string[] = ['reviewed'];

const isStatus = (s: string): s is StationStatus => s in STATUS_CODE;
export const statusCode = (s: string) => (isStatus(s) ? STATUS_CODE[s] : s.slice(0, 3).toUpperCase());
export const statusLabel = (s: string) => (isStatus(s) ? STATUS_LABEL[s] : s);

/** Report queue (ReportStatus) -> data-status. */
export const REPORT_STATUS: Record<'PENDING' | 'REVIEWED' | 'DISMISSED', StationStatus> = {
    PENDING: 'pending',
    REVIEWED: 'reviewed',
    DISMISSED: 'dismissed',
};

/** Activity log (LogEntryType) -> data-status. */
export const LOG_STATUS: Record<'join' | 'leave' | 'command' | 'chat' | 'death', StationStatus> = {
    join: 'join',
    leave: 'leave',
    command: 'command',
    chat: 'chat',
    death: 'death',
};

/** Moderation record type -> data-status (an inactive record should use 'lifted'). */
export const MOD_ACTION_STATUS: Record<string, StationStatus> = {
    Ban: 'banned',
    ban: 'banned',
    Mute: 'muted',
    mute: 'muted',
    Kick: 'kicked',
    kick: 'kicked',
    Warning: 'warned',
    Warn: 'warned',
    warn: 'warned',
    Jail: 'jailed',
    jail: 'jailed',
};

/** Gamemode -> mono code. Render with <Slug> or .code-micro, plus the label for screen readers. */
export const GAMEMODE_CODE: Record<string, string> = {
    survival: 'SRV',
    creative: 'CRE',
    adventure: 'ADV',
    spectator: 'SPC',
};
export const GAMEMODE_LABEL: Record<string, string> = {
    survival: 'Survival',
    creative: 'Creative',
    adventure: 'Adventure',
    spectator: 'Spectator',
};
export const gamemodeCode = (g?: string | null) =>
    g ? GAMEMODE_CODE[g.toLowerCase()] ?? g.slice(0, 3).toUpperCase() : '---';
export const gamemodeLabel = (g?: string | null) => (g ? GAMEMODE_LABEL[g.toLowerCase()] ?? g : 'Unknown');

/** In-game rank (PlayerRank) -> mono code. */
export const RANK_CODE: Record<string, string> = {
    owner: 'OWN',
    op: 'OP',
    mod: 'MOD',
    vip: 'VIP',
    player: 'PLR',
};

/** Dashboard roles: mod accounts (ModUserRole) and this app's own users. */
export const ROLE_CODE: Record<string, string> = {
    ADMIN: 'ADM',
    OPERATOR: 'OPR',
    MODERATOR: 'MOD',
    VIEWER: 'VWR',
    admin: 'ADM',
    moderator: 'MOD',
};
export const roleCode = (r: string) => ROLE_CODE[r] ?? r.slice(0, 3).toUpperCase();

export type Tone = 'ok' | 'warn' | 'down' | 'off';

/** Server tick rate: 20 is perfect. >= 18 OK, >= 15 lagging, below that degraded. */
export const tpsTone = (tps: number | null | undefined): Tone =>
    tps == null || Number.isNaN(tps) ? 'off' : tps >= 18 ? 'ok' : tps >= 15 ? 'warn' : 'down';

/** Player latency in ms. */
export const pingTone = (ms: number | null | undefined): Tone =>
    ms == null || Number.isNaN(ms) ? 'off' : ms < 100 ? 'ok' : ms < 250 ? 'warn' : 'down';

/** A 0..1 fill (memory, quota) where high is bad. */
export const loadTone = (fraction: number | null | undefined): Tone =>
    fraction == null || Number.isNaN(fraction) ? 'off' : fraction < 0.75 ? 'ok' : fraction < 0.9 ? 'warn' : 'down';

/** "7K3P9QRT2M" -> "7K3P·9QRT·2M" */
export const groupCode = (c: string) => c.toUpperCase().match(/.{1,4}/g)?.join('·') ?? c;

/** First 8 hex digits of a UUID, for dense tables. Always pair with the full value in a title. */
export const shortUuid = (uuid: string) => uuid.replace(/-/g, '').slice(0, 8);

/** Mission time from a duration in ms: T+3d 04h / T+5h 07m / T+12m. Good for uptime. */
export function formatT(ms: number) {
    const m = Math.max(0, Math.floor(ms / 60000));
    const h = Math.floor(m / 60);
    const d = Math.floor(h / 24);
    const p = (n: number) => String(n).padStart(2, '0');
    return d > 0 ? `T+${d}d ${p(h % 24)}h` : h > 0 ? `T+${h}h ${p(m % 60)}m` : `T+${m}m`;
}
