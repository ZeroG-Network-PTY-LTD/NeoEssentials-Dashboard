import DangerButton from '@/Components/DangerButton';
import InputError from '@/Components/InputError';
import InputLabel from '@/Components/InputLabel';
import Modal from '@/Components/Modal';
import PrimaryButton from '@/Components/PrimaryButton';
import SecondaryButton from '@/Components/SecondaryButton';
import TextInput from '@/Components/TextInput';
import { router, useForm } from '@inertiajs/react';
import { CheckCircle2, ShieldAlert } from 'lucide-react';
import { FormEventHandler, useRef, useState } from 'react';

/** Server-computed 2FA state from ProfileController::edit. The secret itself is only ever
 *  present (as qrCode/setupKey) while setup is pending, never once 2FA is confirmed. */
export interface TwoFactorState {
    enabled: boolean;
    pending: boolean;
    /** Admin accounts must have 2FA to use the dashboard (EnsureTwoFactorEnabled). */
    required: boolean;
    qrCode: string | null;
    setupKey: string | null;
    /** Plaintext recovery codes, only on the one page load right after they were generated. */
    recoveryCodes: string[] | null;
    recoveryCodesRemaining: number | null;
}

type PasswordAction = 'regenerate' | 'disable';

export default function TwoFactorAuthenticationForm({
    twoFactor,
    className = '',
}: {
    twoFactor: TwoFactorState;
    className?: string;
}) {
    const [enabling, setEnabling] = useState(false);
    const [passwordAction, setPasswordAction] = useState<PasswordAction | null>(null);
    // Accounts created through Discord login have a random password nobody knows, so the
    // modal also accepts a current authenticator code instead.
    const [useAppCode, setUseAppCode] = useState(false);
    const passwordInput = useRef<HTMLInputElement>(null);
    const appCodeInput = useRef<HTMLInputElement>(null);

    const confirmForm = useForm({ code: '' });
    const passwordForm = useForm({ password: '', code: '' });

    const enable = () => {
        setEnabling(true);
        router.post(route('two-factor.enable'), {}, {
            preserveScroll: true,
            onFinish: () => setEnabling(false),
        });
    };

    const cancelSetup = () => {
        router.delete(route('two-factor.disable'), { preserveScroll: true });
    };

    const confirm: FormEventHandler = (e) => {
        e.preventDefault();

        confirmForm.post(route('two-factor.confirm'), {
            preserveScroll: true,
            onSuccess: () => confirmForm.reset(),
            onError: () => confirmForm.reset('code'),
        });
    };

    const closeModal = () => {
        setPasswordAction(null);
        setUseAppCode(false);
        passwordForm.clearErrors();
        passwordForm.reset();
    };

    const toggleAppCode = () => {
        setUseAppCode((current) => !current);
        passwordForm.clearErrors();
        passwordForm.reset();
    };

    const submitPassword: FormEventHandler = (e) => {
        e.preventDefault();

        const options = {
            preserveScroll: true,
            onSuccess: () => closeModal(),
            onError: () => (useAppCode ? appCodeInput : passwordInput).current?.focus(),
            onFinish: () => passwordForm.reset(),
        };

        if (passwordAction === 'regenerate') {
            passwordForm.post(route('two-factor.recovery-codes'), options);
        } else {
            passwordForm.delete(route('two-factor.disable'), options);
        }
    };

    return (
        <section className={className}>
            <header>
                <h2 className="font-display text-[14px] font-semibold text-[var(--mc-text-primary)]">
                    Two-Factor Authentication
                </h2>

                <p className="mt-1 text-[13px] text-[var(--mc-text-muted)]">
                    Require a code from an authenticator app (Google Authenticator, Authy,
                    1Password and similar) in addition to your password or Discord login.
                </p>
            </header>

            {twoFactor.required && !twoFactor.enabled && (
                <div className="mt-4 flex items-start gap-2.5 rounded-[var(--radius-lg)] border border-[var(--mc-ember-400)] bg-[var(--mc-ember-50)] px-4 py-3 text-[13px] text-[var(--mc-ember-500)]">
                    <ShieldAlert size={16} className="mt-0.5 shrink-0" />
                    <span>
                        Admin accounts must turn on two-factor authentication before the
                        dashboard unlocks.
                    </span>
                </div>
            )}

            {!twoFactor.enabled && !twoFactor.pending && (
                <div className="mt-4">
                    <PrimaryButton type="button" onClick={enable} disabled={enabling}>
                        Enable
                    </PrimaryButton>
                </div>
            )}

            {twoFactor.pending && (
                <div className="mt-4 space-y-4">
                    <p className="text-[13px] text-[var(--mc-text-secondary)]">
                        Scan this QR code with your authenticator app, or enter the setup key
                        manually. Then type the 6-digit code it shows to finish turning on
                        two-factor authentication.
                    </p>

                    {twoFactor.qrCode && (
                        <div className="inline-block rounded-[var(--radius)] bg-white p-2">
                            <img
                                src={twoFactor.qrCode}
                                alt="Two-factor authentication QR code"
                                width={192}
                                height={192}
                            />
                        </div>
                    )}

                    {twoFactor.setupKey && (
                        <div className="text-[13px] text-[var(--mc-text-secondary)]">
                            Setup key:{' '}
                            <code className="break-all rounded bg-[var(--mc-bg-surface-raised)] px-1.5 py-0.5 font-mono text-[var(--mc-text-primary)]">
                                {twoFactor.setupKey}
                            </code>
                        </div>
                    )}

                    <form onSubmit={confirm} className="space-y-3">
                        <div>
                            <InputLabel htmlFor="two_factor_code" value="Code" />

                            <TextInput
                                id="two_factor_code"
                                type="text"
                                inputMode="numeric"
                                autoComplete="one-time-code"
                                maxLength={6}
                                value={confirmForm.data.code}
                                onChange={(e) => confirmForm.setData('code', e.target.value)}
                                className="mt-1 block w-40 font-mono tracking-widest"
                            />

                            <InputError message={confirmForm.errors.code} className="mt-2" />
                        </div>

                        <div className="flex items-center gap-3">
                            <PrimaryButton disabled={confirmForm.processing}>Confirm</PrimaryButton>
                            <SecondaryButton onClick={cancelSetup}>Cancel</SecondaryButton>
                        </div>
                    </form>
                </div>
            )}

            {twoFactor.enabled && (
                <div className="mt-4 space-y-4">
                    <div className="flex items-center gap-2 rounded-[var(--radius)] border border-[var(--mc-moss-400,var(--mc-moss-500))] bg-[var(--mc-moss-50)] px-3 py-2 text-[13px] text-[var(--mc-moss-500)]">
                        <CheckCircle2 size={16} className="shrink-0" />
                        Two-factor authentication is on.
                        {twoFactor.recoveryCodesRemaining !== null &&
                            ` ${twoFactor.recoveryCodesRemaining} recovery code${twoFactor.recoveryCodesRemaining === 1 ? '' : 's'} left.`}
                    </div>

                    {twoFactor.recoveryCodes && twoFactor.recoveryCodes.length > 0 && (
                        <div className="space-y-2">
                            <p className="text-[13px] font-medium text-[var(--mc-text-primary)]">
                                Save these recovery codes somewhere safe now. They will not be
                                shown again. Each one lets you log in once if you lose access to
                                your authenticator app.
                            </p>
                            <ul className="grid grid-cols-1 gap-1 rounded-[var(--radius)] bg-[var(--mc-bg-surface-raised)] p-3 font-mono text-[13px] text-[var(--mc-text-primary)] sm:grid-cols-2">
                                {twoFactor.recoveryCodes.map((code) => (
                                    <li key={code}>{code}</li>
                                ))}
                            </ul>
                        </div>
                    )}

                    <div className="flex flex-wrap items-center gap-3">
                        <SecondaryButton onClick={() => setPasswordAction('regenerate')}>
                            Regenerate recovery codes
                        </SecondaryButton>
                        <DangerButton type="button" onClick={() => setPasswordAction('disable')}>
                            Disable
                        </DangerButton>
                    </div>
                </div>
            )}

            <Modal show={passwordAction !== null} onClose={closeModal}>
                <form onSubmit={submitPassword} className="p-6">
                    <h2 className="font-display text-[14px] font-semibold text-[var(--mc-text-primary)]">
                        {passwordAction === 'regenerate'
                            ? 'Generate new recovery codes?'
                            : 'Disable two-factor authentication?'}
                    </h2>

                    <p className="mt-1 text-[13px] text-[var(--mc-text-muted)]">
                        {passwordAction === 'regenerate'
                            ? 'Your current recovery codes will stop working.'
                            : twoFactor.required
                              ? 'Admin accounts cannot use the dashboard without two-factor authentication, so you will have to set it up again.'
                              : 'Your account will be protected by your password only.'}{' '}
                        {useAppCode
                            ? 'Enter the current code from your authenticator app to continue.'
                            : 'Enter your current password to continue.'}
                    </p>

                    {useAppCode ? (
                        <div className="mt-6">
                            <InputLabel
                                htmlFor="two_factor_identity_code"
                                value="Code from your authenticator app"
                                className="sr-only"
                            />

                            <TextInput
                                id="two_factor_identity_code"
                                type="text"
                                name="code"
                                ref={appCodeInput}
                                inputMode="numeric"
                                autoComplete="one-time-code"
                                maxLength={6}
                                value={passwordForm.data.code}
                                onChange={(e) => passwordForm.setData('code', e.target.value)}
                                className="mt-1 block w-40 font-mono tracking-widest"
                                isFocused
                                placeholder="123456"
                            />

                            <InputError message={passwordForm.errors.code} className="mt-2" />
                        </div>
                    ) : (
                        <div className="mt-6">
                            <InputLabel htmlFor="two_factor_password" value="Password" className="sr-only" />

                            <TextInput
                                id="two_factor_password"
                                type="password"
                                name="password"
                                ref={passwordInput}
                                value={passwordForm.data.password}
                                onChange={(e) => passwordForm.setData('password', e.target.value)}
                                className="mt-1 block w-3/4"
                                autoComplete="current-password"
                                isFocused
                                placeholder="Password"
                            />

                            <InputError message={passwordForm.errors.password} className="mt-2" />
                        </div>
                    )}

                    <button
                        type="button"
                        onClick={toggleAppCode}
                        className="mt-3 text-[13px] text-[var(--mc-text-muted)] underline hover:text-[var(--mc-text-primary)]"
                    >
                        {useAppCode
                            ? 'Use your password instead'
                            : 'Use a code from your authenticator app instead'}
                    </button>

                    <div className="mt-6 flex justify-end">
                        <SecondaryButton onClick={closeModal}>Cancel</SecondaryButton>

                        {passwordAction === 'regenerate' ? (
                            <PrimaryButton className="ms-3" disabled={passwordForm.processing}>
                                Regenerate
                            </PrimaryButton>
                        ) : (
                            <DangerButton className="ms-3" disabled={passwordForm.processing}>
                                Disable
                            </DangerButton>
                        )}
                    </div>
                </form>
            </Modal>
        </section>
    );
}
