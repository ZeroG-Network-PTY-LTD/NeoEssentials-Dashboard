import { useState } from 'react';
import { Head, useForm, router } from '@inertiajs/react';
import DashboardLayout from '@/Layouts/DashboardLayout';
import PageHeading from '@/Components/Dashboard/PageHeading';
import {
  Panel,
  Instrument,
  Rows,
  Row,
  RowAside,
  Callsign,
  Coords,
  EmptyState,
  FieldHead,
  SubmitButton,
  Switchbank,
} from '@/Components/Station';
import type { Warp, PlayerWarpGroup } from '@/types/minecraft';

interface Props {
  warps: Warp[];
  playerWarps: PlayerWarpGroup[];
}

export default function Warps({ warps, playerWarps }: Props) {
  const [tab, setTab] = useState<'server' | 'player'>('server');
  const [expanded, setExpanded] = useState<Set<string>>(new Set());

  const { data, setData, post, processing, errors, reset } = useForm({
    name: '',
    world: 'minecraft:overworld',
    x: '',
    y: '',
    z: '',
  });

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    post(route('dashboard.warps.store'), { onSuccess: () => reset() });
  };

  const destroy = (name: string) => {
    if (!confirm(`Delete warp '${name}'?`)) return;
    router.delete(route('dashboard.warps.destroy', name));
  };

  const destroyPlayerWarp = (uuid: string, name: string, ownerName: string) => {
    if (!confirm(`Delete ${ownerName}'s warp '${name}'?`)) return;
    router.delete(route('dashboard.warps.players.destroy', [uuid, name]));
  };

  const toggleExpanded = (uuid: string) => {
    setExpanded((prev) => {
      const next = new Set(prev);
      if (next.has(uuid)) next.delete(uuid);
      else next.add(uuid);
      return next;
    });
  };

  return (
    <DashboardLayout>
      <Head title="Warps" />
      <PageHeading
        title="Warps"
        kicker={tab === 'server' ? 'WARPS · SERVER' : 'WARPS · PLAYER'}
        count={tab === 'server' ? warps.length : playerWarps.length}
        subtitle="Named teleport points on the server."
      />

      <Switchbank<'server' | 'player'>
        label="Warp list"
        className="mb-8"
        value={tab}
        onChange={setTab}
        options={[
          { value: 'server', label: 'Server warps' },
          { value: 'player', label: 'Player warps' },
        ]}
      />

      {tab === 'player' && (
        <Panel
          title="Player warps"
          meta={`${playerWarps.length} PLAYER${playerWarps.length === 1 ? '' : 'S'} WITH WARPS`}
          bodyClassName=""
        >
          {playerWarps.length === 0 ? (
            <EmptyState className="pt-4">No players have created warps yet.</EmptyState>
          ) : (
            <Rows>
              {playerWarps.map((group) => {
                const isOpen = expanded.has(group.uuid);
                return (
                  <li key={group.uuid} className="border-b border-rule">
                    <button
                      type="button"
                      onClick={() => toggleExpanded(group.uuid)}
                      aria-expanded={isOpen}
                      className="flex min-h-[56px] w-full items-center gap-3 px-4 py-3 text-left transition-colors hover:bg-panel-2 hover:shadow-[inset_3px_0_0_var(--accent)] focus-visible:outline-offset-[-2px]"
                    >
                      <span className="mono w-4 text-ink-2" aria-hidden="true">
                        {isOpen ? '↓' : '→'}
                      </span>
                      <Callsign className="flex-1">{group.name}</Callsign>
                      <span className="readout text-ink-2">
                        {group.warpCount} WARP{group.warpCount === 1 ? '' : 'S'}
                      </span>
                    </button>

                    {isOpen && (
                      <Rows className="ml-8 mb-2">
                        {group.warps.map((warp) => (
                          <Row key={warp.name} columns="minmax(0,1fr) auto" className="last:border-b-0">
                            <div className="min-w-0">
                              <Callsign className="block truncate">{warp.name}</Callsign>
                              <span className="flex flex-wrap items-baseline gap-x-3 text-[13px] text-ink-2">
                                <Coords
                                  x={Math.round(warp.x)}
                                  y={Math.round(warp.y)}
                                  z={Math.round(warp.z)}
                                  world={warp.world.replace('minecraft:', '')}
                                />
                                <span className="readout">{new Date(warp.timestamp).toLocaleDateString()}</span>
                              </span>
                            </div>
                            <RowAside>
                              <button
                                onClick={() => destroyPlayerWarp(group.uuid, warp.name, group.name)}
                                className="btn btn-danger btn-sm"
                              >
                                Delete
                              </button>
                            </RowAside>
                          </Row>
                        ))}
                      </Rows>
                    )}
                  </li>
                );
              })}
            </Rows>
          )}
        </Panel>
      )}

      {tab === 'server' && (
        <div className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_320px]">
          <Panel title="Server warps" meta={`${warps.length} WARP${warps.length === 1 ? '' : 'S'}`} bodyClassName="">
            {warps.length === 0 ? (
              <EmptyState code="0 WARPS SET" className="pt-4">No warps yet.</EmptyState>
            ) : (
              <Rows>
                {warps.map((warp) => (
                  <Row key={warp.name} columns="minmax(0,1fr) auto">
                    <div className="min-w-0">
                      <Callsign className="block truncate">{warp.name}</Callsign>
                      <span className="flex flex-wrap items-baseline gap-x-3 text-[13px] text-ink-2">
                        <Coords
                          x={Math.round(warp.x)}
                          y={Math.round(warp.y)}
                          z={Math.round(warp.z)}
                          world={warp.dimension.replace('minecraft:', '')}
                        />
                        <span>by {warp.createdBy}</span>
                      </span>
                    </div>
                    <RowAside>
                      <button onClick={() => destroy(warp.name)} className="btn btn-danger btn-sm">
                        Delete
                      </button>
                    </RowAside>
                  </Row>
                ))}
              </Rows>
            )}
          </Panel>

          <Instrument label="CREATE WARP" className="h-fit">
            <form onSubmit={submit} className="flex flex-col gap-4">
              <h2 className="section-title">Create warp</h2>
              <div>
                <FieldHead htmlFor="warp-name" label="Name" fieldId="name" />
                <input
                  id="warp-name"
                  value={data.name}
                  onChange={(e) => setData('name', e.target.value)}
                  aria-invalid={!!errors.name}
                  className="field field--sm mono"
                />
                {errors.name && <p className="field-error">{errors.name}</p>}
              </div>

              <div>
                <FieldHead htmlFor="warp-world" label="World" fieldId="world" />
                <input
                  id="warp-world"
                  value={data.world}
                  onChange={(e) => setData('world', e.target.value)}
                  aria-invalid={!!errors.world}
                  className="field field--sm mono"
                />
                {errors.world && <p className="field-error">{errors.world}</p>}
              </div>

              <div className="grid grid-cols-3 gap-2">
                {(['x', 'y', 'z'] as const).map((axis) => (
                  <div key={axis}>
                    <FieldHead htmlFor={`warp-${axis}`} label={axis.toUpperCase()} />
                    <input
                      id={`warp-${axis}`}
                      type="number"
                      value={data[axis]}
                      onChange={(e) => setData(axis, e.target.value)}
                      aria-invalid={!!errors[axis]}
                      className="field field--sm mono"
                    />
                    {errors[axis] && <p className="field-error">{errors[axis]}</p>}
                  </div>
                ))}
              </div>

              <SubmitButton pending={processing} pendingLabel="Creating" className="btn btn-primary btn-block">
                Create
              </SubmitButton>
            </form>
          </Instrument>
        </div>
      )}
    </DashboardLayout>
  );
}
