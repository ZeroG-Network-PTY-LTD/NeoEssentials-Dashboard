import { Head, useForm, router } from '@inertiajs/react';
import { useState } from 'react';
import InstallLayout from '@/Layouts/InstallLayout';
import InputLabel from '@/Components/InputLabel';
import TextInput from '@/Components/TextInput';
import InputError from '@/Components/InputError';
import { PendingLabel, Switchbank, SubmitButton, Well } from '@/Components/Station';

export default function Environment({ driver }: { driver: string }) {
    const [dbDriver, setDbDriver] = useState<'sqlite' | 'mysql'>(driver === 'mysql' ? 'mysql' : 'sqlite');
    const [testing, setTesting] = useState(false);

    const { data, setData, post, processing, errors } = useForm({
        appUrl: typeof window !== 'undefined' ? window.location.origin : '',
        driver: dbDriver,
        host: '127.0.0.1',
        port: '3306',
        database: '',
        username: '',
        password: '',
    });

    const testConnection = () => {
        setTesting(true);
        router.post(route('install.environment.test'), { ...data, driver: dbDriver }, {
            preserveScroll: true,
            preserveState: true,
            onFinish: () => setTesting(false),
        });
    };

    const submit = (e: React.FormEvent) => {
        e.preventDefault();
        post(route('install.environment.save'));
    };

    return (
        <InstallLayout step={3} title="Environment" subtitle="App URL and database connection.">
            <Head title="Setup · Environment" />

            <form onSubmit={submit} className="flex flex-col gap-5">
                <div>
                    <InputLabel htmlFor="appUrl" value="App URL" />
                    <TextInput
                        id="appUrl"
                        type="url"
                        value={data.appUrl}
                        onChange={(e) => setData('appUrl', e.target.value)}
                        className="mono mt-1.5 block w-full"
                        aria-invalid={!!errors.appUrl}
                    />
                    <InputError message={errors.appUrl} className="mt-2" />
                </div>

                <div>
                    <InputLabel value="Database" />
                    <Switchbank<'sqlite' | 'mysql'>
                        className="mt-1.5"
                        label="Database driver"
                        value={dbDriver}
                        onChange={(d) => { setDbDriver(d); setData('driver', d); }}
                        options={[
                            { value: 'sqlite', label: 'SQLite · zero-config', srLabel: 'SQLite (zero-config)' },
                            { value: 'mysql', label: 'MySQL' },
                        ]}
                    />
                </div>

                {dbDriver === 'mysql' && (
                    <Well className="grid grid-cols-2 gap-4">
                        <div className="col-span-2 sm:col-span-1">
                            <InputLabel htmlFor="host" value="Host" />
                            <TextInput id="host" value={data.host} onChange={(e) => setData('host', e.target.value)} className="mono mt-1.5 block w-full" />
                        </div>
                        <div className="col-span-2 sm:col-span-1">
                            <InputLabel htmlFor="port" value="Port" />
                            <TextInput id="port" value={data.port} onChange={(e) => setData('port', e.target.value)} className="mono mt-1.5 block w-full" />
                        </div>
                        <div className="col-span-2">
                            <InputLabel htmlFor="database" value="Database name" />
                            <TextInput id="database" value={data.database} onChange={(e) => setData('database', e.target.value)} className="mono mt-1.5 block w-full" aria-invalid={!!errors.database} />
                            <InputError message={errors.database} className="mt-1" />
                        </div>
                        <div className="col-span-2 sm:col-span-1">
                            <InputLabel htmlFor="username" value="Username" />
                            <TextInput id="username" value={data.username} onChange={(e) => setData('username', e.target.value)} className="mono mt-1.5 block w-full" />
                        </div>
                        <div className="col-span-2 sm:col-span-1">
                            <InputLabel htmlFor="password" value="Password" />
                            <TextInput id="password" type="password" value={data.password} onChange={(e) => setData('password', e.target.value)} className="mono mt-1.5 block w-full" />
                        </div>
                    </Well>
                )}

                <div className="flex flex-col gap-3 border-t border-rule pt-5 sm:flex-row">
                    <button
                        type="button"
                        onClick={testConnection}
                        disabled={testing}
                        aria-busy={testing}
                        className="btn btn-secondary flex-1"
                    >
                        {testing ? <PendingLabel>Testing</PendingLabel> : 'Test connection'}
                    </button>
                    <SubmitButton pending={processing} pendingLabel="Saving" className="btn btn-primary flex-1">
                        Save & continue <span className="btn-glyph" aria-hidden="true">→</span>
                    </SubmitButton>
                </div>
            </form>
        </InstallLayout>
    );
}
