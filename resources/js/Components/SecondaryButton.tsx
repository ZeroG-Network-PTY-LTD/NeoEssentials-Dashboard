import { ButtonHTMLAttributes } from 'react';
import type { ButtonSize } from './PrimaryButton';

const SIZE: Record<ButtonSize, string> = { sm: 'btn-sm', lg: 'btn-lg' };

/** Secondary action: hairline --rule-strong border, transparent fill. Defaults to type="button". */
export default function SecondaryButton({
    type = 'button',
    className = '',
    size,
    block = false,
    children,
    ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & { size?: ButtonSize; block?: boolean }) {
    return (
        <button
            {...props}
            type={type}
            className={`btn btn-secondary ${size ? SIZE[size] : ''} ${block ? 'btn-block' : ''} ${className}`}
        >
            {children}
        </button>
    );
}
