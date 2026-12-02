"use client";

import { useState } from "react";
import GirlImage from "@/components/GirlImage";
import InfoModal from "@/components/InfoModal";
import StudioWorkspace from "@/components/StudioWorkspace";

const STEPS = [
  {
    index: "01",
    title: "Sees your screen",
    detail: "Paste a UI or diagram screenshot so it spots layout, overlap, or flow details fast.",
  },
  {
    index: "02",
    title: "Asks before assuming",
    detail: "When something is unclear or clashes, it asks up to three quick questions first.",
  },
  {
    index: "03",
    title: "Gives a clean prompt",
    detail: "Hands you a clear step-by-step spec for UI, backend APIs, or database schemas.",
  },
];

export default function Home() {
  const [studioOpen, setStudioOpen] = useState(false);
  const [infoOpen, setInfoOpen] = useState(false);
  const [isColored, setIsColored] = useState(false);

  if (studioOpen) {
    return <StudioWorkspace onClose={() => setStudioOpen(false)} />;
  }

  return (
    <div
      data-theme={isColored ? "rose" : "ink"}
      className="min-h-screen lg:h-screen lg:overflow-hidden flex flex-col theme-shift"
      style={{ backgroundColor: "var(--paper)", color: "var(--ink)" }}
    >
      {/* Top Bar */}
      <header
        className="w-full px-6 sm:px-12 py-4 flex items-center justify-between flex-shrink-0 theme-shift"
        style={{ borderBottom: "1px solid var(--rule)" }}
      >
        <div className="flex items-center gap-3">
          {/* Botanical Rose Crest — blooms into colour alongside the portrait */}
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src="/rose.png"
            alt=""
            aria-hidden="true"
            style={{
              height: "28px",
              width: "auto",
              objectFit: "contain",
              filter: isColored
                ? "grayscale(0%) saturate(1.05)"
                : "grayscale(100%) contrast(1.05) opacity(0.7)",
              transition: "filter 2.4s cubic-bezier(0.22, 1, 0.36, 1)",
            }}
          />
          <span
            className="font-editorial text-xl font-medium tracking-wide"
            style={{ color: "var(--ink)" }}
          >
            Aethelia
          </span>
          <span className="text-xs hidden sm:inline" style={{ color: "var(--ink-muted)" }}>
            · Dev Prompt Helper
          </span>
        </div>

        <nav className="flex items-center gap-6 text-sm">
          <button
            type="button"
            onClick={() => setInfoOpen(true)}
            className="transition-opacity cursor-pointer hover:opacity-70"
            style={{ color: "var(--ink-muted)" }}
          >
            About
          </button>
          <button
            type="button"
            onClick={() => setStudioOpen(true)}
            className="px-4 py-2 text-xs font-medium tracking-wide cursor-pointer theme-shift"
            style={{
              backgroundColor: isColored ? "var(--accent)" : "var(--ink)",
              color: "#ffffff",
              borderRadius: "2px",
            }}
          >
            Open Workspace →
          </button>
        </nav>
      </header>

      {/* Main Single-Viewport Editorial Layout (Zero Desktop Scroll) */}
      <main className="flex-1 min-h-0 w-full max-w-7xl mx-auto px-6 sm:px-12 pt-8 lg:pt-0 grid grid-cols-1 lg:grid-cols-12 items-end gap-8">
        {/* Left Column */}
        <section className="lg:col-span-6 lg:self-center py-2 lg:py-6">
          <p
            className="seq-title text-xs font-medium tracking-widest uppercase mb-3 theme-shift"
            style={{ color: "var(--accent)" }}
          >
            Clear Build Prompts
          </p>

          <h1
            className="seq-title font-editorial font-normal leading-[0.94] tracking-tight"
            style={{
              fontSize: "clamp(52px, 7vw, 102px)",
              color: "var(--ink)",
            }}
          >
            Aethelia
          </h1>

          <p
            className="seq-copy font-editorial italic mt-4 max-w-lg leading-relaxed"
            style={{
              fontSize: "clamp(19px, 1.8vw, 23px)",
              color: "var(--ink-muted)",
            }}
          >
            Drawn in blue ink. Built to turn rough UI, API, and database ideas into clear prompts
            you can paste straight into any coding tool.
          </p>

          <div className="seq-copy mt-7 flex flex-wrap items-center gap-6">
            <button
              type="button"
              onClick={() => setStudioOpen(true)}
              className="px-6 py-3 text-sm font-medium cursor-pointer theme-shift"
              style={{
                backgroundColor: isColored ? "var(--accent)" : "var(--ink)",
                color: "#ffffff",
                borderRadius: "2px",
              }}
            >
              Start Writing →
            </button>

            <button
              type="button"
              onClick={() => setInfoOpen(true)}
              className="text-sm underline underline-offset-4 transition-opacity hover:opacity-70 cursor-pointer"
              style={{ color: "var(--ink)" }}
            >
              How it works
            </button>
          </div>

          {/* 3 Simple Hairline Rows */}
          <div
            className="seq-copy mt-9 pt-1 max-w-lg theme-shift"
            style={{ borderTop: "1px solid var(--rule)" }}
          >
            {STEPS.map((item) => (
              <div
                key={item.index}
                className="py-3 grid grid-cols-12 gap-3 items-baseline theme-shift"
                style={{ borderBottom: "1px solid var(--rule)" }}
              >
                <span
                  className="col-span-2 text-xs tabular-nums theme-shift"
                  style={{ color: "var(--accent)" }}
                >
                  {item.index}
                </span>
                <span className="col-span-4 text-sm font-medium" style={{ color: "var(--ink)" }}>
                  {item.title}
                </span>
                <span
                  className="col-span-6 text-xs leading-relaxed"
                  style={{ color: "var(--ink-muted)" }}
                >
                  {item.detail}
                </span>
              </div>
            ))}
          </div>
        </section>

        {/* Right Artwork Column */}
        <section className="seq-plate lg:col-span-6 flex justify-center lg:justify-end items-end self-end">
          <GirlImage colored={isColored} onColorChange={setIsColored} />
        </section>
      </main>

      {infoOpen && <InfoModal onClose={() => setInfoOpen(false)} />}
    </div>
  );
}
