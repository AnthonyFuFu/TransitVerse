"use client";

import dynamic from "next/dynamic";
import { SceneLoading, Stage, ViewIntro } from "@/shared/ui/Stage";

const BasicScene = dynamic(() => import("./BasicScene"), {
  ssr: false,
  loading: () => <SceneLoading />,
});

export function LearnView() {
  return (
    <>
      <Stage label="基礎 3D 場景">
        <BasicScene />
      </Stage>
      <ViewIntro title="3D 基礎" hint="拖曳旋轉視角，滾輪縮放">
        滑鼠移到方塊上它會變色，點一下切換大小。
      </ViewIntro>
    </>
  );
}
