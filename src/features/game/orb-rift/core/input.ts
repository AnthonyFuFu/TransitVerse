/** Tilt input from keys, the touch pad or a pointer drag. No DOM here: listeners feed it. */

const AXIS_KEYS = {
  left: ["a", "arrowleft"],
  right: ["d", "arrowright"],
  up: ["w", "arrowup"],
  down: ["s", "arrowdown"],
} as const;

export const TILT_KEYS: readonly string[] = Object.values(AXIS_KEYS).flat();

/** Pointer travel (px) for full tilt. */
const DRAG_RANGE = 130;

type Drag = { id: number; ox: number; oy: number; cx: number; cy: number };

export class TiltInput {
  private readonly keys = new Set<string>();
  private drag: Drag | null = null;

  press(key: string) {
    this.keys.add(key);
  }

  release(key: string) {
    this.keys.delete(key);
  }

  beginDrag(id: number, x: number, y: number) {
    this.drag = { id, ox: x, oy: y, cx: x, cy: y };
  }

  moveDrag(id: number, x: number, y: number) {
    if (!this.drag || this.drag.id !== id) return;
    this.drag.cx = x;
    this.drag.cy = y;
  }

  endDrag() {
    this.drag = null;
  }

  clear() {
    this.keys.clear();
    this.drag = null;
  }

  /** Desired tilt direction, each axis in [−1, 1]. */
  axis() {
    if (this.drag) {
      const clamp = (v: number) => Math.max(-1, Math.min(1, v / DRAG_RANGE));
      return { tx: clamp(this.drag.cx - this.drag.ox), tz: clamp(this.drag.cy - this.drag.oy) };
    }
    const any = (ks: readonly string[]) => ks.some((k) => this.keys.has(k));
    return {
      tx: Number(any(AXIS_KEYS.right)) - Number(any(AXIS_KEYS.left)),
      tz: Number(any(AXIS_KEYS.down)) - Number(any(AXIS_KEYS.up)),
    };
  }
}
