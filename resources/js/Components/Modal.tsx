import {
    Dialog,
    DialogPanel,
    Transition,
    TransitionChild,
} from '@headlessui/react';
import { PropsWithChildren } from 'react';

/**
 * Ground Station dialog: an opaque 2px panel with a --rule-strong hairline over a flat
 * scrim (no blur, no shadow). It appears and disappears at once: no fade, scale or
 * slide. Props and behaviour (focus trap, Escape, outside click via onClose) unchanged.
 *
 * Inside, use .dialog-head (title row), .dialog-body and .dialog-foot (button row),
 * or your own padding.
 */
export default function Modal({
    children,
    show = false,
    maxWidth = '2xl',
    closeable = true,
    onClose = () => {},
}: PropsWithChildren<{
    show: boolean;
    maxWidth?: 'sm' | 'md' | 'lg' | 'xl' | '2xl';
    closeable?: boolean;
    onClose: CallableFunction;
}>) {
    const close = () => {
        if (closeable) {
            onClose();
        }
    };

    const maxWidthClass = {
        sm: 'sm:max-w-sm',
        md: 'sm:max-w-md',
        lg: 'sm:max-w-lg',
        xl: 'sm:max-w-xl',
        '2xl': 'sm:max-w-2xl',
    }[maxWidth];

    return (
        <Transition show={show}>
            <Dialog
                as="div"
                id="modal"
                className="fixed inset-0 z-50 flex items-center overflow-y-auto px-4 py-6 sm:px-0"
                onClose={close}
            >
                <TransitionChild>
                    <div className="scrim" />
                </TransitionChild>

                <TransitionChild>
                    <DialogPanel className={`dialog mb-6 overflow-hidden sm:mx-auto sm:w-full ${maxWidthClass}`}>
                        {children}
                    </DialogPanel>
                </TransitionChild>
            </Dialog>
        </Transition>
    );
}
