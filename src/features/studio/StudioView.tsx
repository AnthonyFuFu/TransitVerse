"use client";

import dynamic from "next/dynamic";
import { SceneLoading, Stage } from "@/shared/ui/Stage";
import { useEditor } from "./store/editorStore";
import { SelectionBar } from "./ui/SelectionBar";
import { SnapLabel } from "./ui/SnapLabel";
import { StatusBar } from "./ui/StatusBar";
import { Toolbar } from "./ui/Toolbar";
import { usePersistence } from "./ui/usePersistence";
import { useShortcuts } from "./ui/useShortcuts";
import { ViewBar } from "./ui/ViewBar";
import styles from "./ui/studio.module.css";

// The editor chrome renders right away; the three.js viewer streams in after.
const StudioCanvas = dynamic(() => import("./viewer/StudioCanvas"), {
  ssr: false,
  loading: () => <SceneLoading text="正在準備建模工作區" />,
});

export function StudioView() {
  useShortcuts();
  usePersistence();
  const drawing = useEditor((s) => s.tool !== "select");

  return (
    <>
      <div className={drawing ? styles.drawing : undefined}>
        <Stage label="建模工作區">
          <StudioCanvas />
          <SnapLabel />
        </Stage>
      </div>
      <Toolbar />
      <ViewBar />
      <SelectionBar />
      <StatusBar />
    </>
  );
}
