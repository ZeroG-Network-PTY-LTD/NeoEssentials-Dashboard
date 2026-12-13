import { Head, Link } from '@inertiajs/react';
import InstallLayout from '@/Layouts/InstallLayout';
import { Notice, Readout, Row, Rows, StateWord } from '@/Components/Station';

interface Check {
    label: string;
    ok: boolean;
    detail: string;
}

export default function Requirements({ checks, allPassed }: { checks: Check[]; allPassed: boolean }) {
    const passed = checks.filter((c) => c.ok).length;

    return (
        <InstallLayout step={2} title="Requirements check" subtitle="Confirms this hosting environment can run the dashboard.">
            <Head title="Setup · Requirements" />

            <div className="flex items-baseline justify-between border-b border-rule-strong pb-2">
                <h2 className="section-title">Pre-flight checks</h2>
                <Readout className="text-ink-2">
                    {passed}/{checks.length} PASS
                </Readout>
            </div>

            <Rows className="mb-6">
                {checks.map((c) => (
                    <Row
                        key={c.label}
                        columns="64px minmax(0,1fr) auto"
                        className={`items-center ${c.ok ? '' : 'shadow-[inset_3px_0_0_var(--danger)]'}`}
                    >
                        <StateWord
                            tone={c.ok ? 'ok' : 'down'}
                            code={c.ok ? 'PASS' : 'FAIL'}
                            srLabel={c.ok ? 'Passed' : 'Failed'}
                        />
                        <span className="font-semibold text-ink">{c.label}</span>
                        <span className="readout text-right text-ink-2">{c.detail}</span>
                    </Row>
                ))}
            </Rows>

            {!allPassed && (
                <Notice tone="err" className="mb-6">
                    Fix the failing checks above (usually a directory permission: chmod 775 on the flagged folder) and reload this
                    page.
                </Notice>
            )}

            <Link
                href={route('install.environment')}
                aria-disabled={allPassed ? undefined : true}
                className={`btn btn-block ${allPassed ? 'btn-primary' : 'btn-secondary pointer-events-none opacity-45'}`}
            >
                Continue <span className="btn-glyph" aria-hidden="true">→</span>
            </Link>
        </InstallLayout>
    );
}
