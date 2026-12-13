import { InputHTMLAttributes } from 'react';

/** Native 18px checkbox tinted with the accent (the browser keeps the tick readable in both themes). */
export default function Checkbox({ className = '', ...props }: InputHTMLAttributes<HTMLInputElement>) {
    return <input {...props} type="checkbox" className={`shrink-0 ${className}`} />;
}
