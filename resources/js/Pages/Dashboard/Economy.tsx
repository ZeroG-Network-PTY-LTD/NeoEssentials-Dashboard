import { Head, Link, useForm } from '@inertiajs/react';
import { useState } from 'react';
import DashboardLayout from '@/Layouts/DashboardLayout';
import type { EconomyStats, PlayerLookupResult } from '@/types/minecraft';
import {
  Board,
  ChartBand,
  EmptyState,
  FieldHead,
  Instrument,
  Meter,
  Notice,
  Panel,
  PendingLabel,
  PlayerHead,
  Presence,
  ReadoutStrip,
  Select,
  Stat,
  SubmitButton,
} from '@/Components/Station';

interface Props {
  stats: EconomyStats;
}

export default function Economy({ stats }: Props) {
  const { data, setData, post, processing, errors, reset } = useForm({
    uuid: '',
    action: 'give' as 'give' | 'take' | 'set',
    amount: '',
  });

  const [lookupResult, setLookupResult] = useState<PlayerLookupResult | null>(null);
  const [lookupBalance, setLookupBalance] = useState<string | null>(null);
  const [lookingUp, setLookingUp] = useState(false);

  const runLookup = async () => {
    const name = data.uuid.trim();
    if (!name) return;
    setLookingUp(true);
    setLookupResult(null);
    setLookupBalance(null);
    try {
      const res = await fetch(route('dashboard.players.profile.lookup', name), { headers: { Accept: 'application/json' } });
      const result: PlayerLookupResult = await res.json();
      setLookupResult(result);
      if (result.success && result.username) {
        const balRes = await fetch(route('dashboard.players.profile.balance', result.username));
        const bal = await balRes.json();
        setLookupBalance(bal.balance);
      }
    } catch {
      setLookupResult({ success: false, message: 'Lookup failed.' });
    } finally {
      setLookingUp(false);
    }
  };

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    post(route('dashboard.economy.adjust'), {
      onSuccess: () => {
        reset('amount');
        setLookupResult(null);
        setLookupBalance(null);
      },
    });
  };

  const maxBucket = Math.max(1, ...stats.distribution.map((b) => b.count));

  return (
    <DashboardLayout>
      <Head title="Economy" />
      <ChartBand
        title="Economy"
        kicker={`ECONOMY · ${stats.accountCount} ACCOUNTS`}
        subtitle="Balances, leaderboard, distribution, and manual balance adjustments."
      />

      <ReadoutStrip className="mb-12">
        <Stat label="Total wealth" value={`${stats.currencySymbol}${stats.totalWealth}`} />
        <Stat label="Accounts" value={stats.accountCount} />
        <Stat
          label="Average balance"
          value={`${stats.currencySymbol}${stats.averageBalance}`}
          hint={`START ${stats.currencySymbol}${stats.startingBalance}`}
        />
      </ReadoutStrip>

      <div className="grid gap-12 lg:grid-cols-[minmax(0,1fr)_340px] lg:gap-8">
        <div className="flex min-w-0 flex-col gap-12">
          <Panel title="Balance distribution" meta={`${stats.distribution.length} BUCKETS`}>
            <ul className="flex flex-col gap-2.5" aria-label="Accounts per balance range">
              {stats.distribution.map((bucket) => (
                <li key={bucket.label} className="flex items-center gap-3 text-[13px]">
                  <span className="mono w-20 shrink-0 text-ink-2">{bucket.label}</span>
                  <Meter className="flex-1" value={bucket.count / maxBucket} />
                  <span className="mono w-10 shrink-0 text-right tabular-nums">{bucket.count}</span>
                </li>
              ))}
            </ul>
          </Panel>

          <Panel title="Balance leaderboard" meta={`TOP ${stats.topPlayers.length}`} bodyClassName="">
            {stats.topPlayers.length === 0 ? (
              <EmptyState className="pt-4" code="NO BALANCES TRACKED">
                No balances tracked yet.
              </EmptyState>
            ) : (
              <Board density="compact">
                <thead>
                  <tr>
                    <th className="num w-14">Rank</th>
                    <th>Player</th>
                    <th className="num">Balance</th>
                  </tr>
                </thead>
                <tbody>
                  {stats.topPlayers.map((entry, i) => (
                    <tr key={entry.uuid}>
                      <td className={`num ${i === 0 ? 'text-accent' : 'text-ink-2'}`}>#{i + 1}</td>
                      <td>
                        <div className="flex items-center gap-2.5">
                          <PlayerHead uuid={entry.uuid} name={entry.username} size={20} />
                          <Link href={route('lookup', { player: entry.username })} className="callsign hover:text-link hover:underline">
                            {entry.username}
                          </Link>
                        </div>
                      </td>
                      <td className="num">
                        {stats.currencySymbol}
                        {entry.balance.toLocaleString()}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </Board>
            )}
          </Panel>
        </div>

        <Instrument label="ADJUST BALANCE" className="h-fit">
          <h2 className="section-title mb-4">Adjust balance</h2>
          <div className="flex flex-col gap-4">
            <div>
              <FieldHead htmlFor="eco-player" label="Player UUID or username" fieldId="uuid" />
              <div className="flex gap-2">
                <input
                  id="eco-player"
                  value={data.uuid}
                  onChange={(e) => { setData('uuid', e.target.value); setLookupResult(null); setLookupBalance(null); }}
                  aria-invalid={!!errors.uuid}
                  className="field mono min-w-0 flex-1"
                />
                <button
                  type="button"
                  onClick={runLookup}
                  disabled={lookingUp || !data.uuid.trim()}
                  aria-busy={lookingUp}
                  className="btn btn-secondary shrink-0"
                >
                  {lookingUp ? <PendingLabel>Looking</PendingLabel> : 'Look up'}
                </button>
              </div>
              {errors.uuid && <p className="field-error">{errors.uuid}</p>}
            </div>

            {lookupResult && (
              !lookupResult.success ? (
                <Notice tone="err" code="ERR · 404">{lookupResult.message ?? 'Player not found.'}</Notice>
              ) : (
                <div className="well flex flex-wrap items-center gap-x-2.5 gap-y-1.5 !p-3 text-[14px]">
                  <PlayerHead uuid={lookupResult.uuid} size={20} name={lookupResult.username} />
                  <span className="callsign">{lookupResult.username}</span>
                  <Presence online={!!lookupResult.online} compact />
                  <span className="mono ml-auto">
                    {lookupBalance !== null ? `${stats.currencySymbol}${lookupBalance}` : '…'}
                  </span>
                </div>
              )
            )}

            <form onSubmit={submit} className="flex flex-col gap-4">
              <div>
                <FieldHead htmlFor="eco-action" label="Action" fieldId="action" />
                <Select
                  id="eco-action"
                  value={data.action}
                  onChange={(e) => setData('action', e.target.value as typeof data.action)}
                >
                  <option value="give">Give</option>
                  <option value="take">Take</option>
                  <option value="set">Set balance to</option>
                </Select>
              </div>

              <div>
                <FieldHead htmlFor="eco-amount" label="Amount" fieldId="amount" />
                <input
                  id="eco-amount"
                  type="number"
                  min="0"
                  value={data.amount}
                  onChange={(e) => setData('amount', e.target.value)}
                  aria-invalid={!!errors.amount}
                  className="field mono"
                />
                {errors.amount && <p className="field-error">{errors.amount}</p>}
              </div>

              <SubmitButton pending={processing} pendingLabel="Applying" className="btn btn-primary btn-block">
                Apply
              </SubmitButton>
            </form>

            {lookupResult?.success && lookupResult.username && (
              <Link href={route('lookup', { player: lookupResult.username })} className="link self-center text-[13px]">
                Full profile →
              </Link>
            )}
          </div>
        </Instrument>
      </div>
    </DashboardLayout>
  );
}
