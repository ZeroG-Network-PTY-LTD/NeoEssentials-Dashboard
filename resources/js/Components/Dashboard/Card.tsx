import { LucideIcon } from 'lucide-react';
import { PropsWithChildren, ReactNode } from 'react';

/**
 * Ground Station section. Kept for existing call sites.
 *
 * Default: a section between rules (no box): a header row with a sentence-case title
 * and the `action` on the right, over a --rule-strong line, then the content. With no
 * title it is a plain block under a top rule.
 *
 * `instrument`: an operated panel (forms, consoles) with registration ticks and a
 * mono label cut into the border. `label` defaults to the title in uppercase.
 *
 * `icon` and `accent` are accepted for compatibility and not drawn: Ground Station has
 * no decorative icons. `interactive` adds the row hover bar.
 */
export default function Card({
    title,
    icon: _icon,
    accent: _accent = 'cyan',
    action,
    padded = false,
    interactive = false,
    instrument = false,
    label,
    meta,
    className = '',
    children,
}: PropsWithChildren<{
    title?: ReactNode;
    icon?: LucideIcon;
    accent?: 'cyan' | 'purple' | 'moss' | 'ember';
    action?: ReactNode;
    padded?: boolean;
    interactive?: boolean;
    /** Render as an operated panel (.instrument). Use for forms and consoles only. */
    instrument?: boolean;
    /** Instrument label (mono, uppercase). Defaults to the title when it is a string. */
    label?: string;
    /** Mono readout beside the title ("12 WARPS"). */
    meta?: ReactNode;
    className?: string;
}>) {
    if (instrument) {
        const code = label ?? (typeof title === 'string' ? title.toUpperCase() : undefined);
        return (
            <section className={`instrument ${className}`}>
                {code && (
                    <span className="instrument-label" aria-hidden="true">
                        {code}
                    </span>
                )}
                {(title || action || meta) && (
                    <div className="mb-4 flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
                        {title && <h2 className="section-title">{title}</h2>}
                        {(meta || action) && (
                            <div className="flex flex-wrap items-center gap-3">
                                {meta && <span className="readout text-ink-2">{meta}</span>}
                                {action}
                            </div>
                        )}
                    </div>
                )}
                {children}
            </section>
        );
    }

    const hover = interactive ? 'transition-colors hover:bg-panel-2 hover:shadow-[inset_3px_0_0_var(--accent)]' : '';

    return (
        <section className={`min-w-0 ${title ? '' : 'border-t border-rule'} ${hover} ${className}`}>
            {title && (
                <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 border-b border-rule-strong pb-2">
                    <h2 className="section-title">{title}</h2>
                    {(meta || action) && (
                        <div className="flex flex-wrap items-center gap-3">
                            {meta && <span className="readout text-ink-2">{meta}</span>}
                            {action}
                        </div>
                    )}
                </div>
            )}
            <div className={padded ? 'pt-4' : ''}>{children}</div>
        </section>
    );
}
