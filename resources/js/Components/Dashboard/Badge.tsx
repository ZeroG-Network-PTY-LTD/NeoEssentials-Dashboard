import { PropsWithChildren } from 'react';

/**
 * Ground Station phase chip (square corners, mono uppercase). Kept for existing call
 * sites; the old colour variants map onto tones:
 *   moss -> ok, ember -> down (danger), cyan -> info, purple -> violet, neutral -> neutral.
 * `dot` draws a square lamp (static, no ping) before the label.
 *
 * Prefer passing `status` (a data-status value: online, banned, pending, join, ...) so the
 * chip uses the domain colour and lamp shape, or use <Phase> from '@/Components/Station'.
 */
const TONE = {
    cyan: 'info',
    purple: 'violet',
    moss: 'ok',
    ember: 'down',
    neutral: 'neutral',
} as const;

export default function Badge({
    variant = 'neutral',
    dot = false,
    status,
    className = '',
    children,
}: PropsWithChildren<{
    variant?: keyof typeof TONE;
    dot?: boolean;
    /** Domain state; overrides `variant` for the colour. */
    status?: string;
    className?: string;
}>) {
    return (
        <span
            data-status={status}
            data-tone={status ? undefined : TONE[variant]}
            className={`phase phase--compact ${dot ? '' : 'phase--bare'} ${className}`}
        >
            {dot && <span className="lamp" aria-hidden="true" />}
            {children}
        </span>
    );
}
