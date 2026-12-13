import InputError from '@/Components/InputError';
import InputLabel from '@/Components/InputLabel';
import PrimaryButton from '@/Components/PrimaryButton';
import TextInput from '@/Components/TextInput';
import GuestLayout from '@/Layouts/GuestLayout';
import { Head, Link, useForm } from '@inertiajs/react';
import { FormEventHandler, useState } from 'react';

export default function TwoFactorChallenge() {
    const [recovery, setRecovery] = useState(false);

    const { data, setData, post, processing, errors, reset, clearErrors } =
        useForm({
            code: '',
            recovery_code: '',
        });

    const toggleRecovery = () => {
        setRecovery(!recovery);
        clearErrors();
        reset();
    };

    const submit: FormEventHandler = (e) => {
        e.preventDefault();

        post(route('two-factor.login.store'), {
            onFinish: () => reset(),
        });
    };

    return (
        <GuestLayout>
            <Head title="Two-Factor Authentication" />

            <h1 className="font-display text-xl font-semibold text-[var(--mc-text-primary)]">
                Two-factor authentication
            </h1>
            <div className="mb-4 mt-1 text-sm text-[var(--mc-text-secondary)]">
                {recovery
                    ? 'Enter one of your emergency recovery codes. Each code works only once.'
                    : 'Enter the 6-digit code from your authenticator app to finish logging in.'}
            </div>

            <form onSubmit={submit}>
                {recovery ? (
                    <div className="mt-4">
                        <InputLabel htmlFor="recovery_code" value="Recovery code" />

                        <TextInput
                            id="recovery_code"
                            type="text"
                            name="recovery_code"
                            value={data.recovery_code}
                            className="mt-1 block w-full font-mono"
                            autoComplete="one-time-code"
                            isFocused={true}
                            onChange={(e) => setData('recovery_code', e.target.value)}
                        />

                        <InputError message={errors.recovery_code} className="mt-2" />
                    </div>
                ) : (
                    <div className="mt-4">
                        <InputLabel htmlFor="code" value="Authentication code" />

                        <TextInput
                            id="code"
                            type="text"
                            name="code"
                            value={data.code}
                            className="mt-1 block w-full font-mono tracking-widest"
                            inputMode="numeric"
                            autoComplete="one-time-code"
                            maxLength={6}
                            isFocused={true}
                            onChange={(e) => setData('code', e.target.value)}
                        />

                        <InputError message={errors.code} className="mt-2" />
                    </div>
                )}

                <div className="mt-4 flex items-center justify-between">
                    <button
                        type="button"
                        onClick={toggleRecovery}
                        className="rounded-md text-sm text-[var(--mc-text-secondary)] underline hover:text-[var(--mc-text-primary)] focus:outline-none focus:ring-2 focus:ring-[var(--mc-cyan-500)] focus:ring-offset-2 focus:ring-offset-[var(--mc-bg-surface)]"
                    >
                        {recovery ? 'Use an authentication code' : 'Use a recovery code'}
                    </button>

                    <PrimaryButton className="ms-4" disabled={processing}>
                        Log in
                    </PrimaryButton>
                </div>
            </form>

            <div className="mt-6 text-center">
                <Link
                    href={route('login')}
                    className="text-sm text-[var(--mc-text-muted)] underline hover:text-[var(--mc-text-primary)]"
                >
                    Back to login
                </Link>
            </div>
        </GuestLayout>
    );
}
