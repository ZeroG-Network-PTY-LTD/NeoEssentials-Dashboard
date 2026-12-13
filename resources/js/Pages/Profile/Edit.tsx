import { ChartBand, Notice, roleCode } from '@/Components/Station';
import DashboardLayout from '@/Layouts/DashboardLayout';
import { PageProps } from '@/types';
import { Head, usePage } from '@inertiajs/react';
import DeleteUserForm from './Partials/DeleteUserForm';
import DiscordConnectionForm from './Partials/DiscordConnectionForm';
import MinecraftLinkForm from './Partials/MinecraftLinkForm';
import TwoFactorAuthenticationForm, { TwoFactorState } from './Partials/TwoFactorAuthenticationForm';
import UpdatePasswordForm from './Partials/UpdatePasswordForm';
import UpdateProfileInformationForm from './Partials/UpdateProfileInformationForm';

export default function Edit({
    mustVerifyEmail,
    status,
    twoFactor,
}: PageProps<{ mustVerifyEmail: boolean; status?: string; twoFactor: TwoFactorState }>) {
    const { props } = usePage<PageProps>();
    const user = props.auth.user;
    const isAdmin = user.role === 'admin';
    // Mirrors EnsureAccountLinked/DashboardLayout's same check: the middleware's flash message
    // already shows as a toast on arrival, but that fades after 5s while this stays put for as
    // long as the account is actually still missing a link.
    const isLinked = isAdmin || (!!user.mc_uuid && !!user.discord_id);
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
                subtitle="Your account details, linked accounts and sign-in security."
            />

            <div className="max-w-[720px] space-y-12">
                {!isLinked && (
                    <Notice tone="hold" code="LOCK">
                        Link both your Minecraft account and Discord account below to unlock the
                        rest of the dashboard.
                    </Notice>
                )}

                {twoFactorFirst && twoFactorCard}

                <UpdateProfileInformationForm
                    mustVerifyEmail={mustVerifyEmail}
                    status={status}
                />

                <MinecraftLinkForm />

                <DiscordConnectionForm />

                <UpdatePasswordForm />

                {!twoFactorFirst && twoFactorCard}

                <DeleteUserForm />
            </div>
        </DashboardLayout>
    );
}
