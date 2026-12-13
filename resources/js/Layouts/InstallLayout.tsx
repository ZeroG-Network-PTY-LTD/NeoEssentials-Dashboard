import { CSSProperties, PropsWithChildren } from 'react';
import { usePage } from '@inertiajs/react';
import type { PageProps } from '@/types';
import { SiteHeader, SkipLink, RulerFooter } from '@/Components/Station/Shell';
import ChartBand from '@/Components/Station/ChartBand';
import { Instrument } from '@/Components/Station/Instrument';
import { Notice } from '@/Components/Station/Notice';

const STEPS = ['Connect', 'Requirements', 'Database', 'Finish'];
const STEP_CODES = ['CON', 'REQ', 'DB', 'FIN'];

const meterStyle: CSSProperties = { gridTemplateColumns: `repeat(${STEPS.length}, minmax(0, 1fr))` };

/**
 * Setup wizard shell: chart band with the step readout and a 4-segment step meter, flash
 * notices, then the step's form in an operated panel. Props unchanged (step 0 = no meter).
 */
export default function InstallLayout({
    step,
    title,
    subtitle,
    children,
}: PropsWithChildren<{ step: number; title: string; subtitle?: string }>) {
    const { props } = usePage<PageProps>();
    const current = step > 0 ? STEPS[step - 1] : undefined;

    return (
        <div className="station-shell">
            <SkipLink />
            <SiteHeader brandHref="/" brandLabel="NeoEssentials setup">
                <span className="code-micro hidden text-ink-2 sm:inline">SETUP</span>
            </SiteHeader>

            <main id="main" className="wrap flex-1 pt-8">
                <ChartBand
                    tall
                    kicker={current ? `SETUP · STEP ${step}/${STEPS.length} · ${current.toUpperCase()}` : 'SETUP'}
                    title={title}
                    subtitle={subtitle}
                >
                    {step > 0 && (
                        <div className="mt-6 max-w-[720px]">
                            <div className="step-meter" style={meterStyle} aria-hidden="true">
                                {STEPS.map((label, i) => (
                                    <span key={label} data-on={i + 1 <= step ? 'true' : undefined} />
                                ))}
                            </div>
                            <ol className="mt-2 grid gap-1" style={meterStyle}>
                                {STEPS.map((label, i) => {
                                    const num = i + 1;
                                    const done = num < step;
                                    const active = num === step;
                                    return (
                                        <li
                                            key={label}
                                            aria-current={active ? 'step' : undefined}
                                            className={`min-w-0 ${active ? 'text-ink' : 'text-ink-2'}`}
                                        >
                                            <span className={`code-micro ${done ? 'text-ok' : active ? 'text-accent' : ''}`}>
                                                {done ? `✓ ${STEP_CODES[i]}` : STEP_CODES[i]}
                                            </span>
                                            <span className="ml-2 hidden text-[13px] font-semibold sm:inline">{label}</span>
                                            <span className="sr-only">
                                                {done ? ', done' : active ? ', current step' : ', upcoming'}
                                            </span>
                                        </li>
                                    );
                                })}
                            </ol>
                        </div>
                    )}
                </ChartBand>

                <div className="max-w-[720px]">
                    {props.flash?.success && (
                        <div role="status" className="mb-6">
                            <Notice tone="ok">{props.flash.success}</Notice>
                        </div>
                    )}
                    {props.flash?.error && (
                        <Notice tone="err" className="mb-6 max-h-64 overflow-auto whitespace-pre-wrap">
                            {props.flash.error}
                        </Notice>
                    )}

                    <Instrument label={current ? `${STEP_CODES[step - 1]} · ${current.toUpperCase()}` : 'SETUP'}>
                        {children}
                    </Instrument>
                </div>
            </main>

            <RulerFooter note="NeoEssentials dashboard setup" />
        </div>
    );
}
