import { ReactNode } from 'react';

/**
 * Table ("board") inside a horizontal scroller. Children are the <thead>/<tbody>.
 *
 * - th: small-caps labels; td.num / th.num: right-aligned tabular mono.
 * - <tr data-status="online|banned|pending|..."> draws the 3px status bar on the first cell.
 * - `stack` turns rows into 3-line stacked rows below 640px; mark cells with
 *   cell-id / cell-phase / cell-title / cell-meta and swap with cell-hide-sm / cell-show-sm.
 * - Clickable rows: a stretched link (`className="callsign after:absolute after:inset-0"`)
 *   in the first cell; other links in the row get `relative z-10`.
 */
export default function Board({
    caption,
    dense = false,
    stack = false,
    ruled = false,
    density,
    minWidth,
    scroll = true,
    className = '',
    children,
}: {
    /** Machine caption, uppercase: "TBL 1 · ONLINE PLAYERS". Use a Panel title instead for plain words. */
    caption?: string;
    dense?: boolean;
    stack?: boolean;
    ruled?: boolean;
    /** Row height: compact 32 / default 40 / comfortable 48px. */
    density?: 'compact' | 'default' | 'comfortable';
    /** Min table width inside the scroller, e.g. 640. */
    minWidth?: number | string;
    /** Wrap in .board-scroll (default). Turn off for `stack` boards that never scroll. */
    scroll?: boolean;
    className?: string;
    children: ReactNode;
}) {
    const table = (
        <table
            className={`board ${dense ? 'board--dense' : ''} ${stack ? 'board--stack' : ''} ${ruled ? 'board--ruled' : ''} ${className}`}
            data-density={density}
            style={minWidth !== undefined ? { minWidth } : undefined}
        >
            {caption && (
                <caption className="board-caption">
                    <span>{caption}</span>
                </caption>
            )}
            {children}
        </table>
    );
    return scroll ? <div className="board-scroll">{table}</div> : table;
}
