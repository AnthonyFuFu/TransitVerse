"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import type { ReactNode } from "react";
import { glassClass } from "./Glass";
import styles from "./shell.module.css";

type DockEntry = { href: string; label: string; icon: ReactNode };

const svg = (path: ReactNode) => (
  <svg
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth={1.6}
    strokeLinecap="round"
    strokeLinejoin="round"
    aria-hidden
  >
    {path}
  </svg>
);

const entries: DockEntry[] = [
  {
    href: "/",
    label: "首頁",
    icon: svg(<path d="M4 11.2 12 4.5l8 6.7V19a1 1 0 0 1-1 1h-4.5v-5.5h-5V20H5a1 1 0 0 1-1-1z" />),
  },
  {
    href: "/studio",
    label: "建模",
    icon: svg(
      <>
        <path d="M12 3.5 19.5 7.8v8.4L12 20.5l-7.5-4.3V7.8z" />
        <path d="M4.5 7.8 12 12l7.5-4.2M12 12v8.5" />
      </>,
    ),
  },
  {
    href: "/twin",
    label: "捷運模型",
    icon: svg(
      <>
        <rect x="5.5" y="3.5" width="13" height="13" rx="3" />
        <path d="M5.5 10.5h13M9 13.5h.01M15 13.5h.01M8.5 16.5 6.5 20.5M15.5 16.5l2 4" />
      </>,
    ),
  },
  {
    href: "/game",
    label: "小遊戲",
    icon: svg(
      <>
        <path d="M12 3 18 9.5 12 21 6 9.5z" />
        <path d="M6 9.5h12M12 3l-2.5 6.5L12 21l2.5-11.5z" />
      </>,
    ),
  },
  {
    href: "/learn-3d",
    label: "3D 基礎",
    icon: svg(
      <>
        <circle cx="12" cy="12" r="3" />
        <ellipse cx="12" cy="12" rx="9" ry="3.8" />
        <ellipse cx="12" cy="12" rx="9" ry="3.8" transform="rotate(60 12 12)" />
      </>,
    ),
  },
];

export function AppDock() {
  const pathname = usePathname();

  return (
    <nav className={`${glassClass(2)} ${styles.dock}`} aria-label="主要導覽">
      {entries.map((entry) => {
        const current =
          entry.href === "/" ? pathname === "/" : pathname.startsWith(entry.href);
        return (
          <Link
            key={entry.href}
            href={entry.href}
            className={styles.dockItem}
            aria-current={current ? "page" : undefined}
          >
            {entry.icon}
            {entry.label}
          </Link>
        );
      })}
    </nav>
  );
}

export function Brand() {
  return (
    <Link href="/" className={`${glassClass(1)} ${styles.brand}`}>
      <svg className={styles.brandMark} viewBox="0 0 24 24" fill="currentColor" aria-hidden>
        <circle cx="12" cy="12" r="5" />
      </svg>
      TransitVerse
    </Link>
  );
}
