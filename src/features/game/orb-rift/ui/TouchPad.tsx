"use client";

import { useOrbRift } from "../store/orbRiftStore";
import styles from "./orbRift.module.css";

const BUTTONS = [
  { key: "w", label: "向前傾斜", glyph: "▲", area: "1 / 2" },
  { key: "a", label: "向左傾斜", glyph: "◀", area: "2 / 1" },
  { key: "s", label: "向後傾斜", glyph: "▼", area: "2 / 2" },
  { key: "d", label: "向右傾斜", glyph: "▶", area: "2 / 3" },
] as const;

/** On-screen tilt buttons for touch screens (hidden for fine pointers by CSS). */
export function TouchPad() {
  const press = (key: string) => {
    const s = useOrbRift.getState();
    if (s.phase === "play") s.input.press(key);
  };
  const release = (key: string) => useOrbRift.getState().input.release(key);

  return (
    <div className={styles.pad}>
      {BUTTONS.map((b) => (
        <button
          key={b.key}
          type="button"
          aria-label={b.label}
          style={{ gridArea: b.area }}
          onPointerDown={(e) => {
            e.preventDefault();
            press(b.key);
          }}
          onPointerUp={() => release(b.key)}
          onPointerLeave={() => release(b.key)}
          onPointerCancel={() => release(b.key)}
        >
          {b.glyph}
        </button>
      ))}
    </div>
  );
}
