"use client";

export default function InfoModal({ onClose }: { onClose: () => void }) {
  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4"
      style={{ backgroundColor: "rgba(18, 20, 29, 0.45)" }}
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Aethelia Architecture Notes"
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-xl max-h-[85vh] flex flex-col overflow-hidden"
        style={{
          backgroundColor: "var(--paper)",
          color: "var(--ink)",
          border: "1px solid var(--ink)",
          borderRadius: "3px",
        }}
      >
        <div
          className="px-7 py-5 flex items-center justify-between"
          style={{ borderBottom: "1px solid var(--rule)" }}
        >
          <div>
            <p className="text-[11px] uppercase tracking-widest" style={{ color: "var(--cobalt)" }}>
              Colophon
            </p>
            <h2 className="font-editorial text-3xl font-normal mt-0.5">
              About Aethelia
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close colophon"
            className="w-8 h-8 flex items-center justify-center text-lg cursor-pointer transition-opacity hover:opacity-60"
            style={{ color: "var(--ink)" }}
          >
            ×
          </button>
        </div>

        <div className="px-7 py-6 overflow-y-auto space-y-6 text-sm leading-relaxed">
          <p className="font-editorial italic text-xl leading-relaxed" style={{ color: "var(--ink)" }}>
            Most AI coding errors happen before a single line of code is written—when an ambiguous
            human description meets an eager model that guesses instead of asking.
          </p>

          <div className="space-y-4 pt-2" style={{ borderTop: "1px solid var(--rule)" }}>
            <div>
              <h3 className="text-xs font-semibold uppercase tracking-wider mb-1">
                01 · Vision Observer
              </h3>
              <p style={{ color: "var(--ink-muted)" }}>
                When a screenshot is attached, a vision pass records exact element positions,
                overlaps, and spacing defects into a concise visual audit so follow-up turns never
                guess directions blindly.
              </p>
            </div>

            <div>
              <h3 className="text-xs font-semibold uppercase tracking-wider mb-1">
                02 · The Uncertainty Gatekeeper
              </h3>
              <p style={{ color: "var(--ink-muted)" }}>
                If layout directions conflict or stack details are missing on Turn 1, Aethelia halts
                and asks up to three targeted questions before locking into a final specification.
              </p>
            </div>

            <div>
              <h3 className="text-xs font-semibold uppercase tracking-wider mb-1">
                03 · Spec Quality Audit
              </h3>
              <p style={{ color: "var(--ink-muted)" }}>
                Every generated prompt is checked deterministically for vague styling adjectives,
                non-standard breakpoints, explicit markup/types, and numbered requirements.
              </p>
            </div>
          </div>

          <p
            className="pt-4 text-xs"
            style={{
              borderTop: "1px solid var(--rule)",
              color: "var(--ink-muted)",
            }}
          >
            Built with Next.js App Router, TypeScript, and OpenRouter multi-model failover.
          </p>
        </div>
      </div>
    </div>
  );
}
