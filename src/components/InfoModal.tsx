"use client";

export default function InfoModal({ onClose }: { onClose: () => void }) {
  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center overflow-hidden"
      style={{ background: "rgba(5, 5, 50, 0.75)", backdropFilter: "blur(12px)" }}
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()} // Prevent closing when clicking inside modal
        className="relative flex flex-col"
        style={{
          width: "min(640px, 92vw)",
          maxHeight: "85vh",
          background: "linear-gradient(135deg, rgba(20,20,40,0.85), rgba(10,10,25,0.95))",
          border: "1px solid rgba(255,255,255,0.15)",
          borderTop: "1px solid rgba(255,255,255,0.3)",
          borderRadius: "16px",
          boxShadow: "0 40px 100px rgba(0,0,20,0.9), inset 0 1px 0 rgba(255,255,255,0.1)",
          overflow: "hidden",
        }}
      >
        {/* Header */}
        <div
          className="flex items-center justify-between px-6 py-5 flex-shrink-0"
          style={{ borderBottom: "1px solid rgba(255,255,255,0.08)" }}
        >
          <div className="flex items-center gap-3">
            <h2 style={{
              fontFamily: "var(--font-cormorant), serif",
              fontSize: "26px",
              fontWeight: 600,
              letterSpacing: "0.15em",
              color: "#ffffff",
              margin: 0,
              textTransform: "uppercase",
              textShadow: "0 0 15px rgba(255,255,255,0.4)",
            }}>
              Aethelia
            </h2>
          </div>
          <button
            onClick={onClose}
            style={{
              background: "rgba(255,255,255,0.08)",
              border: "1px solid rgba(255,255,255,0.15)",
              color: "#ffffff",
              borderRadius: "50%",
              width: "36px",
              height: "36px",
              cursor: "pointer",
              fontSize: "16px",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              transition: "all 0.2s",
            }}
            onMouseEnter={(e) => {
              e.currentTarget.style.background = "rgba(255,255,255,0.2)";
              e.currentTarget.style.transform = "rotate(90deg)";
            }}
            onMouseLeave={(e) => {
              e.currentTarget.style.background = "rgba(255,255,255,0.08)";
              e.currentTarget.style.transform = "rotate(0deg)";
            }}
          >
            ✕
          </button>
        </div>

        {/* Content area */}
        <div
          className="flex-1 overflow-y-auto px-8 py-8"
          style={{
            scrollbarWidth: "thin",
            scrollbarColor: "rgba(255,255,255,0.2) transparent",
            color: "rgba(243,242,255,0.85)",
            fontFamily: "var(--font-cormorant), serif",
            fontSize: "18px",
            lineHeight: "1.7",
          }}
        >
          <h3 style={{ color: "#d9a8ff", fontSize: "22px", letterSpacing: "0.05em", marginBottom: "16px", fontStyle: "italic" }}>
            Truth. Logic. Understanding.
          </h3>

          <p style={{ marginBottom: "32px", fontSize: "20px", color: "#ffffff", fontWeight: 500 }}>
            <strong>Aethelia is an evolving AI system designed to understand, analyze, and reason through structured knowledge.</strong>
          </p>

          <h3 style={{ color: "rgba(255,255,255,0.9)", fontSize: "16px", letterSpacing: "0.15em", textTransform: "uppercase", fontFamily: "var(--font-space-mono), monospace", marginBottom: "12px", borderBottom: "1px solid rgba(255,255,255,0.1)", paddingBottom: "8px" }}>
            What does Aethelia do?
          </h3>
          <p style={{ marginBottom: "12px" }}>
            Aethelia takes unstructured frontend requests, clarifies ambiguities, and produces strict, dev-ready technical specifications.
          </p>
          <p style={{ marginBottom: "32px" }}>
            In its current stage, Aethelia focuses on <strong style={{ color: "#ffffff" }}>rule-based reasoning and reliable technical knowledge</strong>.
          </p>

          <h3 style={{ color: "rgba(255,255,255,0.9)", fontSize: "16px", letterSpacing: "0.15em", textTransform: "uppercase", fontFamily: "var(--font-space-mono), monospace", marginBottom: "12px", borderBottom: "1px solid rgba(255,255,255,0.1)", paddingBottom: "8px" }}>
            Version 1.0
          </h3>
          <p style={{ marginBottom: "12px", color: "#d9a8ff", fontSize: "16px" }}>
            <strong>Current Focus:</strong><br/>
            Structured Knowledge • Rule-Based Reasoning • Technical Analysis
          </p>
          <p style={{ marginBottom: "32px" }}>
            Aethelia Studio combines a <strong style={{ color: "#ffffff" }}>Vision Observer</strong> (for UI screenshots), an <strong style={{ color: "#ffffff" }}>Uncertainty Gatekeeper</strong> (eliminating guesswork on ambiguous prompts), live SSE routing telemetry, and deterministic spec auditing for <strong style={{ color: "#ffffff" }}>React, Next.js, TypeScript, and Tailwind CSS</strong>.
          </p>

          <h3 style={{ color: "rgba(255,255,255,0.9)", fontSize: "16px", letterSpacing: "0.15em", textTransform: "uppercase", fontFamily: "var(--font-space-mono), monospace", marginBottom: "12px", borderBottom: "1px solid rgba(255,255,255,0.1)", paddingBottom: "8px" }}>
            The Vision
          </h3>
          <p style={{ marginBottom: "12px" }}>
            Aethelia is not meant to be just another chatbot.
          </p>
          <p style={{ marginBottom: "12px" }}>
            The goal is to evolve it into a system that can <strong style={{ color: "#ffffff" }}>understand knowledge, identify problems, reason through them, and continuously improve.</strong>
          </p>
          <p style={{ marginBottom: "32px", fontSize: "20px", color: "#ffffff", fontWeight: 500 }}>
            <strong>V1.0 is only the beginning.</strong>
          </p>

          <blockquote style={{
            borderLeft: "3px solid #d9a8ff",
            paddingLeft: "20px",
            margin: "0",
            background: "rgba(217, 168, 255, 0.05)",
            padding: "16px 20px",
            borderRadius: "0 8px 8px 0"
          }}>
            <p style={{ margin: 0, fontStyle: "italic", color: "#e8e4ff", fontSize: "20px", letterSpacing: "0.02em" }}>
              &ldquo;Built to understand. Designed to reason. Evolving toward intelligence.&rdquo;
            </p>
          </blockquote>
        </div>
      </div>
    </div>
  );
}
