import { Head, useForm, router, usePage } from '@inertiajs/react';
import { useState } from 'react';
import DashboardLayout from '@/Layouts/DashboardLayout';
import type { PageProps } from '@/types';
import {
  ChartBand,
  FieldHead,
  Instrument,
  Notice,
  Panel,
  PendingLabel,
  Select,
  StateWord,
  SubmitButton,
  Telemetry,
} from '@/Components/Station';

interface CurrentVersion {
  commit: string | null;
  shortCommit: string | null;
  label: string | null;
  source: string;
  appliedAt: string | null;
  branch: string | null;
}

interface GithubCheck {
  reachable: boolean;
  checkedAt?: string;
  error?: string;
  latestSha?: string;
  latestShortSha?: string;
  latestMessage?: string;
  latestDate?: string;
  compareUrl?: string;
  updateAvailable?: boolean;
}

interface ReleaseCheck {
  available: boolean;
  reachable: boolean;
  checkedAt?: string;
  error?: string;
  assetName?: string;
  downloadUrl?: string;
  tagName?: string;
  publishedAt?: string;
  releaseUrl?: string;
  updateAvailable?: boolean;
}

interface ReleaseVersion {
  tagName: string;
  name: string;
  publishedAt: string | null;
  assetName: string;
  downloadUrl: string;
  isCurrent: boolean;
}

interface Props {
  current: CurrentVersion;
  github: GithubCheck;
  release: ReleaseCheck;
  releases: ReleaseVersion[];
  repo: string;
  branch: string;
  maxUploadKb: number;
}

