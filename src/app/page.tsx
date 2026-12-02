"use client";
import { useState } from "react";
import GirlImage from "@/components/GirlImage";
import StudioWorkspace from "@/components/StudioWorkspace";
import InfoModal from "@/components/InfoModal";

export default function Home() {
  const [chatOpen, setChatOpen] = useState(false);
  const [infoOpen, setInfoOpen] = useState(false);

  return (
    <main className="relative w-full h-screen overflow-hidden" style={{ zIndex: 2 }}>

      {/* Top content */}
      <div className="flex flex-col items-center pt-10 px-4 text-center">

        <h1 className="wordmark" style={{ fontSize: "clamp(36px, 5vw, 68px)", marginTop: 0, letterSpacing: "0.18em" }}>
          <span className="wm-base">AETHELIA</span>
        </h1>

        <p className="tagline" style={{ fontSize: "clamp(13px, 1.3vw, 16px)", marginTop: "14px" }}>
          a quiet archive of ink, memory, and the version of her that is only just beginning.
        </p>

        <button
          onClick={() => setChatOpen(true)}
          className="cta"
          style={{ marginTop: "22px", padding: "11px 28px", cursor: "pointer" }}
        >
          Open Spec Studio <span className="arrow">→</span>
        </button>

        <div
          className="mt-4 flex flex-wrap items-center justify-center gap-2 text-[10px] tracking-widest uppercase"
          style={{
            fontFamily: "var(--font-space-mono), monospace",
            color: "rgba(243,242,255,0.58)",
          }}
        >
          <span>Screenshot Vision</span>
          <span>·</span>
          <span>Uncertainty Gatekeeper</span>
          <span>·</span>
          <span>Live Model Routing</span>
        </div>

      </div>

      {/* Girl Image anchored to bottom */}
      <GirlImage />

      {/* Studio Workspace overlay */}
      {chatOpen && <StudioWorkspace onClose={() => setChatOpen(false)} />}

      {/* Info Modal overlay */}
      {infoOpen && <InfoModal onClose={() => setInfoOpen(false)} />}

      {/* Bottom Left Version Info */}
      <div 
        className="absolute bottom-6 left-6 flex items-center gap-2 cursor-pointer group"
        onClick={() => setInfoOpen(true)}
        style={{ zIndex: 10 }}
      >
        <span 
          style={{ 
            fontFamily: "var(--font-space-mono), monospace", 
            fontSize: "11px", 
            letterSpacing: "0.2em",
            color: "rgba(255,255,255,0.4)",
            transition: "color 0.2s"
          }}
          className="group-hover:text-white/80"
        >
          AETHELIA V1.0
        </span>
        <svg 
          width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="rgba(255,255,255,0.4)" 
          strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"
          className="group-hover:stroke-white/80 transition-colors duration-200"
        >
          <circle cx="12" cy="12" r="10"></circle>
          <line x1="12" y1="16" x2="12" y2="12"></line>
          <line x1="12" y1="8" x2="12.01" y2="8"></line>
        </svg>
      </div>

    </main>
  );
}
