import { PageProps } from '@/types';
import { Head, Link, router, useForm } from '@inertiajs/react';
import { FormEventHandler, useEffect, useRef, useState } from 'react';
import PlayerRender from '@/Components/PlayerRender';
import PlayerManagementPanel from '@/Components/PlayerManagementPanel';
import type { IPBanEntry, MuteEntry as IpMuteEntry } from '@/types/minecraft';
import Badge from '@/Components/Dashboard/Badge';
import SegmentedTabs, { SegmentedTabOption } from '@/Components/SegmentedTabs';
import PublicLayout from '@/Layouts/PublicLayout';
import {
    ChartBand,
    EmptyState,
    Gamemode,
    Instrument,
    MOD_ACTION_STATUS,
    Notice,
    Panel,
    PendingLabel,
    Phase,
    PlayerHead,
    Presence,
    Row,
    Rows,
    SkinFrame,
    Telemetry,
    Uuid,
} from '@/Components/Station';
import Board from '@/Components/Station/Board';

interface PunishmentBase {
    id: string;
    reason: string | null;
    active: boolean;
    permanent: boolean;
}

interface BanRecord extends PunishmentBase {
    playerName: string;
    playerId: string;
    bannedBy: string;
    banTime: number;
    expireTime: number;
    unbannedBy: string | null;
    unbannedAt: number;
}

interface MuteRecord extends PunishmentBase {
    target: string;
    mutedBy: string;
    muteTime: number;
    expireTime: number;
    unmutedBy: string | null;
    unmutedAt: number;
}

interface KickRecord {
    id: string;
    playerName: string;
    reason: string | null;
    kickedBy: string;
    kickTime: number;
}

interface WarnRecord {
    id: string;
    targetName: string;
    warnedBy: string;
    reason: string | null;
    timestamp: number;
}

interface LookupResult {
    success: boolean;
    playerName: string;
    playerId: string | null;
    bans: BanRecord[];
    mutes: MuteRecord[];
    kicks: KickRecord[];
    warns: WarnRecord[];
}

type RecentEntry =
    | (BanRecord & { type: 'ban' })
    | (MuteRecord & { type: 'mute' });

interface NameSuggestion {
    username: string;
    uuid: string;
    online: boolean;
}

interface StatusInfo {
    online: boolean;
    lastSeen: string | null;
    playtimeMinutes: number | null;
    firstJoined: string | number | null;
    gamemode: string | null;
}

function formatPlaytime(minutes: number | null): string {
    if (minutes === null || minutes === undefined) return '---';
    const h = Math.floor(minutes / 60);
    const m = minutes % 60;
    return h > 0 ? `${h}h ${m}m` : `${m}m`;
}

function formatJoined(value: string | number | null): string {
    if (!value) return '---';
    const date = new Date(value);
    return Number.isNaN(date.getTime()) ? '---' : date.toLocaleDateString();
}

function formatGamemode(mode: string | null): string {
    if (!mode) return '---';
    return mode.charAt(0).toUpperCase() + mode.slice(1).toLowerCase();
}

type Tab = 'overview' | 'staff' | 'moderation' | 'permissions' | 'economy' | 'inventory' | 'notes' | 'recent' | 'ipbans';

// 'recent' and 'ipbans' are server-wide, not player-specific: always present and never
// require a player to have been searched, unlike every other tab here.
const STAFF_TABS: SegmentedTabOption<Tab>[] = [
    { id: 'overview', label: 'Overview' },
    { id: 'staff', label: 'Staff tools' },
    { id: 'moderation', label: 'Moderation' },
    { id: 'permissions', label: 'Permissions' },
    { id: 'economy', label: 'Economy' },
    { id: 'inventory', label: 'Inventory' },
    { id: 'notes', label: 'Notes' },
    { id: 'recent', label: 'Recent activity' },
    { id: 'ipbans', label: 'IP bans' },
];

const PUBLIC_TABS: SegmentedTabOption<Tab>[] = [
    { id: 'overview', label: 'Overview' },
    { id: 'moderation', label: 'Moderation' },
    { id: 'recent', label: 'Recent activity' },
    { id: 'ipbans', label: 'IP bans' },
];

const PLAYER_TABS: readonly Tab[] = ['overview', 'staff', 'moderation', 'permissions', 'economy', 'inventory', 'notes'];

function formatDate(ms: number) {
    return ms ? new Date(ms).toLocaleString() : '---';
}

interface ModRow {
    id: string;
    type: 'Ban' | 'Mute' | 'Kick' | 'Warning';
    reason: string;
    staff: string;
    duration: string;
    date: number;
}

