"use client";

import { glassClass } from "@/shared/ui/Glass";
import { useEditor } from "../store/editorStore";
import { toolById } from "../tools/registry";
import { hintOf } from "../tools/types";
import styles from "./studio.module.css";

function Cursor() {
  const cursor = useEditor((s) => s.cursor);
  if (!cursor) return null;
  return (
    <span className={styles.coords} aria-hidden>
      <span>X {cursor[0].toFixed(2)}</span>
      <span>Z {cursor[2].toFixed(2)}</span>
      <span className={styles.unit}>公尺</span>
    </span>
  );
}

/**
 * SketchUp's "measurements box": shows the live dimension while drawing and
 * echoes what you type; Enter applies it.
 */
function MeasureBox() {
  const measure = useEditor((s) => s.measure);
  const typed = useEditor((s) => s.typed);
  if (!measure && !typed) return null;
  return (
    <span className={styles.measure}>
      <span className={styles.measureLabel}>{measure?.label ?? "數值"}</span>
      {typed ? (
        <span className={styles.typed}>
          {typed}
          <span className={styles.caret} aria-hidden />
        </span>
      ) : (
        <span>{measure?.value}</span>
      )}
    </span>
  );
}

export function StatusBar() {
  const tool = useEditor((s) => s.tool);
  const count = useEditor((s) => s.selection.length);
  const busy = useEditor((s) => s.toolBusy);

  return (
    <div className={`${glassClass(1)} ${styles.status}`} role="status">
      <span className={styles.hint}>{hintOf(toolById[tool], busy)}</span>
      {count > 0 && <span className={styles.selection}>已選取 {count} 個</span>}
      <MeasureBox />
      <Cursor />
    </div>
  );
}
