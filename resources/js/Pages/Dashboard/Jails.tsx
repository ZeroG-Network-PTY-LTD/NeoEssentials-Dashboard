import { Head, router, useForm } from '@inertiajs/react';
import { useState } from 'react';
import DashboardLayout from '@/Layouts/DashboardLayout';
import {
  ChartBand,
  Panel,
  Instrument,
  Rows,
  Row,
  RowAside,
  Slug,
  Callsign,
  Coords,
  EmptyState,
  FieldHead,
  FieldHelp,
  Select,
  SubmitButton,
  Switchbank,
} from '@/Components/Station';
import type { JailLocation, JailShape, ServerWorld } from '@/types/minecraft';

interface Props {
  jails: JailLocation[];
  worlds: ServerWorld[];
}

function formatDate(ms: number) {
  return ms ? new Date(ms).toLocaleString() : '---';
}

const SHAPE_CODE: Record<JailShape, string> = { SPHERE: 'SPH', CUBOID: 'CUB' };

export default function Jails({ jails, worlds }: Props) {
  const [shape, setShape] = useState<JailShape>('SPHERE');

  const remove = (name: string) => {
    router.delete(route('dashboard.jails.destroy', name));
  };

  const { data, setData, post, processing, errors, reset } = useForm({
    name: '',
    dimension: 'minecraft:overworld',
    shape: 'SPHERE' as JailShape,
    x: '',
    y: '',
    z: '',
    radius: '',
    x2: '',
    y2: '',
    z2: '',
  });

  const changeShape = (s: JailShape) => {
    setShape(s);
    setData('shape', s);
  };

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    post(route('dashboard.jails.store'), { onSuccess: () => reset() });
  };

  const inputClass = 'field field--sm mono';
  const cornerError = errors.x || errors.y || errors.z;
  const corner2Error = errors.x2 || errors.y2 || errors.z2;

  return (
    <DashboardLayout>
      <Head title="Jails" />
      <ChartBand
        title="Jails"
        kicker={`MODERATION · ${jails.length} CELL${jails.length === 1 ? '' : 'S'}`}
        subtitle="Jail cells, defined by coordinates. Create one here, or in-game with /setjail and the jail wand: both write to the same store."
      />

      <div className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_360px]">
        <Panel title="Jail cells" meta={`${jails.length} JAIL${jails.length === 1 ? '' : 'S'}`} bodyClassName="">
          {jails.length === 0 ? (
            <EmptyState code="NO CELLS DEFINED" className="pt-4">No jails set up yet.</EmptyState>
          ) : (
            <Rows>
              {jails.map((j) => (
                <Row key={j.name} columns="auto minmax(0,1fr) auto" className="items-start">
                  <Slug title={j.shape.toLowerCase()}>{SHAPE_CODE[j.shape] ?? j.shape}</Slug>
                  <div className="min-w-0">
                    <Callsign className="block truncate">{j.name}</Callsign>
                    <p className="mt-1 text-[13px] text-ink-2">
                      <Coords x={j.position.x} y={j.position.y} z={j.position.z} />
                      {j.shape === 'SPHERE' && j.radius !== undefined && (
                        <span className="readout"> · R {j.radius}</span>
                      )}
                      {j.shape === 'CUBOID' && j.corner1 && j.corner2 && (
                        <>
                          <span className="readout"> to </span>
                          <Coords x={j.corner2.x} y={j.corner2.y} z={j.corner2.z} />
                        </>
                      )}
                      <Slug className="ml-2">{j.dimension}</Slug>
                    </p>
                    <p className="readout mt-1 text-ink-2">
                      Created by {j.createdBy} · {formatDate(j.createdTime)}
                    </p>
                  </div>
                  <RowAside>
                    <button onClick={() => remove(j.name)} className="btn btn-secondary btn-sm">
                      Remove
                    </button>
                  </RowAside>
                </Row>
              ))}
            </Rows>
          )}
        </Panel>

        <Instrument label="CREATE JAIL" className="h-fit">
          <form onSubmit={submit} className="flex flex-col gap-4">
            <h2 className="section-title">Create a jail</h2>
            <div>
              <FieldHead htmlFor="jail-name" label="Name" fieldId="name" />
              <input
                id="jail-name"
                value={data.name}
                onChange={(e) => setData('name', e.target.value)}
                placeholder="mainjail"
                aria-invalid={!!errors.name}
                className={inputClass}
              />
              {errors.name && <p className="field-error">{errors.name}</p>}
            </div>

            <div>
              <FieldHead htmlFor="jail-dimension" label="Dimension" fieldId="dimension" />
              {worlds.length > 0 ? (
                <Select
                  id="jail-dimension"
                  compact
                  value={data.dimension}
                  onChange={(e) => setData('dimension', e.target.value)}
                  className="mono"
                >
                  {worlds.map((w) => (
                    <option key={w.dimension} value={w.dimension}>
                      {w.name} ({w.dimension})
                    </option>
                  ))}
                </Select>
              ) : (
                <input
                  id="jail-dimension"
                  value={data.dimension}
                  onChange={(e) => setData('dimension', e.target.value)}
                  placeholder="minecraft:overworld"
                  className={inputClass}
                />
              )}
            </div>

            <Switchbank<JailShape>
              label="Jail shape"
              size="sm"
              value={shape}
              onChange={changeShape}
              options={[
                { value: 'SPHERE', label: 'Sphere' },
                { value: 'CUBOID', label: 'Cuboid' },
              ]}
            />

            <fieldset>
              <legend className="field-label mb-2">{shape === 'SPHERE' ? 'Center (X, Y, Z)' : 'Corner 1 (X, Y, Z)'}</legend>
              <div className="flex gap-2">
                <input value={data.x} onChange={(e) => setData('x', e.target.value)} placeholder="X" aria-label="X" aria-invalid={!!errors.x} className={inputClass + ' w-full'} />
                <input value={data.y} onChange={(e) => setData('y', e.target.value)} placeholder="Y" aria-label="Y" aria-invalid={!!errors.y} className={inputClass + ' w-full'} />
                <input value={data.z} onChange={(e) => setData('z', e.target.value)} placeholder="Z" aria-label="Z" aria-invalid={!!errors.z} className={inputClass + ' w-full'} />
              </div>
              {cornerError && <p className="field-error">{cornerError}</p>}
            </fieldset>

            {shape === 'SPHERE' ? (
              <div>
                <FieldHead htmlFor="jail-radius" label="Radius" fieldId="radius" />
                <input
                  id="jail-radius"
                  value={data.radius}
                  onChange={(e) => setData('radius', e.target.value)}
                  placeholder="10"
                  className={inputClass}
                />
                <FieldHelp>Leave blank to use the server default.</FieldHelp>
              </div>
            ) : (
              <fieldset>
                <legend className="field-label mb-2">Corner 2 (X, Y, Z)</legend>
                <div className="flex gap-2">
                  <input value={data.x2} onChange={(e) => setData('x2', e.target.value)} placeholder="X" aria-label="X2" aria-invalid={!!errors.x2} className={inputClass + ' w-full'} />
                  <input value={data.y2} onChange={(e) => setData('y2', e.target.value)} placeholder="Y" aria-label="Y2" aria-invalid={!!errors.y2} className={inputClass + ' w-full'} />
                  <input value={data.z2} onChange={(e) => setData('z2', e.target.value)} placeholder="Z" aria-label="Z2" aria-invalid={!!errors.z2} className={inputClass + ' w-full'} />
                </div>
                {corner2Error && <p className="field-error">{corner2Error}</p>}
              </fieldset>
            )}

            <SubmitButton pending={processing} pendingLabel="Creating" className="btn btn-primary btn-block">
              Create jail
            </SubmitButton>
          </form>
        </Instrument>
      </div>
    </DashboardLayout>
  );
}
