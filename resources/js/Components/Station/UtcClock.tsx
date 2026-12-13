import { useSyncExternalStore } from 'react';

// One shared minute timer for every subscriber.
let now: number | null = null;
const subs = new Set<() => void>();
let timer: ReturnType<typeof setTimeout> | undefined;

function tick() {
    now = Math.floor(Date.now() / 60000) * 60000;
    subs.forEach((f) => f());
    timer = setTimeout(tick, 60000 - (Date.now() % 60000) + 50);
}

function subscribe(f: () => void) {
    subs.add(f);
    if (subs.size === 1) tick();
    return () => {
        subs.delete(f);
        if (!subs.size) clearTimeout(timer);
    };
}

/** Current time floored to the minute; null until the first client tick. */
export const useNow = () => useSyncExternalStore(subscribe, () => now, () => null);

/** Station clock for the header: "UTC HH:MM", shown at >= 1024px only, decorative. */
export default function UtcClock() {
    const n = useNow();
    const hhmm = n === null ? '--:--' : new Date(n).toISOString().slice(11, 16);
    return (
        <span className="utc-clock" aria-hidden="true">
            UTC {hhmm}
        </span>
    );
}
