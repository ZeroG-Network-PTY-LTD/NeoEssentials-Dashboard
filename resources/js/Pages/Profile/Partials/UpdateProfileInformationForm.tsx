import InputError from '@/Components/InputError';
import InputLabel from '@/Components/InputLabel';
import PrimaryButton from '@/Components/PrimaryButton';
import TextInput from '@/Components/TextInput';
import { Instrument, Notice } from '@/Components/Station';
import { Link, useForm, usePage } from '@inertiajs/react';
import { FormEventHandler } from 'react';

export default function UpdateProfileInformation({
    mustVerifyEmail,
    status,
    className = '',
}: {
    mustVerifyEmail: boolean;
    status?: string;
    className?: string;
}) {
    const user = usePage().props.auth.user;

    const { data, setData, patch, errors, processing, recentlySuccessful } =
        useForm({
            name: user.name,
            email: user.email,
        });

    const submit: FormEventHandler = (e) => {
        e.preventDefault();

        patch(route('profile.update'));
    };

    return (
        <Instrument label="PROFILE" className={className}>
            <header>
                <h2 className="section-title">Profile information</h2>

                <p className="mt-1 text-ink-2">
                    Update your account's profile information and email address.
                </p>
            </header>

            <form onSubmit={submit} className="mt-5 space-y-5 border-t border-rule pt-5">
                <div>
                    <InputLabel htmlFor="name" value="Name" />

                    <TextInput
                        id="name"
                        className="mt-1.5 block w-full"
                        value={data.name}
                        onChange={(e) => setData('name', e.target.value)}
                        aria-invalid={!!errors.name}
                        required
                        isFocused
                        autoComplete="name"
                    />

                    <InputError className="mt-2" message={errors.name} />
                </div>

                <div>
                    <InputLabel htmlFor="email" value="Email" />

                    <TextInput
                        id="email"
                        type="email"
                        className="mt-1.5 block w-full"
                        value={data.email}
                        onChange={(e) => setData('email', e.target.value)}
                        aria-invalid={!!errors.email}
                        required
                        autoComplete="username"
                    />

                    <InputError className="mt-2" message={errors.email} />
                </div>

                {mustVerifyEmail && user.email_verified_at === null && (
                    <div className="space-y-3">
                        <Notice tone="hold" code="UNV">
                            Your email address is unverified.
                            <Link
                                href={route('verification.send')}
                                method="post"
                                as="button"
                                className="link ml-1"
                            >
                                Click here to re-send the verification email.
                            </Link>
                        </Notice>

                        {status === 'verification-link-sent' && (
                            <div role="status">
                                <Notice tone="ok">
                                    A new verification link has been sent to your
                                    email address.
                                </Notice>
                            </div>
                        )}
                    </div>
                )}

                <div className="flex flex-wrap items-center gap-4">
                    <PrimaryButton disabled={processing}>Save</PrimaryButton>

                    {recentlySuccessful && (
                        <p role="status" className="state-word">
                            <span className="lamp lamp--lg lamp--ok" aria-hidden="true" />
                            <span className="code-micro text-ok">Saved</span>
                        </p>
                    )}
                </div>
            </form>
        </Instrument>
    );
}
