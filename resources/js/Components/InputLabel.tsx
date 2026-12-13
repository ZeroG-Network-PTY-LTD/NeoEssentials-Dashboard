import { LabelHTMLAttributes } from 'react';

/** Field label: 14px/600, sentence case, --ink. For a label row with a field id / REQ marker use <FieldHead>. */
export default function InputLabel({
    value,
    className = '',
    children,
    ...props
}: LabelHTMLAttributes<HTMLLabelElement> & { value?: string }) {
    return (
        <label {...props} className={`field-label ${className}`}>
            {value ? value : children}
        </label>
    );
}
