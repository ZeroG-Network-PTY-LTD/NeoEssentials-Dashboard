import { Head, useForm, router } from '@inertiajs/react';
import { useEffect, useRef, useState } from 'react';
import DashboardLayout from '@/Layouts/DashboardLayout';
import { copyToClipboard } from '@/lib/clipboard';
import {
  ChartBand,
  FieldHead,
  FieldHelp,
  Instrument,
  Panel,
  PendingLabel,
  StateWord,
  SubmitButton,
  Well,
} from '@/Components/Station';

interface Pairing {
  code: string;
  dashboardUrl: string;
  command: string;
  expiresInSeconds: number;
}

interface Props {
  discord: { clientId: string | null; clientSecretSet: boolean; clientSecretMasked: string | null; redirect: string | null };
  mcApi: { url: string | null; paired: boolean };
  pairing?: Pairing;
}

export default function Configuration({ discord, mcApi, pairing }: Props) {
  const [testingMc, setTestingMc] = useState(false);
  const [syncing, setSyncing] = useState(false);
  const [generating, setGenerating] = useState(false);
  const [copied, setCopied] = useState(false);
  const [waitingForPairing, setWaitingForPairing] = useState(!!pairing);
  const pollRef = useRef<ReturnType<typeof setInterval> | null>(null);

  const discordForm = useForm({
    clientId: discord.clientId ?? '',
    clientSecret: '',
    redirect: discord.redirect ?? '',
  });

  const urlForm = useForm({ url: mcApi.url ?? '' });

  const saveDiscord = (e: React.FormEvent) => {
    e.preventDefault();
    discordForm.post(route('dashboard.configuration.discord.update'), {
      preserveScroll: true,
      onSuccess: () => discordForm.setData('clientSecret', ''),
    });
  };

  const saveUrl = (e: React.FormEvent) => {
    e.preventDefault();
    urlForm.post(route('dashboard.configuration.mc-api.url'), { preserveScroll: true });
  };

  const testMcApi = () => {
    setTestingMc(true);
    router.post(route('dashboard.configuration.mc-api.test'), {}, {
      preserveScroll: true,
      preserveState: true,
      onFinish: () => setTestingMc(false),
    });
  };

  const generateCode = () => {
    setGenerating(true);
    router.post(route('dashboard.configuration.mc-api.pairing.start'), {}, {
      preserveScroll: true,
      onSuccess: () => setWaitingForPairing(true),
      onFinish: () => setGenerating(false),
    });
  };

  const unpair = () => {
    if (!confirm('Unpair from this Minecraft server? Also run /dashboard unpair on its console to revoke its API key.')) return;
    router.post(route('dashboard.configuration.mc-api.unpair'), {}, { preserveScroll: true });
  };

  const copyCommand = async () => {
    if (!pairing) return;
    if (await copyToClipboard(pairing.command)) {
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    }
  };

  const syncNow = () => {
    setSyncing(true);
    router.post(route('dashboard.configuration.sync-users'), {}, {
      preserveScroll: true,
      onFinish: () => setSyncing(false),
    });
  };

  // Poll pairing status while a code is showing and we haven't confirmed the mod side yet:
  // stops itself once mcApi.paired flips true (a fresh Inertia visit brings that prop in).
  useEffect(() => {
    if (!waitingForPairing || mcApi.paired) {
      if (pollRef.current) clearInterval(pollRef.current);
      return;
    }

    pollRef.current = setInterval(async () => {
      try {
        const res = await fetch(route('dashboard.configuration.mc-api.pairing.status'), {
          headers: { Accept: 'application/json' },
        });
        const data = await res.json();
        if (data.paired) {
          setWaitingForPairing(false);
          router.reload({ only: ['mcApi'] });
        }
      } catch {
        // transient, just try again on the next tick
      }
    }, 3000);

    return () => {
      if (pollRef.current) clearInterval(pollRef.current);
    };
  }, [waitingForPairing, mcApi.paired]);

  return (
    <DashboardLayout>
      <Head title="Configuration" />
      <ChartBand
        title="Configuration"
        kicker={`CONFIG · DSC · MC API ${mcApi.paired ? 'PAIRED' : 'UNPAIRED'}`}
        subtitle="Discord OAuth app, the paired Minecraft server connection, and keeping accounts in sync between the two."
      />

      <div className="mb-12 grid gap-12 lg:grid-cols-2 lg:gap-8">
        <Instrument label="DISCORD OAUTH" className="h-fit">
          <h2 className="section-title mb-1">Discord OAuth app</h2>
          <p className="mb-4 text-[14px] text-ink-2">
            This app's own Discord Developer Portal application, used for "Log in with Discord." Separate from the
            account-linking behavior (enabled / auto-registration / default role) configured on the{' '}
            <a href={route('dashboard.discord.index')} className="link">
              Discord page
            </a>
            .
          </p>
          <form onSubmit={saveDiscord} className="flex flex-col gap-4">
            <div>
              <FieldHead htmlFor="cfg-client-id" label="Client ID" fieldId="client_id" />
              <input
                id="cfg-client-id"
                value={discordForm.data.clientId}
                onChange={(e) => discordForm.setData('clientId', e.target.value)}
                aria-invalid={!!discordForm.errors.clientId}
                className="field mono"
              />
              {discordForm.errors.clientId && <p className="field-error">{discordForm.errors.clientId}</p>}
            </div>

            <div>
              <FieldHead htmlFor="cfg-client-secret" label="Client secret" fieldId="client_secret" />
              <input
                id="cfg-client-secret"
                type="password"
                value={discordForm.data.clientSecret}
                onChange={(e) => discordForm.setData('clientSecret', e.target.value)}
                placeholder={discord.clientSecretSet ? 'Leave blank to keep current secret' : ''}
                aria-describedby={discord.clientSecretSet ? 'cfg-client-secret-help' : undefined}
                className="field mono"
              />
              {discord.clientSecretSet && (
                <FieldHelp id="cfg-client-secret-help">
                  Set · <span className="mono">{discord.clientSecretMasked}</span>
                </FieldHelp>
              )}
            </div>

            <div>
              <FieldHead htmlFor="cfg-redirect" label="Redirect URI" fieldId="redirect" />
              <input
                id="cfg-redirect"
                value={discordForm.data.redirect}
                onChange={(e) => discordForm.setData('redirect', e.target.value)}
                placeholder="https://your-domain.com/auth/discord/callback"
                aria-invalid={!!discordForm.errors.redirect}
                className="field mono"
              />
              {discordForm.errors.redirect && <p className="field-error">{discordForm.errors.redirect}</p>}
            </div>

            <div>
              <SubmitButton pending={discordForm.processing} pendingLabel="Saving">
                Save
              </SubmitButton>
            </div>
          </form>
        </Instrument>

        <Instrument label="MC API" className="h-fit">
          <div className="mb-4 flex flex-wrap items-baseline justify-between gap-x-4 gap-y-2">
            <h2 className="section-title">Minecraft server connection</h2>
            <StateWord
              tone={mcApi.paired ? 'ok' : 'off'}
              code={mcApi.paired ? 'PAIRED' : 'NOT PAIRED'}
              srLabel={mcApi.paired ? 'Paired' : 'Not paired'}
            />
          </div>
          <form onSubmit={saveUrl} className="mb-5">
            <FieldHead htmlFor="cfg-mc-url" label="Mod API URL" fieldId="MC_API_URL" />
            <div className="flex gap-2">
              <input
                id="cfg-mc-url"
                value={urlForm.data.url}
                onChange={(e) => urlForm.setData('url', e.target.value)}
                aria-invalid={!!urlForm.errors.url}
                className="field mono min-w-0 flex-1"
              />
              <SubmitButton pending={urlForm.processing} pendingLabel="Saving" className="btn btn-secondary shrink-0">
                Save
              </SubmitButton>
            </div>
            {urlForm.errors.url && <p className="field-error">{urlForm.errors.url}</p>}
          </form>

          {mcApi.paired ? (
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={testMcApi}
                disabled={testingMc}
                aria-busy={testingMc}
                className="btn btn-secondary flex-1"
              >
                {testingMc ? <PendingLabel>Testing</PendingLabel> : 'Test connection'}
              </button>
              <button type="button" onClick={unpair} className="btn btn-danger">
                Unpair
              </button>
            </div>
          ) : pairing && waitingForPairing ? (
            <Well>
              <p className="mb-3 text-[14px] text-ink-2">
                Run this on the Minecraft server's console (or in-game, if OP) within 10 minutes:
              </p>
              <div className="mb-3 flex gap-2">
                <label htmlFor="cfg-pair-cmd" className="sr-only">
                  Pairing command
                </label>
                <input id="cfg-pair-cmd" readOnly value={pairing.command} className="field field--sm mono min-w-0 flex-1" />
                <button type="button" onClick={copyCommand} className="btn btn-secondary btn-sm shrink-0 self-center">
                  {copied ? 'Copied' : 'Copy'}
                </button>
              </div>
              <p className="readout text-ink-2" role="status">
                <PendingLabel>Waiting for the server</PendingLabel>
              </p>
            </Well>
          ) : (
            <button
              type="button"
              onClick={generateCode}
              disabled={generating}
              aria-busy={generating}
              className="btn btn-primary btn-block"
            >
              {generating ? <PendingLabel>Generating</PendingLabel> : 'Generate pairing code'}
            </button>
          )}
        </Instrument>
      </div>

      <Panel title="Account sync" meta="PULL · HOURLY">
        <p className="mb-5 max-w-[72ch] text-[14px] text-ink-2">
          This app and the mod each keep their own list of accounts: this reconciles them so "the mod has an account
          this dashboard doesn't know about yet" self-heals without needing that person to log in first. Once paired,
          the mod also pushes changes here immediately instead of waiting for the hourly pull.
        </p>

        <h3 className="mb-1 text-[15px] font-semibold">Pull from the mod (guaranteed to work)</h3>
        <p className="mb-3 max-w-[72ch] text-[14px] text-ink-2">
          Fetches every mod account and creates/updates a matching local shadow row. Runs automatically every hour
          if your server's cron calls <code className="mono text-ink">php artisan schedule:run</code>, or trigger it
          now:
        </p>
        <button type="button" onClick={syncNow} disabled={syncing} aria-busy={syncing} className="btn btn-primary">
          {syncing ? <PendingLabel>Syncing</PendingLabel> : 'Sync now'}
        </button>
      </Panel>
    </DashboardLayout>
  );
}
