import { Head, Link, router } from '@inertiajs/react';
import { Fragment, useEffect, useState } from 'react';
import DashboardLayout from '@/Layouts/DashboardLayout';
import { useMcEvents } from '@/lib/useMcLive';
import type { Home, McPlayer, OfflinePlayer, PermissionGroup, PlayerLookupResult } from '@/types/minecraft';
import {
  Acquiring,
  Board,
  ChartBand,
  Coords,
  EmptyState,
  FieldHead,
  FieldHelp,
  Instrument,
  Notice,
  Panel,
  PendingLabel,
  PlayerHead,
  Presence,
  Row,
  Rows,
  Select,
  Slug,
  Telemetry,
  Uuid,
  RANK_CODE,
  gamemodeCode,
  gamemodeLabel,
} from '@/Components/Station';

type Gamemode = 'survival' | 'creative' | 'adventure' | 'spectator';

interface Props {
  players: McPlayer[];
  offlinePlayers: OfflinePlayer[];
  lookupQuery: string | null;
  lookupResult: PlayerLookupResult | null;
  groups: PermissionGroup[];
}

type ActionType = 'kick' | 'ban' | 'mute';

interface PendingAction {
  type: ActionType;
  player: McPlayer;
}

const ACTION_LABEL: Record<ActionType, string> = {
  kick: 'Kick',
  ban: 'Ban',
  mute: 'Mute',
};

/**
 * The inline "dropdown" preview shown when expanding a row in Online now / Recently
 * offline, or after a "Look up a player" search: one shared body so all three give the
 * same effect instead of three separately-built previews. `live` (an already-known
 * McPlayer) skips the balance fetch and unlocks health/position/playtime; without it,
 * both balance and group are fetched on mount.
 */
