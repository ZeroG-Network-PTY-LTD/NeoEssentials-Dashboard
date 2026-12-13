import { ButtonHTMLAttributes, ReactNode } from 'react';

/**
 * Empty list / no data: a flat dot-screen well with a mono code on a solid chip,
 * then an optional plain sentence and action under it.
 */
export function EmptyState({
    code = 'NOTHING ON THIS FREQUENCY',
    action,
    className = '',
    children,
}: {
    /** Uppercase machine line, e.g. "NO REPORTS FILED", "0 WARPS SET". */
    code?: string;
    action?: ReactNode;
    className?: string;
    /** One plain sentence: what is missing and how to add it. */
    children?: ReactNode;
}) {
    return (
        <div className={className}>
            <div className="screen screen-well">
                <span className="screen-chip code-micro">{code}</span>
            </div>
            {children && <p className="empty-state-text">{children}</p>}
            {action && <div className="mt-3">{action}</div>}
        </div>
    );
}

/** Loading: flat skeleton blocks and "Acquiring signal…". No shimmer. */
export function Acquiring({ lines = 2, className = '' }: { lines?: number; className?: string }) {
    return (
        <div className={`flex flex-col gap-3 ${className}`} aria-busy="true">
            <span className="sr-only">Loading</span>
            <div className="skeleton h-9 w-2/3" />
            {Array.from({ length: lines }, (_, i) => (
                <div key={i} className={`skeleton h-4 ${i % 2 ? 'w-5/6' : 'w-full'}`} />
            ))}
            <p className="acquiring" aria-hidden="true">
                Acquiring signal…
            </p>
        </div>
    );
}

/** "Saving" + stepped dots. Use inside a button while a request is in flight. */
export function PendingLabel({ children = 'Sending' }: { children?: ReactNode }) {
    return (
        <span className="pending-label">
            {children}
            <span className="pending-dots" aria-hidden="true" />
        </span>
    );
}

const stripDots = (s: string) => s.replace(/(\.{3}|…)\s*$/, '');

/**
 * Submit button that swaps its label for <PendingLabel> while `pending`. Defaults to a
 * primary button; pass `className="btn btn-secondary"` etc. to change the variant.
 */
export function SubmitButton({
    children,
    pendingLabel,
    pending,
    className = 'btn btn-primary',
    disabled,
    ...props
}: Omit<ButtonHTMLAttributes<HTMLButtonElement>, 'type'> & {
    pending: boolean;
    pendingLabel?: string;
}) {
    return (
        <button {...props} type="submit" disabled={pending || disabled} aria-busy={pending} className={className}>
            {pending ? <PendingLabel>{stripDots(pendingLabel ?? 'Working...')}</PendingLabel> : children}
        </button>
    );
}