/** Monospace date/time readout; the value itself is unchanged from formatDate. */
function DateCell({ ms }: { ms: number }) {
    return <span className="readout whitespace-nowrap text-ink-2">{formatDate(ms)}</span>;
}

function buildModerationRows(result: LookupResult): ModRow[] {
    const rows: ModRow[] = [
        ...result.bans.map((b): ModRow => ({
            id: `ban-${b.id}`,
            type: 'Ban',
            reason: b.reason || 'No reason given',
            staff: b.bannedBy,
            duration: !b.active ? 'Lifted' : b.permanent ? 'Permanent' : `Until ${formatDate(b.expireTime)}`,
            date: b.banTime,
        })),
        ...result.mutes.map((m): ModRow => ({
            id: `mute-${m.id}`,
            type: 'Mute',
            reason: m.reason || 'No reason given',
            staff: m.mutedBy,
            duration: !m.active ? 'Lifted' : m.permanent ? 'Permanent' : `Until ${formatDate(m.expireTime)}`,
            date: m.muteTime,
        })),
        ...result.kicks.map((k): ModRow => ({
            id: `kick-${k.id}`,
            type: 'Kick',
            reason: k.reason || 'No reason given',
            staff: k.kickedBy,
            duration: '---',
            date: k.kickTime,
        })),
        ...result.warns.map((w): ModRow => ({
            id: `warn-${w.id}`,
            type: 'Warning',
            reason: w.reason || 'No reason given',
            staff: w.warnedBy,
            duration: '---',
            date: w.timestamp,
        })),
    ];
    return rows.sort((a, b) => b.date - a.date);
}

