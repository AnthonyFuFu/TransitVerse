"use client";

import dynamic from "next/dynamic";
import { SceneLoading, Stage, ViewIntro } from "@/shared/ui/Stage";
import { GameSwitcher } from "./GameSwitcher";

const CollectGame = dynamic(() => import("./CollectGame"), {
  ssr: false,
  loading: () => <SceneLoading />,
});

export function GameView() {
  return (
    <>
      <Stage label="晶體收集小遊戲">
        <CollectGame />
      </Stage>
      <ViewIntro title="晶體收集" hint="WASD 或方向鍵移動" actions={<GameSwitcher />}>
        操作方塊在場地中移動，收集全部五個晶體。
      </ViewIntro>
    </>
  );
}
