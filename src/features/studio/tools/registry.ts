import type { Tool, ToolId } from "./types";
import { lineTool } from "./lineTool";
import { moveTool } from "./moveTool";
import { paintTool } from "./paintTool";
import { pushPullTool } from "./pushPullTool";
import { rectTool } from "./rectTool";
import { selectTool } from "./selectTool";
import { tapeTool } from "./tapeTool";

/** Toolbar order. */
export const tools: readonly Tool[] = [
  selectTool,
  lineTool,
  rectTool,
  pushPullTool,
  paintTool,
  tapeTool,
  moveTool,
];

export const toolById = Object.fromEntries(tools.map((t) => [t.id, t])) as Record<ToolId, Tool>;
