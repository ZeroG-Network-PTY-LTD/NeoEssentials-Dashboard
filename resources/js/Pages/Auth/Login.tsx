import Checkbox from '@/Components/Checkbox';
import DiscordAuthButton from '@/Components/DiscordAuthButton';
import InputError from '@/Components/InputError';
import InputLabel from '@/Components/InputLabel';
import PrimaryButton from '@/Components/PrimaryButton';
import TextInput from '@/Components/TextInput';
import { Notice } from '@/Components/Station';
import GuestLayout from '@/Layouts/GuestLayout';
import { PageProps } from '@/types';
import { Head, Link, useForm, usePage } from '@inertiajs/react';
import { FormEventHandler } from 'react';

export default function Login({
    status,
    canResetPassword,
}: {
    status?: string;
    canResetPassword: boolean;
}) {
    const { props } = usePage<PageProps>();
    const { data, setData, post, processing, errors, reset } = useForm({
        login: '',
        password: '',
        remember: false as boolean,
    });

    const submit: FormEventHandler = (e) => {
        e.preventDefault();

        post(route('login'), {
            onFinish: () => reset('password'),
        });
    };

    return (
        <GuestLayout label="SIGN IN">
            <Head title="Log in" />

            <h1 className="page-title page-title--sm">Welcome back</h1>
            <p className="mt-2 text-ink-2">Log in to manage your server.</p>

            {status && (
                <div role="status" className="mt-4">
                    <Notice tone="ok">{status}</Notice>
                </div>
            )}

            {props.flash?.error && (
                <Notice tone="err" className="mt-4">
                    {props.flash.error}
                </Notice>
            )}

            <form onSubmit={submit} className="mt-6 border-t border-rule pt-6">
                <div>
                    <InputLabel htmlFor="login" value="Email or Minecraft username" />

                    <TextInput
                        id="login"
                        type="text"
                        name="login"
                        value={data.login}
                        className="mt-1.5 block w-full"
                        autoComplete="username"
                        isFocused={true}
                        aria-invalid={!!errors.login}
                        onChange={(e) => setData('login', e.target.value)}
                    />

                    <InputError message={errors.login} className="mt-2" />
                </div>

                <div className="mt-5">
                    <InputLabel htmlFor="password" value="Password" />

                    <TextInput
                        id="password"
                        type="password"
                        name="password"
                        value={data.password}
                        className="mt-1.5 block w-full"
                        autoComplete="current-password"
                        aria-invalid={!!errors.password}
                        onChange={(e) => setData('password', e.target.value)}
                    />

                    <InputError message={errors.password} className="mt-2" />
                </div>

                <div className="mt-5 block">
                    <label className="flex min-h-[44px] items-center gap-2.5">
                        <Checkbox
                            name="remember"
                            checked={data.remember}
                            onChange={(e) =>
                                setData(
                                    'remember',
                                    (e.target.checked || false) as false,
                                )
                            }
                        />
                        <span className="text-[15px] text-ink">Remember me</span>
                    </label>
                </div>

                <div className="mt-4 flex flex-wrap items-center justify-end gap-x-6 gap-y-3">
                    {canResetPassword && (
                        <Link href={route('password.request')} className="link text-sm">
                            Forgot your password?
                        </Link>
                    )}

                    <PrimaryButton disabled={processing}>Log in</PrimaryButton>
                </div>
            </form>

            <DiscordAuthButton label="Log in with Discord" />
        </GuestLayout>
    );
}
