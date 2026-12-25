import { Notice } from '@/Components/Station';
import GuestLayout from '@/Layouts/GuestLayout';
import { Head, Link } from '@inertiajs/react';

const TITLES: Record<string, string> = {
    invalid_or_expired: 'This link does not work any more',
    no_access: 'No dashboard access',
    unreachable: 'Server not reachable',
    not_set_up: 'Dashboard not set up',
};

/** Shown when the in-game /dashboard link (GET /login/minecraft?token=) cannot sign anyone in. */
export default function MinecraftLoginError({ code, message }: { code: string; message: string }) {
    return (
        <GuestLayout label="SIGN IN">
            <Head title="Login link" />

            <h1 className="page-title page-title--sm">{TITLES[code] ?? 'Could not log you in'}</h1>

            <Notice tone="err" className="mt-4">
                {message}
            </Notice>

            <div className="mt-6 border-t border-rule pt-6">
                <Link href={route('login')} className="btn btn-primary">
                    Go to the login page
                </Link>
            </div>
        </GuestLayout>
    );
}
