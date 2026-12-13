import { Head } from '@inertiajs/react';
import DashboardLayout from '@/Layouts/DashboardLayout';
import PageHeading from '@/Components/Dashboard/PageHeading';
import type { LogEntry } from '@/types/minecraft';
import { Board, EmptyState, LOG_STATUS, Panel, Phase } from '@/Components/Station';

interface Props {
  entries: LogEntry[];
}

function formatTime(ts: number): string {
  return new Date(ts * 1000).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
}

export default function Logs({ entries }: Props) {
  return (
    <DashboardLayout>
      <Head title="Logs" />
      <PageHeading
        title="Activity log"
        kicker="LOG · JON LVE CMD CHT"
        count={entries.length}
        countLabel="ENTRIES"
        subtitle="Recent joins, leaves, commands, and chat."
      />

      <Panel title="Recent activity" meta={`${entries.length} ENTRIES`} bodyClassName="">
        {entries.length === 0 ? (
          <EmptyState className="pt-4" code="NO TRANSMISSIONS YET">
            No activity yet.
          </EmptyState>
        ) : (
          <Board density="compact" dense>
            <thead>
              <tr>
                <th className="w-20">Time</th>
                <th className="w-20">Type</th>
                <th>Entry</th>
              </tr>
            </thead>
            <tbody>
              {entries.map((entry, i) => (
                <tr key={i} data-status={LOG_STATUS[entry.type]}>
                  <td className="mono text-ink-2">{formatTime(entry.timestamp)}</td>
                  <td>
                    <Phase compact status={LOG_STATUS[entry.type]} />
                  </td>
                  <td className="mono text-[13px]">
                    <span className="callsign">{entry.username}</span>
                    <span className="text-ink-2">: {entry.message}</span>
                  </td>
                </tr>
              ))}
            </tbody>
          </Board>
        )}
      </Panel>
    </DashboardLayout>
  );
}
