import { loopsOf, type ModelDoc } from "../core/types";

/** On-disk shape of a saved model. Bump `version` when the format changes. */
export type ModelFile = {
  format: "transitverse-model";
  version: 1;
  savedAt: string;
  doc: ModelDoc;
};

export function toModelFile(doc: ModelDoc): ModelFile {
  return { format: "transitverse-model", version: 1, savedAt: new Date().toISOString(), doc };
}

const isObject = (x: unknown): x is Record<string, unknown> => typeof x === "object" && x !== null;
const isVec3 = (x: unknown) => Array.isArray(x) && x.length === 3 && x.every(Number.isFinite);
const isHexColor = (x: unknown) => typeof x === "string" && /^#[0-9a-f]{6}$/i.test(x);
const isIdList = (x: unknown): x is string[] => Array.isArray(x) && x.every((v) => typeof v === "string");

/**
 * Accept a saved model only if it is well-formed and internally consistent
 * (every edge and face refers to vertices that exist). Anything else is
 * rejected rather than half-loaded, so a bad save can't break the editor.
 */
export function parseModelFile(input: unknown): ModelDoc | null {
  if (!isObject(input) || input.format !== "transitverse-model" || input.version !== 1) return null;
  const doc = input.doc;
  if (!isObject(doc) || !isObject(doc.vertices) || !isObject(doc.edges) || !isObject(doc.faces)) return null;
  // Groups arrived after the first saves: a file without them simply has none.
  const groups = doc.groups ?? {};
  if (!isObject(groups)) return null;
  for (const [id, g] of Object.entries(groups)) {
    if (!isObject(g) || g.id !== id || typeof g.name !== "string") return null;
  }
  const groupOk = (x: Record<string, unknown>) => x.group === undefined || (typeof x.group === "string" && x.group in groups);

  for (const [id, v] of Object.entries(doc.vertices)) {
    if (!isObject(v) || v.id !== id || !isVec3(v.p) || !groupOk(v)) return null;
  }
  const has = (vid: string) => vid in (doc.vertices as object);
  for (const [id, e] of Object.entries(doc.edges)) {
    if (!isObject(e) || e.id !== id || typeof e.a !== "string" || typeof e.b !== "string") return null;
    if (!has(e.a) || !has(e.b) || !groupOk(e)) return null;
  }
  for (const [id, f] of Object.entries(doc.faces)) {
    if (!isObject(f) || f.id !== id || !isIdList(f.loop) || f.loop.length < 3) return null;
    if (f.holes !== undefined && !(Array.isArray(f.holes) && f.holes.every(isIdList))) return null;
    if (f.color !== undefined && !isHexColor(f.color)) return null;
    if (!groupOk(f)) return null;
    const face = f as unknown as ModelDoc["faces"][string];
    if (!loopsOf(face).every((loop) => loop.length >= 3 && loop.every(has))) return null;
  }
  return { ...doc, groups } as unknown as ModelDoc;
}
