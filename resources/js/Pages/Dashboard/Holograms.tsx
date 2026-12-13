import { useState } from 'react';
import { Head, useForm, router } from '@inertiajs/react';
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
  Coords,
  EmptyState,
  FieldHead,
  SubmitButton,
} from '@/Components/Station';
import type { Hologram, HologramStats } from '@/types/minecraft';

interface Props {
  holograms: Hologram[];
  stats: HologramStats;
}

const emptyForm = {
  id: '',
  world: 'minecraft:overworld',
  x: '',
  y: '',
  z: '',
  visible: true as boolean,
  lines: ['Line 1'],
};

export default function Holograms({ holograms, stats }: Props) {
  const [editingId, setEditingId] = useState<string | null>(null);
  const { data, setData, post, put, processing, errors, reset } = useForm(emptyForm);

  const startCreate = () => {
    setEditingId(null);
    reset();
  };

  const startEdit = (h: Hologram) => {
    setEditingId(h.id);
    setData({
      id: h.id,
      world: h.world,
      x: String(h.x),
      y: String(h.y),
      z: String(h.z),
      visible: h.visible,
      lines: h.lines && h.lines.length > 0 ? h.lines.map((l) => l.text) : ['Line 1'],
    });
  };

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    if (editingId) {
      put(route('dashboard.holograms.update', editingId), { onSuccess: () => startCreate() });
    } else {
      // The backend now despawns-and-replaces in place on an id collision (fixed earlier this
      // session, nothing orphans), but from the user's side it's still silent data loss: an
      // existing hologram's position/text/visibility vanishes with zero warning, unlike destroy()
      // just below, which always confirms first.
      if (holograms.some((h) => h.id === data.id) && !confirm(`A hologram named '${data.id}' already exists. Replace it?`)) {
        return;
      }
      post(route('dashboard.holograms.store'), { onSuccess: () => startCreate() });
    }
  };

  const destroy = (id: string) => {
    if (!confirm(`Delete hologram '${id}'?`)) return;
    router.delete(route('dashboard.holograms.destroy', id));
    if (editingId === id) startCreate();
  };

  const toggleVisible = (id: string) => {
    router.post(route('dashboard.holograms.visible', id), {}, { preserveScroll: true });
  };

  const setLine = (i: number, text: string) => {
    const lines = [...data.lines];
    lines[i] = text;
    setData('lines', lines);
  };

  const addLine = () => setData('lines', [...data.lines, '']);
  const removeLine = (i: number) => setData('lines', data.lines.filter((_, idx) => idx !== i));

  return (
    <DashboardLayout>
      <Head title="Holograms" />
      <ChartBand
        title="Holograms"
        kicker={`HOLOGRAMS · ${stats.total} TOTAL · ${stats.visible} VISIBLE · ${stats.animated} ANIMATED · ${stats.shopHolograms} SHOP`}
      />

      <div className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_340px]">
        <Panel
          title="Placed holograms"
          meta={`${holograms.length} HOLOGRAM${holograms.length === 1 ? '' : 'S'}`}
          bodyClassName=""
        >
          {holograms.length === 0 ? (
            <EmptyState code="NO HOLOGRAMS" className="pt-4">No holograms yet.</EmptyState>
          ) : (
            <Rows>
              {holograms.map((h) => (
                <Row
                  key={h.id}
                  columns="minmax(0,1fr) auto"
                  className={editingId === h.id ? 'shadow-[inset_3px_0_0_var(--accent)]' : ''}
                >
                  <div className="min-w-0">
                    <Callsign className="block truncate">{h.id}</Callsign>
                    <Coords
                      x={Math.round(h.x)}
                      y={Math.round(h.y)}
                      z={Math.round(h.z)}
                      world={(h.world ?? '').replace('minecraft:', '')}
                      className="text-[13px] text-ink-2"
                    />
                  </div>
                  <RowAside>
                    <Phase
                      compact
                      status={h.visible ? 'online' : 'offline'}
                      label={h.visible ? 'Visible' : 'Hidden'}
                      code={h.visible ? 'VIS' : 'HID'}
                    />
                    <button onClick={() => toggleVisible(h.id)} className="btn btn-ghost btn-sm">
                      {h.visible ? 'Hide' : 'Show'}
                    </button>
                    <button onClick={() => startEdit(h)} className="btn btn-secondary btn-sm">
                      Edit
                    </button>
                    <button onClick={() => destroy(h.id)} className="btn btn-danger btn-sm">
                      Delete
                    </button>
                  </RowAside>
                </Row>
              ))}
            </Rows>
          )}
        </Panel>

        <Instrument label={editingId ? 'EDIT HOLOGRAM' : 'CREATE HOLOGRAM'} className="h-fit">
          <form onSubmit={submit} className="flex flex-col gap-4">
            <h2 className="section-title">{editingId ? `Edit '${editingId}'` : 'Create hologram'}</h2>

            {!editingId && (
              <div>
                <FieldHead htmlFor="holo-id" label="ID" fieldId="id" />
                <input
                  id="holo-id"
                  value={data.id}
                  onChange={(e) => setData('id', e.target.value)}
                  aria-invalid={!!errors.id}
                  className="field field--sm mono"
                />
                {errors.id && <p className="field-error">{errors.id}</p>}
              </div>
            )}

            <div>
              <FieldHead htmlFor="holo-world" label="World" fieldId="world" />
              <input
                id="holo-world"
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
                  <FieldHead htmlFor={`holo-${axis}`} label={axis.toUpperCase()} />
                  <input
                    id={`holo-${axis}`}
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

            <label className="flex items-center gap-2 text-sm">
              <input
                type="checkbox"
                checked={data.visible}
                onChange={(e) => setData('visible', e.target.checked)}
              />
              Visible
            </label>

            <fieldset className="flex flex-col gap-2">
              <legend className="field-label mb-2">Lines</legend>
              {data.lines.map((line, i) => (
                <div key={i} className="flex gap-2">
                  <input
                    value={line}
                    onChange={(e) => setLine(i, e.target.value)}
                    aria-label={`Line ${i + 1}`}
                    className="field field--sm mono flex-1"
                  />
                  {data.lines.length > 1 && (
                    <button type="button" onClick={() => removeLine(i)} className="btn btn-ghost btn-sm">
                      Remove
                    </button>
                  )}
                </div>
              ))}
              {errors.lines && <p className="field-error">{errors.lines}</p>}
              <button type="button" onClick={addLine} className="btn btn-ghost btn-sm self-start">
                Add line
              </button>
            </fieldset>

            <div className="flex gap-2">
              <SubmitButton pending={processing} pendingLabel="Saving" className="btn btn-primary flex-1">
                {editingId ? 'Save' : 'Create'}
              </SubmitButton>
              {editingId && (
                <button type="button" onClick={startCreate} className="btn btn-secondary">
                  Cancel
                </button>
              )}
            </div>
          </form>
        </Instrument>
      </div>
    </DashboardLayout>
  );
}
