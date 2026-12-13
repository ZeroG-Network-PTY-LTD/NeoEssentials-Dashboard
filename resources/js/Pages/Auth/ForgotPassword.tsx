import InputError from '@/Components/InputError';
import InputLabel from '@/Components/InputLabel';
import PrimaryButton from '@/Components/PrimaryButton';
import TextInput from '@/Components/TextInput';
import { Notice } from '@/Components/Station';
import GuestLayout from '@/Layouts/GuestLayout';
import { Head, useForm } from '@inertiajs/react';
import { FormEventHandler } from 'react';

export default function ForgotPassword({ status }: { status?: string }) {
    const { data, setData, post, processing, errors } = useForm({
        email: '',
    });

    const submit: FormEventHandler = (e) => {
        e.preventDefault();

        post(route('password.email'));
    };

    return (
        <GuestLayout label="RESET">
            <Head title="Forgot password" />

            <h1 className="page-title page-title--sm">Forgot your password?</h1>
            <p className="mt-2 text-ink-2">
                No problem. Just let us know your email address and we will
                email you a password reset link that will allow you to choose
                a new one.
            </p>

            {status && (
                <div role="status" className="mt-4">
                    <Notice tone="ok">{status}</Notice>
                </div>
            )}

            <form onSubmit={submit} className="mt-6 border-t border-rule pt-6">
                <InputLabel htmlFor="email" value="Email" />

                <TextInput
                    id="email"
                    type="email"
                    name="email"
                    value={data.email}
                    className="mt-1.5 block w-full"
                    isFocused={true}
                    aria-invalid={!!errors.email}
                    onChange={(e) => setData('email', e.target.value)}
                />

                <InputError message={errors.email} className="mt-2" />

                <div className="mt-6 flex items-center justify-end">
                    <PrimaryButton disabled={processing}>
                        Email password reset link
                    </PrimaryButton>
                </div>
            </form>
        </GuestLayout>
    );
}
