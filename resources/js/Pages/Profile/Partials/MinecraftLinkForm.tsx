import { usePage } from '@inertiajs/react';
import { useEffect, useRef, useState } from 'react';
import PlayerRender from '@/Components/PlayerRender';
import { Callsign, Panel, PendingLabel, SkinFrame, StateWord, Uuid, Well } from '@/Components/Station';

/**
 * New this pass, no existing equivalent. Lets any dashboard account (however it was created)
 * prove ownership of a Minecraft account via a short in-game code, the reverse direction of
 * DiscordConnectionForm's OAuth-only path (which requires the player to already be linked to
 * Discord in-game first). Same code+poll UX as the internal (mod-bundled) dashboard's own
 * Settings page: see webdashboard-ui/src/pages/Settings.tsx.
 */
export default function MinecraftLinkForm({ className = '' }: { className?: string }) {
    const user = usePage().props.auth.user;
    const [mcUuid, setMcUuid] = useState<string | null>(user.mc_uuid ?? null);
    const [mcUsername, setMcUsername] = useState<string | null>(user.mc_username ?? null);
    const [linkCode, setLinkCode] = useState<string | null>(null);
    const [linking, setLinking] = useState(false);
    const pollRef = useRef<ReturnType<typeof setInterval> | null>(null);

    useEffect(() => () => { if (pollRef.current) clearInterval(pollRef.current); }, []);

    const startLink = async () => {
        setLinking(true);
        try {
            const res = await fetch(route('profile.minecraft-link.start'), {
                method: 'POST',
                headers: { Accept: 'application/json', 'X-Requested-With': 'XMLHttpRequest' },
            });
            const data = await res.json();
            if (!data.success) {
                alert(data.message ?? 'Could not start linking.');
                return;
            }
            setLinkCode(data.result.code);

            pollRef.current = setInterval(async () => {
                const statusRes = await fetch(route('profile.minecraft-link.status'), {
                    headers: { Accept: 'application/json' },
                });
                const status = await statusRes.json();
                if (status.linked) {
                    if (pollRef.current) clearInterval(pollRef.current);
                    setLinkCode(null);
                    setMcUuid(status.mcUuid ?? null);
                    setMcUsername(status.mcUsername ?? null);
                }
            }, 3000);
        } finally {
            setLinking(false);
        }
    };

    const unlink = async () => {
        if (!confirm('Unlink this Minecraft account from your dashboard account?')) return;
        await fetch(route('profile.minecraft-link.unlink'), {
            method: 'POST',
            headers: { Accept: 'application/json', 'X-Requested-With': 'XMLHttpRequest' },
        });
        setMcUuid(null);
        setMcUsername(null);
    };

    const copyCode = () => {
        if (linkCode) navigator.clipboard.writeText(linkCode).catch(() => {});
    };

    return (
        <Panel title="Minecraft account" meta="MC" className={className} bodyClassName="pt-4">
            <p className="text-ink-2">
                Link your Minecraft account to this dashboard account with an in-game code.
            </p>

            <div className="mt-4">
                {mcUuid ? (
                    <div className="flex flex-wrap items-center gap-5 border-b border-rule pb-4">
                        <SkinFrame label="SKIN">
                            <PlayerRender uuid={mcUuid} size={110} />
                        </SkinFrame>
                        <div className="flex min-w-0 flex-1 flex-col gap-1.5">
                            <StateWord tone="ok" code="LINKED" srLabel="Minecraft account linked" />
                            {mcUsername && <Callsign className="text-[15px]">{mcUsername}</Callsign>}
                            <Uuid value={mcUuid} className="text-[13px]" />
                        </div>
                        <button
                            type="button"
                            onClick={unlink}
                            className="btn btn-secondary btn-sm shrink-0"
                        >
                            Unlink
                        </button>
                    </div>
                ) : linkCode ? (
                    <div className="flex flex-col gap-3">
                        <p className="text-ink-2">
                            Run this command in-game to finish linking (expires in 5 minutes):
                        </p>
                        <Well className="flex flex-wrap items-center gap-3">
                            <code className="callsign flex-1 text-center text-[17px] tracking-[0.08em]">
                                /linkaccount {linkCode}
                            </code>
                            <button
                                type="button"
                                onClick={copyCode}
                                title="Copy code"
                                className="btn btn-ghost btn-sm"
                            >
                                Copy
                            </button>
                        </Well>
                        <p className="acquiring">Waiting for you to run the command…</p>
                    </div>
                ) : (
                    <button
                        type="button"
                        onClick={startLink}
                        disabled={linking}
                        aria-busy={linking}
                        className="btn btn-primary"
                    >
                        {linking ? <PendingLabel>Starting</PendingLabel> : 'Link Minecraft account'}
                    </button>
                )}
            </div>
        </Panel>
    );
}
