import { PropsWithChildren } from 'react';

/**
 * Landing-page column: content between rules (a --rule-strong top line), full height so
 * a row of panels keeps its CTAs aligned at the bottom. Not a card. Props unchanged.
 */
export default function Panel({ className = '', children }: PropsWithChildren<{ className?: string }>) {
    return <div className={`flex h-full flex-col border-t border-rule-strong pt-5 ${className}`}>{children}</div>;
}
