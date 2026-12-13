import { ReactNode } from 'react';

/**
 * Square, framed Minecraft head (mc-heads.net avatar, pixelated). Never round.
 * Renders an empty framed square when there is no UUID.
 */
export function PlayerHead({
    uuid,
    size = 24,
    alt = '',
    className = '',
}: {
    uuid: string | null | undefined;
    /** Rendered size in px (the image is fetched at 2x, at least 64). */
    size?: number;
    alt?: string;
    className?: string;
}) {
    return (
        <span className={`head-frame ${className}`}>
            {uuid ? (
                <img
                    src={`https://mc-heads.net/avatar/${uuid}/${Math.max(64, size * 2)}`}
                    alt={alt}
                    width={size}
                    height={size}
                    style={{ width: size, height: size }}
                />
            ) : (
                <span aria-hidden="true" style={{ width: size, height: size }} />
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
