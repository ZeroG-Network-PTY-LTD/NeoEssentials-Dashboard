import { Link, usePage } from '@inertiajs/react';
import { ReactNode, useEffect, useId, useRef, useState } from 'react';
import ThemeToggle from './ThemeToggle';
import UtcClock from './UtcClock';

/** Brand mark: framed logo + wordmark "ZeroG NeoEssentials". The link carries the name. */
export function Brand({
    href = '/',
    label = 'NeoEssentials home',
    title,
    product = 'NeoEssentials',
}: {
    href?: string;
    label?: string;
    title?: string;
    product?: string;
}) {
    return (
        <Link href={href} className="brand" aria-label={label} title={title}>
            <span className="brand-frame">
                <img src="/images/logo.png" alt="" width={24} height={24} className="h-6 w-6 object-contain" />
            </span>
            <span className="wordmark wordmark--collapse" aria-hidden="true">
                <b>ZeroG</b> <span>{product}</span>
            </span>
        </Link>
    );
}

/** "Skip to content" link to #main. Put it first inside every shell. */
export function SkipLink({ target = '#main' }: { target?: string }) {
    return (
        <a
            href={target}
            className="skip-link btn btn-primary sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-3 focus:z-[60]"
        >
            Skip to content
        </a>
    );
}

/**
 * Sticky, solid site header: brand, optional meta readout (>= 1024), optional UTC clock
 * (>= 1024), a right-hand cluster (children), the NIGHT | DAY switch, and a "Menu" button
 * that opens a full-width sheet below the header when `menu` is given.
 *
 * The sheet closes on navigation and on Escape (focus returns to the button).
 */
export function SiteHeader({
    brandHref = '/',
    brandLabel = 'NeoEssentials home',
    brandTitle,
    product = 'NeoEssentials',
    meta,
    clock = false,
    children,
    menu,
    menuBreakpoint = 'md',
}: {
    brandHref?: string;
    brandLabel?: string;
    brandTitle?: string;
    product?: string;
    /** Machine readout beside the brand (server name, version). Hidden below 1024px. */
    meta?: ReactNode;
    clock?: boolean;
    /** Right-hand cluster, before the theme switch: nav links, status, account. */
    children?: ReactNode;
    /** Contents of the mobile menu sheet (usually a <nav> of `a.row` links). */
    menu?: ReactNode;
    /** Width from which the menu button hides (the desktop nav takes over). */
    menuBreakpoint?: 'md' | 'lg';
}) {
    const { url } = usePage();
    const [open, setOpen] = useState(false);
    const buttonRef = useRef<HTMLButtonElement>(null);
    const sheetId = useId();

    useEffect(() => setOpen(false), [url]);

    useEffect(() => {
        if (!open) return;
        const onKey = (e: KeyboardEvent) => {
            if (e.key === 'Escape') {
                setOpen(false);
                buttonRef.current?.focus();
            }
        };
        document.addEventListener('keydown', onKey);
        return () => document.removeEventListener('keydown', onKey);
    }, [open]);

    const hideAt = menuBreakpoint === 'lg' ? 'lg:hidden' : 'md:hidden';

    return (
        <header className="site-header">
            <div className="site-header-inner">
                <Brand href={brandHref} label={brandLabel} title={brandTitle} product={product} />
                {meta && <div className="hidden min-w-0 lg:flex">{meta}</div>}
                {clock && <UtcClock />}
                <div className="ml-auto flex min-w-0 items-center gap-3 sm:gap-4">
                    {children}
                    <ThemeToggle />
                    {menu && (
                        <button
                            ref={buttonRef}
                            type="button"
                            className={`menu-button ${hideAt}`}
                            aria-expanded={open}
                            aria-controls={sheetId}
                            onClick={() => setOpen((o) => !o)}
                        >
                            {open ? 'Close' : 'Menu'}
                        </button>
                    )}
                </div>
            </div>
            {menu && open && (
                <div id={sheetId} className={`menu-sheet ${hideAt}`}>
                    {menu}
                </div>
            )}
        </header>
    );
}

/** Ruler footer: tick strip, then the station line and an optional note. */
export function RulerFooter({ note }: { note?: ReactNode }) {
    return (
        <footer className="ruler-footer">
            <div className="ruler-strip" aria-hidden="true" />
            <div className="wrap ruler-footer-inner">
                <p className="mono text-xs text-ink-2">ZEROG NETWORK · NEOESSENTIALS GROUND STATION</p>
                {note && <p className="text-[13px] text-ink-2">{note}</p>}
            </div>
        </footer>
    );
}
