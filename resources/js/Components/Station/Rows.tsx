import { Link } from '@inertiajs/react';
import { CSSProperties, HTMLAttributes, ReactNode } from 'react';

/** A list between hairlines. Children are <Row>s (rendered as <li> by default). */
export function Rows({
    as: Tag = 'ul',
    className = '',
    children,
    ...props
}: HTMLAttributes<HTMLElement> & { as?: 'ul' | 'ol' | 'div' }) {
    return (
        <Tag {...props} className={`rows ${className}`}>
            {children}
        </Tag>
    );
}

/**
 * One row: a grid (min-height 56px) with a bottom rule. Pass `status` to draw the 3px
 * status bar on the left (any data-status value: online, banned, pending, ...). Rows
 * that contain a link or button get the hover bar automatically. Put `className="row-link"`
 * on the row's main link to stretch it over the whole row, and wrap other controls in
 * <RowAside> so they stay clickable.
 */
export function Row({
    as: Tag = 'li',
    status,
    current = false,
    columns,
    className = '',
    style,
    children,
    ...props
}: HTMLAttributes<HTMLElement> & {
    as?: 'li' | 'div';
    status?: string;
    current?: boolean;
    /** grid-template-columns, e.g. "40px minmax(0,1fr) auto". */
    columns?: string;
}) {
    const s: CSSProperties = { ...style };
    if (columns) s.gridTemplateColumns = columns;
    if (status) s.boxShadow = 'inset 3px 0 0 var(--st)';
    return (
        <Tag
            {...props}
            data-status={status}
            aria-current={current ? 'page' : undefined}
            className={`row gap-x-4 gap-y-1 ${className}`}
            style={s}
        >
            {children}
        </Tag>
    );
}

/** Secondary controls inside a row whose main link is stretched (.row-link). */
export function RowAside({ className = '', children }: { className?: string; children: ReactNode }) {
    return <div className={`row-aside flex flex-wrap items-center gap-2 ${className}`}>{children}</div>;
}

/** Decorative forward arrow for clickable rows. */
export function RowArrow() {
    return (
        <span className="row-arrow" aria-hidden="true">
            →
        </span>
    );
}

/**
 * Picker row: boxed slug, title + description, arrow. Inside <Rows> the pickers share
 * one grid so slugs of any length stay aligned. Uses an Inertia <Link>.
 */
export function PickerRow({
    href,
    title,
    subtitle,
    slug,
    as: Tag = 'li',
}: {
    href: string;
    title: ReactNode;
    subtitle?: ReactNode;
    slug?: string;
    as?: 'li' | 'div';
}) {
    return (
        <Tag className="row picker">
            {slug && (
                <span className="slug" title={slug}>
                    {slug}
                </span>
            )}
            <div className="min-w-0" style={slug ? undefined : { gridColumn: '1 / 3' }}>
                <Link href={href} className="row-link picker-title">
                    {title}
                </Link>
                {subtitle && <p className="picker-desc">{subtitle}</p>}
            </div>
            <RowArrow />
        </Tag>
    );
}
