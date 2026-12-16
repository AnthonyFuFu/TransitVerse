"use client";

import { useSyncExternalStore } from "react";
import { glassClass } from "@/shared/ui/Glass";
import { useEditor, type ViewName } from "../store/editorStore";
import { FileActions } from "./FileActions";
import { RedoIcon, UndoIcon } from "./icons";
import { ProjectionMenu } from "./ProjectionMenu";
import styles from "./studio.module.css";

const views: { id: ViewName; label: string }[] = [
  { id: "iso", label: "等角" },
  { id: "top", label: "上視" },
  { id: "front", label: "前視" },
];

const noop = () => () => {};
/** Server renders "Ctrl+"; the client switches to ⌘ after hydration without a mismatch. */
export function useModLabel() {
  return useSyncExternalStore(
    noop,
    () => (/Mac|iPhone|iPad/.test(navigator.userAgent) ? "⌘" : "Ctrl+"),
    () => "Ctrl+",
  );
}

export function ViewBar() {
  const canUndo = useEditor((s) => s.history.past.length > 0);
  const canRedo = useEditor((s) => s.history.future.length > 0);
  const undo = useEditor((s) => s.undo);
  const redo = useEditor((s) => s.redo);
  const viewApi = useEditor((s) => s.viewApi);
  const mod = useModLabel();

  return (
    <div className={`${glassClass(1)} ${styles.viewbar}`}>
      <button type="button" className={styles.iconButton} onClick={undo} disabled={!canUndo} aria-label="復原" data-tip={`復原  ${mod}Z`}>
        <UndoIcon />
      </button>
      <button type="button" className={styles.iconButton} onClick={redo} disabled={!canRedo} aria-label="重做" data-tip={`重做  ${mod}⇧Z`}>
        <RedoIcon />
      </button>
      <span className={styles.divider} aria-hidden />
      {views.map((view) => (
        <button
          key={view.id}
          type="button"
          className={styles.textButton}
          disabled={!viewApi}
          onClick={() => viewApi?.setView(view.id)}
        >
          {view.label}
        </button>
      ))}
      <button type="button" className={styles.textButton} disabled={!viewApi} onClick={() => viewApi?.fitAll()} data-tip="縮放到全部  Z">
        全部
      </button>
      <ProjectionMenu />
      <span className={styles.divider} aria-hidden />
      <FileActions />
    </div>
  );
}
