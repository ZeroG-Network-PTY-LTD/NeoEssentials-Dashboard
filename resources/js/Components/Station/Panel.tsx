import { ReactNode } from 'react';

/**
 * Dashboard section between rules (not a card): a header row with a sentence-case
 * title, an optional mono meta readout and optional actions, over a --rule-strong
 * line, then the content.
 */
export default function Panel({
    title,
    meta,
    action,
    as: Tag = 'section',
    className = '',
    bodyClassName = 'pt-3',
    children,
}: {
    title: ReactNode;
    /** Machine readout on the right ("12 WARPS", "LAST SYNC 14:02Z"). */
    meta?: ReactNode;
    /** Buttons or links on the right. */
    action?: ReactNode;
    as?: 'section' | 'div' | 'aside';
    className?: string;
    bodyClassName?: string;
    children?: ReactNode;
}) {
    return (
        <Tag className={className}>
            <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 border-b border-rule-strong pb-2">
                <h2 className="section-title">{title}</h2>
                {(meta || action) && (
                    <div className="flex flex-wrap items-center gap-3">
                        {meta && <span className="readout text-ink-2">{meta}</span>}
                        {action}
                    </div>
                )}
            </div>
            <div className={bodyClassName}>{children}</div>
        </Tag>
    );
}
