import type { Metadata, Viewport } from "next";
import type { ReactNode } from "react";
import { Instrument_Sans, Noto_Sans_TC } from "next/font/google";
import { AppDock, Brand } from "@/shared/ui/AppDock";
import "./globals.css";

const instrument = Instrument_Sans({
  subsets: ["latin"],
  variable: "--font-instrument",
  display: "swap",
});

// CJK fonts ship as many unicode-range slices; don't preload them all.
const notoTC = Noto_Sans_TC({
  weight: ["400", "500", "700"],
  variable: "--font-noto-tc",
  display: "swap",
  preload: false,
});

export const metadata: Metadata = {
  title: "TransitVerse",
  description: "在瀏覽器裡建模、探索交通 3D 場景的練習專案。",
};

export const viewport: Viewport = {
  themeColor: "#1b2340",
};

export default function RootLayout({
  children,
}: {
  children: ReactNode;
}) {
  return (
    <html lang="zh-Hant" className={`${instrument.variable} ${notoTC.variable}`}>
      <body>
        {/* The shell stays mounted across client-side navigations; only `children` swaps. */}
        <Brand />
        <main>{children}</main>
        <AppDock />
      </body>
    </html>
  );
}
