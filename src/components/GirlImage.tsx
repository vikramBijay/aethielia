"use client";
import { useState } from "react";

const TRANSITION = "opacity 1.2s cubic-bezier(0.4, 0, 0.2, 1)";

const imgStyle = (visible: boolean): React.CSSProperties => ({
  gridArea: "1/1",
  maxHeight: "67vh",
  width: "auto",
  maxWidth: "88vw",
  display: "block",
  opacity: visible ? 1 : 0,
  transition: TRANSITION,
});

export default function GirlImage() {
  const [hovered, setHovered] = useState(false);

  return (
    <div
      className="absolute bottom-0 left-1/2 -translate-x-1/2"
      style={{ display: "grid", cursor: "default" }}
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
    >
      {/* Ink — visible by default, fades out on hover */}
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src="/girl-ink.png?v=2" alt="Aethelia" style={imgStyle(!hovered)} />

      {/* Color — fades in on hover */}
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src="/girl-color.png?v=2" alt="Aethelia Color" style={imgStyle(hovered)} />
    </div>
  );
}
