"use client";

import dynamic from "next/dynamic";
import { SceneLoading, Stage, ViewIntro } from "@/shared/ui/Stage";

const StudioScene = dynamic(() => import("./StudioScene"), {
  ssr: false,
  loading: () => <SceneLoading text="正在準備建模工作區" />,
});

export function StudioView() {
  return (
    <>
      <Stage label="建模工作區">
        <StudioScene />
      </Stage>
      <ViewIntro title="建模工作區" hint="拖曳旋轉視角，滾輪縮放">
        畫線、矩形與推拉工具正在開發中，完成後就能在這片網格上蓋出自己的建築。
      </ViewIntro>
    </>
  );
}
