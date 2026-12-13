import { Head, Link, router } from '@inertiajs/react';
import { useState } from 'react';
import DashboardLayout from '@/Layouts/DashboardLayout';
import type { McPlayer, ServerStatus } from '@/types/minecraft';
import { useMcStats, useMcEvents } from '@/lib/useMcLive';
import {
  ChartBand,
  Coords,
  EmptyState,
  Lamp,
  Meter,
  Notice,
  Panel,
  PlayerHead,
  Presence,
  ReadoutStrip,
  Row,
  Rows,
  Stat,
  StateWord,
  formatT,
  loadTone,
  tpsTone,
} from '@/Components/Station';

interface Props {
  status: Partial<ServerStatus>;
  players: McPlayer[];
  apiReachable: boolean;
}

export default function Overview({ status: initialStatus, players, apiReachable }: Props) {
  // Seeded from the Inertia prop, then overlaid live by the mod's ~60s stats pulse (see
  // useMcLive.ts): no-ops on installs without Reverb, so this stays exactly the initial prop.
  const [status, setStatus] = useState(initialStatus);

  useMcStats((payload) => {
    setStatus((prev) => ({
      ...prev,
      tps: payload.tps,
      onlineCount: payload.players,
      maxPlayers: payload.playersMax,
      memoryUsedMb: payload.memUsedMb,
      memoryMaxMb: payload.memMaxMb,
      uptimeSeconds: Math.round(payload.uptimeMs / 1000),
    }));
  });

  // The mod only tells us *that* someone joined/left, not their full player record (position,
  // uuid, etc.): cheapest correct way to reflect it here is a partial Inertia reload of just
  // the players prop, not trying to synthesize a partial McPlayer from the event payload.
  useMcEvents((payload) => {
    if (payload.event === 'player_join' || payload.event === 'player_leave') {
      router.reload({ only: ['players'] });
    }
  });

  if (!apiReachable) {
    return (
      <DashboardLayout>
        <Head title="Overview" />
        <ChartBand
          title="Server overview"
          kicker="SERVER · SIGNAL LOST"
          aside={<StateWord tone="down" code="API DOWN" srLabel="Mod API unreachable" />}
        />
        <Notice tone="err" code="ERR · API">
          <span>
            <strong className="font-semibold">Can't reach the game server.</strong> The dashboard couldn't
            connect to the mod's API. Check that the Minecraft server is running, that{' '}
            <span className="mono">MC_API_URL</span> in your .env is reachable, and that this dashboard is
            still paired (Configuration → Minecraft server connection): the mod may have revoked the
            paired API key.
          </span>
        </Notice>
      </DashboardLayout>
    );
  }

  const uptime = status.uptimeSeconds ? formatT(status.uptimeSeconds * 1000) : '---';
  const tone = tpsTone(status.tps);
  const memUsed = status.memoryUsedMb ?? 0;
  const memMax = status.memoryMaxMb ?? 0;
  const memFraction = memMax > 0 ? memUsed / memMax : null;

  return (
    <DashboardLayout>
      <Head title="Overview" />

      <ChartBand
        title="Server overview"
        kicker={`SERVER · ${status.onlineCount ?? 0} ONLINE`}
        subtitle="Live status pulled straight from the mod's API."
        aside={<StateWord tone="ok" code="API OK" srLabel="Mod API reachable" />}
      />

      <ReadoutStrip className="mb-12">
        <Stat
          label="Players online"
          value={`${status.onlineCount ?? 0}/${status.maxPlayers ?? '--'}`}
        />
        <div>
          <Stat
            label={
              <span className="inline-flex items-center gap-2">
                <Lamp tone={tone} />
                Ticks per second
              </span>
            }
            value={status.tps != null ? `${status.tps.toFixed(1)} tps` : '---'}
          />
          {status.tps != null && <Meter className="mt-2 max-w-[160px]" value={status.tps / 20} tone={tone} />}
        </div>
        <Stat label="Uptime" value={uptime} />
        <div>
          <Stat label="Memory used" value={`${memUsed}/${memMax} MB`} />
          {memFraction != null && (
            <Meter className="mt-2 max-w-[160px]" value={memFraction} tone={loadTone(memFraction)} />
          )}
        </div>
      </ReadoutStrip>

      <Panel
        title="Online now"
        meta={`${players.length} TRACKED`}
        action={
          <Link href={route('dashboard.players.index')} className="link text-[13px]">
            View all →
          </Link>
        }
        bodyClassName=""
      >
        {players.length > 0 ? (
          <Rows>
            {players.slice(0, 6).map((p) => (
              <Row key={p.uuid} status="online" columns="auto minmax(0,1fr) auto" className="items-center">
                <PlayerHead uuid={p.uuid} name={p.username} size={20} />
                <span className="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-1">
                  <span className="callsign">{p.username}</span>
                  <Presence online compact />
                </span>
                <Coords
                  x={Math.round(p.x)}
                  y={Math.round(p.y)}
                  z={Math.round(p.z)}
                  world={p.dimension}
                  className="text-[12px] text-ink-2"
                />
              </Row>
            ))}
          </Rows>
        ) : (
          <EmptyState className="pt-4" code="NOTHING ON THIS FREQUENCY">
            Nobody's online right now.
          </EmptyState>
        )}
      </Panel>
    </DashboardLayout>
  );
}
