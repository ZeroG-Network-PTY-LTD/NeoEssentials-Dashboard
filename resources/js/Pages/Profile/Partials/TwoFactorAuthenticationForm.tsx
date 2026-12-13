import DangerButton from '@/Components/DangerButton';
import InputError from '@/Components/InputError';
import InputLabel from '@/Components/InputLabel';
import Modal from '@/Components/Modal';
import PrimaryButton from '@/Components/PrimaryButton';
import SecondaryButton from '@/Components/SecondaryButton';
import TextInput from '@/Components/TextInput';
import { Notice, Panel, PendingLabel, StateWord, Well } from '@/Components/Station';
import { router, useForm } from '@inertiajs/react';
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
        <Panel
            title="Two-factor authentication"
            meta="2FA"
            className={className}
            bodyClassName="pt-4"
            action={
                <StateWord
                    tone={twoFactor.enabled ? 'ok' : twoFactor.pending ? 'warn' : 'off'}
                    code={twoFactor.enabled ? 'ON' : twoFactor.pending ? 'SETUP' : 'OFF'}
                    srLabel={
                        twoFactor.enabled
                            ? 'Two-factor authentication on'
                            : twoFactor.pending
                              ? 'Two-factor setup in progress'
                              : 'Two-factor authentication off'
                    }
                />
            }
        >
            <p className="text-ink-2">
                Require a code from an authenticator app (Google Authenticator, Authy,
                1Password and similar) in addition to your password or Discord login.
            </p>

            {twoFactor.required && !twoFactor.enabled && (
                <Notice tone="hold" code="REQ" className="mt-4">
                    Admin accounts must turn on two-factor authentication before the
                    dashboard unlocks.
                </Notice>
            )}

            {!twoFactor.enabled && !twoFactor.pending && (
                <div className="mt-5">
                    <PrimaryButton type="button" onClick={enable} disabled={enabling} aria-busy={enabling}>
                        {enabling ? <PendingLabel>Enabling</PendingLabel> : 'Enable'}
                    </PrimaryButton>
                </div>
            )}

            {twoFactor.pending && (
                <div className="instrument mt-6">
                    <span className="instrument-label" aria-hidden="true">
                        2FA SETUP
                    </span>
                    <div className="space-y-5">
                        <p className="text-ink-2">
                            Scan this QR code with your authenticator app, or enter the setup key
                            manually. Then type the 6-digit code it shows to finish turning on
                            two-factor authentication.
                        </p>

                        {twoFactor.qrCode && (
                            <div className="inline-block border border-rule-strong bg-white p-2">
                                <img
                                    src={twoFactor.qrCode}
                                    alt="Two-factor authentication QR code"
                                    width={192}
                                    height={192}
                                />
                            </div>
                        )}

                        {twoFactor.setupKey && (
                            <div>
                                <span className="field-label">Setup key</span>
                                <Well className="mt-1.5">
                                    <code className="callsign whitespace-normal break-all">
                                        {twoFactor.setupKey}
                                    </code>
                                </Well>
                            </div>
                        )}

                        <form onSubmit={confirm} className="space-y-4 border-t border-rule pt-5">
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
                                    className="mono mt-1.5 block w-44 tracking-[0.3em]"
                                    aria-invalid={!!confirmForm.errors.code}
                                />

                                <InputError message={confirmForm.errors.code} className="mt-2" />
                            </div>

                            <div className="flex flex-wrap items-center gap-3">
                                <PrimaryButton disabled={confirmForm.processing}>Confirm</PrimaryButton>
                                <SecondaryButton onClick={cancelSetup}>Cancel</SecondaryButton>
                            </div>
                        </form>
                    </div>
                </div>
            )}

            {twoFactor.enabled && (
                <div className="mt-5 space-y-5">
                    <Notice tone="ok">
                        Two-factor authentication is on.
                        {twoFactor.recoveryCodesRemaining !== null &&
                            ` ${twoFactor.recoveryCodesRemaining} recovery code${twoFactor.recoveryCodesRemaining === 1 ? '' : 's'} left.`}
                    </Notice>

                    {twoFactor.recoveryCodes && twoFactor.recoveryCodes.length > 0 && (
                        <div className="space-y-3">
                            <Notice tone="hold" code="SAVE">
                                Save these recovery codes somewhere safe now. They will not be
                                shown again. Each one lets you log in once if you lose access to
                                your authenticator app.
                            </Notice>
                            <ul className="well mono grid grid-cols-1 gap-1 text-[14px] text-ink sm:grid-cols-2">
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
                <form onSubmit={submitPassword}>
                    <div className="dialog-head">
                        <h2 className="section-title">
                            {passwordAction === 'regenerate'
                                ? 'Generate new recovery codes?'
                                : 'Disable two-factor authentication?'}
                        </h2>
                    </div>

                    <div className="dialog-body">
                        <p className="text-ink-2">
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
                            <div className="mt-5">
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
                                    className="mono block w-44 tracking-[0.3em]"
                                    isFocused
                                    placeholder="123456"
                                    aria-invalid={!!passwordForm.errors.code}
                                />

                                <InputError message={passwordForm.errors.code} className="mt-2" />
                            </div>
                        ) : (
                            <div className="mt-5">
                                <InputLabel htmlFor="two_factor_password" value="Password" className="sr-only" />

                                <TextInput
                                    id="two_factor_password"
                                    type="password"
                                    name="password"
                                    ref={passwordInput}
                                    value={passwordForm.data.password}
                                    onChange={(e) => passwordForm.setData('password', e.target.value)}
                                    className="block w-full sm:w-3/4"
                                    autoComplete="current-password"
                                    isFocused
                                    placeholder="Password"
                                    aria-invalid={!!passwordForm.errors.password}
                                />

                                <InputError message={passwordForm.errors.password} className="mt-2" />
                            </div>
                        )}

                        <button
                            type="button"
                            onClick={toggleAppCode}
                            className="btn btn-ghost btn-sm mt-3 -ml-3"
                        >
                            {useAppCode
                                ? 'Use your password instead'
                                : 'Use a code from your authenticator app instead'}
                        </button>
                    </div>

                    <div className="dialog-foot">
                        <SecondaryButton onClick={closeModal}>Cancel</SecondaryButton>

                        {passwordAction === 'regenerate' ? (
                            <PrimaryButton disabled={passwordForm.processing}>
                                Regenerate
                            </PrimaryButton>
                        ) : (
                            <DangerButton disabled={passwordForm.processing}>
                                Disable
                            </DangerButton>
                        )}
                    </div>
                </form>
            </Modal>
        </Panel>
    );
}
