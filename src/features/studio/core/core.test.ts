import { describe, expect, it } from "vitest";
import { applyCommand, revertCommand } from "./commands";
import { explodeGroupsCommand, makeGroupCommand } from "./groups";
import { emptyHistory, execute, redo, undo } from "./history";
import { addBoxCommand, clearCommand, eraseCommand } from "./operations";
import { emptyDoc, type ModelDoc } from "./types";

const count = (doc: ModelDoc) => ({
  vertices: Object.keys(doc.vertices).length,
  edges: Object.keys(doc.edges).length,
  faces: Object.keys(doc.faces).length,
  groups: Object.keys(doc.groups).length,
});

const box = (x = 0) => applyCommand(emptyDoc, addBoxCommand([x, 0, 0], [1, 1, 1]));
/** Two separate boxes, each made into its own group. */
function twoGroups() {
  let doc = applyCommand(box(0), addBoxCommand([5, 0, 0], [1, 1, 1]));
  const faces = Object.values(doc.faces);
  const left = faces.filter((f) => doc.vertices[f.loop[0]].p[0] < 3).map((f) => f.id);
  const right = faces.filter((f) => doc.vertices[f.loop[0]].p[0] >= 3).map((f) => f.id);
  const a = makeGroupCommand(doc, left, null)!;
  doc = applyCommand(doc, a.command);
  const b = makeGroupCommand(doc, right, null)!;
  doc = applyCommand(doc, b.command);
  return { doc, ids: [a.groupId, b.groupId] };
}

describe("commands", () => {
  it("a box is a closed solid: 8 vertices, 12 edges, 6 faces", () => {
    expect(count(box())).toEqual({ vertices: 8, edges: 12, faces: 6, groups: 0 });
  });

  it("revert undoes apply exactly", () => {
    const command = addBoxCommand([0, 0, 0], [2, 2, 2]);
    expect(revertCommand(applyCommand(emptyDoc, command), command)).toEqual(emptyDoc);
  });
});

describe("history", () => {
  it("undo → redo round-trips to the same document", () => {
    const start = execute(emptyDoc, emptyHistory, addBoxCommand([0, 0, 0], [1, 1, 1]));
    const erased = execute(start.doc, start.history, eraseCommand(start.doc, Object.keys(start.doc.faces).slice(0, 1)));
    const undone = undo(erased.doc, erased.history);
    expect(undone.doc).toEqual(start.doc);
    expect(redo(undone.doc, undone.history).doc).toEqual(erased.doc);
  });

  it("an empty command does not create an undo step", () => {
    const r = execute(emptyDoc, emptyHistory, { label: "noop", changes: [] });
    expect(r.history.past).toHaveLength(0);
  });
});

describe("erase", () => {
  it("erasing an edge removes the two faces it bounds, keeps the rest", () => {
    const doc = box();
    const after = applyCommand(doc, eraseCommand(doc, [Object.keys(doc.edges)[0]]));
    expect(count(after)).toMatchObject({ edges: 11, faces: 4 });
  });
});

describe("groups", () => {
  it("explodes several groups in one undoable command", () => {
    const { doc, ids } = twoGroups();
    expect(count(doc).groups).toBe(2);
    const command = explodeGroupsCommand(doc, ids)!;
    const exploded = applyCommand(doc, command);
    expect(count(exploded).groups).toBe(0);
    const all = [...Object.values(exploded.vertices), ...Object.values(exploded.edges), ...Object.values(exploded.faces)];
    expect(all.every((e) => !("group" in e))).toBe(true);
    expect(revertCommand(exploded, command)).toEqual(doc);
  });

  it("ignores ids that are not groups", () => {
    const { doc, ids } = twoGroups();
    const face = Object.keys(doc.faces)[0];
    expect(explodeGroupsCommand(doc, [face])).toBeNull();
    expect(count(applyCommand(doc, explodeGroupsCommand(doc, [face, ids[0]])!)).groups).toBe(1);
  });
});

describe("new file", () => {
  it("clears everything and is undoable", () => {
    const { doc } = twoGroups();
    const command = clearCommand(doc);
    expect(applyCommand(doc, command)).toEqual(emptyDoc);
    expect(revertCommand(emptyDoc, command)).toEqual(doc);
  });
});
