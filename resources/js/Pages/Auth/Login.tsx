import Checkbox from '@/Components/Checkbox';
import DiscordAuthButton from '@/Components/DiscordAuthButton';
import InputError from '@/Components/InputError';
import InputLabel from '@/Components/InputLabel';
import PrimaryButton from '@/Components/PrimaryButton';
import TextInput from '@/Components/TextInput';
import { Notice, PendingLabel } from '@/Components/Station';
import GuestLayout from '@/Layouts/GuestLayout';
import { PageProps } from '@/types';
import { Head, Link, useForm, usePage } from '@inertiajs/react';
import axios from 'axios';
import { FormEventHandler, useCallback, useEffect, useRef, useState } from 'react';

type Waiting = { matchCode: string; secondsLeft: number };
type LoginError = { code: string; message: string };

const POLL_MS = 2000;
// The mod is only asked again after this many failed polls in a row (a short blip is fine).
const MAX_POLL_FAILURES = 3;

export default function Login({
    status,
    canResetPassword,
    discordEnabled,
}: {
    status?: string;
    canResetPassword: boolean;
    discordEnabled: boolean;
}) {
    const { props } = usePage<PageProps>();
    const { data, setData, post, processing, errors, reset } = useForm({
        login: '',
        password: '',
        remember: false as boolean,
    });

    const [minecraftName, setMinecraftName] = useState('');
    const [starting, setStarting] = useState(false);
    const [waiting, setWaiting] = useState<Waiting | null>(null);
    const [mcError, setMcError] = useState<LoginError | null>(null);
    const timers = useRef<{ poll?: ReturnType<typeof setInterval>; tick?: ReturnType<typeof setInterval> }>({});

    const stopTimers = useCallback(() => {
        if (timers.current.poll) clearInterval(timers.current.poll);
        if (timers.current.tick) clearInterval(timers.current.tick);
        timers.current = {};
    }, []);

    useEffect(() => stopTimers, [stopTimers]);

    const fail = (code: string, message: string) => {
        stopTimers();
        setWaiting(null);
        setMcError({ code, message });
    };

    const startMinecraftLogin: FormEventHandler = async (e) => {
        e.preventDefault();
        if (starting || !minecraftName.trim()) return;

        stopTimers();
        setMcError(null);
        setStarting(true);

        try {
            const res = await axios.post(
                route('login.minecraft.start'),
                { minecraft_name: minecraftName.trim() },
                { headers: { Accept: 'application/json' }, validateStatus: () => true },
            );

            if (res.status === 429 && !res.data?.code) {
                setMcError({ code: 'rate_limited', message: 'Too many attempts. Wait a minute and try again.' });
                return;
            }
            if (res.status >= 400 || !res.data?.matchCode) {
                setMcError({
                    code: res.data?.code ?? 'unknown',
                    message: res.data?.message ?? 'Something went wrong while logging in. Try again.',
                });
                return;
            }

            const expiresIn: number = res.data.expiresIn ?? 120;
            setWaiting({ matchCode: res.data.matchCode, secondsLeft: expiresIn });

            timers.current.tick = setInterval(() => {
                setWaiting((w) => (w ? { ...w, secondsLeft: Math.max(0, w.secondsLeft - 1) } : w));
            }, 1000);

            let failures = 0;
            let busy = false;
            timers.current.poll = setInterval(async () => {
                if (busy) return;
                busy = true;
                try {
                    const s = await axios.get(route('login.minecraft.status'), {
                        headers: { Accept: 'application/json' },
                        validateStatus: () => true,
                    });

                    if (s.data?.status === 'confirmed' && s.data.redirect) {
                        stopTimers();
                        window.location.assign(s.data.redirect);
                        return;
                    }
                    if (s.data?.status === 'denied') {
                        fail('denied', 'The login was denied in game.');
                        return;
                    }
                    if (s.data?.status === 'expired') {
                        fail('expired', 'The request ran out of time. Start again.');
                        return;
                    }
                    if (s.data?.status === 'error') {
                        // A mod that cannot be reached right now may come back; anything else is final.
                        if (s.data.code === 'unreachable' && ++failures < MAX_POLL_FAILURES) return;
                        fail(s.data.code ?? 'unknown', s.data.message ?? 'Something went wrong while logging in. Try again.');
                        return;
                    }
                    failures = 0;
                } catch {
                    if (++failures >= MAX_POLL_FAILURES) {
                        fail('unreachable', 'Lost the connection to the dashboard. Try again.');
                    }
                } finally {
                    busy = false;
                }
            }, POLL_MS);
        } catch {
            setMcError({ code: 'unreachable', message: 'Could not reach the dashboard. Check your connection and try again.' });
        } finally {
            setStarting(false);
        }
    };

    const cancel = () => {
        stopTimers();
        setWaiting(null);
    };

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

            <section aria-labelledby="mc-login-title" className="mt-6 border-t border-rule pt-6">
                <h2 id="mc-login-title" className="section-title">Log in with Minecraft</h2>

                {waiting ? (
                    <div className="mt-3" aria-live="polite">
                        <p className="text-ink-2">
                            Check the game. You should see a message asking you to confirm. Make
                            sure it shows this code, then click Confirm.
                        </p>
                        <p
                            className="callsign my-4 text-center text-[32px] tracking-[0.3em]"
                            aria-label={`Your code is ${waiting.matchCode.split('').join(' ')}`}
                        >
                            {waiting.matchCode}
                        </p>
                        <p className="acquiring">
                            Waiting for you to confirm in game ({waiting.secondsLeft}s left)
                        </p>
                        <button type="button" onClick={cancel} className="btn btn-secondary btn-sm mt-4">
                            Cancel
                        </button>
                    </div>
                ) : (
                    <form onSubmit={startMinecraftLogin} className="mt-3">
                        <p className="text-ink-2">
                            Join the server, type your Minecraft name here, then confirm in game.
                            No password needed. You can also type <span className="mono text-ink">/dashboard</span> in game
                            for a login link.
                        </p>

                        <div className="mt-4">
                            <InputLabel htmlFor="minecraft_name" value="Minecraft name" />
                            <TextInput
                                id="minecraft_name"
                                type="text"
                                name="minecraft_name"
                                value={minecraftName}
                                className="mt-1.5 block w-full"
                                autoComplete="username"
                                autoCapitalize="none"
                                spellCheck={false}
                                maxLength={32}
                                isFocused={true}
                                aria-invalid={!!mcError}
                                onChange={(e) => setMinecraftName(e.target.value)}
                            />
                        </div>

                        {mcError && (
                            <Notice tone="err" className="mt-3">
                                {mcError.message}
                            </Notice>
                        )}

                        <PrimaryButton
                            block
                            className="mt-4"
                            disabled={starting || !minecraftName.trim()}
                            aria-busy={starting}
                        >
                            {starting ? <PendingLabel>Sending</PendingLabel> : 'Log in with Minecraft'}
                        </PrimaryButton>
                    </form>
                )}
            </section>

            <section aria-labelledby="pw-login-title" className="mt-8 border-t border-rule pt-6">
                <h2 id="pw-login-title" className="section-title">Log in with password</h2>
                <p className="mt-1 text-ink-2">
                    Only if you set a password in Settings. Otherwise use Minecraft above.
                </p>

                <form onSubmit={submit} className="mt-4">
                    <div>
                        <InputLabel htmlFor="login" value="Minecraft name or email" />

                        <TextInput
                            id="login"
                            type="text"
                            name="login"
                            value={data.login}
                            className="mt-1.5 block w-full"
                            autoComplete="username"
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
            </section>

            {discordEnabled && <DiscordAuthButton label="Log in with Discord" />}
        </GuestLayout>
    );
}
