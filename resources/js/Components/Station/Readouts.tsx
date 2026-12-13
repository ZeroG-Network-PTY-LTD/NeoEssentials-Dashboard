import { CSSProperties, ReactNode } from 'react';
import { Tone } from './codes';

const VALUE_UNIT = /^([-+]?[\d.,]+)(\s?)([a-zA-Z%µ]+)$/;

/** Renders "38 ms" / "19.8tps" / "62%" with the unit in smaller mono --ink-2. Text is unchanged. */
export function UnitValue({ children }: { children: string | number }) {
    const m = VALUE_UNIT.exec(String(children));
    if (!m) return <>{children}</>;
    return (
        <>
            {m[1]}
            {m[2]}
            <span className="unit">{m[3]}</span>
        </>
    );
}

/** Inline mono readout: counters and machine data ("12 ONLINE", "PAGE 2/5"). */
export function Readout({ className = '', children }: { className?: string; children: ReactNode }) {
    return <span className={`readout ${className}`}>{children}</span>;
}

/**
 * Big tabular value with a plain label under it. Strings like "19.8 tps" get the unit
 * treatment automatically. `status` tints the value with a domain/state colour.
 */
export function Stat({
    label,
    value,
    hint,
    status,
    className = '',
}: {
    label: ReactNode;
    value: ReactNode;
    hint?: ReactNode;
    /** Optional data-status for the value colour (e.g. 'online', 'banned'). */
    status?: string;
    className?: string;
}) {
    return (
        <div className={className}>
            <div className="readout-big" data-status={status} style={status ? { color: 'var(--st)' } : undefined}>
                {typeof value === 'string' || typeof value === 'number' ? <UnitValue>{value}</UnitValue> : value}
            </div>
            <div className="mt-1 text-[13px] text-ink-2">{label}</div>
            {hint && <div className="readout mt-0.5 text-ink-2">{hint}</div>}
        </div>
    );
}

/** A row of <Stat>s between rules, with hairline dividers between them. */
export function ReadoutStrip({ className = '', children }: { className?: string; children: ReactNode }) {
    return <div className={`readout-strip border-y border-rule py-3 ${className}`}>{children}</div>;
}

/** Metadata grid (small-caps labels, mono values): 2 columns, 3 when the box is >= 480px wide. */
export function Telemetry({
    items,
    className = '',
}: {
    items: { label: string; value: ReactNode; wide?: boolean }[];
    className?: string;
}) {
    return (
        <div className={`telemetry-box ${className}`}>
            <dl className="telemetry">
                {items.map((it) => (
                    <div key={it.label} className={it.wide ? 'telemetry-wide' : undefined}>
                        <dt>{it.label}</dt>
                        <dd>{it.value}</dd>
                    </div>
                ))}
            </dl>
        </div>
    );
}

const METER_TONE: Record<Tone, Tone> = { ok: 'ok', warn: 'warn', down: 'down', off: 'off' };

/**
 * Flat data bar (memory, TPS against 20, quotas). Decorative: always print the number
 * next to it. `value` is 0..1. Without a tone it fills with the accent.
 */
export function Meter({
    value,
    tone,
    label,
    className = '',
}: {
    value: number;
    tone?: Tone;
    /** Accessible description, e.g. "Memory 62 percent". Omit when the number is beside it. */
    label?: string;
    className?: string;
}) {
    const pct = Math.max(0, Math.min(1, Number.isFinite(value) ? value : 0)) * 100;
    const fill: CSSProperties = { width: `${pct}%` };
    return (
        <span
            className={`meter ${className}`}
            data-tone={tone ? METER_TONE[tone] : undefined}
            role={label ? 'img' : undefined}
            aria-label={label}
            aria-hidden={label ? undefined : true}
        >
            <span style={fill} />
        </span>
    );
}
