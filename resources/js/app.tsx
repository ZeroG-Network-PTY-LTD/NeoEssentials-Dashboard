import '../css/app.css';
import './bootstrap';

import { createInertiaApp } from '@inertiajs/react';
import { resolvePageComponent } from 'laravel-vite-plugin/inertia-helpers';
import { createRoot } from 'react-dom/client';
import { configureEcho } from '@laravel/echo-react';

// Only configured when Reverb is actually set up (VPS/Docker installs that ran
// `php artisan reverb:install`). On shared/cPanel hosting these env vars are never
// populated, and skipping configureEcho() entirely means every `useEcho`/`echoIsConfigured()`
// call elsewhere just degrades to "not live," not an error. See useMcLive.ts.
if (import.meta.env.VITE_REVERB_APP_KEY) {
    configureEcho({
        broadcaster: 'reverb',
    });
}

const appName = import.meta.env.VITE_APP_NAME || 'Laravel';

createInertiaApp({
    title: (title) => `${title} · ${appName}`,
    resolve: (name) =>
        resolvePageComponent(
            `./Pages/${name}.tsx`,
            import.meta.glob('./Pages/**/*.tsx'),
        ),
    setup({ el, App, props }) {
        const root = createRoot(el);

        root.render(<App {...props} />);
    },
    progress: {
        // A CSS variable, so the bar follows the theme (amber at night, rust by day).
        // The glowing "peg" is hidden in app.css.
        color: 'var(--accent)',
    },
});
