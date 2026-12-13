import {
    forwardRef,
    InputHTMLAttributes,
    useEffect,
    useImperativeHandle,
    useRef,
} from 'react';

/**
 * Ground Station text field (.field): --bg-deep fill, --rule-strong hairline, 44px tall,
 * accent border + ring on focus, 3px danger bar when aria-invalid="true".
 * Pass `aria-invalid` when the field has an error. Add "field--sm" for 40px, or
 * "mono" for ids, UUIDs, coordinates and commands.
 */
export default forwardRef(function TextInput(
    {
        type = 'text',
        className = '',
        isFocused = false,
        ...props
    }: InputHTMLAttributes<HTMLInputElement> & { isFocused?: boolean },
    ref,
) {
    const localRef = useRef<HTMLInputElement>(null);

    useImperativeHandle(ref, () => ({
        focus: () => localRef.current?.focus(),
    }));

    useEffect(() => {
        if (isFocused) {
            localRef.current?.focus();
        }
    }, [isFocused]);

    return <input {...props} type={type} className={`field ${className}`} ref={localRef} />;
});