export default function PublicLookup({
    auth,
    query,
    result,
    status,
    recent,
    ipBans,
    ipMutes,
    canManage,
    canSeeReports,
}: PageProps<{
    query: string | null;
    result: LookupResult | null;
    status: StatusInfo | null;
    recent: RecentEntry[];
    ipBans: IPBanEntry[];
    ipMutes: IpMuteEntry[];
    canManage: boolean;
    canSeeReports: boolean;
}>) {
    const [name, setName] = useState(query ?? '');
    const [suggestions, setSuggestions] = useState<NameSuggestion[]>([]);
    const [showSuggestions, setShowSuggestions] = useState(false);
    const searchBoxRef = useRef<HTMLDivElement>(null);
    const isStaff = canManage && !!auth.user;
    const [activeTab, setActiveTab] = useState<Tab>('overview');
    const [showReportModal, setShowReportModal] = useState(false);

    useEffect(() => {
        // Only reset to Overview for player-specific tabs: Recent Activity/IP Bans aren't
        // about the searched player at all, so switching players shouldn't kick the visitor
        // out of either if that's what they were looking at.
        setActiveTab((current) => (PLAYER_TABS.includes(current) ? 'overview' : current));
    }, [result?.playerName]);

    const go = (player: string) => {
        setShowSuggestions(false);
        router.get(route('lookup'), player.trim() ? { player: player.trim() } : {}, {
            preserveState: true,
        });
    };

    const submit: FormEventHandler = (e) => {
        e.preventDefault();
        go(name);
    };

    useEffect(() => {
        const trimmed = name.trim();
        if (trimmed.length < 2) {
            setSuggestions([]);
            return;
        }

        const timeout = setTimeout(() => {
            fetch(route('lookup.suggest', { q: trimmed }))
                .then((res) => res.json())
                .then((data: NameSuggestion[]) => setSuggestions(data))
                .catch(() => setSuggestions([]));
        }, 200);

        return () => clearTimeout(timeout);
    }, [name]);

    useEffect(() => {
        const onClickOutside = (e: MouseEvent) => {
            if (searchBoxRef.current && !searchBoxRef.current.contains(e.target as Node)) {
                setShowSuggestions(false);
            }
        };
        document.addEventListener('mousedown', onClickOutside);
        return () => document.removeEventListener('mousedown', onClickOutside);
    }, []);

    const tabs = isStaff ? STAFF_TABS : PUBLIC_TABS;
    const moderationRows = result ? buildModerationRows(result) : [];

    const tabLabel = tabs.find((t) => t.id === activeTab)?.label ?? '';

    return (
        <PublicLayout
            nav={
                auth.user
                    ? [
                          { label: 'Dashboard', href: route('dashboard') },
                          { label: 'Player lookup', href: route('lookup'), current: true },
                          { label: 'Settings', href: route('profile.edit') },
                      ]
                    : []
            }
            actions={
                auth.user ? (
                    <Link href={route('profile.edit')} className="account-link" title="Account settings">
                        <PlayerHead uuid={auth.user.mc_uuid} name={auth.user.name} size={20} />
                        <span className="max-w-[16ch] truncate">{auth.user.name}</span>
                    </Link>
                ) : (
                    <Link href={route('login')} className="btn btn-ghost btn-sm">
                        Staff log in
                    </Link>
                )
            }
        >
            <Head title="Player lookup" />

            <ChartBand
                title="Player lookup"
                kicker={`LOOKUP · ${isStaff ? 'STAFF VIEW' : 'PUBLIC VIEW'}`}
                subtitle={
                    <>
                        Search any player to view their record
                        {isStaff ? ' and manage them with staff tools' : ''}.
                    </>
                }
                aside={
                    <Badge variant={isStaff ? 'cyan' : 'neutral'}>
                        {isStaff ? 'Staff view' : 'Public view'}
                    </Badge>
                }
            />

            <Instrument label="SEARCH · USERNAME" className="relative z-20 max-w-xl">
                <form onSubmit={submit} className="flex gap-2">
                    <div ref={searchBoxRef} className="relative flex-1">
                        <input
                            type="text"
                            value={name}
                            onChange={(e) => {
                                setName(e.target.value);
                                setShowSuggestions(true);
                            }}
                            onFocus={() => setShowSuggestions(true)}
                            onKeyDown={(e) => {
                                if (e.key === 'Escape') setShowSuggestions(false);
                            }}
                            placeholder="Start typing a username…"
                            autoComplete="off"
                            aria-label="Player username"
                            className="field mono w-full"
                        />

                        {showSuggestions && name.trim().length >= 2 && (
                            <div className="absolute left-0 right-0 top-full z-50 mt-1 overflow-hidden border border-rule-strong bg-panel">
                                {suggestions.length === 0 ? (
                                    <div className="px-3 py-3 text-ink-2">
                                        <span className="code-micro mr-2">NO MATCH</span>
                                        No players found.
                                    </div>
                                ) : (
                                    suggestions.map((s) => (
                                        <button
                                            key={s.uuid}
                                            type="button"
                                            onClick={() => {
                                                setName(s.username);
                                                go(s.username);
                                            }}
                                            className="flex min-h-[44px] w-full items-center gap-3 border-b border-rule px-3 py-2 text-left text-ink-2 transition-colors last:border-b-0 hover:bg-panel-2 hover:text-ink hover:shadow-[inset_3px_0_0_var(--accent)]"
                                        >
                                            <span className="head-frame shrink-0">
                                                <img
                                                    src={`https://mc-heads.net/avatar/${s.username}/64`}
                                                    alt=""
                                                    width={24}
                                                    height={24}
                                                    style={{ width: 24, height: 24 }}
                                                />
                                            </span>
                                            <span className="callsign flex-1 font-medium">{s.username}</span>
                                            <Presence online={s.online} compact />
                                        </button>
                                    ))
                                )}
                            </div>
                        )}
                    </div>
                    <button type="submit" className="btn btn-primary">
                        Search
                    </button>
                </form>
            </Instrument>

            {query && !result && (
                <Notice tone="err" className="mt-8">
                    Couldn't reach the moderation lookup service. Try again shortly.
                </Notice>
            )}

            {result && (
                <div className="mt-10 flex flex-wrap items-center gap-6 border-b border-rule-strong pb-6">
                    {result.playerId && (
                        <SkinFrame label="SKIN">
                            <PlayerRender uuid={result.playerId} size={120} />
                        </SkinFrame>
                    )}
                    <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-3">
                            <h2 className="ticket-title">{result.playerName}</h2>
                            <Presence online={!!status?.online} />
                        </div>
                        <div className="mt-1.5 text-[13px]">
                            {result.playerId ? <Uuid value={result.playerId} short={false} className="break-all" /> : <span className="mono text-ink-2">---</span>}
                        </div>
                        <div className="mt-1 text-[13px] text-ink-2">
                            {status?.online ? 'Online now' : status?.lastSeen ? `Last seen ${status.lastSeen}` : 'Offline'}
                            {' · '}Joined <span className="mono">{formatJoined(status?.firstJoined ?? null)}</span>
                        </div>
                    </div>
                    <button
                        type="button"
                        onClick={() =>
                            auth.user
                                ? setShowReportModal(true)
                                : router.visit(route('login'))
                        }
                        className="btn btn-secondary btn-sm ml-auto shrink-0"
                    >
                        Report
                    </button>
                </div>
            )}

            <div className="mt-8">
                <SegmentedTabs name="lookup-tab" tabs={tabs} value={activeTab} onChange={setActiveTab} />
            </div>

            {activeTab === 'overview' && (
                <div className="mt-6">
                    {!result ? (
                        <EmptyState>Search for a player above to see their overview.</EmptyState>
                    ) : (
                        <>
                            <Telemetry
                                className="border-b border-rule"
                                items={[
                                    { label: 'Status', value: <Presence online={!!status?.online} /> },
                                    { label: 'Playtime', value: formatPlaytime(status?.playtimeMinutes ?? null) },
                                    {
                                        label: 'Game mode',
                                        value: status?.gamemode ? (
                                            <span className="inline-flex items-center gap-2">
                                                <Gamemode mode={status.gamemode} />
                                                <span aria-hidden="true">{formatGamemode(status.gamemode)}</span>
                                            </span>
                                        ) : (
                                            formatGamemode(null)
                                        ),
                                    },
                                    { label: 'Joined', value: formatJoined(status?.firstJoined ?? null) },
                                ]}
                            />
                            {!isStaff && (
                                <Notice tone="note" className="mt-6 max-w-[60ch]">
                                    Sign in with a staff account to view balance, permissions,
                                    inventory, and moderation tools for this player.
                                </Notice>
                            )}
                        </>
                    )}
                </div>
            )}

            {activeTab === 'moderation' && (
                <div className="mt-6">
                    {!result ? (
                        <EmptyState>Search for a player above to see their moderation history.</EmptyState>
                    ) : moderationRows.length === 0 ? (
                        <EmptyState code="NO RECORDS ON FILE">No moderation history on file.</EmptyState>
                    ) : (
                        <Board caption={`TBL 1 · MODERATION RECORD · ${moderationRows.length}`} minWidth={640}>
                            <thead>
                                <tr>
                                    <th scope="col">Type</th>
                                    <th scope="col">Reason</th>
                                    <th scope="col">Staff</th>
                                    <th scope="col">Duration</th>
                                    <th scope="col">Date</th>
                                </tr>
                            </thead>
                            <tbody>
                                {moderationRows.map((row) => (
                                    <tr key={row.id} data-status={MOD_ACTION_STATUS[row.type]}>
                                        <td>
                                            <Phase status={MOD_ACTION_STATUS[row.type]} label={row.type} />
                                        </td>
                                        <td className="text-ink">{row.reason}</td>
                                        <td>
                                            <span className="callsign text-ink-2">{row.staff}</span>
                                        </td>
                                        <td className="text-ink-2">
                                            {row.duration === 'Lifted' ? (
                                                <Phase status="lifted" />
                                            ) : (
                                                <span className="mono text-[13px]">{row.duration}</span>
                                            )}
                                        </td>
                                        <td>
                                            <DateCell ms={row.date} />
                                        </td>
                                    </tr>
                                ))}
                            </tbody>
                        </Board>
                    )}
                </div>
            )}

            {activeTab === 'recent' && (
                <Panel title="Recent activity" meta={`${recent.length} ENTRIES`} className="mt-6" bodyClassName="">
                    {recent.length === 0 ? (
                        <EmptyState code="NO TRANSMISSIONS YET" className="pt-4">
                            Nothing recent.
                        </EmptyState>
                    ) : (
                        <Rows>
                            {recent.map((entry) => (
                                <Row
                                    key={`${entry.type}-${entry.id}`}
                                    status={entry.type === 'ban' ? 'banned' : 'muted'}
                                    columns="auto minmax(0,1fr) auto"
                                    className="items-center"
                                >
                                    <Phase compact status={entry.type === 'ban' ? 'banned' : 'muted'} className="ml-2" />
                                    <div className="flex min-w-0 flex-wrap items-baseline gap-x-3 gap-y-0.5">
                                        <button
                                            onClick={() =>
                                                router.get(
                                                    route('lookup'),
                                                    {
                                                        player:
                                                            entry.type === 'ban'
                                                                ? entry.playerName
                                                                : entry.target,
                                                    },
                                                    { preserveState: true },
                                                )
                                            }
                                            className="callsign text-left transition-colors hover:text-link"
                                        >
                                            {entry.type === 'ban' ? entry.playerName : entry.target}
                                        </button>
                                        <span className="min-w-0 text-ink-2">
                                            {entry.reason || 'No reason given'}
                                        </span>
                                    </div>
                                    <DateCell ms={entry.type === 'ban' ? entry.banTime : entry.muteTime} />
                                </Row>
                            ))}
                        </Rows>
                    )}
                </Panel>
            )}

            {activeTab === 'ipbans' && (
                <div className="mt-6 grid grid-cols-1 gap-10 lg:grid-cols-2">
                    <Panel title="IP bans" meta={`${ipBans.length} ACTIVE`} bodyClassName="">
                        {ipBans.length === 0 ? (
                            <EmptyState code="0 IP BANS" className="pt-4">
                                No active IP bans.
                            </EmptyState>
                        ) : (
                            <Rows>
                                {ipBans.map((b) => (
                                    <Row key={b.id} status="banned" columns="auto minmax(0,1fr) auto" className="items-center">
                                        <Phase compact status="banned" className="ml-2" />
                                        <div className="min-w-0">
                                            <span className="callsign">{b.ipAddress}</span>
                                            <p className="text-[14px] text-ink-2">{b.reason || 'No reason given'}</p>
                                        </div>
                                        <DateCell ms={b.banTime} />
                                    </Row>
                                ))}
                            </Rows>
                        )}
                    </Panel>

                    <Panel title="IP mutes" meta={`${ipMutes.length} ACTIVE`} bodyClassName="">
                        {ipMutes.length === 0 ? (
                            <EmptyState code="0 IP MUTES" className="pt-4">
                                No active IP mutes.
                            </EmptyState>
                        ) : (
                            <Rows>
                                {ipMutes.map((m) => (
                                    <Row key={m.id} status="muted" columns="auto minmax(0,1fr) auto" className="items-center">
                                        <Phase compact status="muted" className="ml-2" />
                                        <div className="min-w-0">
                                            <span className="callsign">{m.target}</span>
                                            <p className="text-[14px] text-ink-2">{m.reason || 'No reason given'}</p>
                                        </div>
                                        <DateCell ms={m.muteTime} />
                                    </Row>
                                ))}
                            </Rows>
                        )}
                    </Panel>
                </div>
            )}

            {isStaff && result && activeTab !== 'overview' && activeTab !== 'moderation' && activeTab !== 'recent' && activeTab !== 'ipbans' && (
                <Instrument label={tabLabel.toUpperCase()} className="mt-8">
                    <PlayerManagementPanel
                        username={result.playerName}
                        activeTab={activeTab}
                        canSeeReports={canSeeReports}
                    />
                </Instrument>
            )}

            {showReportModal && result && (
                <ReportModal playerName={result.playerName} onClose={() => setShowReportModal(false)} />
            )}
        </PublicLayout>
    );
}

