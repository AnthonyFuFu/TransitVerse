import type { Tool, ToolId } from "./types";
import { lineTool } from "./lineTool";
import { pushPullTool } from "./pushPullTool";
import { rectTool } from "./rectTool";
import { selectTool } from "./selectTool";

const comingSoon = (id: ToolId, label: string, shortcut: string): Tool => ({
  id,
  label,
  shortcut,
  hint: { idle: "" },
  leftButtonOrbits: false,
  comingSoon: true,
});

/** Toolbar order. Move lands in a later step of TODO.md. */
export const tools: readonly Tool[] = [
  selectTool,
  lineTool,
  rectTool,
  pushPullTool,
  comingSoon("move", "移動", "M"),
];

export const toolById = Object.fromEntries(tools.map((t) => [t.id, t])) as Record<ToolId, Tool>;