function PlayerPreview({
  uuid,
  username,
  online,
  lastSeen,
  live,
}: {
  uuid: string;
  username: string;
  online: boolean;
  lastSeen?: string;
  live?: McPlayer;
}) {
  const [balance, setBalance] = useState<number | string | undefined>(live?.balance);
  const [group, setGroup] = useState<string | undefined>(undefined);

  useEffect(() => {
    setGroup(undefined);
    setBalance(live?.balance);
    Promise.allSettled([
      live
        ? Promise.resolve(null)
        : fetch(route('dashboard.players.profile.balance', username)).then((r) => r.json()),
      fetch(route('dashboard.players.profile.permission-info', username)).then((r) => r.json()),
    ]).then(([balRes, groupRes]) => {
      if (balRes.status === 'fulfilled' && balRes.value) setBalance(balRes.value.balance);
      if (groupRes.status === 'fulfilled' && groupRes.value.success) setGroup(groupRes.value.group);
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [username]);

  const items: { label: string; value: React.ReactNode; wide?: boolean }[] = [
    { label: 'UUID', value: <span className="break-all">{uuid}</span>, wide: true },
    { label: 'Balance', value: balance !== undefined ? `$${balance}` : '…' },
    { label: 'Group', value: group ?? '…' },
  ];
  if (live) {
    items.push(
      { label: 'Health', value: `${live.health.toFixed(0)}/${live.maxHealth.toFixed(0)} HP` },
      {
        label: 'Position',
        value: (
          <Coords
            x={Math.round(live.x)}
            y={Math.round(live.y)}
            z={Math.round(live.z)}
            world={live.dimension}
          />
        ),
      },
      { label: 'Playtime', value: `${live.playtimeMinutes} min` },
    );
  }

  return (
    <div className="text-[14px]">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5">
        <PlayerHead uuid={uuid} size={24} name={username} />
        <span className="callsign">{username}</span>
        <Presence online={online} />
        {!online && lastSeen && <span className="readout text-ink-2">Last seen {lastSeen}</span>}
      </div>

      <Telemetry className="mt-3" items={items} />

      <Link href={route('lookup', { player: username })} className="link mt-3 inline-block text-[13px]">
        Full profile →
      </Link>
    </div>
  );
}

export default function Players({ players, offlinePlayers, lookupQuery, lookupResult, groups }: Props) {
  const [selected, setSelected] = useState<McPlayer | null>(null);
  const [pending, setPending] = useState<PendingAction | null>(null);
  const [reason, setReason] = useState('');
  const [duration, setDuration] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [homesFor, setHomesFor] = useState<McPlayer | null>(null);
  const [homes, setHomes] = useState<Home[] | null>(null);
  const [homesError, setHomesError] = useState<string | null>(null);
  const [lookupInput, setLookupInput] = useState(lookupQuery ?? '');
  const [currentGroup, setCurrentGroup] = useState<string | null>(null);
  const [groupSaving, setGroupSaving] = useState(false);
  const [gamemodeSaving, setGamemodeSaving] = useState(false);
  // Which player's inline "dropdown" preview (PlayerPreview) is expanded, in either the
  // Online now table or the Recently offline list: null when none is.
  const [expandedUuid, setExpandedUuid] = useState<string | null>(null);

  // Live join/leave only tells us *that* it happened, not the full player record: a partial
  // reload of just these two props is the cheapest correct way to reflect it (no-ops when
  // Reverb isn't configured, same as Overview.tsx).
  useMcEvents((payload) => {
    if (payload.event === 'player_join' || payload.event === 'player_leave') {
      router.reload({ only: ['players', 'offlinePlayers'] });
    }
  });

  const runLookup = (e: React.FormEvent) => {
    e.preventDefault();
    const q = lookupInput.trim();
    if (!q) return;
    router.get(route('dashboard.players.index'), { lookup: q }, {
      preserveState: true,
      preserveScroll: true,
      only: ['lookupQuery', 'lookupResult'],
    });
  };

  const heal = (uuid: string) => router.post(route('dashboard.players.heal', uuid));

  const openMore = async (player: McPlayer) => {
    setSelected(player);
    setCurrentGroup(null);
    try {
      const res = await fetch(route('dashboard.players.permission-group', player.uuid), {
        headers: { Accept: 'application/json' },
      });
      const data = await res.json();
      setCurrentGroup(data.group ?? null);
    } catch {
      setCurrentGroup(null);
    }
  };

  const changeGroup = (player: McPlayer, group: string) => {
    setGroupSaving(true);
    router.post(route('dashboard.permissions.users.group', player.username), { group }, {
      preserveScroll: true,
      onSuccess: () => setCurrentGroup(group),
      onFinish: () => setGroupSaving(false),
    });
  };

  const changeGamemode = (player: McPlayer, gamemode: Gamemode) => {
    setGamemodeSaving(true);
    router.post(route('dashboard.players.gamemode', player.uuid), { gamemode }, {
      preserveScroll: true,
      onFinish: () => setGamemodeSaving(false),
    });
  };

  const viewHomes = async (player: McPlayer) => {
    setSelected(null);
    setHomesFor(player);
    setHomes(null);
    setHomesError(null);
    try {
      const res = await fetch(route('dashboard.players.homes', player.uuid), {
        headers: { Accept: 'application/json' },
      });
      if (!res.ok) throw new Error(`Request failed (${res.status})`);
      const data = await res.json();
      setHomes(data.homes ?? []);
    } catch (e) {
      setHomesError(e instanceof Error ? e.message : 'Failed to load homes.');
    }
  };

  const openConfirm = (type: ActionType, player: McPlayer) => {
    setSelected(null);
    setReason('');
    setDuration('');
    setPending({ type, player });
  };

  const closeConfirm = () => {
    if (submitting) return;
    setPending(null);
  };

  const submitConfirm = () => {
    if (!pending) return;
    if ((pending.type === 'kick' || pending.type === 'ban') && !reason.trim()) return;

    const routeName = `dashboard.players.${pending.type}` as const;
    const payload: Record<string, string> =
      pending.type === 'kick'
        ? { reason: reason.trim() }
        : pending.type === 'ban'
        ? { reason: reason.trim(), ...(duration.trim() ? { duration: duration.trim() } : {}) }
        : { ...(duration.trim() ? { duration: duration.trim() } : {}) };

    setSubmitting(true);
    router.post(route(routeName, pending.player.uuid), payload, {
      preserveScroll: true,
      onFinish: () => {
        setSubmitting(false);
        setPending(null);
      },
    });
  };


  return (
    <DashboardLayout>
      <Head title="Players" />
      <ChartBand
        title="Players"
        kicker={`PLAYERS · ${players.length} ONLINE · ${offlinePlayers.length} ON FILE`}
        subtitle="Online players and remote moderation actions."
        aside={
          <p className="readout text-ink-2">
            <span className="text-ink">{players.length}</span> TOTAL
          </p>
        }
      />

      <Panel title="Online now" meta={`${players.length} ONLINE`} bodyClassName="">
        <Board minWidth={640} className="table-fixed">
          <thead>
            <tr>
              <th style={{ width: '26%' }}>Player</th>
              <th style={{ width: '14%' }}>Rank</th>
              <th className="num" style={{ width: '16%' }}>Health</th>
              <th style={{ width: '26%' }}>Position</th>
              <th style={{ width: '18%' }}>Actions</th>
            </tr>
          </thead>
          <tbody>
            {players.map((p) => (
              <Fragment key={p.uuid}>
                <tr
                  data-status="online"
                  aria-expanded={expandedUuid === p.uuid}
                  onClick={() => setExpandedUuid((cur) => (cur === p.uuid ? null : p.uuid))}
                  className="cursor-pointer"
                >
                  <td>
                    <div className="flex min-w-0 items-center gap-2.5">
                      <PlayerHead uuid={p.uuid} name={p.username} size={20} />
                      <span className="callsign cell-ellipsis">{p.username}</span>
                    </div>
                  </td>
                  <td>
                    <Slug title={p.rank}>{RANK_CODE[p.rank] ?? p.rank}</Slug>
                  </td>
                  <td className="num">
                    {p.health.toFixed(0)}/{p.maxHealth.toFixed(0)}
                    <span className="unit"> HP</span>
                  </td>
                  <td className="cell-ellipsis">
                    <Coords
                      x={Math.round(p.x)}
                      y={Math.round(p.y)}
                      z={Math.round(p.z)}
                      world={p.dimension}
                      className="text-[12px] text-ink-2"
                    />
                  </td>
                  <td>
                    <div className="flex gap-2" onClick={(e) => e.stopPropagation()}>
                      <button type="button" onClick={() => heal(p.uuid)} className="btn btn-secondary btn-sm">
                        Heal
                      </button>
                      <button type="button" onClick={() => openMore(p)} className="btn btn-ghost btn-sm">
                        More
                      </button>
                    </div>
                  </td>
                </tr>
                {expandedUuid === p.uuid && (
                  <tr className="bg-panel-2">
                    <td colSpan={5} className="!py-4">
                      <PlayerPreview uuid={p.uuid} username={p.username} online live={p} />
                    </td>
                  </tr>
                )}
              </Fragment>
            ))}
          </tbody>
        </Board>
        {players.length === 0 && (
          <EmptyState className="pt-4" code="NOTHING ON THIS FREQUENCY">
            Nobody's online right now.
          </EmptyState>
        )}
      </Panel>

      {/* Recently-active offline players: shown by default, no lookup needed for the common case */}
      <Panel className="mt-12" title="Recently offline" meta={`${offlinePlayers.length} ON FILE`} bodyClassName="">
        {offlinePlayers.length === 0 ? (
          <EmptyState className="pt-4" code="NO CONTACTS ON FILE">
            No recently-active offline players on file.
          </EmptyState>
        ) : (
          <Rows>
            {offlinePlayers.map((p) => (
              <Fragment key={p.uuid}>
                <Row
                  status="offline"
                  columns="auto minmax(0,1fr) auto"
                  aria-expanded={expandedUuid === p.uuid}
                  onClick={() => setExpandedUuid((cur) => (cur === p.uuid ? null : p.uuid))}
                  className="cursor-pointer items-center hover:bg-panel-2"
                >
                  <PlayerHead uuid={p.uuid} name={p.username} size={20} className="grayscale" />
                  <span className="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-1">
                    <span className="callsign">{p.username}</span>
                    <Presence online={false} compact />
                  </span>
                  <span className="readout text-ink-2">Last seen {p.lastSeen}</span>
                </Row>
                {expandedUuid === p.uuid && (
                  <li className="border-b border-rule bg-panel-2 px-4 py-4">
                    <PlayerPreview uuid={p.uuid} username={p.username} online={false} lastSeen={p.lastSeen} />
                  </li>
                )}
              </Fragment>
            ))}
          </Rows>
        )}
      </Panel>

      {/* Lookup: for servers with more players than the offline roster's cap above */}
      <Instrument className="mt-12" label="PLAYER LOOKUP">
        <h2 className="section-title mb-3">Look up a player</h2>
        <form onSubmit={runLookup} className="flex flex-wrap gap-2">
          <label htmlFor="player-lookup" className="sr-only">
            Username
          </label>
          <input
            id="player-lookup"
            value={lookupInput}
            onChange={(e) => setLookupInput(e.target.value)}
            placeholder="Username (online, offline, or never joined)"
            className="field mono min-w-0 flex-1"
          />
          <button type="submit" className="btn btn-primary">
            Look up
          </button>
        </form>
        {lookupQuery && (
          <div className="mt-4 border-t border-rule pt-4">
            {!lookupResult?.success ? (
              <Notice tone="err" code="ERR · 404">
                {lookupResult?.message ?? `Could not find a player named '${lookupQuery}'.`}
              </Notice>
            ) : (
              <PlayerPreview
                uuid={lookupResult.uuid!}
                username={lookupResult.username!}
                online={!!lookupResult.online}
                lastSeen={lookupResult.lastSeen}
                live={players.find((p) => p.uuid === lookupResult.uuid)}
              />
            )}
          </div>
        )}
      </Instrument>

      {/* Action menu: pick which action to take on this player */}
      {selected && (
        <div className="scrim z-10 flex items-center justify-center p-4" onClick={() => setSelected(null)}>
          <div className="dialog w-80 max-w-full" onClick={(e) => e.stopPropagation()}>
            <div className="dialog-head items-center">
              <div className="flex min-w-0 items-center gap-2.5">
                <PlayerHead uuid={selected.uuid} name={selected.username} size={28} />
                <h2 className="section-title truncate">{selected.username}</h2>
              </div>
              <Uuid value={selected.uuid} className="text-[12px]" />
            </div>
            <div className="dialog-body flex flex-col gap-2">
              <button
                type="button"
                onClick={() => { heal(selected.uuid); setSelected(null); }}
                className="btn btn-secondary btn-block !justify-start"
              >
                Heal and feed
              </button>
              <button type="button" onClick={() => viewHomes(selected)} className="btn btn-secondary btn-block !justify-start">
                View homes
              </button>
              <button
                type="button"
                onClick={() => openConfirm('mute', selected)}
                className="btn btn-secondary btn-block !justify-start"
              >
                Mute
              </button>

              <div className="mt-1 border-t border-rule pt-3">
                <FieldHead label="Game mode" fieldId="GAMEMODE" />
                <div className="grid grid-cols-2 gap-1.5">
                  {(['survival', 'creative', 'adventure', 'spectator'] as Gamemode[]).map((gm) => (
                    <button
                      key={gm}
                      type="button"
                      disabled={gamemodeSaving}
                      onClick={() => changeGamemode(selected, gm)}
                      className="btn btn-secondary btn-sm !justify-start"
                    >
                      <span className="code-micro text-ink-2" aria-hidden="true">{gamemodeCode(gm)}</span>
                      {gamemodeLabel(gm)}
                    </button>
                  ))}
                </div>
              </div>

              <div className="mt-1 border-t border-rule pt-3">
                <FieldHead htmlFor="player-group" label="Permission group" fieldId="GROUP" />
                <Select
                  id="player-group"
                  compact
                  value={currentGroup ?? ''}
                  disabled={groupSaving || groups.length === 0}
                  onChange={(e) => changeGroup(selected, e.target.value)}
                  className="w-full"
                >
                  <option value="" disabled>
                    {groups.length === 0 ? 'Loading groups…' : currentGroup === null ? 'Unknown' : 'Select group'}
                  </option>
                  {groups.map((g) => (
                    <option key={g.name} value={g.name}>{g.name}</option>
                  ))}
                </Select>
              </div>

              <div className="mt-1 flex flex-col gap-2 border-t border-rule pt-3">
                <button
                  type="button"
                  onClick={() => openConfirm('kick', selected)}
                  className="btn btn-secondary btn-block !justify-start"
                >
                  Kick
                </button>
                <button
                  type="button"
                  onClick={() => openConfirm('ban', selected)}
                  className="btn btn-danger btn-block !justify-start"
                >
                  Ban
                </button>
                <Link href={route('lookup', { player: selected.username })} className="btn btn-primary btn-block mt-1">
                  Full profile <span className="btn-glyph" aria-hidden="true">→</span>
                </Link>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Confirm dialog: collects reason/duration, then submits the action */}
      {pending && (
        <div className="scrim z-20 flex items-center justify-center p-4" onClick={closeConfirm}>
          <div className="dialog w-96 max-w-full" onClick={(e) => e.stopPropagation()}>
            <div className="dialog-head">
              <h2 className="section-title">
                {ACTION_LABEL[pending.type]} {pending.player.username}?
              </h2>
              <span className="code-micro text-ink-2">
                {pending.type === 'ban' ? 'BAN' : pending.type === 'kick' ? 'KCK' : 'MUT'}
              </span>
            </div>
            <div className="dialog-body">
              <p className="mb-4 text-[14px] text-ink-2">
                {pending.type === 'ban'
                  ? 'This immediately removes the player and prevents them from rejoining.'
                  : pending.type === 'kick'
                  ? 'This disconnects the player; they can rejoin immediately.'
                  : 'This prevents the player from sending chat messages.'}
              </p>

              {(pending.type === 'kick' || pending.type === 'ban') && (
                <div className="mb-4">
                  <FieldHead htmlFor="action-reason" label="Reason" fieldId="REASON" required />
                  <input
                    id="action-reason"
                    type="text"
                    autoFocus
                    value={reason}
                    onChange={(e) => setReason(e.target.value)}
                    maxLength={255}
                    className="field"
                    placeholder="e.g. Griefing spawn area"
                  />
                </div>
              )}

              {(pending.type === 'ban' || pending.type === 'mute') && (
                <div>
                  <FieldHead htmlFor="action-duration" label="Duration (optional)" fieldId="DURATION" />
                  <input
                    id="action-duration"
                    type="text"
                    value={duration}
                    onChange={(e) => setDuration(e.target.value)}
                    className="field mono"
                    placeholder="e.g. 1d, 7d, 30m"
                    aria-describedby="action-duration-help"
                  />
                  <FieldHelp id="action-duration-help">
                    Leave blank for {pending.type === 'ban' ? 'permanent' : 'indefinite'}.
                  </FieldHelp>
                </div>
              )}
            </div>

            <div className="dialog-foot">
              <button type="button" onClick={closeConfirm} disabled={submitting} className="btn btn-ghost">
                Cancel
              </button>
              <button
                type="button"
                onClick={submitConfirm}
                disabled={submitting || ((pending.type === 'kick' || pending.type === 'ban') && !reason.trim())}
                aria-busy={submitting}
                className="btn btn-danger"
              >
                {submitting ? <PendingLabel>Working</PendingLabel> : `Confirm ${ACTION_LABEL[pending.type]}`}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Homes viewer: read-only, the mod has no create/delete route to manage these */}
      {homesFor && (
        <div className="scrim z-20 flex items-center justify-center p-4" onClick={() => setHomesFor(null)}>
          <div className="dialog flex max-h-[70vh] w-96 max-w-full flex-col" onClick={(e) => e.stopPropagation()}>
            <div className="dialog-head">
              <h2 className="section-title">{homesFor.username}'s homes</h2>
              {homes && <span className="readout text-ink-2">{homes.length} SET</span>}
            </div>
            <div className="dialog-body overflow-y-auto">
              {homesError && <Notice tone="err">{homesError}</Notice>}
              {!homesError && homes === null && <Acquiring lines={1} />}
              {homes !== null && homes.length === 0 && (
                <EmptyState code="NO HOMES SET">No homes set.</EmptyState>
              )}
              {homes && homes.length > 0 && (
                <Rows className="border-t border-rule">
                  {homes.map((h) => (
                    <Row key={h.name} columns="minmax(0,1fr)">
                      <span className="callsign">{h.name}</span>
                      <Coords
                        x={Math.round(h.x)}
                        y={Math.round(h.y)}
                        z={Math.round(h.z)}
                        world={h.dimension.replace('minecraft:', '')}
                        className="text-[12px] text-ink-2"
                      />
                    </Row>
                  ))}
                </Rows>
              )}
            </div>
            <div className="dialog-foot">
              <button type="button" onClick={() => setHomesFor(null)} className="btn btn-secondary btn-block">
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </DashboardLayout>
  );
}
