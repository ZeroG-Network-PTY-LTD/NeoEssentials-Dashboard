import { useState } from 'react';
import { Head, useForm, router, usePage } from '@inertiajs/react';
import DashboardLayout from '@/Layouts/DashboardLayout';
import {
  ChartBand,
  Panel,
  Instrument,
  Well,
  Rows,
  Row,
  RowAside,
  Callsign,
  Slug,
  Presence,
  PlayerHead,
  Notice,
  EmptyState,
  FieldHead,
  Select,
  SubmitButton,
} from '@/Components/Station';
import type {
  PermissionGroup,
  PermissionOverview,
  PermissionUser,
  PermissionUserLookupResult,
  PermissionNodeCategory,
} from '@/types/minecraft';
import type { PageProps } from '@/types';

interface Props {
  overview: PermissionOverview;
  groups: PermissionGroup[];
  users: PermissionUser[];
  aliases: Record<string, string>;
  nodeCatalog: PermissionNodeCategory[];
  lookupQuery: string | null;
  lookupResult: PermissionUserLookupResult | null;
}

/** Datalist-backed free-text input: lets you type any node, but suggests known ones as you type. */
function NodeInput({
  value,
  onChange,
  placeholder,
  id,
}: {
  value: string;
  onChange: (v: string) => void;
  placeholder: string;
  id?: string;
}) {
  return (
    <input
      id={id}
      list="permission-node-catalog"
      value={value}
      onChange={(e) => onChange(e.target.value)}
      placeholder={placeholder}
      aria-label={id ? undefined : 'Permission node'}
      className="field field--sm mono min-w-0 flex-1"
    />
  );
}

/**
 * Renders a flat node list clustered under the nodeCatalog's category headings: anything not
 * found in the catalog (a node from an addon plugin, a typo, ...) still shows under "Other"
 * rather than being silently dropped. Much easier to scan than one long wrapped line of raw
 * strings once a group/user has more than a handful of nodes.
 */
function PermissionPills({
  permissions,
  catalog,
  onRemove,
}: {
  permissions: string[];
  catalog: PermissionNodeCategory[];
  onRemove?: (node: string) => void;
}) {
  if (permissions.length === 0) {
    return <p className="text-sm text-ink-2">No individual permissions set.</p>;
  }

  const nodeInfo = new Map<string, { description: string; category: string }>();
  catalog.forEach((cat) => {
    cat.permissions.forEach((p) => {
      nodeInfo.set(p.node, { description: p.description, category: cat.category });
    });
  });

  const grouped = new Map<string, string[]>();
  permissions.forEach((p) => {
    const category = nodeInfo.get(p)?.category ?? 'Other';
    if (!grouped.has(category)) grouped.set(category, []);
    grouped.get(category)!.push(p);
  });

  return (
    <div className="flex flex-col gap-3">
      {Array.from(grouped.entries()).map(([category, nodes]) => (
        <div key={category}>
          <div className="run-label mb-2 text-[13px] font-semibold text-ink-2">
            {category}
            <span className="readout font-normal">{nodes.length}</span>
          </div>
          <ul className="flex flex-wrap gap-1.5">
            {nodes.map((p) => (
              <li
                key={p}
                title={nodeInfo.get(p)?.description}
                className="mono inline-flex items-center gap-1 rounded-[2px] border border-rule-strong bg-bg-deep py-0.5 pl-2 pr-0.5 text-[12px]"
              >
                {p}
                {onRemove ? (
                  <button
                    type="button"
                    onClick={() => onRemove(p)}
                    aria-label={`Remove ${p}`}
                    className="relative flex h-5 w-5 items-center justify-center text-ink-2 transition-colors after:absolute after:-inset-3 hover:bg-panel-2 hover:text-danger"
                  >
                    &times;
                  </button>
                ) : (
                  <span className="pr-1.5" />
                )}
              </li>
            ))}
          </ul>
        </div>
      ))}
    </div>
  );
}

function Disclosure({ open }: { open: boolean }) {
  return (
    <span className="mono w-4 shrink-0 text-ink-2" aria-hidden="true">
      {open ? '↓' : '→'}
    </span>
  );
}

