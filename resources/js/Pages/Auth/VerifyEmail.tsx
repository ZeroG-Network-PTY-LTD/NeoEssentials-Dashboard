import PrimaryButton from '@/Components/PrimaryButton';
import { Notice } from '@/Components/Station';
import GuestLayout from '@/Layouts/GuestLayout';
import { Head, Link, useForm } from '@inertiajs/react';
import { FormEventHandler } from 'react';

export default function VerifyEmail({ status }: { status?: string }) {
    const { post, processing } = useForm({});

    const submit: FormEventHandler = (e) => {
        e.preventDefault();

        post(route('verification.send'));
    };

    return (
        <GuestLayout label="VERIFY">
            <Head title="Email verification" />

            <h1 className="page-title page-title--sm">Verify your email</h1>
            <p className="mt-2 text-ink-2">
                Thanks for signing up. Before getting started, could you verify
                your email address by clicking on the link we just emailed to
                you? If you didn't receive the email, we will gladly send you
                another.
            </p>

            {status === 'verification-link-sent' && (
                <div role="status" className="mt-4">
                    <Notice tone="ok">
                        A new verification link has been sent to the email address
                        you provided during registration.
                    </Notice>
                </div>
            )}

            <form onSubmit={submit} className="mt-6 border-t border-rule pt-6">
                <div className="flex flex-wrap items-center justify-between gap-3">
                    <PrimaryButton disabled={processing}>
                        Resend verification email
                    </PrimaryButton>

                    <Link
                        href={route('logout')}
                        method="post"
                        as="button"
                        className="btn btn-ghost btn-sm"
                    >
                        Log out
                    </Link>
                </div>
            </form>
        </GuestLayout>
    );
}
