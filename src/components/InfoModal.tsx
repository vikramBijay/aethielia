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
        aria-label="About Aethelia"
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-lg max-h-[85vh] flex flex-col overflow-hidden"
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
          <div className="flex items-center gap-3">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src="/rose.png"
              alt="Aethelia rose"
              style={{ height: "28px", width: "auto", objectFit: "contain" }}
            />
            <h2 className="font-editorial text-3xl font-normal">About Aethelia</h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close about dialog"
            className="w-8 h-8 flex items-center justify-center text-lg cursor-pointer transition-opacity hover:opacity-60"
            style={{ color: "var(--ink)" }}
          >
            ×
          </button>
        </div>

        <div className="px-7 py-6 overflow-y-auto space-y-5 text-sm leading-relaxed">
          <p className="font-editorial italic text-xl leading-relaxed" style={{ color: "var(--ink)" }}>
            Coding tools write broken UIs and buggy APIs when your prompt is vague. Aethelia helps
            you lock down every detail before any code is written.
          </p>

          <div className="space-y-4 pt-2" style={{ borderTop: "1px solid var(--rule)" }}>
            <div>
              <h3 className="text-xs font-semibold uppercase tracking-wider mb-1">
                01 · Looks at your screenshot
              </h3>
              <p style={{ color: "var(--ink-muted)" }}>
                Paste any UI screenshot, error log, or system diagram. Aethelia reads where
                elements sit and how pieces connect so you don&apos;t have to explain every detail
                in words.
              </p>
            </div>

            <div>
              <h3 className="text-xs font-semibold uppercase tracking-wider mb-1">
                02 · Asks before guessing
              </h3>
              <p style={{ color: "var(--ink-muted)" }}>
                If two requirements clash or key details are missing (layout, auth, status codes,
                or schema), it stops and asks up to three short questions first.
              </p>
            </div>

            <div>
              <h3 className="text-xs font-semibold uppercase tracking-wider mb-1">
                03 · Gives a clean prompt
              </h3>
              <p style={{ color: "var(--ink-muted)" }}>
                Every final prompt is checked for vague words, broken screen sizes, missing API
                contracts, and error rules so you can paste it straight into Cursor, Copilot, or
                Antigravity.
              </p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
