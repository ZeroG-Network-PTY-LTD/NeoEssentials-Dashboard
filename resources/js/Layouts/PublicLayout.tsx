import { Link } from '@inertiajs/react';
import { PropsWithChildren, ReactNode } from 'react';
import { SiteHeader, SkipLink, RulerFooter } from '@/Components/Station/Shell';

export interface PublicNavItem {
    label: string;
    href: string;
    /** Marks the current page (accent underline, aria-current). */
    current?: boolean;
}

/**
 * Public shell for pages that do not use the dashboard layout (Welcome, Player lookup):
 * skip link, sticky header with nav links (>= 768, a Menu sheet below), the page's own
 * auth actions on the right, `main.wrap`, ruler footer. Start the page with a <ChartBand>.
 *
 * The page keeps its own auth logic: pass the exact links it shows today as `nav` and
 * `actions` (e.g. Log in / Register, or Dashboard / Profile).
 */
export default function PublicLayout({
    nav = [],
    actions,
    footerNote = 'Powered by NeoEssentials',
    children,
}: PropsWithChildren<{
    nav?: PublicNavItem[];
    /** Right-hand buttons (btn btn-sm ...), always visible. */
    actions?: ReactNode;
    footerNote?: ReactNode;
}>) {
    const menu =
        nav.length > 0 ? (
            <nav aria-label="Site">
                <div className="rows">
                    {nav.map((item) => (
                        <Link
                            key={item.href}
                            href={item.href}
                            className="row"
                            aria-current={item.current ? 'page' : undefined}
                        >
                            {item.label}
                        </Link>
                    ))}
                </div>
            </nav>
        ) : undefined;

    return (
        <div className="station-shell">
            <SkipLink />
            <SiteHeader brandHref="/" brandLabel="NeoEssentials home" menu={menu} menuBreakpoint="md">
                {nav.length > 0 && (
                    <nav aria-label="Site" className="hidden md:flex">
                        {nav.map((item) => (
                            <Link
                                key={item.href}
                                href={item.href}
                                className="nav-link"
                                aria-current={item.current ? 'page' : undefined}
                            >
                                {item.label}
                            </Link>
                        ))}
                    </nav>
                )}
                {actions && (
                    <>
                        {nav.length > 0 && <span className="nav-sep hidden md:block" aria-hidden="true" />}
                        <div className="flex items-center gap-2">{actions}</div>
                    </>
                )}
            </SiteHeader>

            <main id="main" className="wrap flex-1 pt-8">
                {children}
            </main>

            <RulerFooter note={footerNote} />
        </div>
    );
}
