import { useSyncExternalStore } from 'react';

/** Must match the key in the no-flash script in resources/views/app.blade.php. */
export const THEME_STORAGE_KEY = 'neoessentials-dashboard-theme';

type Theme = 'dark' | 'light';

const readTheme = (): Theme => (document.documentElement.dataset.theme === 'light' ? 'light' : 'dark');

function subscribe(onChange: () => void) {
    const o = new MutationObserver(onChange);
    o.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
    return () => o.disconnect();
}

/**
 * NIGHT | DAY switch. One button with a fixed accessible name and aria-pressed
 * (pressed = dark), so the announced state never contradicts a changing label.
 */
export default function ThemeToggle({ className = '' }: { className?: string }) {
    const theme = useSyncExternalStore<Theme | null>(subscribe, readTheme, () => null);
    const isDark = theme !== 'light';

    function toggle() {
        const next: Theme = readTheme() === 'dark' ? 'light' : 'dark';
        document.documentElement.dataset.theme = next;
        try {
            localStorage.setItem(THEME_STORAGE_KEY, next);
        } catch {
            /* storage blocked: the choice still applies to this view */
        }
    }

    return (
        <button
            type="button"
            onClick={toggle}
            aria-label="Dark theme"
            aria-pressed={theme === null ? undefined : isDark}
            title={isDark ? 'Use light theme' : 'Use dark theme'}
            className={`theme-switch ${className}`}
        >
            <span aria-hidden="true" data-on={theme !== null && isDark ? 'true' : undefined}>
                NIGHT
            </span>
            <span aria-hidden="true" data-on={theme === 'light' ? 'true' : undefined}>
                DAY
            </span>
        </button>
    );
}
