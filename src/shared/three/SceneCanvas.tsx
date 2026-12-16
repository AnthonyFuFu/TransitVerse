"use client";

import { Canvas, type CanvasProps } from "@react-three/fiber";
import { palette } from "./palette";

/**
 * Project-wide Canvas defaults: capped pixel ratio, dusk background,
 * soft shadows without the deprecated PCFSoft warning, and a readable fallback.
 */
export function SceneCanvas({
  children,
  background = palette.night,
  ...props
}: CanvasProps & { background?: string }) {
  return (
    <Canvas
      dpr={[1, 2]}
      shadows="percentage"
      fallback={<p style={{ padding: 24 }}>這個瀏覽器或裝置目前無法顯示 3D 場景。</p>}
      {...props}
    >
      <color attach="background" args={[background]} />
      {children}
    </Canvas>
  );
}
