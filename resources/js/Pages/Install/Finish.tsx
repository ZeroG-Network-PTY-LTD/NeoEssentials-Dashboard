import { Head, router } from '@inertiajs/react';
import { useState } from 'react';
import InstallLayout from '@/Layouts/InstallLayout';
import { Notice, PendingLabel } from '@/Components/Station';

export default function Finish() {
    const [finishing, setFinishing] = useState(false);

    const finish = () => {
        setFinishing(true);
        router.post(route('install.finish.run'));
    };

    return (
        <InstallLayout step={4} title="Almost done" subtitle="This locks setup: it can't be run again after this.">
            <Head title="Setup · Finish" />

            <Notice tone="hold" className="mb-6">
                Finishing writes <code className="callsign">storage/installed.lock</code> and
                removes the setup token. You'll land on the registration page next, and the first account you create
                becomes admin automatically.
            </Notice>

            <button
                onClick={finish}
                disabled={finishing}
                aria-busy={finishing}
                className="btn btn-primary btn-block"
            >
                {finishing ? (
                    <PendingLabel>Finishing</PendingLabel>
                ) : (
                    <>
                        Finish setup <span className="btn-glyph" aria-hidden="true">→</span>
                    </>
                )}
            </button>
        </InstallLayout>
    );
}
