import { Head, useForm, router, usePage } from '@inertiajs/react';
import DashboardLayout from '@/Layouts/DashboardLayout';
import Checkbox from '@/Components/Checkbox';
import type { DiscordAuthConfig, DiscordEvent, DiscordStatus } from '@/types/minecraft';
import type { PageProps } from '@/types';
import {
  Board,
  ChartBand,
  EmptyState,
  FieldHead,
  FieldHelp,
  Instrument,
  Lamp,
  Notice,
  Panel,
  Row,
  Rows,
  Select,
  StateWord,
  SubmitButton,
} from '@/Components/Station';

interface Props {
  status: DiscordStatus;
  events: DiscordEvent[];
  authConfig: DiscordAuthConfig | null;
}

export default function Discord({ status, events, authConfig }: Props) {
  const { props } = usePage<PageProps>();
  const isAdmin = props.auth.user.role === 'admin';

  const testForm = useForm({ channel: '', message: '' });
  const configForm = useForm({
    enabled: authConfig?.enabled ?? false,
    requireLinkedAccount: authConfig?.requireLinkedAccount ?? false,
    allowAutoRegistration: authConfig?.allowAutoRegistration ?? false,
    defaultRole: authConfig?.defaultRole ?? 'VIEWER',
  });

  const sendTest = (e: React.FormEvent) => {
    e.preventDefault();
    testForm.post(route('dashboard.discord.test'), { preserveScroll: true });
  };

  const saveConfig = (e: React.FormEvent) => {
    e.preventDefault();
    configForm.post(route('dashboard.discord.auth-config.update'), { preserveScroll: true });
  };

  const clearEvents = () => {
    if (!confirm('Clear the Discord event log?')) return;
    router.delete(route('dashboard.discord.events.clear'));
  };

  return (
    <DashboardLayout>
      <Head title="Discord" />

      <ChartBand
        title="Discord"
        kicker={`DSC · BRIDGE · ${status.adapterCount} ADAPTERS`}
        subtitle="Bridge status, account-linking config, and recent bridge activity."
        aside={
          <StateWord
            tone={status.anyActive ? 'ok' : 'down'}
            code={status.anyActive ? 'ACTIVE' : 'INACTIVE'}
            srLabel={status.anyActive ? 'Bridge active' : 'Bridge inactive'}
          />
        }
      />

      <div className="grid gap-12 lg:grid-cols-[minmax(0,1fr)_340px] lg:gap-8">
        <div className="flex min-w-0 flex-col gap-12">
          <Panel
            title="Bridge status"
            meta={
              <>
                <span className="text-ink">{status.adapterCount}</span> ADAPTER(S) · <span className="text-ink">{status.eventCount}</span> EVENTS LOGGED
              </>
            }
            bodyClassName=""
          >
            {(status.adapters ?? []).length === 0 ? (
              <EmptyState className="pt-4" code="NO ADAPTERS DETECTED">
                No Discord companion mod adapters detected.
              </EmptyState>
            ) : (
              <Rows>
                {(status.adapters ?? []).map((a) => (
                  <Row
                    key={a.name}
                    columns="minmax(0,1fr) auto"
                    className="items-center"
                    style={{ boxShadow: `inset 3px 0 0 ${a.ready ? 'var(--ok)' : a.enabled ? 'var(--warning)' : 'var(--rule-strong)'}` }}
                  >
                    <span className="callsign">{a.name}</span>
                    <span className="flex items-center gap-2 text-[13px] text-ink-2">
                      <Lamp tone={a.ready ? 'ok' : a.enabled ? 'warn' : 'off'} />
                      {a.ready ? 'connected' : a.enabled ? 'installed, not connected' : 'not installed'}
                    </span>
                  </Row>
                ))}
              </Rows>
            )}
          </Panel>

          <Panel
            title="Recent events"
            meta={`${events.length} SHOWN`}
            bodyClassName=""
            action={
              isAdmin && (
                <button type="button" onClick={clearEvents} className="btn btn-danger btn-sm">
                  Clear
                </button>
              )
            }
          >
            {events.length === 0 ? (
              <EmptyState className="pt-4" code="NO TRANSMISSIONS YET">
                No events yet.
              </EmptyState>
            ) : (
              <Board density="compact" dense>
                <thead>
                  <tr>
                    <th className="w-44">Time</th>
                    <th>Type</th>
                    <th>Detail</th>
                  </tr>
                </thead>
                <tbody>
                  {events.map((e, i) => (
                    <tr key={i}>
                      <td className="mono whitespace-nowrap text-[12px] text-ink-2">{new Date(e.timestamp).toLocaleString()}</td>
                      <td>
                        <span className="slug">{e.type}</span>
                      </td>
                      <td className="cell-ellipsis max-w-0 text-ink-2">
                        {e.actor && <span>by <span className="callsign text-ink">{e.actor}</span></span>}
                        {e.actor && e.message && ' · '}
                        {e.message && <span title={e.message}>{e.message}</span>}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </Board>
            )}
          </Panel>
        </div>

        <div className="flex flex-col gap-12">
          {isAdmin && (
            <Instrument label="TEST MESSAGE" className="h-fit">
              <h2 className="section-title mb-4">Send test message</h2>
              <form onSubmit={sendTest} className="flex flex-col gap-4">
                <div>
                  <FieldHead htmlFor="dsc-channel" label="Channel ID" fieldId="channel" required />
                  <input
                    id="dsc-channel"
                    value={testForm.data.channel}
                    onChange={(e) => testForm.setData('channel', e.target.value)}
                    placeholder="e.g. 123456789012345678"
                    pattern="\d{15,25}"
                    title="The channel's numeric Discord ID, not its name"
                    required
                    aria-invalid={!!testForm.errors.channel}
                    aria-describedby="dsc-channel-help"
                    className="field mono"
                  />
                  {testForm.errors.channel && <p className="field-error">{testForm.errors.channel}</p>}
                  <FieldHelp id="dsc-channel-help">
                    Right-click the channel in Discord (Developer Mode on) → Copy Channel ID.
                  </FieldHelp>
                </div>
                <div>
                  <FieldHead htmlFor="dsc-message" label="Message" fieldId="message" />
                  <input
                    id="dsc-message"
                    value={testForm.data.message}
                    onChange={(e) => testForm.setData('message', e.target.value)}
                    className="field"
                  />
                </div>
                <SubmitButton pending={testForm.processing} pendingLabel="Sending" className="btn btn-primary btn-block">
                  Send <span className="btn-glyph" aria-hidden="true">→</span>
                </SubmitButton>
              </form>
            </Instrument>
          )}

          {isAdmin && authConfig && (
            <Instrument label="ACCOUNT LINKING" className="h-fit">
              <h2 className="section-title mb-2">Account-linking config</h2>
              <form onSubmit={saveConfig} className="flex flex-col gap-4">
                <p className="text-[14px] text-ink-2">
                  Players link their Discord account in-game via Simple Discord Link, Mc2Discord, or
                  DCIntegration's own commands. NeoEssentials never contacts Discord directly: it only
                  reads the link once one of those mods reports it.
                </p>
                {!authConfig?.linkAdapterAvailable && (
                  <Notice tone="hold" code="HOLD · NO ADAPTER">
                    No Discord companion mod is currently installed/connected.
                  </Notice>
                )}

                <div className="option-well">
                  {(['enabled', 'requireLinkedAccount', 'allowAutoRegistration'] as const).map((field) => (
                    <label key={field} className="mono cursor-pointer text-[13px]">
                      <Checkbox
                        checked={configForm.data[field]}
                        onChange={(e) => configForm.setData(field, e.target.checked)}
                      />
                      {field}
                    </label>
                  ))}
                </div>

                <div>
                  <FieldHead htmlFor="dsc-default-role" label="Default role" fieldId="defaultRole" />
                  <Select
                    id="dsc-default-role"
                    value={configForm.data.defaultRole}
                    onChange={(e) => configForm.setData('defaultRole', e.target.value as never)}
                    className="mono"
                  >
                    <option value="VIEWER">VIEWER</option>
                    <option value="MODERATOR">MODERATOR</option>
                    <option value="OPERATOR">OPERATOR</option>
                    <option value="ADMIN">ADMIN</option>
                  </Select>
                </div>

                <SubmitButton pending={configForm.processing} pendingLabel="Saving" className="btn btn-primary btn-block">
                  Save
                </SubmitButton>
              </form>
            </Instrument>
          )}
        </div>
      </div>
    </DashboardLayout>
  );
}