export default function Updates({ current, github, release, releases, repo, branch, maxUploadKb }: Props) {
  const { props } = usePage<PageProps>();
  const [applying, setApplying] = useState(false);
  const [applyingRelease, setApplyingRelease] = useState(false);
  const [showGitFallback, setShowGitFallback] = useState(!release.available);
  const [selectedTag, setSelectedTag] = useState(releases[0]?.tagName ?? '');
  const [applyingVersion, setApplyingVersion] = useState(false);
  const uploadForm = useForm<{ package: File | null }>({ package: null });

  const checkNow = () => router.post(route('dashboard.updates.check'), {}, { preserveScroll: true });

  const applyReleaseUpdate = () => {
    if (!confirm(`This will download ${release.assetName} from ${release.tagName} and apply it over the running app. Continue?`)) return;
    setApplyingRelease(true);
    router.post(route('dashboard.updates.apply-release'), {}, {
      preserveScroll: true,
      onFinish: () => setApplyingRelease(false),
    });
  };

  const applyGitUpdate = () => {
    if (!confirm(`This will fetch and fast-forward-merge origin/${branch}, then run composer install, npm run build, and migrate. Continue?`)) return;
    setApplying(true);
    router.post(route('dashboard.updates.apply'), {}, {
      preserveScroll: true,
      onFinish: () => setApplying(false),
    });
  };

  const applyVersion = () => {
    const target = releases.find((r) => r.tagName === selectedTag);
    if (!target) return;
    const downgrading = releases[0]?.tagName !== selectedTag;
    if (!confirm(
      `This will download ${target.assetName} (${target.name}) and apply it over the running app${downgrading ? ': this is OLDER than what\'s currently installed, i.e. a downgrade' : ''}. Continue?`,
    )) return;
    setApplyingVersion(true);
    router.post(route('dashboard.updates.apply-release-version'), { tag: selectedTag }, {
      preserveScroll: true,
      onFinish: () => setApplyingVersion(false),
    });
  };

  const submitUpload = (e: React.FormEvent) => {
    e.preventDefault();
    if (!uploadForm.data.package) return;
    const kind = /_installer\.zip$/i.test(uploadForm.data.package.name) ? 'install' : 'update';
    if (!confirm(`This will extract the uploaded package and overlay it onto the running app (${kind}), then rebuild. Continue?`)) return;
    uploadForm.post(route('dashboard.updates.upload'), {
      preserveScroll: true,
      forceFormData: true,
    });
  };

  const maxUploadMb = Math.round(maxUploadKb / 1024);
  const updateAvailable = release.available ? release.updateAvailable : github.updateAvailable;
  // Whichever check actually drove the badge above: release.checkedAt when the
  // release path is what's being trusted, github.checkedAt otherwise. Cached for up
  // to config('selfupdate.check_cache_ttl') (5 min by default), so this can lag a
  // freshly-published release for a few minutes until "Check now" or the cache
  // naturally expires: surfacing it here is what makes that lag legible instead of
  // looking like a wrong/contradictory badge.
  const checkedAt = release.available ? release.checkedAt : (github.checkedAt ?? release.checkedAt);

  return (
    <DashboardLayout>
      <Head title="Updates" />
      <ChartBand
        title="Updates"
        kicker={`UPDATES · ${current.shortCommit ?? current.label ?? current.source.toUpperCase()}`}
        subtitle={<>Tracking <span className="mono">{repo}</span> @ <span className="mono">{branch}</span></>}
        aside={
          (release.reachable || github.reachable) && (
            <div className="flex flex-col items-end gap-1">
              <StateWord
                tone={updateAvailable ? 'warn' : 'ok'}
                code={updateAvailable ? 'UPDATE AVAILABLE' : 'UP TO DATE'}
                srLabel={updateAvailable ? 'Update available' : 'Up to date'}
              />
              {checkedAt && (
                <span className="readout text-ink-2">
                  Checked {new Date(checkedAt).toLocaleTimeString()}
                </span>
              )}
            </div>
          )
        }
      />

      {props.flash?.updateLog && (
        <Panel
          className="mb-12"
          title="Last run output"
          meta={props.flash?.error ? 'EXIT · ERR' : 'EXIT · OK'}
        >
          <pre
            className={`log-block log-block--plain max-h-80 overflow-auto whitespace-pre-wrap break-words ${props.flash?.error ? 'shadow-[inset_3px_0_0_var(--danger)]' : 'shadow-[inset_3px_0_0_var(--ok)]'}`}
          >
            {props.flash.updateLog}
          </pre>
        </Panel>
      )}

      <div className="mb-12 grid gap-12 lg:grid-cols-2 lg:gap-8">
        <Panel title="Current version" meta={current.source.toUpperCase()}>
          <Telemetry
            items={[
              current.source === 'git'
                ? { label: 'Commit', value: current.shortCommit ?? '---' }
                : // Installer/updater packages have no git commit to show: the Label row
                  // below (the build's short SHA baked into version.json) is the
                  // equivalent identifier for a zip-based install.
                  { label: 'Installed from', value: <span className="font-sans">package (no git checkout)</span> },
              { label: 'Branch', value: current.branch ?? '---' },
              { label: 'Source', value: <span className="slug">{current.source}</span> },
              ...(current.label ? [{ label: 'Label', value: current.label, wide: true }] : []),
              {
                label: 'Last applied',
                value: current.appliedAt ? new Date(current.appliedAt).toLocaleString() : '---',
                wide: true,
              },
            ]}
          />
        </Panel>

        <Instrument label="UPDATE PACKAGE" className="h-fit">
          <div className="mb-4 flex flex-wrap items-baseline justify-between gap-x-4 gap-y-2">
            <h2 className="section-title">Update package (recommended)</h2>
            <button type="button" onClick={checkNow} className="btn btn-ghost btn-sm">
              Check now
            </button>
          </div>
          {!release.reachable ? (
            <Notice tone="err" code="ERR · GITHUB">
              {release.error ?? "Couldn't reach the GitHub API."}
            </Notice>
          ) : !release.available ? (
            <Notice tone="hold" code="HOLD · NO PKG">
              <span>
                No <code className="mono">*-updater.zip</code> found on the latest GitHub release yet: use the
                git-based update below instead, or wait for one to be published.
              </span>
            </Notice>
          ) : (
            <div className="flex flex-col gap-3">
              <Telemetry
                items={[
                  { label: 'Release', value: release.tagName },
                  ...(release.publishedAt
                    ? [{ label: 'Published', value: new Date(release.publishedAt).toLocaleString() }]
                    : []),
                  {
                    label: 'Asset',
                    value: (
                      <span className="block truncate text-[12px]" title={release.assetName}>
                        {release.assetName}
                      </span>
                    ),
                    wide: true,
                  },
                ]}
              />
              {release.releaseUrl && (
                <a href={release.releaseUrl} target="_blank" rel="noreferrer" className="link text-[13px]">
                  View release on GitHub ↗
                </a>
              )}

              <p className="field-help !mt-0">
                No git, Composer, or npm needed on this server: the package already has everything built in.
              </p>

              <button
                type="button"
                onClick={applyReleaseUpdate}
                disabled={applyingRelease}
                aria-busy={applyingRelease}
                className="btn btn-primary btn-block"
              >
                {applyingRelease ? <PendingLabel>Downloading and applying</PendingLabel> : 'Update now'}
              </button>
            </div>
          )}
        </Instrument>
      </div>

      {releases.length > 0 && (
        <Instrument label="ROLLBACK" className="mb-12">
          <h2 className="section-title mb-1">Choose a version</h2>
          <p className="mb-4 text-[14px] text-ink-2">
            Every build is kept: pick an older one to roll back to if the latest update caused a problem.
          </p>
          <FieldHead htmlFor="update-version" label="Version" fieldId="tag" />
          <div className="flex flex-wrap gap-2">
            <Select
              id="update-version"
              value={selectedTag}
              onChange={(e) => setSelectedTag(e.target.value)}
              className="mono min-w-0 flex-1"
            >
              {releases.map((r, i) => (
                <option key={r.tagName} value={r.tagName}>
                  {r.name} {i === 0 ? '(latest)' : ''} {r.isCurrent ? '· currently installed' : ''}
                  {r.publishedAt ? ` · ${new Date(r.publishedAt).toLocaleDateString()}` : ''}
                </option>
              ))}
            </Select>
            <button
              type="button"
              onClick={applyVersion}
              disabled={applyingVersion || !selectedTag}
              aria-busy={applyingVersion}
              className="btn btn-secondary shrink-0"
            >
              {applyingVersion ? <PendingLabel>Applying</PendingLabel> : 'Apply this version'}
            </button>
          </div>
        </Instrument>
      )}

      <button
        type="button"
        onClick={() => setShowGitFallback((v) => !v)}
        aria-expanded={showGitFallback}
        className="btn btn-ghost btn-sm mb-3 text-ink-2"
      >
        <span className="mono" aria-hidden="true">{showGitFallback ? '−' : '+'}</span>
        {showGitFallback ? 'Hide' : 'Show'} git-based update (requires git/Composer/npm on this server)
      </button>

      {showGitFallback && (
        <Instrument label="GIT UPDATE" className="mb-12">
          <h2 className="section-title mb-4">Update via git</h2>
          {!github.reachable ? (
            <Notice tone="err" code="ERR · GITHUB">
              {github.error ?? "Couldn't reach the GitHub API."}
            </Notice>
          ) : (
            <div className="flex flex-col gap-3">
              <Telemetry
                items={[
                  { label: 'Latest commit', value: github.latestShortSha ?? '---' },
                  ...(github.latestDate
                    ? [{ label: 'Date', value: new Date(github.latestDate).toLocaleString() }]
                    : []),
                  ...(github.latestMessage
                    ? [
                        {
                          label: 'Message',
                          value: (
                            <span className="block truncate font-sans" title={github.latestMessage}>
                              {github.latestMessage.split('\n')[0]}
                            </span>
                          ),
                          wide: true,
                        },
                      ]
                    : []),
                ]}
              />
              {github.compareUrl && (
                <a href={github.compareUrl} target="_blank" rel="noreferrer" className="link text-[13px]">
                  View on GitHub ↗
                </a>
              )}

              <button
                type="button"
                onClick={applyGitUpdate}
                disabled={applying || !github.updateAvailable}
                aria-busy={applying}
                className="btn btn-primary btn-block mt-1"
              >
                {applying ? <PendingLabel>Updating</PendingLabel> : github.updateAvailable ? 'Update now' : 'Already up to date'}
              </button>
            </div>
          )}
        </Instrument>
      )}

      <Instrument label="UPLOAD PACKAGE">
        <h2 className="section-title mb-1">Upload installer / updater package</h2>
        <p className="mb-4 text-[14px] text-ink-2">
          For servers that can't reach GitHub directly, or a manual deploy: upload a{' '}
          <code className="mono text-ink">*_installer.zip</code> (fresh install) or{' '}
          <code className="mono text-ink">*-updater.zip</code> (incremental update). The
          package is extracted and overlaid onto the app (<code className="mono">.env</code>,{' '}
          <code className="mono">storage/</code>, <code className="mono">vendor/</code>, and{' '}
          <code className="mono">node_modules/</code> are never touched), then dependencies are reinstalled
          and rebuilt automatically. Max {maxUploadMb}MB.
        </p>

        <form onSubmit={submitUpload} className="flex flex-col gap-3">
          <label className="dropzone">
            <span className="sr-only">Package file</span>
            <input
              type="file"
              accept=".zip"
              onChange={(e) => uploadForm.setData('package', e.target.files?.[0] ?? null)}
              aria-invalid={!!uploadForm.errors.package}
              className="text-[13px] text-ink-2"
            />
            <span className="dropzone-spec block">{`ZIP · MAX ${maxUploadMb} MB`}</span>
          </label>
          <div>
            <SubmitButton
              pending={uploadForm.processing}
              pendingLabel="Uploading"
              disabled={!uploadForm.data.package}
            >
              Upload and apply
            </SubmitButton>
          </div>
        </form>
        {uploadForm.errors.package && <p className="field-error">{uploadForm.errors.package}</p>}
      </Instrument>
    </DashboardLayout>
  );
}
