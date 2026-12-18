import type { Metadata } from "next";
import { OrbRiftView } from "@/features/game/orb-rift/OrbRiftView";

export const metadata: Metadata = {
  title: "法球裂境 · TransitVerse",
  description: "傾斜平台，把發光法球滾進出口法陣；迷宮依指定的拓撲性質即時生成。",
};

export default function OrbRiftPage() {
  return <OrbRiftView />;
}
