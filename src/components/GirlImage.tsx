"use client";

const TRANSITION = "opacity 2.4s cubic-bezier(0.22, 1, 0.36, 1)";

interface GirlImageProps {
  colored: boolean;
  onColorChange: (colored: boolean) => void;
}

export default function GirlImage({ colored, onColorChange }: GirlImageProps) {
  return (
    <div
      className="relative flex flex-col items-end select-none"
      onMouseEnter={() => onColorChange(true)}
      onMouseLeave={() => onColorChange(false)}
      onClick={() => onColorChange(!colored)}
      role="img"
      aria-label="Aethelia illustration — hover or tap to bring her to colour"
      style={{ cursor: "pointer" }}
    >
      <div className="relative grid place-items-end">
        {/* Cobalt Ink */}
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src="/girl-ink.png?v=3"
          alt="Aethelia in blue ink"
          style={{
            gridArea: "1 / 1",
            maxHeight: "min(80vh, 740px)",
            width: "auto",
            maxWidth: "100%",
            display: "block",
            opacity: colored ? 0 : 1,
            transition: TRANSITION,
          }}
        />

        {/* Full Colour */}
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src="/girl-color.png?v=3"
          alt="Aethelia in full colour"
          style={{
            gridArea: "1 / 1",
            maxHeight: "min(80vh, 740px)",
            width: "auto",
            maxWidth: "100%",
            display: "block",
            opacity: colored ? 1 : 0,
            transition: TRANSITION,
          }}
        />
      </div>

      {/* Simple caption */}
      <div
        className="mt-2 pb-4 flex items-center gap-2.5 text-[11px] tracking-wide theme-shift"
        style={{ color: "var(--ink-muted)" }}
      >
        <span
          className="inline-block w-1.5 h-1.5 rounded-full theme-shift"
          style={{ backgroundColor: "var(--accent)" }}
        />
        <span>{colored ? "In colour" : "Ink — hover to see colour"}</span>
      </div>
    </div>
  );
}
