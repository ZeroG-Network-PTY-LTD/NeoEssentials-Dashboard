import { ReactNode } from 'react';
import { CHECK_STATUSES, Tone, gamemodeCode, gamemodeLabel, shortUuid, statusCode, statusLabel } from './codes';

/**
 * Phase chip: square lamp + UPPERCASE label, or (compact) the 3-letter code with an
 * sr-only label. `status` is any data-status value (see codes.ts STATUS_CODE).
 */
export function Phase({
    status,
    compact = false,
    label,
    code,
    className = '',
}: {
    status: string;
    compact?: boolean;
    /** Override the readable label (defaults to STATUS_LABEL). */
    label?: string;
    /** Override the 3-letter code (defaults to STATUS_CODE). */
    code?: string;
    className?: string;
}) {
    const text = label ?? statusLabel(status);
    return (
        <span data-status={status} className={`phase ${compact ? 'phase--compact' : ''} ${className}`}>
            {CHECK_STATUSES.includes(status) ? (
                <span className="lamp lamp--check" aria-hidden="true">
                    ✓
                </span>
            ) : (
                <span className="lamp" aria-hidden="true" />
            )}
            {compact ? (
                <>
                    <span aria-hidden="true">{code ?? statusCode(status)}</span>
                    <span className="sr-only">{text}</span>
                </>
            ) : (
                text.toUpperCase()
            )}
        </span>
    );
}

const LAMP_CLASS: Record<Tone, string> = {
    ok: 'lamp lamp--lg lamp--ok',
    warn: 'lamp lamp--lg lamp--warn',
    down: 'lamp lamp--lg lamp--down',
    off: 'lamp lamp--lg lamp--off',
};

/** Square status light (10px). Always pair it with a word: <Lamp tone="ok" /> Operational. */
export function Lamp({ tone, className = '' }: { tone: Tone; className?: string }) {
    return <span className={`${LAMP_CLASS[tone]} ${className}`} aria-hidden="true" />;
}

/**
 * Lamp + mono word + optional sr-only sentence: "API OK", "LIVE", "OFFLINE".
 * Use for health/connection states that are not a domain phase.
 */
export function StateWord({
    tone,
    code,
    srLabel,
    className = '',
}: {
    tone: Tone;
    code: string;
    srLabel?: string;
    className?: string;
}) {
    return (
        <span className={`state-word ${className}`}>
            <Lamp tone={tone} />
            <span className="code-micro" aria-hidden={srLabel ? true : undefined}>
                {code}
            </span>
            {srLabel && <span className="sr-only">{srLabel}</span>}
        </span>
    );
}

/** Player presence: lamp + ONLINE / OFFLINE (compact: ONL / OFF with sr-only label). */
export function Presence({ online, compact = false, className = '' }: { online: boolean; compact?: boolean; className?: string }) {
    return <Phase status={online ? 'online' : 'offline'} compact={compact} className={className} />;
}

/** Call-sign: player names, ids, versions, command names. Mono 600, no wrap. */
export function Callsign({ className = '', children }: { className?: string; children: ReactNode }) {
    return <span className={`callsign ${className}`}>{children}</span>;
}

/** Boxed mono code (uppercase): gamemode, rank, role, world, kit name. */
export function Slug({ className = '', title, children }: { className?: string; title?: string; children: ReactNode }) {
    return (
        <span className={`slug ${className}`} title={title}>
            {children}
        </span>
    );
}

/** Gamemode as a boxed code (SRV / CRE / ADV / SPC) with the full name for screen readers. */
export function Gamemode({ mode, className = '' }: { mode?: string | null; className?: string }) {
    return (
        <span className={`slug ${className}`} title={gamemodeLabel(mode)}>
            <span aria-hidden="true">{gamemodeCode(mode)}</span>
            <span className="sr-only">{gamemodeLabel(mode)}</span>
        </span>
    );
}

const fmtCoord = (n: number) => (Number.isInteger(n) ? String(n) : n.toFixed(1));

/** Block coordinates as a tabular mono readout: "X 120 · Y 64 · Z -33", optional world slug. */
export function Coords({
    x,
    y,
    z,
    world,
    className = '',
}: {
    x: number;
    y: number;
    z: number;
    world?: string | null;
    className?: string;
}) {
    return (
        <span className={`coords ${className}`}>
            <span className="coords-axis">X</span>
            {fmtCoord(x)} · <span className="coords-axis">Y</span>
            {fmtCoord(y)} · <span className="coords-axis">Z</span>
            {fmtCoord(z)}
            {world && <span className="slug ml-2">{world}</span>}
        </span>
    );
}

/** UUID in mono. `short` shows the first 8 hex digits with the full value in the title. */
export function Uuid({ value, short = true, className = '' }: { value: string; short?: boolean; className?: string }) {
    return (
        <span className={`mono text-ink-2 ${className}`} title={value}>
            {short ? `${shortUuid(value)}…` : value}
        </span>
    );
}
