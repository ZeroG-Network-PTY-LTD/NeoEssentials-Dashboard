import { ReactNode, Ref } from 'react';

export type NoticeTone = 'err' | 'hold' | 'ok' | 'note';

const NOTICE_CODE: Record<NoticeTone, string> = { err: 'ERR', hold: 'HOLD', ok: 'OK', note: 'NOTE' };

/**
 * Callout with a 3px left bar and a mono code. Replaces alerts, callouts and emoji.
 * err notices are role="alert"; pass `focusRef` to focus a form-level error after
 * failed validation.
 */
export function Notice({
    tone = 'note',
    code,
    className = '',
    children,
    focusRef,
}: {
    tone?: NoticeTone;
    code?: string;
    className?: string;
    children: ReactNode;
    focusRef?: Ref<HTMLDivElement>;
}) {
    return (
        <div
            ref={focusRef}
            tabIndex={focusRef ? -1 : undefined}
            className={`notice ${className}`}
            data-tone={tone}
            role={tone === 'err' ? 'alert' : undefined}
        >
            <span className="notice-code">{code ?? NOTICE_CODE[tone]}</span>
            {children}
        </div>
    );
}

/**
 * Fixed, opaque notice under the header (top right) for flash messages. Rendering,
 * timing and dismissal stay with the caller; this is only the look.
 */
export function Toast({
    tone = 'ok',
    code,
    onDismiss,
    children,
}: {
    tone?: NoticeTone;
    code?: string;
    onDismiss?: () => void;
    children: ReactNode;
}) {
    return (
        <div className="notice toast" data-tone={tone} role={tone === 'err' ? 'alert' : 'status'}>
            <span className="notice-code mt-[3px]">{code ?? NOTICE_CODE[tone]}</span>
            <span className="toast-body">{children}</span>
            {onDismiss && (
                <button type="button" onClick={onDismiss} className="btn btn-ghost btn-sm -my-1.5 -mr-2 shrink-0">
                    Dismiss
                </button>
            )}
        </div>
    );
}