const DISCLOSURE_BUTTON =
  'flex min-h-[56px] w-full flex-wrap items-center gap-x-3 gap-y-1 px-4 py-3 text-left transition-colors hover:bg-panel-2 hover:shadow-[inset_3px_0_0_var(--accent)] focus-visible:outline-offset-[-2px]';

export default function Permissions({ overview, groups, users, aliases, nodeCatalog, lookupQuery, lookupResult }: Props) {
  const { props } = usePage<PageProps>();
  const isAdmin = props.auth.user.role === 'admin';
  const [newPerm, setNewPerm] = useState<Record<string, string>>({});
  const [renaming, setRenaming] = useState<Record<string, string>>({});
  const [editingInherits, setEditingInherits] = useState<Record<string, boolean>>({});
  const [lookupInput, setLookupInput] = useState(lookupQuery ?? '');
  const [expandedGroups, setExpandedGroups] = useState<Record<string, boolean>>({});
  const [expandedUsers, setExpandedUsers] = useState<Record<string, boolean>>({});

  const groupForm = useForm({ name: '', prefix: '', suffix: '', isDefault: false as boolean, priority: 0, inherits: [] as string[] });
  const aliasForm = useForm({ alias: '', canonical: '' });

  const toggleGroupExpanded = (name: string) => setExpandedGroups((s) => ({ ...s, [name]: !s[name] }));
  const toggleUserExpanded = (username: string) => setExpandedUsers((s) => ({ ...s, [username]: !s[username] }));

  const createGroup = (e: React.FormEvent) => {
    e.preventDefault();
    groupForm.post(route('dashboard.permissions.groups.store'), { onSuccess: () => groupForm.reset() });
  };

  const deleteGroup = (name: string) => {
    if (!confirm(`Delete group '${name}'?`)) return;
    router.delete(route('dashboard.permissions.groups.destroy', name));
  };

  const startRename = (name: string) => setRenaming((s) => ({ ...s, [name]: name }));
  const cancelRename = (name: string) => setRenaming((s) => { const next = { ...s }; delete next[name]; return next; });
  const submitRename = (name: string) => {
    const newName = (renaming[name] ?? '').trim();
    if (!newName || newName === name) { cancelRename(name); return; }
    router.post(route('dashboard.permissions.groups.rename', name), { newName }, {
      preserveScroll: true,
      onSuccess: () => cancelRename(name),
    });
  };

  const setGroupField = (name: string, field: 'prefix' | 'suffix' | 'priority' | 'isDefault', value: string | number | boolean) => {
    router.put(route('dashboard.permissions.groups.update', name), { [field]: value }, { preserveScroll: true });
  };

  const toggleInherit = (group: PermissionGroup, parent: string) => {
    const current = new Set(group.inherits);
    if (current.has(parent)) current.delete(parent); else current.add(parent);
    router.put(route('dashboard.permissions.groups.update', group.name), { inherits: Array.from(current) }, { preserveScroll: true });
  };

  const addGroupPermission = (group: string) => {
    const permission = newPerm[`group:${group}`];
    if (!permission) return;
    router.post(route('dashboard.permissions.groups.permissions.add', group), { permission }, {
      preserveScroll: true,
      onSuccess: () => setNewPerm((s) => ({ ...s, [`group:${group}`]: '' })),
    });
  };

  const removeGroupPermission = (group: string, permission: string) => {
    router.delete(route('dashboard.permissions.groups.permissions.remove', [group, permission]), { preserveScroll: true });
  };

  const addUserPermission = (username: string) => {
    const permission = newPerm[`user:${username}`];
    if (!permission) return;
    router.post(route('dashboard.permissions.users.permissions.add', username), { permission }, {
      preserveScroll: true,
      onSuccess: () => setNewPerm((s) => ({ ...s, [`user:${username}`]: '' })),
    });
  };

  const removeUserPermission = (username: string, permission: string) => {
    router.delete(route('dashboard.permissions.users.permissions.remove', [username, permission]), { preserveScroll: true });
  };

  const setUserGroup = (username: string, group: string) => {
    router.post(route('dashboard.permissions.users.group', username), { group }, { preserveScroll: true });
  };

  const runLookup = (e: React.FormEvent) => {
    e.preventDefault();
    const q = lookupInput.trim();
    if (!q) return;
    router.get(route('dashboard.permissions.index'), { lookup: q }, {
      preserveState: true,
      preserveScroll: true,
      only: ['lookupQuery', 'lookupResult'],
    });
  };

  const createAlias = (e: React.FormEvent) => {
    e.preventDefault();
    aliasForm.post(route('dashboard.permissions.aliases.store'), { onSuccess: () => aliasForm.reset() });
  };

  const deleteAlias = (alias: string) => {
    router.delete(route('dashboard.permissions.aliases.destroy', alias), { preserveScroll: true });
  };

  const reload = () => router.post(route('dashboard.permissions.reload'), {}, { preserveScroll: true });

  return (
    <DashboardLayout>
      <Head title="Permissions" />

      <ChartBand
        title="Permissions"
        kicker={`${overview.systemType} · ${overview.totalGroups} GROUPS · ${overview.totalUsers} ONLINE USERS`.toUpperCase()}
        aside={
          isAdmin && !overview.usingExternal && (
            <button onClick={reload} className="btn btn-secondary btn-sm">
              Reload
            </button>
          )
        }
      />

      <datalist id="permission-node-catalog">
        {nodeCatalog.flatMap((cat) =>
          cat.permissions.map((p) => (
            <option key={p.node} value={p.node}>
              {p.description}
            </option>
          )),
        )}
      </datalist>

      {overview.usingExternal && (
        <Notice tone="hold" code="EXTERNAL">
          Management disabled while an external permission plugin is active.
        </Notice>
      )}

      {!overview.usingExternal && (
        <div>
          <div className="section grid gap-8 lg:grid-cols-[minmax(0,1fr)_320px]">
            <Panel title="Groups" meta={`${groups.length} GROUP${groups.length === 1 ? '' : 'S'}`} bodyClassName="">
              {groups.length === 0 ? (
                <EmptyState code="NO GROUPS" className="pt-4">No groups configured.</EmptyState>
              ) : (
                <ul className="rows">
                  {groups.map((g) => {
                    const open = !!expandedGroups[g.name];
                    return (
                      <li key={g.name} className="border-b border-rule">
                        <button
                          type="button"
                          onClick={() => toggleGroupExpanded(g.name)}
                          aria-expanded={open}
                          className={DISCLOSURE_BUTTON}
                        >
                          <Disclosure open={open} />
                          <Callsign>{g.name}</Callsign>
                          {g.isDefault && <Slug>Default</Slug>}
                          {(g.prefix || g.suffix) && (
                            <span className="mono text-[12px] text-ink-2">
                              {g.prefix}{g.suffix}
                            </span>
                          )}
                          <span className="readout ml-auto flex items-center gap-3 text-ink-2">
                            <span>{g.permissionCount} NODE{g.permissionCount === 1 ? '' : 'S'}</span>
                            {isAdmin && <span>PRI {g.priority}</span>}
                          </span>
                        </button>

                        {open && (
                          <div className="flex flex-col gap-4 px-4 pb-5 pl-11">
                            <div className="flex flex-wrap items-center gap-2">
                              {renaming[g.name] !== undefined ? (
                                <>
                                  <input
                                    value={renaming[g.name]}
                                    onChange={(e) => setRenaming((s) => ({ ...s, [g.name]: e.target.value }))}
                                    aria-label={`New name for ${g.name}`}
                                    className="field field--sm mono w-48"
                                    autoFocus
                                  />
                                  <button onClick={() => submitRename(g.name)} className="btn btn-primary btn-sm">
                                    Save
                                  </button>
                                  <button onClick={() => cancelRename(g.name)} className="btn btn-secondary btn-sm">
                                    Cancel
                                  </button>
                                </>
                              ) : (
                                isAdmin && (
                                  <button onClick={() => startRename(g.name)} className="btn btn-ghost btn-sm">
                                    Rename group
                                  </button>
                                )
                              )}
                              {isAdmin && (
                                <button onClick={() => deleteGroup(g.name)} className="btn btn-danger btn-sm ml-auto">
                                  Delete group
                                </button>
                              )}
                            </div>

                            {isAdmin && (
                              <Well className="flex flex-wrap items-end gap-4 !p-3">
                                <label className="flex flex-col gap-1">
                                  <span className="field-label">Prefix</span>
                                  <input
                                    defaultValue={g.prefix}
                                    onBlur={(e) => {
                                      if (e.target.value !== g.prefix) setGroupField(g.name, 'prefix', e.target.value);
                                    }}
                                    className="field field--sm mono w-28"
                                  />
                                </label>
                                <label className="flex flex-col gap-1">
                                  <span className="field-label">Suffix</span>
                                  <input
                                    defaultValue={g.suffix}
                                    onBlur={(e) => {
                                      if (e.target.value !== g.suffix) setGroupField(g.name, 'suffix', e.target.value);
                                    }}
                                    className="field field--sm mono w-28"
                                  />
                                </label>
                                <label className="flex flex-col gap-1">
                                  <span className="field-label">Priority</span>
                                  <input
                                    type="number"
                                    defaultValue={g.priority}
                                    onBlur={(e) => {
                                      const v = parseInt(e.target.value, 10);
                                      if (!Number.isNaN(v) && v !== g.priority) setGroupField(g.name, 'priority', v);
                                    }}
                                    className="field field--sm mono w-24"
                                  />
                                </label>
                                <label className="flex min-h-[40px] items-center gap-2 text-sm">
                                  <input
                                    type="checkbox"
                                    defaultChecked={g.isDefault}
                                    onChange={(e) => {
                                      if (e.target.checked) setGroupField(g.name, 'isDefault', true);
                                      else e.target.checked = true; // "default" can only move to another group, not be unset directly
                                    }}
                                  />
                                  Default group
                                </label>
                                <button
                                  type="button"
                                  onClick={() => setEditingInherits((s) => ({ ...s, [g.name]: !s[g.name] }))}
                                  aria-expanded={!!editingInherits[g.name]}
                                  className="btn btn-ghost btn-sm"
                                >
                                  Inherits <span className="readout">({g.inherits.length})</span>
                                </button>
                              </Well>
                            )}

                            {editingInherits[g.name] && (
                              <Well className="flex flex-wrap gap-x-4 gap-y-2 !p-3">
                                {groups.filter((other) => other.name !== g.name).map((other) => (
                                  <label key={other.name} className="flex items-center gap-2 text-sm">
                                    <input
                                      type="checkbox"
                                      checked={g.inherits.includes(other.name)}
                                      onChange={() => toggleInherit(g, other.name)}
                                    />
                                    <span className="mono">{other.name}</span>
                                  </label>
                                ))}
                                {groups.length <= 1 && <span className="text-sm text-ink-2">No other groups to inherit from.</span>}
                              </Well>
                            )}

                            <PermissionPills
                              permissions={g.permissions ?? []}
                              catalog={nodeCatalog}
                              onRemove={isAdmin ? (p) => removeGroupPermission(g.name, p) : undefined}
                            />
                            {isAdmin && (
                              <div className="flex gap-2">
                                <NodeInput
                                  value={newPerm[`group:${g.name}`] ?? ''}
                                  onChange={(v) => setNewPerm((s) => ({ ...s, [`group:${g.name}`]: v }))}
                                  placeholder="neoessentials.node"
                                />
                                <button onClick={() => addGroupPermission(g.name)} className="btn btn-primary btn-sm">
                                  Add
                                </button>
                              </div>
                            )}
                          </div>
                        )}
                      </li>
                    );
                  })}
                </ul>
              )}
            </Panel>

            {isAdmin && (
              <Instrument label="CREATE GROUP" className="h-fit">
                <form onSubmit={createGroup} className="flex flex-col gap-4">
                  <h2 className="section-title">Create group</h2>
                  <div>
                    <FieldHead htmlFor="group-name" label="Name" fieldId="name" />
                    <input
                      id="group-name"
                      value={groupForm.data.name}
                      onChange={(e) => groupForm.setData('name', e.target.value)}
                      className="field field--sm mono"
                    />
                  </div>
                  <div>
                    <FieldHead htmlFor="group-prefix" label="Prefix" fieldId="prefix" />
                    <input
                      id="group-prefix"
                      value={groupForm.data.prefix}
                      onChange={(e) => groupForm.setData('prefix', e.target.value)}
                      className="field field--sm mono"
                    />
                  </div>
                  <div>
                    <FieldHead htmlFor="group-suffix" label="Suffix" fieldId="suffix" />
                    <input
                      id="group-suffix"
                      value={groupForm.data.suffix}
                      onChange={(e) => groupForm.setData('suffix', e.target.value)}
                      className="field field--sm mono"
                    />
                  </div>
                  <div>
                    <FieldHead htmlFor="group-priority" label="Priority" fieldId="priority" />
                    <input
                      id="group-priority"
                      type="number"
                      value={groupForm.data.priority}
                      onChange={(e) => groupForm.setData('priority', parseInt(e.target.value, 10) || 0)}
                      className="field field--sm mono"
                    />
                  </div>
                  <label className="flex items-center gap-2 text-sm">
                    <input
                      type="checkbox"
                      checked={groupForm.data.isDefault}
                      onChange={(e) => groupForm.setData('isDefault', e.target.checked)}
                    />
                    Make default group
                  </label>
                  <SubmitButton pending={groupForm.processing} pendingLabel="Creating" className="btn btn-primary btn-block">
                    Create
                  </SubmitButton>
                </form>
              </Instrument>
            )}
          </div>

          <Panel
            className="section"
            title="Online users"
            meta={`${users.length} ONLINE`}
            bodyClassName=""
          >
            {users.length === 0 ? (
              <EmptyState code="NO PLAYERS ONLINE" className="pt-4">No players online.</EmptyState>
            ) : (
              <ul className="rows">
                {users.map((u) => {
                  const open = !!expandedUsers[u.username];
                  return (
                    <li key={u.username} className="border-b border-rule">
                      <button
                        type="button"
                        onClick={() => toggleUserExpanded(u.username)}
                        aria-expanded={open}
                        className={DISCLOSURE_BUTTON}
                      >
                        <Disclosure open={open} />
                        <PlayerHead uuid={u.uuid} name={u.username} size={20} />
                        <Callsign>{u.username}</Callsign>
                        <span className="ml-auto flex items-center gap-3">
                          <span className="readout text-ink-2">
                            {(u.permissions ?? []).length} NODE{(u.permissions ?? []).length === 1 ? '' : 'S'}
                          </span>
                          <Slug title="Group">{u.group}</Slug>
                        </span>
                      </button>

                      {open && (
                        <div className="flex flex-col gap-4 px-4 pb-5 pl-11">
                          {isAdmin && (
                            <label className="flex items-center gap-3">
                              <span className="field-label">Group</span>
                              <Select
                                compact
                                value={u.group}
                                onChange={(e) => setUserGroup(u.username, e.target.value)}
                                className="mono w-auto"
                              >
                                {groups.map((g) => (
                                  <option key={g.name} value={g.name}>{g.name}</option>
                                ))}
                              </Select>
                            </label>
                          )}
                          <PermissionPills
                            permissions={u.permissions ?? []}
                            catalog={nodeCatalog}
                            onRemove={isAdmin ? (p) => removeUserPermission(u.username, p) : undefined}
                          />
                          {isAdmin && (
                            <div className="flex gap-2">
                              <NodeInput
                                value={newPerm[`user:${u.username}`] ?? ''}
                                onChange={(v) => setNewPerm((s) => ({ ...s, [`user:${u.username}`]: v }))}
                                placeholder="neoessentials.node"
                              />
                              <button onClick={() => addUserPermission(u.username)} className="btn btn-primary btn-sm">
                                Add
                              </button>
                            </div>
                          )}
                        </div>
                      )}
                    </li>
                  );
                })}
              </ul>
            )}
          </Panel>

          {isAdmin && (
            <Instrument label="PLAYER LOOKUP" className="section">
              <h2 className="section-title mb-4">Manage another player</h2>
              <form onSubmit={runLookup} className="flex gap-2">
                <input
                  value={lookupInput}
                  onChange={(e) => setLookupInput(e.target.value)}
                  placeholder="Username (online or offline)"
                  aria-label="Username"
                  className="field field--sm mono min-w-0 flex-1"
                />
                <button type="submit" className="btn btn-primary btn-sm">
                  Look up
                </button>
              </form>

              {lookupQuery && (
                <div className="mt-5 border-t border-rule pt-4">
                  {!lookupResult?.success ? (
                    <Notice tone="err">
                      {lookupResult?.message ?? `Could not find a player named '${lookupQuery}'.`}
                    </Notice>
                  ) : (
                    <div className="flex flex-col gap-4">
                      <div className="flex flex-wrap items-center gap-3">
                        {lookupResult.uuid && <PlayerHead uuid={lookupResult.uuid} size={20} name={lookupResult.username} />}
                        <Callsign>{lookupResult.username}</Callsign>
                        <Presence online={!!lookupResult.online} />
                        <Select
                          compact
                          aria-label="Group"
                          value={lookupResult.group}
                          onChange={(e) => setUserGroup(lookupResult.username!, e.target.value)}
                          className="mono w-auto"
                        >
                          {groups.map((g) => (
                            <option key={g.name} value={g.name}>{g.name}</option>
                          ))}
                        </Select>
                      </div>
                      <PermissionPills
                        permissions={lookupResult.permissions ?? []}
                        catalog={nodeCatalog}
                        onRemove={(p) => removeUserPermission(lookupResult.username!, p)}
                      />
                      <div className="flex gap-2">
                        <NodeInput
                          value={newPerm[`user:${lookupResult.username}`] ?? ''}
                          onChange={(v) => setNewPerm((s) => ({ ...s, [`user:${lookupResult.username}`]: v }))}
                          placeholder="neoessentials.node"
                        />
                        <button onClick={() => addUserPermission(lookupResult.username!)} className="btn btn-primary btn-sm">
                          Add
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              )}
            </Instrument>
          )}

          <div className="section grid gap-8 lg:grid-cols-[minmax(0,1fr)_320px]">
            <Panel
              title="Permission aliases"
              meta={`${Object.entries(aliases).length} ALIAS${Object.entries(aliases).length === 1 ? '' : 'ES'}`}
              bodyClassName=""
            >
              {Object.entries(aliases).length === 0 ? (
                <EmptyState code="NO ALIASES" className="pt-4">No aliases configured.</EmptyState>
              ) : (
                <Rows>
                  {Object.entries(aliases).map(([alias, canonical]) => (
                    <Row key={alias} columns="minmax(0,1fr) auto">
                      <span className="mono break-all text-[13px]">
                        {alias} <span className="text-ink-2">&rarr;</span> {canonical}
                      </span>
                      {isAdmin ? (
                        <RowAside>
                          <button onClick={() => deleteAlias(alias)} className="btn btn-danger btn-sm">
                            Delete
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

            {isAdmin && (
              <Instrument label="ADD ALIAS" className="h-fit">
                <form onSubmit={createAlias} className="flex flex-col gap-4">
                  <h2 className="section-title">Add alias</h2>
                  <div>
                    <FieldHead htmlFor="alias-alias" label="Alias" fieldId="alias" />
                    <input
                      id="alias-alias"
                      value={aliasForm.data.alias}
                      onChange={(e) => aliasForm.setData('alias', e.target.value)}
                      className="field field--sm mono"
                    />
                  </div>
                  <div>
                    <FieldHead htmlFor="alias-canonical" label="Canonical node" fieldId="canonical" />
                    <div className="flex">
                      <NodeInput
                        id="alias-canonical"
                        value={aliasForm.data.canonical}
                        onChange={(v) => aliasForm.setData('canonical', v)}
                        placeholder=""
                      />
                    </div>
                  </div>
                  <SubmitButton pending={aliasForm.processing} pendingLabel="Adding" className="btn btn-primary btn-block">
                    Add
                  </SubmitButton>
                </form>
              </Instrument>
            )}
          </div>
        </div>
      )}
    </DashboardLayout>
  );
}
