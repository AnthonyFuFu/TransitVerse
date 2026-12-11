import type { Metadata } from "next";
import Link from "next/link";
import "./globals.css";

export const metadata: Metadata = {
  title: "TransitVerse",
  description: "探索交通數位分身與 3D 互動世界。",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="zh-Hant">
      <body>
        <header className="site-header">
          <Link className="brand" href="/">
            Transit<span>Verse</span>
          </Link>

          <nav className="navigation" aria-label="主要導覽">
            <Link href="/">首頁</Link>
            <Link href="/learn-3d">3D 基礎</Link>
            <Link href="/twin">CyberTwin</Link>
            <Link href="/game">小遊戲</Link>
          </nav>
        </header>

        <main>{children}</main>

        <footer className="site-footer">
          TransitVerse — 3D transit experiments
        </footer>
      </body>
    </html>
  );
}
