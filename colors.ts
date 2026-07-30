import type { Metadata, Viewport } from "next";
import type { ReactNode } from "react";
import "./globals.css";

export const metadata: Metadata = {
  title: "Skellz Neon — 3D street cap battle",
  description: "The NYC bottle-cap street game Skellzs, reborn in 3D. Online co-op for up to 6 players.",
};

export const viewport: Viewport = {
  themeColor: "#05070d",
  width: "device-width",
  initialScale: 1,
  maximumScale: 3,
  userScalable: true,
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <body className="bg-[#05070d] text-white antialiased overscroll-none">{children}</body>
    </html>
  );
}
