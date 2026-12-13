import { ButtonHTMLAttributes } from 'react';
import type { ButtonSize } from './PrimaryButton';

const SIZE: Record<ButtonSize, string> = { sm: 'btn-sm', lg: 'btn-lg' };

/** Destructive action: --danger text and hairline, tinted on hover. Never a filled red block. */
export default function DangerButton({
    className = '',
    size,
    block = false,
    children,
    ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & { size?: ButtonSize; block?: boolean }) {
    return (
        <button
            {...props}
            className={`btn btn-danger ${size ? SIZE[size] : ''} ${block ? 'btn-block' : ''} ${className}`}
        >
            {children}
        </button>
    );
}
