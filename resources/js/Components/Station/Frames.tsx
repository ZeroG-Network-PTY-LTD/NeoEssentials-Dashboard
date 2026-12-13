import { ReactNode, useState } from 'react';

/**
 * Square, framed Minecraft head (mc-heads.net avatar, pixelated). Never round.
 * Renders an empty framed square (or the first letter of `name`) when there is no UUID, or
 * when the avatar fails to load (offline-mode UUIDs, mc-heads.net down).
 */
export function PlayerHead({
    uuid,
    name,
    size = 24,
    alt = '',
    className = '',
}: {
    uuid: string | null | undefined;
    /** Optional player name: its first letter fills the frame when there is no avatar. */
    name?: string | null;
    /** Rendered size in px (the image is fetched at 2x, at least 64). */
    size?: number;
    alt?: string;
    className?: string;
}) {
    // Remember which UUID failed, so a frame reused for a different player tries again.
    const [failedUuid, setFailedUuid] = useState<string | null>(null);
    const showImage = !!uuid && failedUuid !== uuid;
    return (
        <span className={`head-frame ${className}`}>
            {showImage ? (
                <img
                    src={`https://mc-heads.net/avatar/${uuid}/${Math.max(64, size * 2)}`}
                    alt={alt}
                    width={size}
                    height={size}
                    style={{ width: size, height: size }}
                    onError={() => setFailedUuid(uuid)}
                />
            ) : (
                <span
                    aria-hidden="true"
                    className="head-frame-letter"
                    style={{ width: size, height: size, fontSize: Math.max(10, Math.round(size * 0.5)) }}
                >
                    {name ? name.slice(0, 1).toUpperCase() : null}
                </span>
            )}
        </span>
    );
}

/**
 * Square graticule frame for a full-body skin render: wrap <PlayerRender> in it.
 * `label` is an optional mono code cut into the top border (the player name or "SKIN").
 */
export function SkinFrame({ label, className = '', children }: { label?: string; className?: string; children: ReactNode }) {
    return (
        <div className={`skin-frame ${className}`}>
            {label && (
                <span className="skin-frame-label" aria-hidden="true">
                    {label}
                </span>
            )}
            {children}
        </div>
    );
}
