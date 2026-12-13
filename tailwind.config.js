import forms from '@tailwindcss/forms';

/*
 * ZeroG "Ground Station" bridge for Tailwind v3.
 *
 * Utilities map onto the CSS variables in resources/css/theme.css, so they follow
 * html[data-theme] (Night console / Daylight chart) with no `dark:` variants:
 *   bg-bg, bg-bg-deep, bg-panel, bg-panel-2, border-rule, border-rule-strong,
 *   text-ink, text-ink-2, text-accent, text-ok, text-danger, text-st-online, ...
 *   font-display (Archivo), font-sans (Public Sans), font-mono / font-data (IBM Plex Mono)
 *
 * Guardrails: the default scales that would bring back the old look are flattened.
 * Every rounded-* step is the system's 2px, shadow-* / drop-shadow-* / blur-* /
 * backdrop-blur-* steps are empty, the only animations are the system keyframes,
 * and the default transition is 120ms on colour properties only. Arbitrary values
 * (shadow-[inset_3px_0_0_var(--accent)]) still work for the inset state bars.
 */
const v = (name) => `var(--${name})`;
const flat = (value) =>
    Object.fromEntries(['DEFAULT', 'none', 'sm', 'md', 'lg', 'xl', '2xl', '3xl', 'inner'].map((k) => [k, value]));

/** @type {import('tailwindcss').Config} */
export default {
    content: [
        './vendor/laravel/framework/src/Illuminate/Pagination/resources/views/*.blade.php',
        './storage/framework/views/*.php',
        './resources/views/**/*.blade.php',
        './resources/js/**/*.tsx',
        './resources/js/**/*.ts',
    ],

    theme: {
        borderRadius: {
            none: '0',
            DEFAULT: v('r'),
            xs: v('r'),
            sm: v('r'),
            md: v('r'),
            lg: v('r'),
            xl: v('r'),
            '2xl': v('r'),
            '3xl': v('r'),
            full: v('r'),
        },
        boxShadow: { ...flat('none'), key: v('key-edge') },
        dropShadow: flat('0 0 #0000'),
        blur: flat('0'),
        backdropBlur: flat('0'),
        animation: {
            none: 'none',
            'rule-draw': 'rule-draw 360ms var(--ease-out) both',
            'pending-dots': 'pending-dots 1s steps(4) infinite',
        },
        extend: {
            colors: {
                bg: v('bg'),
                'bg-deep': v('bg-deep'),
                panel: v('panel'),
                'panel-2': v('panel-2'),
                rule: v('rule'),
                'rule-strong': v('rule-strong'),
                ink: v('ink'),
                'ink-2': v('ink-2'),
                'ink-3': v('ink-3'),
                accent: v('accent'),
                'accent-hover': v('accent-hover'),
                'accent-press': v('accent-press'),
                'on-accent': v('on-accent'),
                link: v('link'),
                ring: v('ring'),
                danger: v('danger'),
                warning: v('warning'),
                ok: v('ok'),
                'st-new': v('st-new'),
                'st-triaged': v('st-triaged'),
                'st-progress': v('st-progress'),
                'st-waiting': v('st-waiting'),
                'st-testing': v('st-testing'),
                'st-fixed': v('st-fixed'),
                'st-closed': v('st-closed'),
                'st-online': v('st-online'),
                'st-offline': v('st-offline'),
                'st-afk': v('st-afk'),
                'st-banned': v('st-banned'),
                'st-muted': v('st-muted'),
                'st-jailed': v('st-jailed'),
                'st-warned': v('st-warned'),
                'st-kicked': v('st-kicked'),
                'st-lifted': v('st-lifted'),
                'st-pending': v('st-pending'),
                'st-reviewed': v('st-reviewed'),
                'st-dismissed': v('st-dismissed'),
                'st-join': v('st-join'),
                'st-leave': v('st-leave'),
                'st-command': v('st-command'),
                'st-chat': v('st-chat'),
                'st-death': v('st-death'),
                'ch-discord': v('ch-discord'),
                'ch-github': v('ch-github'),
                'ch-web': v('ch-web'),
                'ch-bot': v('ch-bot'),
            },
            borderColor: {
                DEFAULT: v('rule'),
            },
            ringColor: {
                DEFAULT: v('ring'),
            },
            ringOffsetColor: {
                DEFAULT: v('bg'),
            },
            fontFamily: {
                sans: v('ff-text'),
                display: v('ff-display'),
                mono: v('ff-mono'),
                // Deprecated alias for the old data face; same as font-mono.
                data: v('ff-mono'),
            },
            spacing: {
                header: v('header-h'),
            },
            maxWidth: {
                wrap: '1200px',
                'wrap-wide': '1280px',
            },
            transitionDuration: {
                DEFAULT: '120ms',
            },
            transitionProperty: {
                DEFAULT: 'color, background-color, border-color, text-decoration-color, fill, stroke',
            },
            transitionTimingFunction: {
                out: v('ease-out'),
            },
        },
    },

    plugins: [forms],
};
