import { ReactNode } from 'react';

/**
 * Page header: a graticule band flush under the site header. One per page, as the
 * first child of the page content. The kicker is mono machine data only
 * ("PLAYERS · 12 ONLINE", "SETUP · STEP 2/4"), never a category word.
 */
export default function ChartBand({
    title,
    titleClass = 'page-title page-title--sm',
    kicker,
    subtitle,
    aside,
    tall = false,
    className = '',
    children,
}: {
    title: ReactNode;
    /** 'page-title' (top-level), 'page-title page-title--sm' (tool pages, default), 'ticket-title' (detail). */
    titleClass?: string;
    kicker?: ReactNode;
    subtitle?: ReactNode;
    /** Readout or actions on the right; wraps under the title on mobile. */
    aside?: ReactNode;
    tall?: boolean;
    className?: string;
    children?: ReactNode;
}) {
    return (
        <header className={`chart-band ${tall ? 'chart-band--tall' : ''} ${className}`}>
            <div className="chart-band-row">
                <div className="min-w-0">
                    {kicker && <p className="mono mb-2 text-sm font-semibold text-ink-2">{kicker}</p>}
                    <h1 className={titleClass}>{title}</h1>
                    {subtitle && <p className="page-subtitle">{subtitle}</p>}
                </div>
                {aside && <div className="flex flex-wrap items-center gap-3">{aside}</div>}
            </div>
            {children}
        </header>
    );
}
