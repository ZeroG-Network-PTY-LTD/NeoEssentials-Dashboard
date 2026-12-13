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
        <GuestLayout label="2FA">
            <Head title="Two-factor authentication" />

            <h1 className="page-title page-title--sm">Two-factor authentication</h1>
            <p className="mt-2 text-ink-2">
                {recovery
                    ? 'Enter one of your emergency recovery codes. Each code works only once.'
                    : 'Enter the 6-digit code from your authenticator app to finish logging in.'}
            </p>

            <form onSubmit={submit} className="mt-6 border-t border-rule pt-6">
                {recovery ? (
                    <div>
                        <InputLabel htmlFor="recovery_code" value="Recovery code" />

                        <TextInput
                            id="recovery_code"
                            type="text"
                            name="recovery_code"
                            value={data.recovery_code}
                            className="mono mt-1.5 block w-full"
                            autoComplete="one-time-code"
                            isFocused={true}
                            aria-invalid={!!errors.recovery_code}
                            onChange={(e) => setData('recovery_code', e.target.value)}
                        />

                        <InputError message={errors.recovery_code} className="mt-2" />
                    </div>
                ) : (
                    <div>
                        <InputLabel htmlFor="code" value="Authentication code" />

                        <TextInput
                            id="code"
                            type="text"
                            name="code"
                            value={data.code}
                            className="mono mt-1.5 block w-full tracking-[0.3em]"
                            inputMode="numeric"
                            autoComplete="one-time-code"
                            maxLength={6}
                            isFocused={true}
                            aria-invalid={!!errors.code}
                            onChange={(e) => setData('code', e.target.value)}
                        />

                        <InputError message={errors.code} className="mt-2" />
                    </div>
                )}

                <div className="mt-6 flex flex-wrap items-center justify-between gap-3">
                    <button
                        type="button"
                        onClick={toggleRecovery}
                        className="btn btn-ghost btn-sm"
                    >
                        {recovery ? 'Use an authentication code' : 'Use a recovery code'}
                    </button>

                    <PrimaryButton disabled={processing}>Log in</PrimaryButton>
                </div>
            </form>

            <div className="mt-6 border-t border-rule pt-4">
                <Link href={route('login')} className="link text-sm">
                    ← Back to login
                </Link>
            </div>
        </GuestLayout>
    );
}
