"use client";

import { glassClass } from "@/shared/ui/Glass";
import type { BooleanOp } from "../csg/boolean";
import { useEditor } from "../store/editorStore";
import { useModLabel } from "./ViewBar";
import styles from "./studio.module.css";

/**
 * Context actions for what is selected (group / ungroup) and the group being
 * edited. Shown only when there is something to act on, so it doesn't add a
 * permanent panel over the canvas.
 */
export function SelectionBar() {
  const doc = useEditor((s) => s.doc);
  const selection = useEditor((s) => s.selection);
  const activeGroup = useEditor((s) => s.activeGroup);
  const makeGroup = useEditor((s) => s.makeGroup);
  const explodeSelection = useEditor((s) => s.explodeSelection);
  const exitGroup = useEditor((s) => s.exitGroup);
  const runBoolean = useEditor((s) => s.runBoolean);
  const booleanBusy = useEditor((s) => s.booleanBusy);
  const notice = useEditor((s) => s.notice);
  const mod = useModLabel();

  const groups = selection.filter((id) => doc.groups[id]);
  const geometry = selection.filter((id) => doc.faces[id] || doc.edges[id]);
  if (!activeGroup && selection.length === 0 && !notice) return null;
  const pair = !activeGroup && groups.length === 2 && geometry.length === 0;
  const [first, second] = pair ? groups.map((id) => doc.groups[id].name) : [];
  const booleans: { op: BooleanOp; label: string; tip: string }[] = [
    { op: "union", label: "聯集", tip: "合併成一個實體" },
    { op: "subtract", label: "減去", tip: `${first} − ${second}` },
    { op: "intersect", label: "交集", tip: "只留重疊的部分" },
  ];

  return (
    <div className={styles.selectionDock}>
      {notice && (
        <span className={styles.notice} role="alert">
          {notice}
        </span>
      )}
      {(activeGroup || selection.length > 0) && (
        <div
          className={`${glassClass(1)} ${styles.selectionBar}`}
          role="toolbar"
          aria-label="選取操作"
        >
          {activeGroup && (
            <>
              <span className={styles.context}>
                <span className={styles.contextDot} aria-hidden />
                編輯中：{doc.groups[activeGroup]?.name}
              </span>
              <button
                type="button"
                className={styles.textButton}
                onClick={exitGroup}
                data-tip="Esc"
              >
                離開群組
              </button>
            </>
          )}
          {!activeGroup && groups.length === 1 && geometry.length === 0 && (
            <span className={styles.context}>
              {doc.groups[groups[0]].name} · 雙擊進入編輯
            </span>
          )}
          {pair && (
            <>
              <span className={styles.context}>
                {first} ＋ {second}
              </span>
              {booleans.map((b) => (
                <button
                  key={b.op}
                  type="button"
                  className={styles.textButton}
                  onClick={() => runBoolean(b.op)}
                  disabled={booleanBusy}
                  data-tip={b.tip}
                >
                  {b.label}
                </button>
              ))}
              <span className={styles.divider} aria-hidden />
            </>
          )}
          {geometry.length > 0 && (
            <button
              type="button"
              className={styles.textButton}
              onClick={makeGroup}
              data-tip={`${mod}G`}
            >
              建立群組
            </button>
          )}
          {groups.length > 0 && (
            <button
              type="button"
              className={styles.textButton}
              onClick={explodeSelection}
              data-tip={`${mod}⇧G`}
            >
              解散群組
            </button>
          )}
        </div>
      )}
    </div>
  );
}
