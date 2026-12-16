"use client";

import { useEffect } from "react";
import { loadModel, saveModel } from "../io/storage";
import { useEditor } from "../store/editorStore";

const SAVE_DELAY_MS = 500;

/**
 * Autosave: read the saved model once per session, then write the document to
 * IndexedDB shortly after each change. Runs asynchronously so the editor is
 * usable while storage catches up.
 */
export function usePersistence() {
  useEffect(() => {
    let cancelled = false;
    let timer: ReturnType<typeof setTimeout> | null = null;
    let pending = false;

    const flush = async () => {
      if (timer) clearTimeout(timer);
      timer = null;
      if (!pending) return;
      pending = false;
      const { doc, setSaveState } = useEditor.getState();
      try {
        await saveModel(doc);
        // A newer edit may have arrived while writing.
        if (!pending) setSaveState("saved");
      } catch (error) {
        console.error("Autosave failed", error);
        setSaveState("error");
      }
    };

    // The store survives client-side navigation, so only the first visit loads.
    if (!useEditor.getState().hydrated) {
      loadModel()
        .then((result) => {
          if (cancelled) return;
          if (result.status === "corrupt") console.warn("Ignored an unreadable saved model.");
          useEditor.getState().hydrate(result.status === "loaded" ? result.doc : null);
        })
        .catch((error) => {
          console.error("Could not read the saved model", error);
          if (!cancelled) useEditor.getState().hydrate(null);
          useEditor.getState().setSaveState("error");
        });
    }

    const unsubscribe = useEditor.subscribe((state, prev) => {
      if (!state.hydrated || state.doc === prev.doc || !prev.hydrated) return;
      pending = true;
      if (state.saveState !== "saving") state.setSaveState("saving");
      if (timer) clearTimeout(timer);
      timer = setTimeout(flush, SAVE_DELAY_MS);
    });

    // Don't lose the last edit when the tab is hidden or closed.
    const onHide = () => {
      if (document.visibilityState === "hidden") void flush();
    };
    document.addEventListener("visibilitychange", onHide);
    window.addEventListener("pagehide", flush);

    return () => {
      cancelled = true;
      unsubscribe();
      document.removeEventListener("visibilitychange", onHide);
      window.removeEventListener("pagehide", flush);
      void flush(); // leaving the studio (SPA navigation): write what's pending
    };
  }, []);
}
