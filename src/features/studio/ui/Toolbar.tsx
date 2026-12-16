"use client";

import { glassClass } from "@/shared/ui/Glass";
import { DEFAULT_FACE_COLOR, materials } from "../core/materials";
import { useEditor } from "../store/editorStore";
import { tools } from "../tools/registry";
import { toolIcons } from "./icons";
import styles from "./studio.module.css";

export function Toolbar() {
  const active = useEditor((s) => s.tool);
  const setTool = useEditor((s) => s.setTool);

  return (
    <div className={`${glassClass(2)} ${styles.toolbar}`} role="toolbar" aria-label="建模工具" aria-orientation="vertical">
      {tools.map((tool) => (
        <button
          key={tool.id}
          type="button"
          className={styles.tool}
          aria-pressed={active === tool.id}
          aria-label={`${tool.label}（${tool.shortcut}）`}
          disabled={tool.comingSoon}
          data-tip={tool.comingSoon ? `${tool.label}：下一步加入` : `${tool.label}  ${tool.shortcut}`}
          onClick={() => setTool(tool.id)}
        >
          {toolIcons[tool.id]}
        </button>
      ))}
      {active === "paint" && <Swatches />}
    </div>
  );
}

/** Paint colours, shown inside the toolbar while the paint bucket is active (no extra panel). */
function Swatches() {
  const current = useEditor((s) => s.paintColor);
  const setPaintColor = useEditor((s) => s.setPaintColor);
  return (
    <div className={styles.swatches} role="radiogroup" aria-label="顏色">
      {materials.map((m) => (
        <button
          key={m.name}
          type="button"
          role="radio"
          aria-checked={current === m.color}
          aria-label={m.name}
          title={m.name}
          className={styles.swatch}
          data-default={m.color === null || undefined}
          style={{ background: m.color ?? DEFAULT_FACE_COLOR }}
          onClick={() => setPaintColor(m.color)}
        />
      ))}
    </div>
  );
}
