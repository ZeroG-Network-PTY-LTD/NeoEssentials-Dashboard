import { Head, router } from '@inertiajs/react';
import DashboardLayout from '@/Layouts/DashboardLayout';
import PageHeading from '@/Components/Dashboard/PageHeading';
import { Panel, Rows, Row, RowAside, Phase, Callsign, EmptyState, Switchbank, REPORT_STATUS } from '@/Components/Station';
import type { ReportEntry, ReportStatus } from '@/types/minecraft';

interface Props {
  reports: ReportEntry[];
  showingAll: boolean;
}

export default function Reports({ reports, showingAll }: Props) {
  const review = (id: string, status: ReportStatus) => {
    router.post(route('dashboard.reports.review', id), { status });
  };

  const pendingCount = reports.filter((r) => r.status === 'PENDING').length;

  return (
    <DashboardLayout>
      <Head title="Reports" />
      <PageHeading
        title="Reports"
        kicker={`MODERATION · ${pendingCount} PENDING`}
        count={reports.length}
        subtitle="Player-filed reports from the in-game /report command."
        action={
          <Switchbank
            label="Show reports"
            size="sm"
            value={showingAll ? 'all' : 'pending'}
            onChange={(v) => router.get(route('dashboard.reports.index'), { all: v === 'all' })}
            options={[
              { value: 'pending', label: `Pending${pendingCount > 0 ? ` (${pendingCount})` : ''}` },
              { value: 'all', label: 'All' },
            ]}
          />
        }
      />

      <Panel title="Report queue" meta={`${reports.length} REPORT${reports.length === 1 ? '' : 'S'}`} bodyClassName="">
        {reports.length === 0 ? (
          <EmptyState code={showingAll ? 'NO REPORTS FILED' : 'NO PENDING REPORTS'} className="pt-4">
            {showingAll ? 'No reports on file.' : 'No pending reports.'}
          </EmptyState>
        ) : (
          <Rows>
            {reports.map((r) => (
              <Row
                key={r.id}
                status={REPORT_STATUS[r.status]}
                columns="auto minmax(0,1fr) auto"
                className="items-start"
              >
                <Phase compact status={REPORT_STATUS[r.status]} />
                <div className="min-w-0">
                  <p>
                    <Callsign>{r.reporterName}</Callsign>
                    <span className="text-ink-2"> reported </span>
                    <Callsign>{r.targetName}</Callsign>
                  </p>
                  <p className="mt-0.5 break-words text-sm text-ink-2">{r.reason}</p>
                  <p className="readout mt-1 text-ink-2">
                    {new Date(r.timestamp).toLocaleString()}
                    {r.status !== 'PENDING' && r.reviewedBy && (
                      <>
                        {' '}
                        · {r.status === 'DISMISSED' ? 'Dismissed' : 'Reviewed'} by {r.reviewedBy} · {new Date(r.reviewedAt).toLocaleString()}
                      </>
                    )}
                  </p>
                </div>
                {r.status === 'PENDING' ? (
                  <RowAside>
                    <button onClick={() => review(r.id, 'REVIEWED')} className="btn btn-ok btn-sm">
                      Reviewed
                    </button>
                    <button onClick={() => review(r.id, 'DISMISSED')} className="btn btn-secondary btn-sm">
                      Dismiss
                    </button>
                  </RowAside>
                ) : (
                  <span />
                )}
              </Row>
            ))}
          </Rows>
        )}
      </Panel>
    </DashboardLayout>
  );
}
