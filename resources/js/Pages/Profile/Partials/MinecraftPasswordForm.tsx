import InputError from '@/Components/InputError';
import InputLabel from '@/Components/InputLabel';
import PrimaryButton from '@/Components/PrimaryButton';
import TextInput from '@/Components/TextInput';
import { Instrument, StateWord } from '@/Components/Station';
import { useForm } from '@inertiajs/react';
import { FormEventHandler } from 'react';

export type MinecraftPasswordState = {
    /** Only Minecraft-linked accounts keep their password in the mod. */
    managed: boolean;
    /** null: not known yet (has not logged in since this was added). */
    hasPassword: boolean | null;
};

/**
 * The optional password: set, change or remove. It is only needed to log in while not in game,
 * nobody has to set one. The mod stores it; this page just sends it there.
 */
export default function MinecraftPasswordForm({
    state,
    className = '',
}: {
    state: MinecraftPasswordState;
    className?: string;
}) {
    const { data, setData, put, delete: destroy, errors, reset, processing, recentlySuccessful } = useForm({
        current_password: '',
        password: '',
        password_confirmation: '',
    });

    const hasPassword = state.hasPassword === true;
    // When we do not know yet, ask for the current password as optional.
    const askCurrent = state.hasPassword !== false;

    const save: FormEventHandler = (e) => {
        e.preventDefault();
        put(route('profile.minecraft-password.update'), {
            preserveScroll: true,
            onSuccess: () => reset(),
            onError: () => reset('password', 'password_confirmation'),
        });
    };

    const remove = () => {
        if (!confirm('Remove your password? You will log in with Minecraft only.')) return;
        destroy(route('profile.minecraft-password.destroy'), {
            preserveScroll: true,
            onSuccess: () => reset(),
        });
    };

    return (
        <Instrument label="PASSWORD" className={className}>
            <header>
                <h2 className="section-title">{hasPassword ? 'Change password' : 'Set a password'}</h2>

                <p className="mt-1 text-ink-2">
                    Optional. A password is only needed to log in while you are not in game. You
                    can always log in with Minecraft instead.
                </p>

                {state.hasPassword !== null && (
                    <div className="mt-3">
                        {hasPassword ? (
                            <StateWord tone="ok" code="SET" srLabel="Password is set" />
                        ) : (
                            <StateWord tone="off" code="NOT SET" srLabel="No password set" />
                        )}
                    </div>
                )}
            </header>

            <form onSubmit={save} className="mt-5 space-y-5 border-t border-rule pt-5">
                {askCurrent && (
                    <div>
                        <InputLabel
                            htmlFor="mc_current_password"
                            value={hasPassword ? 'Current password' : 'Current password (only if you already have one)'}
                        />
                        <TextInput
                            id="mc_current_password"
                            value={data.current_password}
                            onChange={(e) => setData('current_password', e.target.value)}
                            aria-invalid={!!errors.current_password}
                            type="password"
                            className="mt-1.5 block w-full"
                            autoComplete="current-password"
                        />
                        <InputError message={errors.current_password} className="mt-2" />
                    </div>
                )}

                {!askCurrent && errors.current_password && (
                    <InputError message={errors.current_password} />
                )}

                <div>
                    <InputLabel htmlFor="mc_password" value="New password (at least 8 characters)" />
                    <TextInput
                        id="mc_password"
                        value={data.password}
                        onChange={(e) => setData('password', e.target.value)}
                        aria-invalid={!!errors.password}
                        type="password"
                        className="mt-1.5 block w-full"
                        autoComplete="new-password"
                    />
                    <InputError message={errors.password} className="mt-2" />
                </div>

                <div>
                    <InputLabel htmlFor="mc_password_confirmation" value="Confirm new password" />
                    <TextInput
                        id="mc_password_confirmation"
                        value={data.password_confirmation}
                        onChange={(e) => setData('password_confirmation', e.target.value)}
                        aria-invalid={!!errors.password_confirmation}
                        type="password"
                        className="mt-1.5 block w-full"
                        autoComplete="new-password"
                    />
                    <InputError message={errors.password_confirmation} className="mt-2" />
                </div>

                <div className="flex flex-wrap items-center gap-4">
                    <PrimaryButton disabled={processing}>Save</PrimaryButton>

                    {state.hasPassword !== false && (
                        <button
                            type="button"
                            onClick={remove}
                            disabled={processing}
                            className="btn btn-secondary"
                        >
                            Remove password
                        </button>
                    )}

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
