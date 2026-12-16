"use client";

import dynamic from "next/dynamic";
import { SceneLoading } from "@/shared/ui/Stage";

/** three.js loads asynchronously, after the hero copy is already on screen. */
export const HomeScene = dynamic(() => import("./CityDiorama"), {
  ssr: false,
  loading: () => <SceneLoading text="" />,
});
