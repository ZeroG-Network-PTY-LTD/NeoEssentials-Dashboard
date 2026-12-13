import { forwardRef, HTMLAttributes, ReactNode, SelectHTMLAttributes, TextareaHTMLAttributes } from 'react';

/**
 * Label row: label on the left; mono field id and an accent REQ marker on the right.
 * Screen readers get "(required)".
 */
export function FieldHead({
    htmlFor,
    label,
    fieldId,
    required = false,
    labelId,
}: {
    htmlFor?: string;
    label: ReactNode;
    /** Mono id shown on the right, e.g. the config key "max_homes". */
    fieldId?: string;
    required?: boolean;
    labelId?: string;
}) {
    const L = htmlFor ? 'label' : 'span';
    return (
        <div className="field-head">
            <L className="field-label" htmlFor={htmlFor} id={labelId}>
                {label}
                {required && <span className="sr-only"> (required)</span>}
            </L>
            {(fieldId || required) && (
                <span className="field-meta" aria-hidden="true">
                    {fieldId && <span className="field-id">{fieldId}</span>}
                    {required && <span className="req">REQ</span>}
                </span>
            )}
        </div>
    );
}

/** Short second-person help under a field. */
export function FieldHelp({ className = '', children, ...props }: HTMLAttributes<HTMLParagraphElement>) {
    return (
        <p {...props} className={`field-help ${className}`}>
            {children}
        </p>
    );
}

/** <select> styled as a .field (custom drawn arrow). `compact` is the 40px height. */
export const Select = forwardRef<HTMLSelectElement, SelectHTMLAttributes<HTMLSelectElement> & { compact?: boolean }>(
    function Select({ className = '', compact = false, children, ...props }, ref) {
        return (
            <select {...props} ref={ref} className={`field ${compact ? 'field--sm' : ''} ${className}`}>
                {children}
            </select>
        );
    },
);

/** <textarea> styled as a .field. `log` switches to the mono, no-wrap log style. */
export const TextArea = forwardRef<HTMLTextAreaElement, TextareaHTMLAttributes<HTMLTextAreaElement> & { log?: boolean }>(
    function TextArea({ className = '', log = false, ...props }, ref) {
        return <textarea {...props} ref={ref} className={`field ${log ? 'field--log' : ''} ${className}`} />;
    },
);
