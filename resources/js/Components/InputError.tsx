import { HTMLAttributes } from 'react';

/** Field error: 13px --danger text with a mono "ERR" prefix. Renders nothing without a message. */
export default function InputError({
    message,
    className = '',
    ...props
}: HTMLAttributes<HTMLParagraphElement> & { message?: string }) {
    return message ? (
        <p {...props} className={`field-error ${className}`}>
            {message}
        </p>
    ) : null;
}
