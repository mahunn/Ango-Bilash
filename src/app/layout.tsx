import type { Metadata } from "next";
import { Inter, Playfair_Display } from "next/font/google";
import { Suspense } from "react";
import { MetaPixel } from "@/components/meta-pixel";
import "./globals.css";

import type { Viewport } from "next";

export const metadata: Metadata = {
  title: "অঙ্গবিলাস (Ango Bilash)",
  description: "অঙ্গবিলাস (Ango Bilash) Premium fashion landing page and admin panel"
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  maximumScale: 1,
  userScalable: false
};

const inter = Inter({
  subsets: ["latin"],
  variable: "--font-ui"
});

const playfair = Playfair_Display({
  subsets: ["latin"],
  variable: "--font-display"
});

export default function RootLayout({
  children
}: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en" suppressHydrationWarning>
      <body className={`${inter.variable} ${playfair.variable}`} suppressHydrationWarning>
        {/* Facebook Pixel — loads after interactive, tracks every route change */}
        <Suspense fallback={null}>
          <MetaPixel
            pixelId={process.env.NEXT_PUBLIC_META_PIXEL_ID || "1363635315929272"}
            testEventCode={process.env.META_TEST_EVENT_CODE}
          />
        </Suspense>
        {children}
      </body>
    </html>
  );
}
