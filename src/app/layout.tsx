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

export const metadata: Metadata = {
  title: "AETHELIA — v1.0",
  description: "a quiet archive of ink, memory, and the version of her that is only just beginning.",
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
