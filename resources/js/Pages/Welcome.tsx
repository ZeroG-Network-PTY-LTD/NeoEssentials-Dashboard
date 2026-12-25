import { PageProps } from '@/types';
import { Head, Link } from '@inertiajs/react';
import Panel from '@/Components/Home/Panel';
import PageHeader from '@/Components/Home/PageHeader';
import PlayerRender from '@/Components/PlayerRender';
import PublicLayout from '@/Layouts/PublicLayout';
import {
    ChartBand,
    Instrument,
    Panel as Section,
    Row,
    Rows,
    SkinFrame,
    Slug,
} from '@/Components/Station';

const features = [
    {
        code: 'MOD',
        title: 'Moderation',
        description:
            'Bans, mutes, kicks, warnings, staff notes, and player reports, all with full history and audit trails, enforced the same whether issued in-game or from the dashboard.',
    },
    {
        code: 'ECO',
        title: 'Economy',
        description:
            'Balances, transaction history, and item worth, with a live leaderboard and admin tools to adjust accounts without touching the console.',
    },
    {
        code: 'KIT',
        title: 'Kits & warps',
        description:
            'Manage kit definitions, cooldowns, and player warps from one place, in sync with what players see in-game.',
    },
    {
        code: 'HOL',
        title: 'Holograms',
        description:
            'Create and edit animated holographic displays, including shop click-to-trade holograms, without leaving the browser.',
    },
    {
        code: 'DB',
        title: 'Pluggable storage',
        description:
            'JSON, YAML, SQLite, or MySQL: pick your backend. MySQL enables real-time shared data across an entire server network.',
    },
    {
        code: 'CON',
        title: 'Live console & logs',
        description:
            'Run commands and monitor server logs remotely, with permission groups controlling exactly who can do what.',
    },
];

export default function Welcome({ auth }: PageProps) {
    const homeDestination = route('dashboard');
    const homeLabel = 'Dashboard';
    const homeCta = 'Open dashboard';

    return (
        <PublicLayout
            nav={[{ label: 'Player lookup', href: route('lookup') }]}
            actions={
                auth.user ? (
                    <Link href={homeDestination} className="btn btn-primary btn-sm">
                        {homeLabel}
                    </Link>
                ) : (
                    <>
                        <Link href={route('login')} className="btn btn-primary btn-sm">
                            Log in
                        </Link>
                    </>
                )
            }
        >
            <Head title="ZeroG Network Dashboard" />

            <ChartBand
                tall
                titleClass="page-title max-w-[22ch]"
                kicker="ZEROG NETWORK · NEOESSENTIALS"
                title="Run your NeoEssentials server from one dashboard"
                subtitle="Moderation, economy, kits, holograms, and permissions: everything NeoEssentials tracks in-game, managed remotely with the same data, the same rules, and the same audit trail."
            />

            {/* Three columns between rules, each with a kicker/title header and a CTA
                pinned to the bottom so the row stays aligned. */}
            <div className="grid gap-x-10 gap-y-12 lg:grid-cols-3">
                <Panel>
                    <PageHeader eyebrow="ZEROG NETWORK" title="NeoEssentials" />
                    <p className="text-ink-2">
                        A control room for the mod running on your server:
                        moderation, economy, and world tools, all backed by the
                        same data players see in-game.
                    </p>
                    <div className="mt-auto pt-6">
                        <Link
                            href={auth.user ? homeDestination : route('login')}
                            className="btn btn-primary btn-block"
                        >
                            {auth.user ? homeCta : 'Log in'}{' '}
                            <span className="btn-glyph" aria-hidden="true">→</span>
                        </Link>
                    </div>
                </Panel>

                <Panel>
                    <PageHeader eyebrow="QUICK ACCESS · PUBLIC" title="Player lookup" />
                    <p className="text-ink-2">
                        Check a player's ban, mute, and kick history without
                        logging in: the same public lookup staff and players
                        both use.
                    </p>
                    <div className="mt-auto pt-6">
                        <Link href={route('lookup')} className="btn btn-secondary btn-block">
                            Look up a player{' '}
                            <span className="btn-glyph" aria-hidden="true">→</span>
                        </Link>
                    </div>
                </Panel>

                {auth.user ? (
                    <Panel>
                        <PageHeader eyebrow="WELCOME BACK" title={auth.user.name} />
                        {auth.user.mc_uuid && (
                            <SkinFrame label="SKIN" className="mb-4 self-start">
                                <PlayerRender uuid={auth.user.mc_uuid} size={140} />
                            </SkinFrame>
                        )}
                        <p className="text-ink-2">
                            You're signed in as{' '}
                            <span className="mono text-ink">{auth.user.email}</span>. Jump
                            back into the dashboard to keep managing your server.
                        </p>
                        <div className="mt-auto pt-6">
                            <Link href={homeDestination} className="btn btn-primary btn-block">
                                {homeCta}{' '}
                                <span className="btn-glyph" aria-hidden="true">→</span>
                            </Link>
                        </div>
                    </Panel>
                ) : (
                    <Instrument label="SIGN IN" className="flex h-full flex-col">
                        <h2 className="section-title">Sign in</h2>
                        <p className="mt-4 text-ink-2">
                            Log in with your Minecraft name and confirm in game. No sign-up
                            and no password needed. Type <span className="mono text-ink">/dashboard</span>{' '}
                            in game for a login link instead.
                        </p>
                        <div className="mt-auto pt-6">
                            <Link href={route('login')} className="btn btn-primary btn-block">
                                Log in with Minecraft{' '}
                                <span className="btn-glyph" aria-hidden="true">→</span>
                            </Link>
                        </div>
                    </Instrument>
                )}
            </div>

            <Section
                title="What the dashboard runs"
                meta={`${features.length} SYSTEMS`}
                className="mt-16"
                bodyClassName=""
            >
                <Rows>
                    {features.map(({ code, title, description }) => (
                        <Row key={title} columns="56px minmax(0,1fr)" className="items-start py-4">
                            <Slug className="justify-self-start">{code}</Slug>
                            <div className="min-w-0">
                                <h3 className="font-semibold text-ink">{title}</h3>
                                <p className="mt-1 text-ink-2">{description}</p>
                            </div>
                        </Row>
                    ))}
                </Rows>
            </Section>
        </PublicLayout>
    );
}
