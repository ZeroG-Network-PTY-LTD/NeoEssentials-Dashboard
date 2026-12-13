import { Head, router } from '@inertiajs/react';
import { useState } from 'react';
import InstallLayout from '@/Layouts/InstallLayout';
import { PendingLabel } from '@/Components/Station';

export default function Migrate() {
    const [running, setRunning] = useState(false);

    const run = () => {
        setRunning(true);
        router.post(route('install.migrate.run'), {}, {
            preserveScroll: true,
            onFinish: () => setRunning(false),
        });
    };

    return (
        <InstallLayout step={3} title="Set up the database" subtitle="Creates every table this dashboard needs.">
            <Head title="Setup · Database" />

            <p className="mb-6 text-ink-2">
                This runs the app's migrations against the database connection you just configured. Safe to run more than
                once if something fails partway through.
            </p>

            <button
                onClick={run}
                disabled={running}
                aria-busy={running}
                className="btn btn-primary btn-block"
            >
                {running ? (
                    <PendingLabel>Running migrations</PendingLabel>
                ) : (
                    <>
                        Run migrations <span className="btn-glyph" aria-hidden="true">→</span>
                    </>
                )}
            </button>
        </InstallLayout>
    );
}
