import { Head, router, useForm } from '@inertiajs/react';
import DashboardLayout from '@/Layouts/DashboardLayout';
import {
  ChartBand,
  Panel,
  Instrument,
  Rows,
  Row,
  RowAside,
  Phase,
  Callsign,
  EmptyState,
  FieldHead,
  TextArea,
  SubmitButton,
  Switchbank,
} from '@/Components/Station';
import type { IPBanEntry, MuteEntry } from '@/types/minecraft';

interface Props {
  bans: IPBanEntry[];
  showingAll: boolean;
  mutes: MuteEntry[];
}

function formatDate(ms: number) {
  return ms ? new Date(ms).toLocaleString() : '---';
}

export default function IpBans({ bans, showingAll, mutes }: Props) {
  const unban = (ip: string) => {
    router.delete(route('dashboard.ip-bans.unban', ip));
  };

  const unmute = (ip: string) => {
    router.delete(route('dashboard.ip-mutes.unmute', ip));
  };

  const banForm = useForm({ ip: '', reason: '', duration: '' });
  const submitBan = (e: React.FormEvent) => {
    e.preventDefault();
    banForm.post(route('dashboard.ip-bans.ban'), { onSuccess: () => banForm.reset() });
  };

  const muteForm = useForm({ ip: '', reason: '', duration: '' });
  const submitMute = (e: React.FormEvent) => {
    e.preventDefault();
    muteForm.post(route('dashboard.ip-mutes.mute'), { onSuccess: () => muteForm.reset() });
  };

  return (
    <DashboardLayout>
      <Head title="IP Bans" />
      <ChartBand
        title="IP bans"
        kicker={`MODERATION · ${bans.length} BAN${bans.length === 1 ? '' : 'S'} · ${mutes.length} MUTE${mutes.length === 1 ? '' : 'S'}`}
        subtitle="Bans and mutes applied at the IP-address level, separate from per-player punishments."
        aside={
          <Switchbank
            label="Show IP bans"
            size="sm"
            value={showingAll ? 'all' : 'active'}
            onChange={(v) => router.get(route('dashboard.ip-bans.index'), { all: v === 'all' })}
            options={[
              { value: 'active', label: 'Active' },
              { value: 'all', label: 'All' },
            ]}
          />
        }
      />

      <div className="section grid gap-8 lg:grid-cols-[minmax(0,1fr)_320px]">
        <Panel title="IP bans" meta={`${bans.length} IP BAN${bans.length === 1 ? '' : 'S'}`} bodyClassName="">
          {bans.length === 0 ? (
            <EmptyState className="pt-4">{showingAll ? 'No IP bans on file.' : 'No active IP bans.'}</EmptyState>
          ) : (
            <Rows>
              {bans.map((b) => (
                <Row key={b.id} status={b.active ? 'banned' : 'lifted'} columns="auto minmax(0,1fr) auto" className="items-start">
                  <Phase compact status={b.active ? 'banned' : 'lifted'} label={b.active ? 'Active' : 'Lifted'} />
                  <div className="min-w-0">
                    <Callsign className="mono">{b.ipAddress}</Callsign>
                    <p className="mt-0.5 break-words text-sm text-ink-2">{b.reason}</p>
                    <p className="readout mt-1 text-ink-2">
                      Banned by {b.bannedBy} · {formatDate(b.banTime)}
                      {b.permanent ? ' · Permanent' : ` · Until ${formatDate(b.expireTime)}`}
                      {!b.active && b.unbannedBy && (
                        <>
                          {' '}
                          · Unbanned by {b.unbannedBy} · {formatDate(b.unbannedAt ?? 0)}
                        </>
                      )}
                    </p>
                  </div>
                  {b.active ? (
                    <RowAside>
                      <button onClick={() => unban(b.ipAddress)} className="btn btn-secondary btn-sm">
                        Unban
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

        <Instrument label="BAN IP" className="h-fit">
          <form onSubmit={submitBan} className="flex flex-col gap-4">
            <h2 className="section-title">Ban an IP</h2>
            <div>
              <FieldHead htmlFor="ban-ip" label="IP address" fieldId="ip" />
              <input
                id="ban-ip"
                value={banForm.data.ip}
                onChange={(e) => banForm.setData('ip', e.target.value)}
                placeholder="203.0.113.42"
                aria-invalid={!!banForm.errors.ip}
                className="field field--sm mono"
              />
              {banForm.errors.ip && <p className="field-error">{banForm.errors.ip}</p>}
            </div>
            <div>
              <FieldHead htmlFor="ban-reason" label="Reason" fieldId="reason" />
              <TextArea
                id="ban-reason"
                value={banForm.data.reason}
                onChange={(e) => banForm.setData('reason', e.target.value)}
                rows={2}
                placeholder="Why is this IP being banned?"
                aria-invalid={!!banForm.errors.reason}
                className="resize-none"
              />
              {banForm.errors.reason && <p className="field-error">{banForm.errors.reason}</p>}
            </div>
            <div>
              <FieldHead htmlFor="ban-duration" label="Duration (seconds, blank = permanent)" fieldId="duration" />
              <input
                id="ban-duration"
                value={banForm.data.duration}
                onChange={(e) => banForm.setData('duration', e.target.value)}
                placeholder="e.g. 86400 for 1 day"
                className="field field--sm mono"
              />
            </div>
            <SubmitButton pending={banForm.processing} pendingLabel="Banning" className="btn btn-danger btn-block">
              Ban IP
            </SubmitButton>
          </form>
        </Instrument>
      </div>

      <div className="section grid gap-8 lg:grid-cols-[minmax(0,1fr)_320px]">
        <Panel title="IP mutes" meta={`${mutes.length} IP MUTE${mutes.length === 1 ? '' : 'S'}`} bodyClassName="">
          {mutes.length === 0 ? (
            <EmptyState className="pt-4">No active IP mutes.</EmptyState>
          ) : (
            <Rows>
              {mutes.map((m) => (
                <Row key={m.id} status={m.active ? 'muted' : 'lifted'} columns="auto minmax(0,1fr) auto" className="items-start">
                  <Phase compact status={m.active ? 'muted' : 'lifted'} label={m.active ? 'Active' : 'Lifted'} />
                  <div className="min-w-0">
                    <Callsign className="mono">{m.target}</Callsign>
                    <p className="mt-0.5 break-words text-sm text-ink-2">{m.reason ?? 'No reason given'}</p>
                    <p className="readout mt-1 text-ink-2">
                      Muted by {m.mutedBy} · {formatDate(m.muteTime)}
                      {m.permanent ? ' · Permanent' : ` · Until ${formatDate(m.expireTime)}`}
                    </p>
                  </div>
                  {m.active ? (
                    <RowAside>
                      <button onClick={() => unmute(m.target)} className="btn btn-secondary btn-sm">
                        Unmute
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

        <Instrument label="MUTE IP" className="h-fit">
          <form onSubmit={submitMute} className="flex flex-col gap-4">
            <h2 className="section-title">Mute an IP</h2>
            <div>
              <FieldHead htmlFor="mute-ip" label="IP address" fieldId="ip" />
              <input
                id="mute-ip"
                value={muteForm.data.ip}
                onChange={(e) => muteForm.setData('ip', e.target.value)}
                placeholder="203.0.113.42"
                aria-invalid={!!muteForm.errors.ip}
                className="field field--sm mono"
              />
              {muteForm.errors.ip && <p className="field-error">{muteForm.errors.ip}</p>}
            </div>
            <div>
              <FieldHead htmlFor="mute-reason" label="Reason" fieldId="reason" />
              <TextArea
                id="mute-reason"
                value={muteForm.data.reason}
                onChange={(e) => muteForm.setData('reason', e.target.value)}
                rows={2}
                placeholder="Why is this IP being muted?"
                aria-invalid={!!muteForm.errors.reason}
                className="resize-none"
              />
              {muteForm.errors.reason && <p className="field-error">{muteForm.errors.reason}</p>}
            </div>
            <div>
              <FieldHead htmlFor="mute-duration" label="Duration (seconds, blank = permanent)" fieldId="duration" />
              <input
                id="mute-duration"
                value={muteForm.data.duration}
                onChange={(e) => muteForm.setData('duration', e.target.value)}
                placeholder="e.g. 3600 for 1 hour"
                className="field field--sm mono"
              />
            </div>
            <SubmitButton pending={muteForm.processing} pendingLabel="Muting" className="btn btn-primary btn-block">
              Mute IP
            </SubmitButton>
          </form>
        </Instrument>
      </div>
    </DashboardLayout>
  );
}
