import { Head, useForm } from '@inertiajs/react';
import DashboardLayout from '@/Layouts/DashboardLayout';
import { ChartBand, Instrument, Notice, SubmitButton } from '@/Components/Station';

const QUICK_COMMANDS = [
  'time set day',
  'time set night',
  'weather clear',
  'weather rain',
];

export default function Commands() {
  const { data, setData, post, processing, recentlySuccessful } = useForm({ command: '' });

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    post(route('dashboard.commands.run'), { preserveScroll: true });
  };

  return (
    <DashboardLayout>
      <Head title="Commands" />
      <ChartBand title="Commands" kicker="CONSOLE · RCON" subtitle="Run a command directly on the server console." />

      <Instrument label="CONSOLE" chart>
        <h2 className="section-title mb-4">Console</h2>
        <form onSubmit={submit}>
          <label htmlFor="console-command" className="sr-only">
            Command
          </label>
          <div className="flex gap-2">
            <span className="mono flex min-h-[44px] items-center text-ink-2" aria-hidden="true">
              /
            </span>
            <input
              id="console-command"
              value={data.command}
              onChange={(e) => setData('command', e.target.value)}
              placeholder="broadcast Hello everyone!"
              className="field mono min-w-0 flex-1"
            />
            <SubmitButton pending={processing} pendingLabel="Running">
              Run <span className="btn-glyph" aria-hidden="true">→</span>
            </SubmitButton>
          </div>
          {recentlySuccessful && (
            <Notice tone="ok" code="OK · SENT" className="mt-3">
              Command sent.
            </Notice>
          )}
          <div className="mt-4">
            <p className="readout mb-2 text-ink-2">QUICK</p>
            <div className="flex flex-wrap gap-2">
              {QUICK_COMMANDS.map((cmd) => (
                <button
                  key={cmd}
                  type="button"
                  onClick={() => setData('command', cmd)}
                  className="btn btn-secondary btn-sm mono"
                >
                  /{cmd}
                </button>
              ))}
            </div>
          </div>
        </form>
      </Instrument>
    </DashboardLayout>
  );
}
