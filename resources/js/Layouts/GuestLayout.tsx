import { usePage } from '@inertiajs/react';
import { PropsWithChildren } from 'react';
import type { PageProps } from '@/types';
import { SiteHeader, SkipLink, RulerFooter } from '@/Components/Station/Shell';
import { Instrument } from '@/Components/Station/Instrument';
import { Notice } from '@/Components/Station/Notice';

/**
 * Auth shell (log in, register, password reset, 2FA, verify email): the site header,
 * then a 440px column offset left of centre holding one operated panel. `label` is the
 * mono code cut into the panel border ("SIGN IN", "REGISTER", "RESET").
 */
export default function Guest({ children, label = 'ACCESS' }: PropsWithChildren<{ label?: string }>) {
    const { props } = usePage<PageProps>();

    return (
        <div className="station-shell">
            <SkipLink />
            <SiteHeader brandHref="/" brandLabel="NeoEssentials home" />

            <main id="main" className="wrap flex-1 pt-10 sm:pt-14">
                <div className="w-full max-w-[440px] sm:ml-[max(0px,calc(50%_-_400px))]">
                    {props.flash?.success && (
                        <div role="status" className="mb-6">
                            <Notice tone="ok">{props.flash.success}</Notice>
                        </div>
                    )}

                    <Instrument label={label}>{children}</Instrument>
                </div>
            </main>

            <RulerFooter note="Powered by NeoEssentials" />
        </div>
    );
}
