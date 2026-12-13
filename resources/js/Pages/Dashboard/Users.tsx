import { Head, useForm, router } from '@inertiajs/react';
import DashboardLayout from '@/Layouts/DashboardLayout';
import {
  ChartBand,
  Panel,
  Instrument,
  Rows,
  Row,
  RowAside,
  Board,
  StateWord,
  Callsign,
  Slug,
  EmptyState,
  FieldHead,
  Select,
  SubmitButton,
  roleCode,
} from '@/Components/Station';
import type { ModUser, ModUserSession, ModUserRole } from '@/types/minecraft';

interface Props {
  users: ModUser[];
  sessions: ModUserSession[];
}

const ROLES: ModUserRole[] = ['ADMIN', 'OPERATOR', 'MODERATOR', 'VIEWER'];

export default function Users({ users, sessions }: Props) {
  const { data, setData, post, processing, errors, reset } = useForm({
    username: '',
    password: '',
    email: '',
    role: 'VIEWER' as ModUserRole,
  });

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    post(route('dashboard.users.store'), { onSuccess: () => reset() });
  };

  const setRole = (id: string, role: ModUserRole) => {
    router.post(route('dashboard.users.role', id), { role });
  };

  const resetPassword = (id: string, username: string) => {
    if (!confirm(`Generate a new temporary password for '${username}'?`)) return;
    router.post(route('dashboard.users.password', id));
  };

  const toggleEnabled = (id: string, enabled: boolean) => {
    router.post(route(enabled ? 'dashboard.users.disable' : 'dashboard.users.enable', id));
  };

  const destroy = (id: string, username: string) => {
    if (!confirm(`Delete mod dashboard account '${username}'? This cannot be undone.`)) return;
    router.delete(route('dashboard.users.destroy', id));
  };

  const revokeSession = (sessionId: string) => {
    router.delete(route('dashboard.users.sessions.revoke', sessionId));
  };

  return (
    <DashboardLayout>
      <Head title="Users" />
      <ChartBand
        title="Mod dashboard accounts"
        kicker={`ACCOUNTS · ${users.length} USER${users.length === 1 ? '' : 'S'} · ${sessions.length} SESSION${sessions.length === 1 ? '' : 'S'}`}
        subtitle="Logins for the mod's own embedded dashboard (including the service account this app authenticates as), separate from your account on this Laravel app."
      />

      <div className="section grid gap-8 lg:grid-cols-[minmax(0,1fr)_320px]">
        <Panel title="Accounts" meta={`${users.length} ACCOUNT${users.length === 1 ? '' : 'S'}`} bodyClassName="">
          {users.length === 0 ? (
            <EmptyState code="NO ACCOUNTS" className="pt-4">No accounts found.</EmptyState>
          ) : (
            <Rows>
              {users.map((u) => (
                <Row key={u.id} columns="minmax(0,1fr)" className="items-start">
                  <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                    <StateWord tone={u.enabled ? 'ok' : 'off'} code={u.enabled ? 'ENABLED' : 'DISABLED'} />
                    <Callsign>{u.username}</Callsign>
                    <Slug title={u.role}>{roleCode(u.role)}</Slug>
                    <span className="readout text-ink-2">
                      {typeof u.lastLoginAt === 'number' && u.lastLoginAt > 0
                        ? `Last login ${new Date(u.lastLoginAt).toLocaleString()}`
                        : 'Never logged in'}
                    </span>
                  </div>
                  <RowAside>
                    <Select
                      compact
                      aria-label={`Role for ${u.username}`}
                      value={u.role}
                      onChange={(e) => setRole(u.id, e.target.value as ModUserRole)}
                      className="mono w-auto"
                    >
                      {ROLES.map((r) => (
                        <option key={r} value={r}>{r}</option>
                      ))}
                    </Select>
                    <button onClick={() => resetPassword(u.id, u.username)} className="btn btn-secondary btn-sm">
                      Reset password
                    </button>
                    <button onClick={() => toggleEnabled(u.id, u.enabled)} className="btn btn-secondary btn-sm">
                      {u.enabled ? 'Disable' : 'Enable'}
                    </button>
                    <button onClick={() => destroy(u.id, u.username)} className="btn btn-danger btn-sm">
                      Delete
                    </button>
                  </RowAside>
                </Row>
              ))}
            </Rows>
          )}
        </Panel>

        <Instrument label="CREATE ACCOUNT" className="h-fit">
          <form onSubmit={submit} className="flex flex-col gap-4">
            <h2 className="section-title">Create account</h2>
            <div>
              <FieldHead htmlFor="user-username" label="Username" fieldId="username" />
              <input
                id="user-username"
                value={data.username}
                onChange={(e) => setData('username', e.target.value)}
                aria-invalid={!!errors.username}
                className="field field--sm mono"
              />
              {errors.username && <p className="field-error">{errors.username}</p>}
            </div>

            <div>
              <FieldHead htmlFor="user-password" label="Password" fieldId="password" />
              <input
                id="user-password"
                type="password"
                value={data.password}
                onChange={(e) => setData('password', e.target.value)}
                aria-invalid={!!errors.password}
                className="field field--sm mono"
              />
              {errors.password && <p className="field-error">{errors.password}</p>}
            </div>

            <div>
              <FieldHead htmlFor="user-email" label="Email (optional)" fieldId="email" />
              <input
                id="user-email"
                type="email"
                value={data.email}
                onChange={(e) => setData('email', e.target.value)}
                className="field field--sm"
              />
            </div>

            <div>
              <FieldHead htmlFor="user-role" label="Role" fieldId="role" />
              <Select
                id="user-role"
                compact
                value={data.role}
                onChange={(e) => setData('role', e.target.value as ModUserRole)}
                className="mono"
              >
                {ROLES.map((r) => (
                  <option key={r} value={r}>{r}</option>
                ))}
              </Select>
            </div>

            <SubmitButton pending={processing} pendingLabel="Creating" className="btn btn-primary btn-block">
              Create
            </SubmitButton>
          </form>
        </Instrument>
      </div>

      <Panel
        as="section"
        className="section"
        title="Active sessions"
        meta={`${sessions.length} SESSION${sessions.length === 1 ? '' : 'S'}`}
        bodyClassName=""
      >
        {sessions.length === 0 ? (
          <EmptyState code="NO ACTIVE SESSIONS" className="pt-4">No active sessions.</EmptyState>
        ) : (
          <Board density="compact" minWidth={560}>
            <thead>
              <tr>
                <th scope="col">User</th>
                <th scope="col">Role</th>
                <th scope="col">Last active</th>
                <th scope="col">IP address</th>
                <th scope="col"><span className="sr-only">Actions</span></th>
              </tr>
            </thead>
            <tbody>
              {sessions.map((s) => (
                <tr key={s.sessionId} data-status="online">
                  <td><Callsign>{s.username}</Callsign></td>
                  <td><Slug title={s.role}>{roleCode(s.role)}</Slug></td>
                  <td className="mono text-[13px] text-ink-2">{new Date(s.lastAccessAt).toLocaleString()}</td>
                  <td className="mono text-[13px] text-ink-2">{s.ipAddress}</td>
                  <td className="text-right">
                    <button onClick={() => revokeSession(s.sessionId)} className="btn btn-danger btn-sm">
                      Revoke
                    </button>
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
