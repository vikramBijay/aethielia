import type { Metadata } from "next";
import localFont from "next/font/local";
import "./globals.css";

const cormorant = localFont({
  src: [
    {
      path: "./fonts/CormorantGaramond-Variable.woff2",
      weight: "300 600",
      style: "normal",
    },
    {
      path: "./fonts/CormorantGaramond-Italic-Variable.woff2",
      weight: "300 600",
      style: "italic",
    },
  ],
  variable: "--font-cormorant",
  display: "swap",
});

const dmSans = localFont({
  src: [
    {
      path: "./fonts/DMSans-Variable.woff2",
      weight: "400 600",
      style: "normal",
    },
  ],
  variable: "--font-dm-sans",
  display: "swap",
});

const siteBase =
  process.env.NEXT_PUBLIC_SITE_URL?.trim() ||
  (process.env.VERCEL_URL?.trim()
    ? `https://${process.env.VERCEL_URL.trim()}`
    : "http://localhost:3000");

export const metadata: Metadata = {
  metadataBase: new URL(siteBase),
  title: "AETHELIA — Software Spec Architect",
  description:
    "Drawn in cobalt ink. Built to turn UI screenshots, backend API ideas, and database schemas into exact, zero-guess technical specifications.",
  openGraph: {
    title: "AETHELIA — Software Spec Architect",
    description:
      "Drawn in cobalt ink. Built to turn UI screenshots, API flows, and database ideas into exact technical specifications.",
    type: "website",
    images: [{ url: "/girl-color.png", alt: "Aethelia Portrait" }],
  },
  twitter: {
    card: "summary_large_image",
    title: "AETHELIA — Software Spec Architect",
    description:
      "Turn UI screenshots, backend APIs, and database ideas into exact technical specifications.",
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
      <body
        className={`${cormorant.variable} ${dmSans.variable} antialiased`}
        style={{ fontFamily: "var(--font-dm-sans), sans-serif" }}
      >
        {children}
      </body>
    </html>
  );
}
