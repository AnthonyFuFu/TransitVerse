/// <reference lib="webworker" />
import { tileArrays } from "./tileGeometry";

/**
 * Fetches and triangulates building tiles off the main thread, so streaming
 * never stalls the frame. Messages: {id, url} to load, {cancel: id} to drop.
 * Replies {id, arrays} (buffers transferred, not copied) or {id, error}.
 */
const pending = new Map<number, AbortController>();

self.onmessage = async (e: MessageEvent<{ id: number; url: string } | { cancel: number }>) => {
  const msg = e.data;
  if ("cancel" in msg) {
    pending.get(msg.cancel)?.abort();
    pending.delete(msg.cancel);
    return;
  }
  const controller = new AbortController();
  pending.set(msg.id, controller);
  try {
    const res = await fetch(msg.url, { signal: controller.signal });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const arrays = tileArrays(await res.arrayBuffer());
    if (controller.signal.aborted) return;
    const transfer = [arrays.position.buffer, arrays.normal.buffer, arrays.color.buffer, arrays.index.buffer] as ArrayBuffer[];
    (self as unknown as Worker).postMessage({ id: msg.id, arrays }, transfer);
  } catch (error) {
    if (!controller.signal.aborted) (self as unknown as Worker).postMessage({ id: msg.id, error: String(error) });
  } finally {
    pending.delete(msg.id);
  }
};
