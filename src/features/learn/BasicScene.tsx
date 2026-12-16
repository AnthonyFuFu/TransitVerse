"use client";

import { useRef, useState } from "react";
import { useFrame } from "@react-three/fiber";
import { ContactShadows, OrbitControls } from "@react-three/drei";
import type { Mesh } from "three";
import { SceneCanvas } from "@/shared/three/SceneCanvas";
import { palette } from "@/shared/three/palette";

function RotatingCube() {
  const meshRef = useRef<Mesh>(null);
  const [hovered, setHovered] = useState(false);
  const [active, setActive] = useState(false);

  useFrame((_, delta) => {
    if (!meshRef.current) return;
    meshRef.current.rotation.x += delta * 0.5;
    meshRef.current.rotation.y += delta * 0.8;
  });

  return (
    <mesh
      ref={meshRef}
      position={[0, 0.4, 0]}
      scale={active ? 1.4 : 1}
      onPointerOver={() => {
        setHovered(true);
        document.body.style.cursor = "pointer";
      }}
      onPointerOut={() => {
        setHovered(false);
        document.body.style.cursor = "";
      }}
      onClick={() => setActive((current) => !current)}
    >
      <boxGeometry args={[1.5, 1.5, 1.5]} />
      <meshStandardMaterial
        color={active ? palette.signal : hovered ? palette.wire : palette.fogLight}
        roughness={0.35}
        metalness={0.2}
      />
    </mesh>
  );
}

export default function BasicScene() {
  return (
    <SceneCanvas camera={{ position: [0, 1.2, 5.5], fov: 50 }}>
      <hemisphereLight args={[palette.sky, palette.fogDark, 2.2]} />
      <directionalLight position={[3, 4, 5]} intensity={3} color="#ffd3a1" />
      <RotatingCube />
      <ContactShadows position={[0, -1.2, 0]} opacity={0.5} scale={8} blur={2.4} far={3} />
      <OrbitControls makeDefault />
    </SceneCanvas>
  );
}
