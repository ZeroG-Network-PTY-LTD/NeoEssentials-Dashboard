import { Head } from '@inertiajs/react';
import DashboardLayout from '@/Layouts/DashboardLayout';
import {
  ChartBand,
  Panel,
  Board,
  Stat,
  ReadoutStrip,
  StateWord,
  Callsign,
  EmptyState,
  Notice,
} from '@/Components/Station';
import type { Kit, KitStats } from '@/types/minecraft';

interface Props {
  kits: Kit[];
  stats: KitStats;
}

const KIT_STAT_LABELS = ['Total', 'Enabled', 'With permission', 'With cooldown', 'With use limit'];

export default function Kits({ kits, stats }: Props) {
  const values: Record<string, number> = {
    Total: stats.total,
    Enabled: stats.enabled,
    'With permission': stats.withPermission,
    'With cooldown': stats.withCooldown,
    'With use limit': stats.withUsageLimit,
  };

  return (
    <DashboardLayout>
      <Head title="Kits" />
      <ChartBand
        title="Kits"
        kicker={`KITS · ${stats.total} TOTAL · ${stats.enabled} ENABLED`}
        subtitle="Configure kits in-game or via kits.json."
      />

      <Notice tone="note" code="READ ONLY" className="mb-8">
        The mod doesn't expose a dashboard API to create or edit kits yet.
      </Notice>

      <ReadoutStrip className="mb-12">
        {KIT_STAT_LABELS.map((label) => (
          <Stat key={label} label={label} value={values[label]} />
        ))}
      </ReadoutStrip>

      <Panel title="Kits" meta={`${kits.length} KIT${kits.length === 1 ? '' : 'S'}`} bodyClassName="">
        {kits.length === 0 ? (
          <EmptyState code="NO KITS CONFIGURED" className="pt-4">No kits configured yet.</EmptyState>
        ) : (
          <Board density="compact" minWidth={640}>
            <thead>
              <tr>
                <th scope="col">State</th>
                <th scope="col">Kit</th>
                <th scope="col" className="num">Items</th>
                <th scope="col">Cooldown</th>
                <th scope="col">Permission</th>
              </tr>
            </thead>
            <tbody>
              {kits.map((kit) => (
                <tr key={kit.name}>
                  <td>
                    <StateWord tone={kit.enabled ? 'ok' : 'off'} code={kit.enabled ? 'ENABLED' : 'DISABLED'} />
                  </td>
                  <td>
                    <span className="font-semibold">{kit.displayName}</span>
                    {kit.displayName !== kit.name && <Callsign className="ml-2 text-[12px] text-ink-2">{kit.name}</Callsign>}
                  </td>
                  <td className="num">{kit.itemCount}</td>
                  <td className="mono text-[13px]">{kit.cooldownDisplay}</td>
                  <td>{kit.permission ? <span className="mono text-[13px]">{kit.permission}</span> : <span className="text-ink-2">None</span>}</td>
                </tr>
              ))}
            </tbody>
          </Board>
        )}
      </Panel>
    </DashboardLayout>
  );
}
