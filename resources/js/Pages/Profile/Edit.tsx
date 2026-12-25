import { ChartBand, roleCode } from '@/Components/Station';
import DashboardLayout from '@/Layouts/DashboardLayout';
import { PageProps } from '@/types';
import { Head, usePage } from '@inertiajs/react';
import DeleteUserForm from './Partials/DeleteUserForm';
import DiscordConnectionForm from './Partials/DiscordConnectionForm';
import MinecraftPasswordForm, { MinecraftPasswordState } from './Partials/MinecraftPasswordForm';
import TwoFactorAuthenticationForm, { TwoFactorState } from './Partials/TwoFactorAuthenticationForm';
import UpdatePasswordForm from './Partials/UpdatePasswordForm';
import UpdateProfileInformationForm from './Partials/UpdateProfileInformationForm';

export default function Edit({
    mustVerifyEmail,
    status,
    twoFactor,
    minecraftPassword,
}: PageProps<{
    mustVerifyEmail: boolean;
    status?: string;
    twoFactor: TwoFactorState;
    minecraftPassword: MinecraftPasswordState;
}>) {
    const { props } = usePage<PageProps>();
    const user = props.auth.user;
    // An admin still missing 2FA is redirected here by EnsureTwoFactorEnabled, so put the
    // setup section first instead of making them scroll for it.
    const twoFactorFirst = twoFactor.required && !twoFactor.enabled;
    const twoFactorCard = (
        <div id="two-factor" className="scroll-mt-20">
            <TwoFactorAuthenticationForm twoFactor={twoFactor} />
        </div>
    );

    return (
        <DashboardLayout>
            <Head title="Profile" />

            <ChartBand
                title="Profile"
                kicker={`ACCOUNT · ${roleCode(user.role)}`}
                subtitle="Your account details, Discord link and sign-in security."
            />

            <div className="max-w-[720px] space-y-12">
                {twoFactorFirst && twoFactorCard}

                <UpdateProfileInformationForm
                    mustVerifyEmail={mustVerifyEmail}
                    status={status}
                />

                <DiscordConnectionForm />

                {minecraftPassword.managed ? (
                    <MinecraftPasswordForm state={minecraftPassword} />
                ) : (
                    <UpdatePasswordForm />
                )}

                {!twoFactorFirst && twoFactorCard}

                <DeleteUserForm />
            </div>
        </DashboardLayout>
    );
}
