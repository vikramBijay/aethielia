"use client";
import { useEffect, useRef } from "react";

interface Star {
  x: number;
  y: number;
  r: number;
  color: string;
  phase: number;       // current animation phase (0–2π)
  speed: number;       // blink speed
  baseOpacity: number;
}

const COLORS = [
  // 4/10 pink
  "#ffb3d1", "#ff85b3", "#ff69b4", "#ffaac4",
  // 3/10 purple
  "#d9a8ff", "#bf7fff", "#c77dff",
  // 3/10 white
  "#ffffff", "#f0eeff", "#e8e4ff",
];

function pickColor(i: number): string {
  if (i < 4) return COLORS[i];          // pink
  if (i < 7) return COLORS[i];          // purple
  return COLORS[i];                      // white
}

export default function StarCanvas() {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const rafRef = useRef<number>(0);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    let width = window.innerWidth;
    let height = window.innerHeight;
    canvas.width = width;
    canvas.height = height;

    // Build 80 stars
    const stars: Star[] = Array.from({ length: 80 }, () => {
      const colorBucket = Math.floor(Math.random() * 10);
      let color: string;
      if (colorBucket < 4) {
        color = ["#ffb3d1", "#ff85b3", "#ff69b4", "#ffaac4"][Math.floor(Math.random() * 4)];
      } else if (colorBucket < 7) {
        color = ["#d9a8ff", "#bf7fff", "#c77dff"][Math.floor(Math.random() * 3)];
      } else {
        color = ["#ffffff", "#f0eeff", "#e8e4ff"][Math.floor(Math.random() * 3)];
      }

      return {
        x: Math.random() * width,
        y: Math.random() * height,
        r: Math.random() * 1.8 + 0.8,
        color,
        phase: Math.random() * Math.PI * 2,
        speed: Math.random() * 0.04 + 0.025, // fast enough to visibly twinkle (~2-4s per cycle)
        baseOpacity: Math.random() * 0.35 + 0.35,
      };
    });

    const draw = () => {
      ctx.clearRect(0, 0, width, height);

      for (const s of stars) {
        s.phase += s.speed;
        // opacity oscillates smoothly between baseOpacity and baseOpacity+0.6
        const opacity = s.baseOpacity + Math.sin(s.phase) * 0.45;

        ctx.beginPath();
        ctx.arc(s.x, s.y, s.r, 0, Math.PI * 2);
        ctx.fillStyle = s.color;
        ctx.globalAlpha = Math.max(0, Math.min(1, opacity));
        ctx.fill();
      }

      ctx.globalAlpha = 1;
      rafRef.current = requestAnimationFrame(draw);
    };

    draw();

    const onResize = () => {
      width = window.innerWidth;
      height = window.innerHeight;
      canvas.width = width;
      canvas.height = height;
      // re-scatter stars
      stars.forEach((s) => {
        s.x = Math.random() * width;
        s.y = Math.random() * height;
      });
    };

    window.addEventListener("resize", onResize);
    return () => {
      cancelAnimationFrame(rafRef.current);
      window.removeEventListener("resize", onResize);
    };
  }, []);

  return (
    <canvas
      ref={canvasRef}
      style={{
        position: "fixed",
        inset: 0,
        zIndex: 1,
        pointerEvents: "none",
      }}
    />
  );
}
