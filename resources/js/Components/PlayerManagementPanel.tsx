import { useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react';
import Checkbox from '@/Components/Checkbox';
import type {
  BanEntry,
  KickEntry,
  MuteEntry,
  NoteEntry,
  PermissionGroup,
  PermissionUserLookupResult,
  PlayerInventory,
  PlayerLookupResult,
  ReportEntry,
  WarnEntry,
} from '@/types/minecraft';
import {
  Acquiring,
  Board,
  EmptyState,
  FieldHead,
  Instrument,
  Notice,
  Panel,
  Phase,
  Presence,
  REPORT_STATUS,
  Row,
  Rows,
  Select,
  Toast,
  gamemodeCode,
  gamemodeLabel,
} from '@/Components/Station';

/** Flag chip with a square lamp for transient player flags (fly, god, frozen, ptime). */
function Chip({ tone, children }: { tone: 'ok' | 'info' | 'violet' | 'neutral'; children: ReactNode }) {
  return (
    <span className="phase phase--compact" data-tone={tone}>
      <span className="lamp" aria-hidden="true" />
      {children}
    </span>
  );
}

type Gamemode = 'survival' | 'creative' | 'adventure' | 'spectator';

type ManageTab = 'staff' | 'permissions' | 'economy' | 'inventory' | 'notes';

interface Props {
  username: string;
  activeTab: ManageTab;
  /** Extra gate on top of the players.profile.manage check that mounts this whole panel:
   *  reports.manage is admin-only, so a moderator sees the Notes tab without the Reports
   *  section below it. Defaults to false so callers must opt in explicitly. */
  canSeeReports?: boolean;
}

// --- Small local toast: this panel fires many independent JSON actions and shows a
// toast per response, unlike the rest of the app which uses Inertia's session-flash
// FlashToast (that only fires after a full redirect, which this panel never does).
function useLocalToast() {
  const [toast, setToast] = useState<{ message: string; isError: boolean } | null>(null);
  const showToast = (message: string, isError = false) => {
    setToast({ message, isError });
    window.setTimeout(() => setToast(null), 3500);
  };
  return { toast, showToast };
}

function xsrfToken(): string {
  const match = document.cookie.match(/XSRF-TOKEN=([^;]+)/);
  return match ? decodeURIComponent(match[1]) : '';
}

async function apiFetch(url: string, method: string, body?: unknown): Promise<any> {
  const res = await fetch(url, {
    method,
    credentials: 'same-origin',
    headers: {
      'Content-Type': 'application/json',
      Accept: 'application/json',
      'X-XSRF-TOKEN': xsrfToken(),
    },
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.message ?? `Request failed (${res.status}).`);
  return data;
}

/**
 * Full single-player staff-tools panel: mounted on the public /lookup page (see
 * PublicLookup.tsx) for any visitor who passes can:players.profile.manage, instead of
 * living on its own dashboard-only page. Ported near-verbatim from the former
 * Dashboard/PlayerProfile.tsx page; self-sufficient (does its own `lookup` call for
 * online-status: the public page's own result has no online/lastSeen field).
 */
export default function PlayerManagementPanel({ username, activeTab, canSeeReports = false }: Props) {
  const { toast, showToast } = useLocalToast();

  const [lookup, setLookup] = useState<PlayerLookupResult | null>(null);
  const [loading, setLoading] = useState(true);
  const [notFound, setNotFound] = useState(false);

  const [balance, setBalance] = useState<string | null>(null);
  const [permInfo, setPermInfo] = useState<PermissionUserLookupResult | null>(null);
  const [groups, setGroups] = useState<PermissionGroup[]>([]);
  const [inventory, setInventory] = useState<PlayerInventory | null>(null);

  const [bans, setBans] = useState<BanEntry[]>([]);
  const [mutes, setMutes] = useState<MuteEntry[]>([]);
  const [kicks, setKicks] = useState<KickEntry[]>([]);
  const [warns, setWarns] = useState<WarnEntry[]>([]);
  const [notes, setNotes] = useState<NoteEntry[]>([]);
  const [reports, setReports] = useState<ReportEntry[]>([]);

  const [frozen, setFrozen] = useState(false);
  const [vanished, setVanished] = useState(false);
  const [jailed, setJailed] = useState(false);
  const [jails, setJails] = useState<string[]>([]);
  const [jailChoice, setJailChoice] = useState('');

  const [flyEnabled, setFlyEnabled] = useState<boolean | null>(null);
  const [godEnabled, setGodEnabled] = useState<boolean | null>(null);
  const [speedValue, setSpeedValue] = useState('5');
  const [speedType, setSpeedType] = useState<'walk' | 'fly'>('walk');
  const [nicknameInput, setNicknameInput] = useState('');
  const [teleportTarget, setTeleportTarget] = useState('');
  const [teleportX, setTeleportX] = useState('');
  const [teleportY, setTeleportY] = useState('');
  const [teleportZ, setTeleportZ] = useState('');

  const [giveItemId, setGiveItemId] = useState('');
  const [giveAmount, setGiveAmount] = useState('1');
  const [burnSeconds, setBurnSeconds] = useState('10');
  const [effectId, setEffectId] = useState('');
  const [effectDuration, setEffectDuration] = useState('30');
  const [effectAmplifier, setEffectAmplifier] = useState('0');
  const [mobId, setMobId] = useState('');
  const [mobAmount, setMobAmount] = useState('1');

  const [sudoCommand, setSudoCommand] = useState('');
  const [sudoIsChat, setSudoIsChat] = useState(false);
  const [ptime, setPtimeState] = useState<number | null>(null);
  const [ptimeInput, setPtimeInput] = useState('6000');
  const [pweather, setPweatherState] = useState<string | null>(null);

  const [newPermission, setNewPermission] = useState('');
  const [newNote, setNewNote] = useState('');
  const [economyAmount, setEconomyAmount] = useState('');
  const [busy, setBusy] = useState(false);

  // lookup/balance/permission-info deliberately kept at their original
  // dashboard.players.profile.* routes: Economy.tsx/Players.tsx call them too, for
  // any authenticated user. Everything else moved to lookup.manage.*.
  const rShared = (name: string) => route(`dashboard.players.profile.${name}`, username);
  const r = (name: string) => route(`lookup.manage.${name}`, username);

  // Guards against out-of-order responses: this panel is reused (not remounted) across
  // searches wherever it's mounted without a key prop tied to the player, so without this, a
  // slow-resolving load() for a previously-searched player can land after a newer search
  // already started and overwrite that player's data on screen with the old player's: showing
  // staff the wrong player's ban/mute/note history. Each load() bumps this ref and only applies
  // its own results if it's still the most recent call by the time they arrive. Same bug,
  // independently found and fixed in the mod's own webdashboard-ui/PlayerManagementPanel.tsx.
  const requestIdRef = useRef(0);

  const load = () => {
    const requestId = ++requestIdRef.current;
    setLoading(true);
    setNotFound(false);
    fetch(rShared('lookup'), { headers: { Accept: 'application/json' } })
      .then((res) => res.json())
      .then(async (result: PlayerLookupResult) => {
        if (requestId !== requestIdRef.current) return;
        setLookup(result);
        if (!result.success || !result.uuid) {
          setNotFound(true);
          setLoading(false);
          return;
        }
        const fetches: Array<Promise<any>> = [
          fetch(rShared('balance')).then((r) => r.json()),
          fetch(rShared('permission-info')).then((r) => r.json()),
          fetch(route('lookup.manage.groups')).then((r) => r.json()),
          fetch(r('inventory')).then((r) => r.json()),
          fetch(r('bans')).then((r) => r.json()),
          fetch(r('mutes')).then((r) => r.json()),
          fetch(r('kicks')).then((r) => r.json()),
          fetch(r('warns')).then((r) => r.json()),
          fetch(r('notes')).then((r) => r.json()),
          // Only fetched at all when the viewer passes reports.manage: the route itself
          // also enforces this server-side, but skipping the call avoids a pointless 403
          // for every moderator who opens this panel.
          canSeeReports ? fetch(r('reports')).then((r) => r.json()) : Promise.resolve([]),
          fetch(r('freeze')).then((r) => r.json()),
          fetch(r('vanish')).then((r) => r.json()),
          fetch(r('jail')).then((r) => r.json()),
          fetch(route('lookup.manage.jails')).then((r) => r.json()),
          fetch(r('ptime.get')).then((r) => r.json()),
          fetch(r('pweather.get')).then((r) => r.json()),
        ];
        const [
          bal, perm, grp, inv, banList, muteList, kickList, warnList, noteList, reportList,
          freeze, vanish, jail, jailList, ptimeRes, pweatherRes,
        ] = await Promise.allSettled(fetches);
        if (requestId !== requestIdRef.current) return;

        if (bal.status === 'fulfilled') setBalance(bal.value.balance);
        if (perm.status === 'fulfilled') setPermInfo(perm.value);
        if (grp.status === 'fulfilled') setGroups(grp.value);
        if (inv.status === 'fulfilled') setInventory(inv.value);
        if (banList.status === 'fulfilled') setBans(banList.value);
        if (muteList.status === 'fulfilled') setMutes(muteList.value);
        if (kickList.status === 'fulfilled') setKicks(kickList.value);
        if (warnList.status === 'fulfilled') setWarns(warnList.value);
        if (noteList.status === 'fulfilled') setNotes(noteList.value);
        if (reportList.status === 'fulfilled') setReports(reportList.value ?? []);
        if (freeze.status === 'fulfilled') setFrozen(freeze.value.frozen);
        if (vanish.status === 'fulfilled') setVanished(vanish.value.vanished);
        if (jail.status === 'fulfilled') setJailed(jail.value.jailed);
        if (jailList.status === 'fulfilled') setJails(jailList.value);
        if (ptimeRes.status === 'fulfilled') setPtimeState(ptimeRes.value.ticks);
        if (pweatherRes.status === 'fulfilled') setPweatherState(pweatherRes.value.type);
        setLoading(false);
      });
  };

  useEffect(load, [username]);

  const runAction = async (label: string, fn: () => Promise<unknown>, after?: () => void) => {
    setBusy(true);
    try {
      await fn();
      showToast(label);
      after?.();
    } catch (err) {
      showToast(err instanceof Error ? err.message : `${label} failed.`, true);
    } finally {
      setBusy(false);
    }
  };

  const changeGroup = (group: string) =>
    runAction(`Group set to '${group}'.`, () => apiFetch(r('group'), 'POST', { group }), () =>
      setPermInfo((p) => (p ? { ...p, group } : p)),
    );

  const changeGamemode = (gamemode: Gamemode) =>
    runAction(`Game mode set to ${gamemode}.`, () => apiFetch(r('gamemode'), 'POST', { gamemode }));

  const toggleFly = (enable: boolean) =>
    runAction(`Flight ${enable ? 'enabled' : 'disabled'}.`, () => apiFetch(r('fly'), 'POST', { enable }), () => setFlyEnabled(enable));

  const toggleGod = (enable: boolean) =>
    runAction(`God mode ${enable ? 'enabled' : 'disabled'}.`, () => apiFetch(r('god'), 'POST', { enable }), () => setGodEnabled(enable));

  const doFeed = () => runAction('Fed.', () => apiFetch(r('feed'), 'POST'));

  const doExtinguish = () => runAction('Extinguished.', () => apiFetch(r('extinguish'), 'POST'));

  const applySpeed = () => {
    const speed = Number(speedValue);
    if (!Number.isFinite(speed) || speed < 0 || speed > 10) return;
    runAction(`${speedType === 'fly' ? 'Fly' : 'Walk'} speed set to ${speed}.`, () => apiFetch(r('speed'), 'POST', { type: speedType, speed }));
  };

  const applyNickname = (e: FormEvent) => {
    e.preventDefault();
    runAction('Nickname updated.', () => apiFetch(r('nickname'), 'POST', { nickname: nicknameInput.trim() || null }));
  };

  const clearNickname = () =>
    runAction('Nickname cleared.', () => apiFetch(r('nickname'), 'POST', { nickname: null }), () => setNicknameInput(''));

  const doTeleport = (e: FormEvent) => {
    e.preventDefault();
    const target = teleportTarget.trim();
    if (!target) return;
    runAction(`Teleported to ${target}.`, () => apiFetch(r('teleport'), 'POST', { targetUsername: target }), () => setTeleportTarget(''));
  };

  const doTeleportToCoords = (e: FormEvent) => {
    e.preventDefault();
    const x = parseFloat(teleportX);
    const y = parseFloat(teleportY);
    const z = parseFloat(teleportZ);
    if (Number.isNaN(x) || Number.isNaN(y) || Number.isNaN(z)) return;
    runAction(`Teleported to ${x}, ${y}, ${z}.`, () => apiFetch(r('teleport'), 'POST', { x, y, z }));
  };

  const toggleFreeze = () =>
    frozen
      ? runAction('Unfrozen.', () => apiFetch(r('unfreeze'), 'DELETE'), () => setFrozen(false))
      : runAction('Frozen.', () => apiFetch(r('freeze'), 'POST'), () => setFrozen(true));

  const toggleVanish = () =>
    vanished
      ? runAction('Unvanished.', () => apiFetch(r('unvanish'), 'DELETE'), () => setVanished(false))
      : runAction('Vanished.', () => apiFetch(r('vanish'), 'POST'), () => setVanished(true));

  const toggleJail = () => {
    if (jailed) {
      runAction('Unjailed.', () => apiFetch(r('unjail'), 'DELETE'), () => setJailed(false));
    } else {
      if (!jailChoice) return;
      runAction(`Jailed in '${jailChoice}'.`, () => apiFetch(r('jail'), 'POST', { jailName: jailChoice }), () => setJailed(true));
    }
  };

  const addPermission = (e: FormEvent) => {
    e.preventDefault();
    const perm = newPermission.trim();
    if (!perm) return;
    runAction(`Added permission '${perm}'.`, () => apiFetch(r('permissions.add'), 'POST', { permission: perm }), () => {
      setNewPermission('');
      setPermInfo((p) => (p ? { ...p, permissions: [...(p.permissions ?? []), perm] } : p));
    });
  };

  const removePermission = (perm: string) =>
    runAction(`Removed permission '${perm}'.`, () => apiFetch(route('lookup.manage.permissions.remove', [username, perm]), 'DELETE'), () =>
      setPermInfo((p) => (p ? { ...p, permissions: (p.permissions ?? []).filter((x) => x !== perm) } : p)),
    );

  const adjustBalance = (action: 'give' | 'take' | 'set') => {
    const amount = Number(economyAmount);
    if (!Number.isFinite(amount) || amount < 0) return;
    runAction(
      `Balance ${action === 'give' ? 'increased' : action === 'take' ? 'decreased' : 'set'}.`,
      () => apiFetch(r('economy'), 'POST', { action, amount }),
      async () => {
        setEconomyAmount('');
        const bal = await fetch(rShared('balance')).then((res) => res.json());
        setBalance(bal.balance);
      },
    );
  };

  const doUnban = (uuid: string) =>
    runAction('Ban lifted.', () => apiFetch(r('unban'), 'DELETE'), () =>
      setBans((b) => b.map((x) => (x.playerId === uuid ? { ...x, active: false } : x))),
    );

  const doUnmute = () =>
    runAction('Unmuted.', () => apiFetch(r('unmute'), 'DELETE'), () =>
      setMutes((m) => m.map((x) => ({ ...x, active: false }))),
    );

  const doRemoveWarn = (id: string) =>
    runAction('Warning removed.', () => apiFetch(route('lookup.manage.warns.remove', [username, id]), 'DELETE'), () =>
      setWarns((w) => w.filter((x) => x.id !== id)),
    );

  const addNote = (e: FormEvent) => {
    e.preventDefault();
    const text = newNote.trim();
    if (!text) return;
    runAction('Note added.', () => apiFetch(r('notes.add'), 'POST', { text }), () => {
      setNewNote('');
      load();
    });
  };

  const doRemoveNote = (id: string) =>
    runAction('Note removed.', () => apiFetch(route('lookup.manage.notes.remove', [username, id]), 'DELETE'), () =>
      setNotes((n) => n.filter((x) => x.id !== id)),
    );

  const doGive = (e: FormEvent) => {
    e.preventDefault();
    const item = giveItemId.trim();
    const amount = Number(giveAmount);
    if (!item || !Number.isFinite(amount) || amount < 1) return;
    runAction(`Gave ${amount}x ${item}.`, () => apiFetch(r('give'), 'POST', { item, amount }), () => setGiveItemId(''));
  };

  const doBurn = () => {
    const seconds = Number(burnSeconds);
    if (!Number.isFinite(seconds) || seconds < 1) return;
    runAction(`Set on fire for ${seconds}s.`, () => apiFetch(r('burn'), 'POST', { seconds }));
  };

  const doKill = () => runAction('Killed.', () => apiFetch(r('kill'), 'POST'));

  const doApplyEffect = (e: FormEvent) => {
    e.preventDefault();
    const effect = effectId.trim();
    const duration = Number(effectDuration);
    const amplifier = Number(effectAmplifier);
    if (!effect || !Number.isFinite(duration) || duration < 1 || !Number.isFinite(amplifier) || amplifier < 0) return;
    runAction(`Applied ${effect}.`, () => apiFetch(r('effect'), 'POST', { effect, duration, amplifier }), () => setEffectId(''));
  };

  const doClearEffects = () => runAction('Effects cleared.', () => apiFetch(r('effect.clear'), 'DELETE'));

  const doLightning = () => runAction('Lightning struck.', () => apiFetch(r('lightning'), 'POST'));

  const doSpawnMob = (e: FormEvent) => {
    e.preventDefault();
    const mob = mobId.trim();
    const amount = Number(mobAmount);
    if (!mob || !Number.isFinite(amount) || amount < 1) return;
    runAction(`Spawned ${amount}x ${mob}.`, () => apiFetch(r('spawnmob'), 'POST', { mob, amount }), () => setMobId(''));
  };

  const doSudo = (e: FormEvent) => {
    e.preventDefault();
    const command = sudoCommand.trim();
    if (!command) return;
    runAction(`Ran on ${username}.`, () => apiFetch(r('sudo'), 'POST', { command, isChat: sudoIsChat }), () => setSudoCommand(''));
  };

  const doClearInventory = () => runAction('Inventory cleared.', () => apiFetch(r('clear-inventory'), 'POST'));

  const applyPtime = () => {
    const ticks = Number(ptimeInput);
    if (!Number.isFinite(ticks) || ticks < 0) return;
    runAction(`Ptime set to ${ticks}.`, () => apiFetch(r('ptime.set'), 'POST', { ticks }), () => setPtimeState(ticks));
  };

  const resetPtime = () => runAction('Ptime reset.', () => apiFetch(r('ptime.set'), 'POST', { ticks: null }), () => setPtimeState(null));

  const applyPweather = (type: string) =>
    runAction(`Pweather set to ${type}.`, () => apiFetch(r('pweather.set'), 'POST', { type }), () => setPweatherState(type));

  const resetPweather = () => runAction('Pweather reset.', () => apiFetch(r('pweather.set'), 'POST', { type: null }), () => setPweatherState(null));

  if (loading) {
    return (
      <div>
        <span className="sr-only">Loading staff tools…</span>
        <Acquiring lines={3} />
      </div>
    );
  }

  if (notFound || !lookup) {
    return (
      <Notice tone="err" code="ERR · 404">
        {lookup?.message ?? `Could not find a player named '${username}'.`}
      </Notice>
    );
  }

  const activeBans = bans.filter((b) => b.active);
  const activeMutes = mutes.filter((m) => m.active);
  const inventorySlots = [
    ...(inventory?.main ?? []).filter((i) => i.id),
    ...(inventory?.armor ?? []).filter((i) => i.id),
    ...(inventory?.offhand ?? []).filter((i) => i.id),
  ];

  const offline = !lookup.online;
  const offlineNotice = offline ? (
    <Notice tone="hold" code="HOLD · OFFLINE" className="mb-4">
      {lookup.username} is offline: these controls only work while online.
    </Notice>
  ) : null;

  return (
    <div>
      {toast && (
        <Toast tone={toast.isError ? 'err' : 'ok'}>
          {toast.message}
        </Toast>
      )}

      {activeTab === 'staff' && (
      <>
      <div className="mb-1 flex flex-wrap items-center gap-x-3 gap-y-2">
        <h2 className="section-title">Staff tools</h2>
        <Presence online={!!lookup.online} />
        {activeBans.length > 0 && <Phase status="banned" />}
        {activeMutes.length > 0 && <Phase status="muted" />}
      </div>
      {!lookup.online && lookup.lastSeen && (
        <p className="readout mb-6 text-ink-2">Last seen {lookup.lastSeen}</p>
      )}
      {lookup.online && <div className="mb-6" />}

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <Instrument label="QUICK ACTIONS">
          <h3 className="section-title mb-4">Quick actions</h3>
          {offlineNotice}
          <div className="mb-5 flex flex-wrap gap-2">
            <button
              type="button"
              disabled={busy || !lookup.online}
              onClick={() => runAction('Healed and fed.', () => apiFetch(r('heal'), 'POST'))}
              className="btn btn-secondary btn-sm"
            >
              Heal
            </button>
            <button
              type="button"
              disabled={busy || !lookup.online}
              onClick={() => runAction('Kicked.', () => apiFetch(r('kick'), 'POST', { reason: 'Kicked from dashboard' }), load)}
              className="btn btn-secondary btn-sm"
            >
              Kick
            </button>
            {activeMutes.length > 0 ? (
              <button type="button" disabled={busy} onClick={doUnmute} className="btn btn-secondary btn-sm">
                Unmute
              </button>
            ) : (
              <button
                type="button"
                disabled={busy}
                onClick={() => runAction('Muted.', () => apiFetch(r('mute'), 'POST'), load)}
                className="btn btn-secondary btn-sm"
              >
                Mute
              </button>
            )}
            {activeBans.length === 0 && (
              <button
                type="button"
                disabled={busy}
                onClick={() => runAction('Banned.', () => apiFetch(r('ban'), 'POST', { reason: 'Banned from dashboard' }), load)}
                className="btn btn-danger btn-sm"
              >
                Ban
              </button>
            )}
          </div>

          <FieldHead label="Game mode" fieldId="GAMEMODE" />
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            {(['survival', 'creative', 'adventure', 'spectator'] as Gamemode[]).map((gm) => (
              <button
                key={gm}
                type="button"
                disabled={busy || !lookup.online}
                onClick={() => changeGamemode(gm)}
                className="btn btn-secondary btn-sm"
              >
                <span className="code-micro text-ink-2" aria-hidden="true">{gamemodeCode(gm)}</span>
                {gamemodeLabel(gm)}
              </button>
            ))}
          </div>
        </Instrument>

        <Instrument label="PLAYER STATE">
          <h3 className="section-title mb-4">Player state</h3>
          {offlineNotice}
          <div className="mb-5 flex flex-wrap items-center gap-2">
            <button type="button" disabled={busy || !lookup.online} onClick={() => toggleFly(true)} className="btn btn-secondary btn-sm">
              Fly on
            </button>
            <button type="button" disabled={busy || !lookup.online} onClick={() => toggleFly(false)} className="btn btn-secondary btn-sm">
              Fly off
            </button>
            <button type="button" disabled={busy || !lookup.online} onClick={() => toggleGod(true)} className="btn btn-secondary btn-sm">
              God on
            </button>
            <button type="button" disabled={busy || !lookup.online} onClick={() => toggleGod(false)} className="btn btn-secondary btn-sm">
              God off
            </button>
            <button type="button" disabled={busy || !lookup.online} onClick={doFeed} className="btn btn-secondary btn-sm">
              Feed
            </button>
            <button type="button" disabled={busy || !lookup.online} onClick={doExtinguish} className="btn btn-secondary btn-sm">
              Extinguish
            </button>
            {flyEnabled !== null && (
              <Chip tone={flyEnabled ? 'ok' : 'neutral'}>FLY {flyEnabled ? 'ON' : 'OFF'}</Chip>
            )}
            {godEnabled !== null && (
              <Chip tone={godEnabled ? 'ok' : 'neutral'}>GOD {godEnabled ? 'ON' : 'OFF'}</Chip>
            )}
          </div>

          <div className="mb-5">
            <FieldHead htmlFor="pmp-speed" label="Speed (0-10)" fieldId="SPEED" />
            <div className="flex flex-wrap items-center gap-2">
              <Select
                compact
                aria-label="Speed type"
                value={speedType}
                onChange={(e) => setSpeedType(e.target.value as 'walk' | 'fly')}
                className="!w-28"
              >
                <option value="walk">Walk</option>
                <option value="fly">Fly</option>
              </Select>
              <input
                id="pmp-speed"
                type="number" min="0" max="10" step="0.5"
                value={speedValue}
                onChange={(e) => setSpeedValue(e.target.value)}
                className="field field--sm mono !w-24"
              />
              <button type="button" disabled={busy || !lookup.online} onClick={applySpeed} className="btn btn-secondary btn-sm">
                Set
              </button>
            </div>
          </div>

          <form onSubmit={applyNickname} className="mb-5">
            <FieldHead htmlFor="pmp-nickname" label="Nickname" fieldId="NICK" />
            <div className="flex flex-wrap items-center gap-2">
              <input
                id="pmp-nickname"
                value={nicknameInput}
                onChange={(e) => setNicknameInput(e.target.value)}
                placeholder="New nickname"
                className="field field--sm min-w-0 flex-1"
              />
              <button type="submit" disabled={busy} className="btn btn-secondary btn-sm">
                Set
              </button>
              <button type="button" disabled={busy} onClick={clearNickname} className="btn btn-ghost btn-sm">
                Clear
              </button>
            </div>
          </form>

          <form onSubmit={doTeleport} className="mb-5">
            <FieldHead htmlFor="pmp-tp-target" label="Teleport to another online player" fieldId="TP" />
            <div className="flex flex-wrap items-center gap-2">
              <input
                id="pmp-tp-target"
                value={teleportTarget}
                onChange={(e) => setTeleportTarget(e.target.value)}
                placeholder="Target username"
                className="field field--sm mono min-w-0 flex-1"
              />
              <button type="submit" disabled={busy || !lookup.online} className="btn btn-secondary btn-sm">
                Teleport
              </button>
            </div>
          </form>

          <form onSubmit={doTeleportToCoords}>
            <FieldHead label="Teleport to coordinates" fieldId="X · Y · Z" />
            <div className="flex flex-wrap items-center gap-2">
              <input
                value={teleportX}
                onChange={(e) => setTeleportX(e.target.value)}
                placeholder="X"
                aria-label="X coordinate"
                inputMode="decimal"
                className="field field--sm mono !w-20"
              />
              <input
                value={teleportY}
                onChange={(e) => setTeleportY(e.target.value)}
                placeholder="Y"
                aria-label="Y coordinate"
                inputMode="decimal"
                className="field field--sm mono !w-20"
              />
              <input
                value={teleportZ}
                onChange={(e) => setTeleportZ(e.target.value)}
                placeholder="Z"
                aria-label="Z coordinate"
                inputMode="decimal"
                className="field field--sm mono !w-20"
              />
              <button type="submit" disabled={busy || !lookup.online} className="btn btn-secondary btn-sm flex-1">
                Teleport
              </button>
            </div>
          </form>
        </Instrument>

        <Instrument label="FREEZE · VANISH · JAIL">
          <h3 className="section-title mb-4">Freeze, vanish and jail</h3>
          <div className="mb-5 flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={busy}
              onClick={toggleFreeze}
              aria-pressed={frozen}
              className={frozen ? 'btn btn-secondary btn-sm shadow-[inset_3px_0_0_var(--accent)]' : 'btn btn-secondary btn-sm'}
            >
              {frozen ? 'Unfreeze' : 'Freeze'}
            </button>
            <button
              type="button"
              disabled={busy || !lookup.online}
              onClick={toggleVanish}
              aria-pressed={vanished}
              className={vanished ? 'btn btn-secondary btn-sm shadow-[inset_3px_0_0_var(--accent)]' : 'btn btn-secondary btn-sm'}
            >
              {vanished ? 'Unvanish' : 'Vanish'}
            </button>
            {frozen && <Chip tone="info">FROZEN</Chip>}
            {vanished && <Chip tone="violet">VANISHED</Chip>}
            {jailed && <Phase status="jailed" />}
          </div>

          <FieldHead htmlFor="pmp-jail" label="Jail" fieldId="JAIL" />
          {jailed ? (
            <button type="button" disabled={busy} onClick={toggleJail} className="btn btn-secondary btn-sm">
              Release from jail
            </button>
          ) : (
            <div className="flex flex-wrap items-center gap-2">
              <Select
                id="pmp-jail"
                compact
                value={jailChoice}
                onChange={(e) => setJailChoice(e.target.value)}
                className="min-w-0 flex-1"
              >
                <option value="" disabled>{jails.length === 0 ? 'No jails set up' : 'Select a jail'}</option>
                {jails.map((j) => (
                  <option key={j} value={j}>{j}</option>
                ))}
              </Select>
              <button type="button" disabled={busy || !jailChoice} onClick={toggleJail} className="btn btn-secondary btn-sm">
                Jail
              </button>
            </div>
          )}
        </Instrument>

        <Instrument label="ITEMS">
          <h3 className="section-title mb-4">Items and fun</h3>
          {offlineNotice}
          <form onSubmit={doGive} className="mb-5">
            <FieldHead htmlFor="pmp-give-item" label="Give item" fieldId="ITEM · QTY" />
            <div className="flex flex-wrap items-center gap-2">
              <input
                id="pmp-give-item"
                value={giveItemId}
                onChange={(e) => setGiveItemId(e.target.value)}
                placeholder="minecraft:diamond_sword"
                className="field field--sm mono min-w-0 flex-1"
              />
              <input
                type="number" min="1" max="3456"
                aria-label="Amount"
                value={giveAmount}
                onChange={(e) => setGiveAmount(e.target.value)}
                className="field field--sm mono !w-20"
              />
              <button type="submit" disabled={busy || !lookup.online} className="btn btn-secondary btn-sm">
                Give
              </button>
            </div>
          </form>

          <form onSubmit={doApplyEffect} className="mb-2">
            <FieldHead htmlFor="pmp-effect" label="Potion effect" fieldId="EFFECT · SEC · AMP" />
            <div className="flex flex-wrap items-center gap-2">
              <input
                id="pmp-effect"
                value={effectId}
                onChange={(e) => setEffectId(e.target.value)}
                placeholder="speed"
                className="field field--sm mono min-w-0 flex-1"
              />
              <input
                type="number" min="1" placeholder="sec"
                aria-label="Duration in seconds"
                value={effectDuration}
                onChange={(e) => setEffectDuration(e.target.value)}
                className="field field--sm mono !w-20"
              />
              <input
                type="number" min="0" max="255" placeholder="amp"
                aria-label="Amplifier"
                value={effectAmplifier}
                onChange={(e) => setEffectAmplifier(e.target.value)}
                className="field field--sm mono !w-20"
              />
              <button type="submit" disabled={busy || !lookup.online} className="btn btn-secondary btn-sm">
                Apply
              </button>
            </div>
          </form>
          <button type="button" disabled={busy || !lookup.online} onClick={doClearEffects} className="btn btn-ghost btn-sm mb-5">
            Clear all effects
          </button>

          <form onSubmit={doSpawnMob} className="mb-5">
            <FieldHead htmlFor="pmp-mob" label="Spawn mob" fieldId="MOB · QTY" />
            <div className="flex flex-wrap items-center gap-2">
              <input
                id="pmp-mob"
                value={mobId}
                onChange={(e) => setMobId(e.target.value)}
                placeholder="zombie"
                className="field field--sm mono min-w-0 flex-1"
              />
              <input
                type="number" min="1" max="100"
                aria-label="Amount"
                value={mobAmount}
                onChange={(e) => setMobAmount(e.target.value)}
                className="field field--sm mono !w-20"
              />
              <button type="submit" disabled={busy || !lookup.online} className="btn btn-secondary btn-sm">
                Spawn
              </button>
            </div>
          </form>

          <div className="flex flex-wrap items-center gap-2 border-t border-rule pt-4">
            <div className="flex items-center gap-2">
              <input
                type="number" min="1" max="600"
                aria-label="Burn seconds"
                value={burnSeconds}
                onChange={(e) => setBurnSeconds(e.target.value)}
                className="field field--sm mono !w-20"
              />
              <button type="button" disabled={busy || !lookup.online} onClick={doBurn} className="btn btn-secondary btn-sm">
                Burn (sec)
              </button>
            </div>
            <button type="button" disabled={busy || !lookup.online} onClick={doLightning} className="btn btn-secondary btn-sm">
              Lightning
            </button>
            <button type="button" disabled={busy || !lookup.online} onClick={doKill} className="btn btn-danger btn-sm">
              Kill
            </button>
          </div>
        </Instrument>

        <Instrument label="ADMIN TOOLS">
          <h3 className="section-title mb-4">Admin tools</h3>
          {offlineNotice}
          <form onSubmit={doSudo} className="mb-2">
            <FieldHead htmlFor="pmp-sudo" label="Sudo (run as player)" fieldId="SUDO" />
            <div className="flex flex-wrap items-center gap-2">
              <input
                id="pmp-sudo"
                value={sudoCommand}
                onChange={(e) => setSudoCommand(e.target.value)}
                placeholder={sudoIsChat ? 'chat message' : 'command (no leading /)'}
                className="field field--sm mono min-w-0 flex-1"
              />
              <button type="submit" disabled={busy || !lookup.online} className="btn btn-secondary btn-sm">
                Run
              </button>
            </div>
          </form>
          <label className="mb-5 flex cursor-pointer items-center gap-2 text-[13px] text-ink-2">
            <Checkbox checked={sudoIsChat} onChange={(e) => setSudoIsChat(e.target.checked)} />
            Send as chat message instead of a command
          </label>

          <FieldHead htmlFor="pmp-ptime" label="Per-player time and weather" fieldId="PTIME · PWEATHER" />
          <div className="mb-2 flex flex-wrap items-center gap-2">
            <input
              id="pmp-ptime"
              type="number" min="0"
              value={ptimeInput}
              onChange={(e) => setPtimeInput(e.target.value)}
              className="field field--sm mono !w-28"
            />
            <button type="button" disabled={busy || !lookup.online} onClick={applyPtime} className="btn btn-secondary btn-sm">
              Set ptime
            </button>
            <button type="button" disabled={busy || !lookup.online || ptime === null} onClick={resetPtime} className="btn btn-ghost btn-sm">
              Reset
            </button>
            {ptime !== null && <Chip tone="info">PTIME {ptime}</Chip>}
          </div>
          <div className="mb-5 flex flex-wrap items-center gap-2">
            <button type="button" disabled={busy || !lookup.online} onClick={() => applyPweather('sun')} className="btn btn-secondary btn-sm">
              Sun
            </button>
            <button type="button" disabled={busy || !lookup.online} onClick={() => applyPweather('storm')} className="btn btn-secondary btn-sm">
              Storm
            </button>
            <button type="button" disabled={busy || !lookup.online || pweather === null} onClick={resetPweather} className="btn btn-ghost btn-sm">
              Reset
            </button>
            {pweather !== null && <Chip tone="info">PWEATHER {pweather.toUpperCase()}</Chip>}
          </div>

          <div className="border-t border-rule pt-4">
            <button type="button" disabled={busy || !lookup.online} onClick={doClearInventory} className="btn btn-danger btn-sm">
              Clear inventory
            </button>
          </div>
        </Instrument>
      </div>
      </>
      )}

      {activeTab === 'economy' && (
      <div className="max-w-lg">
        <Instrument label="ECONOMY">
          <h3 className="section-title mb-3">Economy</h3>
          <div className="readout-big mb-1">{balance !== null ? `$${balance}` : '…'}</div>
          <p className="mb-4 text-[13px] text-ink-2">Current balance</p>
          <FieldHead htmlFor="pmp-eco-amount" label="Amount" fieldId="AMOUNT" />
          <div className="flex flex-wrap items-center gap-2">
            <input
              id="pmp-eco-amount"
              type="number"
              min="0"
              value={economyAmount}
              onChange={(e) => setEconomyAmount(e.target.value)}
              placeholder="Amount"
              className="field field--sm mono min-w-0 flex-1"
            />
            <button type="button" disabled={busy} onClick={() => adjustBalance('give')} className="btn btn-secondary btn-sm">Give</button>
            <button type="button" disabled={busy} onClick={() => adjustBalance('take')} className="btn btn-secondary btn-sm">Take</button>
            <button type="button" disabled={busy} onClick={() => adjustBalance('set')} className="btn btn-secondary btn-sm">Set</button>
          </div>
        </Instrument>
      </div>
      )}

      {activeTab === 'permissions' && (
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <Instrument label="GROUP" className="h-fit">
          <h3 className="section-title mb-4">Permission group</h3>
          <label htmlFor="pmp-group" className="sr-only">Permission group</label>
          <Select
            id="pmp-group"
            value={permInfo?.group ?? ''}
            disabled={busy || groups.length === 0}
            onChange={(e) => changeGroup(e.target.value)}
          >
            <option value="" disabled>
              {groups.length === 0 ? 'Loading groups…' : 'Select group'}
            </option>
            {groups.map((g) => (
              <option key={g.name} value={g.name}>{g.name}</option>
            ))}
          </Select>
        </Instrument>

        <Instrument label="PERMISSIONS">
          <h3 className="section-title mb-4">Individual permissions</h3>
          <form onSubmit={addPermission} className="mb-4 flex flex-wrap items-center gap-2">
            <label htmlFor="pmp-perm" className="sr-only">Permission node</label>
            <input
              id="pmp-perm"
              value={newPermission}
              onChange={(e) => setNewPermission(e.target.value)}
              placeholder="neoessentials.some.permission"
              className="field field--sm mono min-w-0 flex-1"
            />
            <button type="submit" disabled={busy} className="btn btn-primary btn-sm">
              Add
            </button>
          </form>
          {(permInfo?.permissions ?? []).length === 0 ? (
            <p className="text-[13px] text-ink-2">No individual permission overrides: only the group's permissions apply.</p>
          ) : (
            <Rows className="max-h-48 overflow-y-auto border-t border-rule">
              {(permInfo?.permissions ?? []).map((perm) => (
                <Row key={perm} columns="minmax(0,1fr) auto" className="!min-h-0 items-center py-1.5">
                  <span className="mono break-all text-[13px]">{perm}</span>
                  <button type="button" disabled={busy} onClick={() => removePermission(perm)} className="btn btn-ghost btn-sm">
                    Remove
                  </button>
                </Row>
              ))}
            </Rows>
          )}
        </Instrument>
      </div>
      )}

      {activeTab === 'inventory' && (
      <div className="max-w-lg">
        <Panel title="Inventory" meta={`${inventorySlots.length} STACKS`} bodyClassName="">
          {inventory?.error && <Notice tone="note" className="mt-3">{inventory.error}</Notice>}
          {!inventory?.error && inventorySlots.length === 0 && (
            <EmptyState className="pt-4" code="NO ITEMS ON FILE">
              No items, or inventory data isn't available for this player.
            </EmptyState>
          )}
          {inventorySlots.length > 0 && (
            <div className="max-h-48 overflow-y-auto">
              <Board dense density="compact" scroll={false}>
                <thead>
                  <tr>
                    <th>Item</th>
                    <th className="num">Qty</th>
                  </tr>
                </thead>
                <tbody>
                  {inventorySlots.map((item, i) => (
                    <tr key={i}>
                      <td className="mono">{item.displayName ?? item.id}</td>
                      <td className="num">×{item.count ?? 1}</td>
                    </tr>
                  ))}
                </tbody>
              </Board>
            </div>
          )}
        </Panel>
      </div>
      )}

      {activeTab === 'staff' && (
      <div className="mt-12">
        <Panel
          title="Moderation history"
          meta={`${bans.length + mutes.length + kicks.length + warns.length} RECORDS`}
          bodyClassName=""
        >
          {bans.length + mutes.length + kicks.length + warns.length === 0 ? (
            <EmptyState className="pt-4" code="CLEAN RECORD">
              No moderation history on file.
            </EmptyState>
          ) : (
            <Rows className="max-h-72 overflow-y-auto">
              {bans.map((b) => (
                <Row key={b.id} status={b.active ? 'banned' : 'lifted'} columns="auto minmax(0,1fr) auto" className="items-center">
                  <Phase compact status={b.active ? 'banned' : 'lifted'} label={b.active ? 'Banned' : 'Ban (lifted)'} code={b.active ? 'BAN' : 'LFT'} />
                  <span className="min-w-0 text-[14px]">
                    {b.reason} <span className="readout text-ink-2">· by {b.bannedBy}</span>
                  </span>
                  {b.active ? (
                    <button type="button" disabled={busy} onClick={() => doUnban(b.playerId)} className="btn btn-secondary btn-sm">
                      Unban
                    </button>
                  ) : <span />}
                </Row>
              ))}
              {mutes.map((m) => (
                <Row key={m.id} status={m.active ? 'muted' : 'lifted'} columns="auto minmax(0,1fr)" className="items-center">
                  <Phase compact status={m.active ? 'muted' : 'lifted'} label={m.active ? 'Muted' : 'Mute (lifted)'} code={m.active ? 'MUT' : 'LFT'} />
                  <span className="min-w-0 text-[14px]">
                    {m.reason ? `${m.reason} ` : ''}<span className="readout text-ink-2">· by {m.mutedBy}</span>
                  </span>
                </Row>
              ))}
              {kicks.map((k) => (
                <Row key={k.id} status="kicked" columns="auto minmax(0,1fr)" className="items-center">
                  <Phase compact status="kicked" />
                  <span className="min-w-0 text-[14px]">
                    {k.reason} <span className="readout text-ink-2">· by {k.kickedBy}</span>
                  </span>
                </Row>
              ))}
              {warns.map((w) => (
                <Row key={w.id} status="warned" columns="auto minmax(0,1fr) auto" className="items-center">
                  <Phase compact status="warned" />
                  <span className="min-w-0 text-[14px]">
                    {w.reason} <span className="readout text-ink-2">· by {w.warnedBy}</span>
                  </span>
                  <button type="button" disabled={busy} onClick={() => doRemoveWarn(w.id)} className="btn btn-ghost btn-sm">
                    Remove
                  </button>
                </Row>
              ))}
            </Rows>
          )}
        </Panel>
      </div>
      )}

      {activeTab === 'notes' && (
      <div className="flex max-w-lg flex-col gap-12">
        <Instrument label="NOTES">
          <h3 className="section-title mb-4">Notes</h3>
          <form onSubmit={addNote} className="mb-4 flex flex-wrap items-center gap-2">
            <label htmlFor="pmp-note" className="sr-only">New note</label>
            <input
              id="pmp-note"
              value={newNote}
              onChange={(e) => setNewNote(e.target.value)}
              placeholder="Add a private admin note…"
              className="field field--sm min-w-0 flex-1"
            />
            <button type="submit" disabled={busy} className="btn btn-primary btn-sm">
              Add
            </button>
          </form>
          {notes.length === 0 ? (
            <p className="text-[13px] text-ink-2">No notes yet.</p>
          ) : (
            <Rows className="max-h-48 overflow-y-auto border-t border-rule">
              {notes.map((n) => (
                <Row key={n.id} columns="minmax(0,1fr) auto" className="!min-h-0 items-start py-2">
                  <div className="min-w-0 text-[14px]">
                    <div className="break-words">{n.text}</div>
                    <div className="readout mt-0.5 text-ink-2">· {n.authorName}</div>
                  </div>
                  <button type="button" disabled={busy} onClick={() => doRemoveNote(n.id)} className="btn btn-ghost btn-sm">
                    Remove
                  </button>
                </Row>
              ))}
            </Rows>
          )}
        </Instrument>

        {canSeeReports && (
          <Panel title="Reports" meta={`${reports.length} FILED`} bodyClassName="">
            {reports.length === 0 ? (
              <EmptyState className="pt-4" code="NO REPORTS FILED">
                No reports filed against this player.
              </EmptyState>
            ) : (
              <Rows className="max-h-64 overflow-y-auto">
                {reports.map((rep) => (
                  <Row key={rep.id} status={REPORT_STATUS[rep.status]} columns="minmax(0,1fr) auto" className="items-start py-2">
                    <div className="min-w-0 text-[14px]">
                      <span className="callsign">{rep.reporterName}</span>
                      <div className="mt-0.5 break-words text-ink-2">{rep.reason}</div>
                      <div className="readout mt-0.5 text-ink-2">{new Date(rep.timestamp).toLocaleString()}</div>
                    </div>
                    <Phase compact status={REPORT_STATUS[rep.status]} />
                  </Row>
                ))}
              </Rows>
            )}
          </Panel>
        )}
      </div>
      )}
    </div>
  );
}
