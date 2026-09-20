"use client";

import { useEffect, useRef, useState } from "react";
import Image from "next/image";

export default function HeroSection() {
  const portraitRef = useRef<HTMLDivElement>(null);
  const wordsRef = useRef<(HTMLDivElement | null)[]>([]);
  const [isActive, setIsActive] = useState(false);

  useEffect(() => {
    const handlePointerMove = (e: PointerEvent) => {
      const x = e.clientX / window.innerWidth - 0.5;
      const y = e.clientY / window.innerHeight - 0.5;
      
      if (portraitRef.current) {
        portraitRef.current.style.transform = `translate(${x * 10}px, ${y * 8}px)`;
      }
      
      wordsRef.current.forEach((w, i) => {
        if (w) {
          w.style.transform = `translate(-50%,-50%) translate(${x * (14 + i * 6)}px, ${y * (10 + i * 4)}px)`;
        }
      });
    };

    window.addEventListener("pointermove", handlePointerMove);
    return () => window.removeEventListener("pointermove", handlePointerMove);
  }, []);

  return (
    <div className="wrap">
      <div className="eyebrow" style={{ fontFamily: "var(--font-space-mono), monospace" }}>
        ORIGIN <span>·</span> MUSE <span>·</span> ARCHIVE <span>·</span> ECHO
      </div>

      <div className="wordmark-rise">
        <h1 className="wordmark">
          <span className="wm-base">AETHELIA</span>
          <span className="wm-color" aria-hidden="true">AETHELIA</span>
        </h1>
      </div>
      
      <div className="rule"></div>
      
      <p className="tagline">
        a quiet archive of ink, memory, and the version of her that is only just beginning.
      </p>

      <a href="#" className="cta" style={{ fontFamily: "var(--font-space-mono), monospace" }}>
        Enter the Archive <span className="arrow">→</span>
      </a>

      <div className="stage">
        <div className="bg-word" ref={(el) => { wordsRef.current[0] = el; }}>AETHELIA</div>
        <div className="bg-word b" ref={(el) => { wordsRef.current[1] = el; }}>AETHELIA</div>
        <div className="halo"></div>
        
        <div className="portrait-parallax">
          <div 
            className={`portrait-wrap ${isActive ? 'active' : ''}`} 
            id="portraitWrap" 
            ref={portraitRef}
            onClick={() => setIsActive(!isActive)}
          >
            {/* The base ink image (transparent PNG) */}
            <Image 
              src="/girl-ink.png" 
              alt="Aethelia Ink" 
              width={880} 
              height={1024} 
              className="img-ink"
              // style={{ width: "100%", height: "auto" }}
              priority
            />
            {/* The color image (with clean dark hair & red rose) that appears on hover */}
            <Image 
              src="/girl-color.png" 
              alt="Aethelia Color" 
              width={575} 
              height={651} 
              className="img-color"
              style={{ width: "100%", height: "100%", objectFit: "contain", objectPosition: "bottom center" }}
              priority
            />
          </div>
        </div>
      </div>
      
      <div className="hint" style={{ fontFamily: "var(--font-space-mono), monospace" }}>
        hover to see her in <b>colour</b>
      </div>
    </div>
  );
}
