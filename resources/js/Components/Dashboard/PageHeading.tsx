import { LucideIcon } from 'lucide-react';
import { ReactNode } from 'react';
import ChartBand from '@/Components/Station/ChartBand';

/**
 * Page header as a Ground Station chart band. Kept for existing call sites; renders
 * <ChartBand> with the tool-page title size.
 *
 * - `count` becomes a mono readout on the right: "42 TOTAL" (rename with `countLabel`).
 * - `kicker` is optional mono machine data above the title ("MODERATION · RPT").
 * - `icon` is accepted for compatibility and not drawn (no decorative icons).
 * - `action` sits on the right, after the count readout.
 * Must be the first element a page renders inside its layout.
 */
export default function PageHeading({
    title,
    icon: _icon,
    count,
    countLabel = 'TOTAL',
    kicker,
    subtitle,
    action,
}: {
    title: string;
    icon?: LucideIcon;
    count?: number;
    countLabel?: string;
    kicker?: ReactNode;
    subtitle?: ReactNode;
    action?: ReactNode;
}) {
    const aside =
        count !== undefined || action ? (
            <>
                {count !== undefined && (
                    <p className="readout text-ink-2">
                        <span className="text-ink">{count}</span> {countLabel}
                    </p>
                )}
                {action}
            </>
        ) : undefined;

    return <ChartBand title={title} kicker={kicker} subtitle={subtitle} aside={aside} />;
}
