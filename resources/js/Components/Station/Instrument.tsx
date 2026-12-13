import { HTMLAttributes, ReactNode } from 'react';

/**
 * Operated panel: forms, consoles, telemetry the user works with. NOT a generic card.
 * `label` is a mono code cut into the top border ("ADJUST BALANCE", "RUN COMMAND").
 */
export function Instrument({
    label,
    labelId,
    chart = false,
    as: Tag = 'section',
    className = '',
    children,
}: {
    label: string;
    /** Set to use the label as the panel's accessible name (aria-labelledby). */
    labelId?: string;
    /** Graticule printed under the panel: for one hero console per page at most. */
    chart?: boolean;
    as?: 'section' | 'div' | 'aside';
    className?: string;
    children: ReactNode;
}) {
    return (
        <Tag className={`instrument ${chart ? 'instrument--chart' : ''} ${className}`} aria-labelledby={labelId}>
            <span className="instrument-label" id={labelId} aria-hidden={labelId ? undefined : true}>
                {label}
            </span>
            {children}
        </Tag>
    );
}

/** Plain --bg-deep edit box with no ticks: secondary edit forms inside a page. */
export function Well({ className = '', children, ...props }: HTMLAttributes<HTMLDivElement>) {
    return (
        <div {...props} className={`well ${className}`}>
            {children}
        </div>
    );
}
