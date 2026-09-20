import type { Metadata } from "next";
import { Cormorant_Garamond, Space_Mono } from "next/font/google";
import "./globals.css";

const cormorant = Cormorant_Garamond({
  subsets: ["latin"],
  weight: ["300", "400", "500"],
  style: ["normal", "italic"],
  variable: "--font-cormorant",
});

const spaceMono = Space_Mono({
  subsets: ["latin"],
  weight: ["400", "700"],
  variable: "--font-space-mono",
});

import StarCanvas from "@/components/StarCanvas";

export const metadata: Metadata = {
  title: "AETHELIA — v0.2",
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
