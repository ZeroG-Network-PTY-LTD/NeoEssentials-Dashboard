import { Head, useForm } from '@inertiajs/react';
import InstallLayout from '@/Layouts/InstallLayout';
import InputLabel from '@/Components/InputLabel';
import TextInput from '@/Components/TextInput';
import InputError from '@/Components/InputError';
import { FieldHelp, Notice, SubmitButton } from '@/Components/Station';

export default function ApiKey({ apiUrl }: { apiUrl: string }) {
    const { data, setData, post, processing, errors } = useForm({ url: apiUrl, apiKey: '' });

    const submit = (e: React.FormEvent) => {
        e.preventDefault();
        post(route('install.api-key'));
    };

    return (
        <InstallLayout step={1} title="Connect to your Minecraft server" subtitle="Prove you control the server this dashboard will manage before continuing.">
            <Head title="Setup · Connect to your server" />

            <Notice tone="note" code="CMD" className="mb-6">
                <strong className="text-ink">On your Minecraft server's console (or in-game, if you're OP), run:</strong>{' '}
                <code className="callsign">/apikey create</code>. Paste the key it prints
                below. This connects the dashboard to your server and doubles as proof you're the one running it.
            </Notice>

            <form onSubmit={submit} className="flex flex-col gap-5">
                <div>
                    <InputLabel htmlFor="url" value="Minecraft server API address" />
                    <TextInput
                        id="url"
                        type="text"
                        value={data.url}
                        onChange={(e) => setData('url', e.target.value)}
                        className="mono mt-1.5 block w-full"
                        autoComplete="off"
                        placeholder="http://127.0.0.1:19019"
                        aria-invalid={!!errors.url}
                    />
                    <FieldHelp className="mt-1.5">
                        Must be reachable from <em>this server</em>, not just your own browser: the address the
                        server startup log printed (e.g. <span className="mono">/api/</span>'s host:port), or a
                        tunnel/public address if the dashboard and Minecraft server aren't on the same machine.
                    </FieldHelp>
                    <InputError message={errors.url} className="mt-2" />
                </div>

                <div>
                    <InputLabel htmlFor="apiKey" value="API key" />
                    <TextInput
                        id="apiKey"
                        type="text"
                        value={data.apiKey}
                        onChange={(e) => setData('apiKey', e.target.value)}
                        className="mono mt-1.5 block w-full"
                        autoFocus
                        autoComplete="off"
                        placeholder="neo_..."
                        aria-invalid={!!errors.apiKey}
                    />
                    <InputError message={errors.apiKey} className="mt-2" />
                </div>

                <div className="border-t border-rule pt-5">
                    <SubmitButton pending={processing} pendingLabel="Connecting" className="btn btn-primary btn-block">
                        Connect <span className="btn-glyph" aria-hidden="true">→</span>
                    </SubmitButton>
                </div>
            </form>
        </InstallLayout>
    );
}
