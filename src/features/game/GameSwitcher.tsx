"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import styles from "./game.module.css";

export const GAMES = [
  { href: "/game", label: "晶體收集" },
  { href: "/game/orb-rift", label: "法球裂境" },
] as const;

/** Links between the mini games (exact path match marks the current one). */
export function GameSwitcher({ className = "" }: { className?: string }) {
  const pathname = usePathname();
  return (
    <nav className={`${styles.switcher} ${className}`} aria-label="切換小遊戲">
      {GAMES.map((g) => (
        <Link key={g.href} href={g.href} aria-current={pathname === g.href ? "page" : undefined}>
          {g.label}
        </Link>
      ))}
    </nav>
  );
}
