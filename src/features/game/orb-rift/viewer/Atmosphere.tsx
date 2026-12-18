"use client";

import { useFrame } from "@react-three/fiber";
import { useRef } from "react";
import { SRGBColorSpace, type Color, type FogExp2 } from "three";
import { useOrbRift } from "../store/orbRiftStore";
import { useRift } from "./RiftContext";

const FOG_DENSITY = 0.016;

/** Background and exponential-squared fog in the world's colour, lit up by lightning. */
export function Atmosphere() {
  const { frame } = useRift();
  const fogOn = useOrbRift((s) => s.settings.fog);
  const background = useRef<Color>(null);
  const fog = useRef<FogExp2>(null);

  useFrame(() => {
    if (!background.current || !fog.current) return;
    background.current.setRGB(...frame.fog, SRGBColorSpace);
    fog.current.color.copy(background.current);
  });

  return (
    <>
      <color ref={background} attach="background" args={["#000"]} />
      <fogExp2 ref={fog} attach="fog" args={["#000", fogOn ? FOG_DENSITY : 0]} density={fogOn ? FOG_DENSITY : 0} />
    </>
  );
}
