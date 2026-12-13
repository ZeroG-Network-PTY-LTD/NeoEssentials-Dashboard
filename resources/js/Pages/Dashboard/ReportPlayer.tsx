import { Head, useForm } from '@inertiajs/react';
import DashboardLayout from '@/Layouts/DashboardLayout';
import { ChartBand, Instrument, FieldHead, TextArea, SubmitButton } from '@/Components/Station';

export default function ReportPlayer() {
  const { data, setData, post, processing, errors, reset } = useForm({
    targetName: '',
    reason: '',
  });

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    post(route('dashboard.reports.store'), { onSuccess: () => reset() });
  };

  return (
    <DashboardLayout>
      <Head title="Report a player" />
      <ChartBand
        title="Report a player"
        kicker="REPORTS · NEW"
        subtitle="Let staff know about rule-breaking or bad behavior. Same as using /report in-game."
      />

      <div className="max-w-[440px]">
        <Instrument label="FILE REPORT">
          <form onSubmit={submit} className="flex flex-col gap-4">
            <h2 className="section-title">File a report</h2>
            <div>
              <FieldHead htmlFor="report-target" label="Player" fieldId="targetName" required />
              <input
                id="report-target"
                value={data.targetName}
                onChange={(e) => setData('targetName', e.target.value)}
                placeholder="Username"
                aria-invalid={!!errors.targetName}
                className="field mono"
              />
              {errors.targetName && <p className="field-error">{errors.targetName}</p>}
            </div>

            <div>
              <FieldHead htmlFor="report-reason" label="Reason" fieldId="reason" required />
              <TextArea
                id="report-reason"
                value={data.reason}
                onChange={(e) => setData('reason', e.target.value)}
                rows={4}
                placeholder="What happened?"
                aria-invalid={!!errors.reason}
                className="resize-none"
              />
              {errors.reason && <p className="field-error">{errors.reason}</p>}
            </div>

            <SubmitButton pending={processing} pendingLabel="Sending" className="btn btn-primary btn-block">
              File report <span className="btn-glyph" aria-hidden="true">→</span>
            </SubmitButton>
          </form>
        </Instrument>
      </div>
    </DashboardLayout>
  );
}
