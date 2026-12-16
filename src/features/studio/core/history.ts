import { applyCommand, revertCommand, type Command } from "./commands";
import type { ModelDoc } from "./types";

const LIMIT = 200;

export type History = {
  past: readonly Command[];
  future: readonly Command[];
};

export const emptyHistory: History = { past: [], future: [] };

export function execute(doc: ModelDoc, history: History, command: Command) {
  if (command.changes.length === 0) return { doc, history };
  return {
    doc: applyCommand(doc, command),
    history: { past: [...history.past, command].slice(-LIMIT), future: [] },
  };
}

export function undo(doc: ModelDoc, history: History) {
  const command = history.past.at(-1);
  if (!command) return { doc, history };
  return {
    doc: revertCommand(doc, command),
    history: { past: history.past.slice(0, -1), future: [command, ...history.future] },
  };
}

export function redo(doc: ModelDoc, history: History) {
  const command = history.future[0];
  if (!command) return { doc, history };
  return {
    doc: applyCommand(doc, command),
    history: { past: [...history.past, command], future: history.future.slice(1) },
  };
}