/** Quick-report modal launched from the Report button on a looked-up player: files
 *  the same way the dedicated /report page does, just pre-filled with the target and
 *  without leaving the lookup page. Only ever mounted for a logged-in visitor (see the
 *  Report button's onClick above), so no auth gate needed here. */
function ReportModal({ playerName, onClose }: { playerName: string; onClose: () => void }) {
    const { data, setData, post, processing, errors, reset } = useForm({
        targetName: playerName,
        reason: '',
    });

    const submit: FormEventHandler = (e) => {
        e.preventDefault();
        post(route('dashboard.reports.store'), {
            onSuccess: () => {
                reset();
                onClose();
            },
        });
    };

    return (
        <div className="scrim z-50 flex items-center justify-center p-4">
            <div className="dialog w-full max-w-sm" role="dialog" aria-modal="true" aria-labelledby="report-modal-title">
                <div className="dialog-head">
                    <h3 id="report-modal-title" className="section-title">
                        Report <span className="callsign">{playerName}</span>
                    </h3>
                    <button type="button" onClick={onClose} className="btn btn-ghost btn-sm -my-1.5 -mr-2">
                        Close
                    </button>
                </div>

                <form onSubmit={submit} className="dialog-body flex flex-col gap-3">
                    <label className="flex flex-col gap-1.5">
                        <span className="field-label">Reason</span>
                        <textarea
                            value={data.reason}
                            onChange={(e) => setData('reason', e.target.value)}
                            rows={4}
                            autoFocus
                            placeholder="What happened?"
                            aria-invalid={!!errors.reason}
                            className="field resize-none"
                        />
                        {errors.reason && <span className="field-error">{errors.reason}</span>}
                    </label>

                    <button
                        type="submit"
                        disabled={processing}
                        aria-busy={processing}
                        className="btn btn-primary btn-block mt-1"
                    >
                        {processing ? <PendingLabel>Filing report</PendingLabel> : 'File report'}
                    </button>
                </form>
            </div>
        </div>
    );
}
