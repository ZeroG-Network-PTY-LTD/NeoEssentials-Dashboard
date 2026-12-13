/**
 * Full-body Minecraft character render (vzge.me). Ground Station: a flat pixelated image
 * with no colour blob, blur or drop shadow. Callers frame it in <SkinFrame> from
 * '@/Components/Station', which draws the square graticule frame behind it.
 */
export default function PlayerRender({
  uuid,
  size = 160,
  className = '',
}: {
  uuid: string | null | undefined;
  /** Height of the character render itself, in px. */
  size?: number;
  className?: string;
}) {
  if (!uuid) return null;

  // vzge.me renders at whatever pixel height you ask for: request 2x for a
  // crisp image on high-DPI screens without inflating the DOM element itself.
  const src = `https://vzge.me/full/${Math.round(size * 2)}/${uuid}.png`;

  return (
    <div className={`relative inline-flex items-end justify-center ${className}`} style={{ height: size }}>
      <img src={src} alt="" className="block [image-rendering:pixelated]" style={{ height: size }} />
    </div>
  );
}
