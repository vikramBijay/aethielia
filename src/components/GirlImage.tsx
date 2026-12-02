"use client";

import { useState } from "react";

const TRANSITION = "opacity 1s cubic-bezier(0.22, 1, 0.36, 1)";

export default function GirlImage() {
  const [colored, setColored] = useState(false);

  return (
    <div
      className="relative flex flex-col items-end select-none"
      onMouseEnter={() => setColored(true)}
      onMouseLeave={() => setColored(false)}
      onClick={() => setColored((v) => !v)}
      role="img"
      aria-label="Aethelia illustration — hover or tap to reveal colour"
      style={{ cursor: "pointer" }}
    >
      <div className="relative grid place-items-end">
        {/* Cobalt Ink Plate */}
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src="/girl-ink.png?v=3"
          alt="Aethelia in cobalt ink"
          style={{
            gridArea: "1 / 1",
            maxHeight: "min(76vh, 720px)",
            width: "auto",
            maxWidth: "100%",
            display: "block",
            opacity: colored ? 0 : 1,
            transition: TRANSITION,
          }}
        />

        {/* Full Colour Plate */}
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src="/girl-color.png?v=3"
          alt="Aethelia in full colour"
          style={{
            gridArea: "1 / 1",
            maxHeight: "min(76vh, 720px)",
            width: "auto",
            maxWidth: "100%",
            display: "block",
            opacity: colored ? 1 : 0,
            transition: TRANSITION,
          }}
        />
      </div>

      {/* Quiet plate index caption */}
      <div
        className="mt-2 flex items-center gap-3 text-[11px] tracking-wide"
        style={{ color: "var(--ink-muted)" }}
      >
        <span
          className="inline-block w-1.5 h-1.5 rounded-full transition-colors duration-500"
          style={{ backgroundColor: colored ? "var(--rose)" : "var(--cobalt)" }}
        />
        <span>{colored ? "Plate I — Colour" : "Plate I — Cobalt Ink (hover to reveal)"}</span>
      </div>
    </div>
  );
}
