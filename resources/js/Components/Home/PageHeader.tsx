/**
 * Header for a landing-page panel: a mono kicker over a sentence-case section title,
 * closed by a --rule-strong line. Kept for existing call sites (props unchanged).
 * The eyebrow is shown as written: pass machine data ("ZEROG NETWORK", "STEP 1")
 * in uppercase yourself if it is a code.
 */
export default function PageHeader({ eyebrow, title }: { eyebrow: string; title: string }) {
    return (
        <div className="mb-4 border-b border-rule-strong pb-3">
            <p className="readout mb-1 text-ink-2">{eyebrow}</p>
            <h2 className="section-title">{title}</h2>
        </div>
    );
}
