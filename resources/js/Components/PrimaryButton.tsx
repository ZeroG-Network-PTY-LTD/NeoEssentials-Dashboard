import { ButtonHTMLAttributes } from 'react';

export type ButtonSize = 'sm' | 'lg';

const SIZE: Record<ButtonSize, string> = { sm: 'btn-sm', lg: 'btn-lg' };

/** Primary action: amber (night) / rust (day) with the key edge. One per view. */
export default function PrimaryButton({
    className = '',
    size,
    block = false,
    children,
    ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & { size?: ButtonSize; block?: boolean }) {
    return (
        <button
            {...props}
            className={`btn btn-primary ${size ? SIZE[size] : ''} ${block ? 'btn-block' : ''} ${className}`}
        >
            {children}
        </button>
    );
}
