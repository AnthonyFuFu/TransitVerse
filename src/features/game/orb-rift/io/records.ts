/** Best times and cleared levels, kept in localStorage (missing or blocked storage is ignored). */
import { FREE_MODE } from "../core/levels";

const CLEARED_KEY = "orb-rift:cleared";

const bestKey = (level: number, size: number) => (level === FREE_MODE ? `orb-rift:best:free-${size}` : `orb-rift:best:level-${level}`);

function read(key: string) {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

function write(key: string, value: string) {
  try {
    localStorage.setItem(key, value);
  } catch {
    // Private mode or quota: records are a nicety.
  }
}

export function readBest(level: number, size: number): number | null {
  const v = Number(read(bestKey(level, size)));
  return v > 0 ? v : null;
}

/** Stores `seconds` if it beats the record. Returns the previous record when it was not beaten. */
export function submitBest(level: number, size: number, seconds: number): { record: boolean; best: number } {
  const prev = readBest(level, size);
  if (prev != null && prev <= seconds) return { record: false, best: prev };
  write(bestKey(level, size), seconds.toFixed(1));
  return { record: true, best: seconds };
}

export function readCleared(): number[] {
  try {
    const v: unknown = JSON.parse(read(CLEARED_KEY) ?? "[]");
    return Array.isArray(v) ? v.filter((x): x is number => typeof x === "number") : [];
  } catch {
    return [];
  }
}

export function markCleared(level: number) {
  const s = new Set(readCleared());
  s.add(level);
  write(CLEARED_KEY, JSON.stringify([...s]));
  return [...s];
}
