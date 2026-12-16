"use client";

import { glassClass } from "@/shared/ui/Glass";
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
    </div>
  );
}
