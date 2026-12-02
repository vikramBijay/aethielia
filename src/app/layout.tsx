import type { Metadata } from "next";
import localFont from "next/font/local";
import "./globals.css";

const cormorant = localFont({
  src: [
    {
      path: "./fonts/CormorantGaramond-Variable.woff2",
      weight: "300 500",
      style: "normal",
    },
    {
      path: "./fonts/CormorantGaramond-Italic-Variable.woff2",
      weight: "300 500",
      style: "italic",
    },
  ],
  variable: "--font-cormorant",
  display: "swap",
});

const spaceMono = localFont({
  src: [
    {
      path: "./fonts/SpaceMono-Regular.woff2",
      weight: "400",
      style: "normal",
    },
    {
      path: "./fonts/SpaceMono-Bold.woff2",
      weight: "700",
      style: "normal",
    },
  ],
  variable: "--font-space-mono",
  display: "swap",
});

import StarCanvas from "@/components/StarCanvas";

const siteBase =
  process.env.NEXT_PUBLIC_SITE_URL?.trim() ||
  (process.env.VERCEL_URL?.trim()
    ? `https://${process.env.VERCEL_URL.trim()}`
    : "http://localhost:3000");

export const metadata: Metadata = {
  metadataBase: new URL(siteBase),
  title: "AETHELIA STUDIO — AI Frontend Spec Architect",
  description:
    "Turns messy UI screenshots and casual frontend requests into zero-guess, dev-ready technical specifications with live model routing and deterministic spec auditing.",
  openGraph: {
    title: "AETHELIA STUDIO — AI Frontend Spec Architect",
    description:
      "Screenshot Vision Observer, Uncertainty Gatekeeper, live SSE multi-model failover, and deterministic spec auditing for React, Next.js, and Tailwind.",
    type: "website",
    images: [{ url: "/girl-color.png", alt: "Aethelia Studio" }],
  },
  twitter: {
    card: "summary_large_image",
    title: "AETHELIA STUDIO — AI Frontend Spec Architect",
    description:
      "Turn UI screenshots and messy client-speak into dev-ready frontend specs.",
    images: ["/girl-color.png"],
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body className={`${cormorant.variable} ${spaceMono.variable} antialiased`} style={{ fontFamily: "var(--font-cormorant), serif" }}>
        {/* Film grain overlay */}
        <div className="grain"></div>
        {/* Starfield */}
        <StarCanvas />
        {children}
      </body>
    </html>
  );
}
