import { ReactNode } from 'react';

export interface SwitchOption<T extends string> {
    value: T;
    label: ReactNode;
    /** Full name for screen readers when `label` is a short code. */
    srLabel?: string;
}

/**
 * Segmented hardware switches (filters, view modes, sub-nav). Buttons with aria-pressed;
 * the selected segment inverts. Labels render as mono uppercase.
 */
export default function Switchbank<T extends string>({
    options,
    value,
    onChange,
    label,
    scroll = false,
    size,
    className = '',
}: {
    options: SwitchOption<T>[];
    value: T;
    onChange: (value: T) => void;
    /** Group name for assistive tech, e.g. "Status". */
    label: string;
    /** Scroll with an edge fade below 1024px instead of wrapping. */
    scroll?: boolean;
    size?: 'sm';
    className?: string;
}) {
    return (
        <div
            role="group"
            aria-label={label}
            className={`switchbank ${scroll ? 'switchbank--scroll' : ''} ${size === 'sm' ? 'switchbank--sm' : ''} ${className}`}
        >
            {options.map((o) => (
                <button key={o.value} type="button" aria-pressed={o.value === value} onClick={() => onChange(o.value)}>
                    {o.srLabel ? (
                        <>
                            <span aria-hidden="true">{o.label}</span>
                            <span className="sr-only">{o.srLabel}</span>
                        </>
                    ) : (
                        o.label
                    )}
                </button>
            ))}
        </div>
    );
}
