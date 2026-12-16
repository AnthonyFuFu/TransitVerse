"use client";

import { useState } from "react";
import { useEditor, type SaveState } from "../store/editorStore";
import { DownloadIcon, NewFileIcon } from "./icons";
import styles from "./studio.module.css";

const saveText: Record<SaveState, string> = {
  loading: "讀取中",
  saving: "儲存中",
  saved: "已儲存",
  error: "無法儲存",
};

export function FileActions() {
  const saveState = useEditor((s) => s.saveState);
  const empty = useEditor((s) => Object.keys(s.doc.faces).length + Object.keys(s.doc.edges).length === 0);
  const newFile = useEditor((s) => s.newFile);
  const [exporting, setExporting] = useState(false);

  async function onExport() {
    setExporting(true);
    try {
      // three.js exporter code loads only when someone actually exports.
      const { downloadBlob, exportGlb } = await import("../io/exportGlb");
      const data = await exportGlb(useEditor.getState().doc);
      const now = new Date();
      const pad = (n: number) => String(n).padStart(2, "0");
      const stamp = `${now.getFullYear()}${pad(now.getMonth() + 1)}${pad(now.getDate())}-${pad(now.getHours())}${pad(now.getMinutes())}`;
      downloadBlob(data, `transitverse-${stamp}.glb`, "model/gltf-binary");
    } catch (error) {
      console.error("GLB export failed", error);
    } finally {
      setExporting(false);
    }
  }

  return (
    <>
      <span className={styles.saveState} data-state={saveState} aria-live="polite">
        <span className={styles.saveDot} aria-hidden />
        {saveText[saveState]}
      </span>
      <button
        type="button"
        className={styles.iconButton}
        onClick={onExport}
        disabled={empty || exporting}
        aria-label="匯出 GLB"
        data-tip={exporting ? "匯出中…" : "匯出 GLB"}
      >
        <DownloadIcon />
      </button>
      <button
        type="button"
        className={styles.iconButton}
        onClick={newFile}
        disabled={empty}
        aria-label="新檔案"
        data-tip="新檔案（可復原）"
      >
        <NewFileIcon />
      </button>
    </>
  );
}
