import { useState } from 'react';
import { Head, useForm, router, usePage } from '@inertiajs/react';
import DashboardLayout from '@/Layouts/DashboardLayout';
import {
  ChartBand,
  Panel,
  Instrument,
  Rows,
  Row,
  Phase,
  Callsign,
  EmptyState,
  FieldHead,
  Readout,
} from '@/Components/Station';
import type {
  BackupSnapshot,
  BackupStatus,
  CloudConfig,
  CloudFile,
  CloudStatus,
} from '@/types/minecraft';
import type { PageProps } from '@/types';

interface Props {
  status: BackupStatus;
  snapshots: BackupSnapshot[];
  cloudStatus: CloudStatus;
  cloudConfig: CloudConfig;
  dropboxFiles: CloudFile[];
  googleFiles: CloudFile[];
  oneDriveFiles: CloudFile[];
}

export default function Backups({ status, snapshots, cloudStatus, cloudConfig, dropboxFiles, googleFiles, oneDriveFiles }: Props) {
  const { props } = usePage<PageProps>();
  const isAdmin = props.auth.user.role === 'admin';
  const [targets, setTargets] = useState<string[]>((status.availableTargets ?? []).map((t) => t.key));

  const createForm = useForm({ name: '' });
  const dropboxForm = useForm({ accessToken: '', uploadPath: '/NeoEssentials-Backups' });
  const googleForm = useForm({ refreshToken: '', clientId: '', clientSecret: '', folderId: '' });
  const oneDriveForm = useForm({ refreshToken: '', clientId: '', clientSecret: '', uploadPath: '/NeoEssentials-Backups' });

  const toggleTarget = (key: string) => {
    setTargets((t) => (t.includes(key) ? t.filter((k) => k !== key) : [...t, key]));
  };

  const createBackup = (e: React.FormEvent) => {
    e.preventDefault();
    router.post(route('dashboard.backups.store'), { name: createForm.data.name, targets }, {
      onSuccess: () => createForm.reset(),
    });
  };

  const restoreBackup = (name: string) => {
    if (!confirm(`Restore snapshot '${name}'? A pre-restore backup will be made automatically.`)) return;
    router.post(route('dashboard.backups.restore'), { name });
  };

  const deleteBackup = (name: string) => {
    if (!confirm(`Delete snapshot '${name}'?`)) return;
    router.delete(route('dashboard.backups.destroy', name));
  };

  const saveDropbox = (e: React.FormEvent) => {
    e.preventDefault();
    dropboxForm.post(route('dashboard.backups.cloud.dropbox.config'), { onSuccess: () => dropboxForm.reset() });
  };

  const saveGoogle = (e: React.FormEvent) => {
    e.preventDefault();
    googleForm.post(route('dashboard.backups.cloud.google.config'), { onSuccess: () => googleForm.reset() });
  };

  const saveOneDrive = (e: React.FormEvent) => {
    e.preventDefault();
    oneDriveForm.post(route('dashboard.backups.cloud.onedrive.config'), { onSuccess: () => oneDriveForm.reset() });
  };

  const testDropbox = () => router.post(route('dashboard.backups.cloud.dropbox.test'), {}, { preserveScroll: true });
  const testGoogle = () => router.post(route('dashboard.backups.cloud.google.test'), {}, { preserveScroll: true });
  const testOneDrive = () => router.post(route('dashboard.backups.cloud.onedrive.test'), {}, { preserveScroll: true });

  const uploadDropbox = (name: string) =>
    router.post(route('dashboard.backups.cloud.dropbox.upload', name), {}, { preserveScroll: true });
  const uploadGoogle = (name: string) =>
    router.post(route('dashboard.backups.cloud.google.upload', name), {}, { preserveScroll: true });
  const uploadOneDrive = (name: string) =>
    router.post(route('dashboard.backups.cloud.onedrive.upload', name), {}, { preserveScroll: true });

  const deleteDropboxFile = (path: string) => {
    if (!confirm(`Delete '${path}' from Dropbox?`)) return;
    router.delete(route('dashboard.backups.cloud.dropbox.file.delete'), { data: { path }, preserveScroll: true });
  };

  const deleteGoogleFile = (id: string) => {
    if (!confirm('Delete this file from Google Drive?')) return;
    router.delete(route('dashboard.backups.cloud.google.file.delete', id), { preserveScroll: true });
  };

  const deleteOneDriveFile = (id: string) => {
    if (!confirm('Delete this file from OneDrive?')) return;
    router.delete(route('dashboard.backups.cloud.onedrive.file.delete', id), { preserveScroll: true });
  };

  return (
    <DashboardLayout>
      <Head title="Backups" />

      <ChartBand
        title="Backups"
        kicker={`BACKUPS · ${status.count}/${status.maxSnapshots} SNAPSHOTS · ${status.totalSizeMb} MB`}
        subtitle={`Last backup: ${status.lastBackup ? new Date(status.lastBackup).toLocaleString() : 'never'}`}
      />

      <div className="section grid gap-8 lg:grid-cols-[minmax(0,1fr)_320px]">
        <Panel
          title="Snapshots"
          meta={`${snapshots.length} SNAPSHOT${snapshots.length === 1 ? '' : 'S'}`}
          bodyClassName=""
        >
          {snapshots.length === 0 ? (
            <EmptyState code="NO SNAPSHOTS" className="pt-4">No snapshots yet.</EmptyState>
          ) : (
            <Rows>
              {snapshots.map((s) => (
                <Row key={s.filename} columns="minmax(0,1fr)">
                  <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
                    <Callsign className="truncate">{s.name}</Callsign>
                    <Readout className="text-ink-2">
                      {s.sizeMb ?? (s.sizeBytes / 1_048_576).toFixed(2)} MB ·{' '}
                      {s.created === 'unknown' ? 'unknown' : new Date(s.created).toLocaleString()}
                    </Readout>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <a href={route('dashboard.backups.download', s.name)} className="btn btn-secondary btn-sm">
                      Download <span className="btn-glyph" aria-hidden="true">↧</span>
                    </a>
                    {isAdmin && (
                      <>
                        {cloudStatus.providers.dropbox.configured && (
                          <button onClick={() => uploadDropbox(s.name)} className="btn btn-ghost btn-sm">
                            Upload to Dropbox
                          </button>
                        )}
                        {cloudStatus.providers.googleDrive.configured && (
                          <button onClick={() => uploadGoogle(s.name)} className="btn btn-ghost btn-sm">
                            Upload to Drive
                          </button>
                        )}
                        {cloudStatus.providers.oneDrive.configured && (
                          <button onClick={() => uploadOneDrive(s.name)} className="btn btn-ghost btn-sm">
                            Upload to OneDrive
                          </button>
                        )}
                        <button onClick={() => restoreBackup(s.name)} className="btn btn-ok btn-sm">
                          Restore
                        </button>
                        <button onClick={() => deleteBackup(s.name)} className="btn btn-danger btn-sm">
                          Delete
                        </button>
                      </>
                    )}
                  </div>
                </Row>
              ))}
            </Rows>
          )}
        </Panel>

        {isAdmin && (
          <Instrument label="CREATE BACKUP" className="h-fit">
            <form onSubmit={createBackup} className="flex flex-col gap-4">
              <h2 className="section-title">Create backup</h2>
              <div>
                <FieldHead htmlFor="backup-name" label="Name (optional)" fieldId="name" />
                <input
                  id="backup-name"
                  value={createForm.data.name}
                  onChange={(e) => createForm.setData('name', e.target.value)}
                  className="field field--sm mono"
                />
              </div>
              <fieldset className="flex flex-col gap-2">
                <legend className="field-label mb-2">Targets</legend>
                {(status.availableTargets ?? []).map((t) => (
                  <label key={t.key} className="flex items-center gap-2 text-sm">
                    <input type="checkbox" checked={targets.includes(t.key)} onChange={() => toggleTarget(t.key)} />
                    <span className="mono">{t.key}</span>
                    {!t.exists && <span className="code-micro text-ink-2">MISSING</span>}
                  </label>
                ))}
              </fieldset>
              <button type="submit" disabled={targets.length === 0} className="btn btn-primary btn-block">
                Create
              </button>
            </form>
          </Instrument>
        )}
      </div>

      {isAdmin && (
        <section className="section">
          <div className="mb-6 border-b border-rule-strong pb-2">
            <h2 className="section-title">Cloud storage</h2>
          </div>
          <div className="grid gap-8 md:grid-cols-2 xl:grid-cols-3">
            <Instrument label="DROPBOX">
              <div className="flex flex-col gap-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="section-title">Dropbox</h3>
                  <Phase
                    status={cloudConfig.dropbox.configured ? 'online' : 'offline'}
                    label={cloudConfig.dropbox.configured ? 'Configured' : 'Not configured'}
                  />
                </div>
                {cloudConfig.dropbox.configured && (
                  <p className="readout text-ink-2">TOKEN {cloudConfig.dropbox.tokenMasked}</p>
                )}
                <form onSubmit={saveDropbox} className="flex flex-col gap-3">
                  <div>
                    <FieldHead htmlFor="dropbox-token" label="Access token" fieldId="accessToken" />
                    <input
                      id="dropbox-token"
                      type="password"
                      placeholder="Access token"
                      value={dropboxForm.data.accessToken}
                      onChange={(e) => dropboxForm.setData('accessToken', e.target.value)}
                      className="field field--sm mono"
                    />
                  </div>
                  <div>
                    <FieldHead htmlFor="dropbox-path" label="Upload path" fieldId="uploadPath" />
                    <input
                      id="dropbox-path"
                      placeholder="Upload path"
                      value={dropboxForm.data.uploadPath}
                      onChange={(e) => dropboxForm.setData('uploadPath', e.target.value)}
                      className="field field--sm mono"
                    />
                  </div>
                  <div className="flex gap-2">
                    <button type="submit" className="btn btn-primary btn-sm">
                      Save
                    </button>
                    <button type="button" onClick={testDropbox} className="btn btn-secondary btn-sm">
                      Test
                    </button>
                  </div>
                </form>
                {dropboxFiles.length > 0 && (
                  <Rows>
                    {dropboxFiles.map((f) => (
                      <Row key={f.path ?? f.name} columns="minmax(0,1fr) auto" className="!min-h-0 py-1">
                        <span className="mono truncate text-[13px]">{f.name}</span>
                        <button onClick={() => deleteDropboxFile(f.path ?? f.name)} className="btn btn-ghost btn-sm text-danger">
                          Delete
                        </button>
                      </Row>
                    ))}
                  </Rows>
                )}
              </div>
            </Instrument>

            <Instrument label="GOOGLE DRIVE">
              <div className="flex flex-col gap-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="section-title">Google Drive</h3>
                  <Phase
                    status={cloudConfig.googleDrive.configured ? 'online' : 'offline'}
                    label={cloudConfig.googleDrive.configured ? 'Configured' : 'Not configured'}
                  />
                </div>
                {cloudConfig.googleDrive.configured && (
                  <p className="readout text-ink-2">FOLDER {cloudConfig.googleDrive.folderId}</p>
                )}
                <form onSubmit={saveGoogle} className="flex flex-col gap-3">
                  <div>
                    <FieldHead htmlFor="google-client-id" label="Client ID" fieldId="clientId" />
                    <input
                      id="google-client-id"
                      placeholder="Client ID"
                      value={googleForm.data.clientId}
                      onChange={(e) => googleForm.setData('clientId', e.target.value)}
                      className="field field--sm mono"
                    />
                  </div>
                  <div>
                    <FieldHead htmlFor="google-client-secret" label="Client secret" fieldId="clientSecret" />
                    <input
                      id="google-client-secret"
                      type="password"
                      placeholder="Client secret"
                      value={googleForm.data.clientSecret}
                      onChange={(e) => googleForm.setData('clientSecret', e.target.value)}
                      className="field field--sm mono"
                    />
                  </div>
                  <div>
                    <FieldHead htmlFor="google-refresh" label="Refresh token" fieldId="refreshToken" />
                    <input
                      id="google-refresh"
                      type="password"
                      placeholder="Refresh token"
                      value={googleForm.data.refreshToken}
                      onChange={(e) => googleForm.setData('refreshToken', e.target.value)}
                      className="field field--sm mono"
                    />
                  </div>
                  <div>
                    <FieldHead htmlFor="google-folder" label="Folder ID" fieldId="folderId" />
                    <input
                      id="google-folder"
                      placeholder="Folder ID"
                      value={googleForm.data.folderId}
                      onChange={(e) => googleForm.setData('folderId', e.target.value)}
                      className="field field--sm mono"
                    />
                  </div>
                  <div className="flex gap-2">
                    <button type="submit" className="btn btn-primary btn-sm">
                      Save
                    </button>
                    <button type="button" onClick={testGoogle} className="btn btn-secondary btn-sm">
                      Test
                    </button>
                  </div>
                </form>
                {googleFiles.length > 0 && (
                  <Rows>
                    {googleFiles.map((f) => (
                      <Row key={f.id ?? f.name} columns="minmax(0,1fr) auto" className="!min-h-0 py-1">
                        <span className="mono truncate text-[13px]">{f.name}</span>
                        <button onClick={() => deleteGoogleFile(f.id ?? '')} className="btn btn-ghost btn-sm text-danger">
                          Delete
                        </button>
                      </Row>
                    ))}
                  </Rows>
                )}
              </div>
            </Instrument>

            <Instrument label="ONEDRIVE">
              <div className="flex flex-col gap-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="section-title">OneDrive</h3>
                  <Phase
                    status={cloudConfig.oneDrive.configured ? 'online' : 'offline'}
                    label={cloudConfig.oneDrive.configured ? 'Configured' : 'Not configured'}
                  />
                </div>
                {cloudConfig.oneDrive.configured && (
                  <p className="readout text-ink-2">PATH {cloudConfig.oneDrive.uploadPath}</p>
                )}
                <form onSubmit={saveOneDrive} className="flex flex-col gap-3">
                  <div>
                    <FieldHead htmlFor="onedrive-client-id" label="Client ID" fieldId="clientId" />
                    <input
                      id="onedrive-client-id"
                      placeholder="Client ID"
                      value={oneDriveForm.data.clientId}
                      onChange={(e) => oneDriveForm.setData('clientId', e.target.value)}
                      className="field field--sm mono"
                    />
                  </div>
                  <div>
                    <FieldHead htmlFor="onedrive-client-secret" label="Client secret" fieldId="clientSecret" />
                    <input
                      id="onedrive-client-secret"
                      type="password"
                      placeholder="Client secret"
                      value={oneDriveForm.data.clientSecret}
                      onChange={(e) => oneDriveForm.setData('clientSecret', e.target.value)}
                      className="field field--sm mono"
                    />
                  </div>
                  <div>
                    <FieldHead htmlFor="onedrive-refresh" label="Refresh token" fieldId="refreshToken" />
                    <input
                      id="onedrive-refresh"
                      type="password"
                      placeholder="Refresh token"
                      value={oneDriveForm.data.refreshToken}
                      onChange={(e) => oneDriveForm.setData('refreshToken', e.target.value)}
                      className="field field--sm mono"
                    />
                  </div>
                  <div>
                    <FieldHead htmlFor="onedrive-path" label="Upload path" fieldId="uploadPath" />
                    <input
                      id="onedrive-path"
                      placeholder="Upload path"
                      value={oneDriveForm.data.uploadPath}
                      onChange={(e) => oneDriveForm.setData('uploadPath', e.target.value)}
                      className="field field--sm mono"
                    />
                  </div>
                  <div className="flex gap-2">
                    <button type="submit" className="btn btn-primary btn-sm">
                      Save
                    </button>
                    <button type="button" onClick={testOneDrive} className="btn btn-secondary btn-sm">
                      Test
                    </button>
                  </div>
                </form>
                {oneDriveFiles.length > 0 && (
                  <Rows>
                    {oneDriveFiles.map((f) => (
                      <Row key={f.id ?? f.name} columns="minmax(0,1fr) auto" className="!min-h-0 py-1">
                        <span className="mono truncate text-[13px]">{f.name}</span>
                        <button onClick={() => deleteOneDriveFile(f.id ?? '')} className="btn btn-ghost btn-sm text-danger">
                          Delete
                        </button>
                      </Row>
                    ))}
                  </Rows>
                )}
              </div>
            </Instrument>
          </div>
        </section>
      )}
    </DashboardLayout>
  );
}
