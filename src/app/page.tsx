"use client";

import { useState } from "react";
import GirlImage from "@/components/GirlImage";
import InfoModal from "@/components/InfoModal";
import StudioWorkspace from "@/components/StudioWorkspace";

const PIPELINE_NOTES = [
  {
    index: "01",
    title: "Visual Inspection",
    detail: "Reads pasted screenshots to capture alignment, overlap, and spacing before writing code.",
  },
  {
    index: "02",
    title: "Uncertainty Gate",
    detail: "Refuses silent guesswork—asks up to three targeted questions when requirements conflict.",
  },
  {
    index: "03",
    title: "Audited Specification",
    detail: "Outputs exact React, Next.js, and Tailwind prompts checked against banned vague terms.",
  },
];

export default function Home() {
  const [studioOpen, setStudioOpen] = useState(false);
  const [infoOpen, setInfoOpen] = useState(false);

  return (
    <div
      className="min-h-screen flex flex-col justify-between"
      style={{ backgroundColor: "var(--paper)", color: "var(--ink)" }}
    >
      {/* Editorial Top Header */}
      <header
        className="w-full px-6 sm:px-12 py-5 flex items-center justify-between"
        style={{ borderBottom: "1px solid var(--rule)" }}
      >
        <div className="flex items-baseline gap-4">
          <span
            className="font-editorial text-xl font-medium tracking-wide"
            style={{ color: "var(--ink)" }}
          >
            Aethelia
          </span>
          <span className="text-xs hidden sm:inline" style={{ color: "var(--ink-muted)" }}>
            No. 01 · Specification Architect
          </span>
        </div>

        <nav className="flex items-center gap-6 text-sm">
          <button
            type="button"
            onClick={() => setInfoOpen(true)}
            className="transition-colors cursor-pointer hover:opacity-70"
            style={{ color: "var(--ink-muted)" }}
          >
            Colophon
          </button>
          <button
            type="button"
            onClick={() => setStudioOpen(true)}
            className="px-4 py-2 text-xs font-medium tracking-wide transition-colors cursor-pointer"
            style={{
              backgroundColor: "var(--ink)",
              color: "#ffffff",
              borderRadius: "2px",
            }}
            onMouseEnter={(e) => {
              e.currentTarget.style.backgroundColor = "var(--cobalt)";
            }}
            onMouseLeave={(e) => {
              e.currentTarget.style.backgroundColor = "var(--ink)";
            }}
          >
            Open Studio →
          </button>
        </nav>
      </header>

      {/* Asymmetric Main Composition */}
      <main className="flex-1 w-full max-w-7xl mx-auto px-6 sm:px-12 pt-10 pb-8 lg:py-0 grid grid-cols-1 lg:grid-cols-12 items-end gap-10 lg:gap-8">
        {/* Left Editorial Column */}
        <section className="lg:col-span-6 lg:self-center py-4 lg:py-12">
          <p
            className="seq-title text-xs font-medium tracking-widest uppercase mb-4"
            style={{ color: "var(--cobalt)" }}
          >
            Frontend Specification Architect
          </p>

          <h1
            className="seq-title font-editorial font-normal leading-[0.94] tracking-tight"
            style={{
              fontSize: "clamp(54px, 7.5vw, 108px)",
              color: "var(--ink)",
            }}
          >
            Aethelia
          </h1>

          <p
            className="seq-copy font-editorial italic mt-5 max-w-lg leading-relaxed"
            style={{
              fontSize: "clamp(20px, 2vw, 25px)",
              color: "var(--ink-muted)",
            }}
          >
            Drawn in cobalt ink. Built to turn UI screenshots and unstructured requests into
            unambiguous engineering.
          </p>

          <div className="seq-copy mt-8 flex flex-wrap items-center gap-6">
            <button
              type="button"
              onClick={() => setStudioOpen(true)}
              className="px-6 py-3 text-sm font-medium transition-colors cursor-pointer"
              style={{
                backgroundColor: "var(--ink)",
                color: "#ffffff",
                borderRadius: "2px",
              }}
              onMouseEnter={(e) => {
                e.currentTarget.style.backgroundColor = "var(--cobalt)";
              }}
              onMouseLeave={(e) => {
                e.currentTarget.style.backgroundColor = "var(--ink)";
              }}
            >
              Enter Studio →
            </button>

            <button
              type="button"
              onClick={() => setInfoOpen(true)}
              className="text-sm underline underline-offset-4 transition-opacity hover:opacity-70 cursor-pointer"
              style={{ color: "var(--ink)" }}
            >
              Read architecture notes
            </button>
          </div>

          {/* Hairline Index — Zero Cards */}
          <div
            className="seq-copy mt-12 pt-2 max-w-lg"
            style={{ borderTop: "1px solid var(--rule)" }}
          >
            {PIPELINE_NOTES.map((item) => (
              <div
                key={item.index}
                className="py-3.5 grid grid-cols-12 gap-3 items-baseline"
                style={{ borderBottom: "1px solid var(--rule)" }}
              >
                <span
                  className="col-span-2 text-xs tabular-nums"
                  style={{ color: "var(--cobalt)" }}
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

        {/* Right Artwork Column — Faces Left Toward Typography */}
        <section className="seq-plate lg:col-span-6 flex justify-center lg:justify-end items-end self-end">
          <GirlImage />
        </section>
      </main>

      {/* Quiet Editorial Footer */}
      <footer
        className="w-full px-6 sm:px-12 py-4 flex items-center justify-between text-xs"
        style={{
          borderTop: "1px solid var(--rule)",
          color: "var(--ink-muted)",
        }}
      >
        <span>Aethelia · v1.0</span>
        <span>Ink &amp; Structured Logic</span>
      </footer>

      {studioOpen && <StudioWorkspace onClose={() => setStudioOpen(false)} />}
      {infoOpen && <InfoModal onClose={() => setInfoOpen(false)} />}
    </div>
  );
}
