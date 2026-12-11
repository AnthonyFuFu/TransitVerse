"use client";

import { useRef, useState } from "react";
import { Canvas, useFrame } from "@react-three/fiber";
import { OrbitControls } from "@react-three/drei";
import type { Mesh } from "three";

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
      scale={active ? 1.4 : 1}
      onPointerOver={() => setHovered(true)}
      onPointerOut={() => setHovered(false)}
      onClick={() => setActive((current) => !current)}
    >
      <boxGeometry args={[1.5, 1.5, 1.5]} />

      <meshStandardMaterial
        color={active ? "#61e6c2" : hovered ? "#f5a742" : "#6688ff"}
        roughness={0.35}
        metalness={0.2}
      />
    </mesh>
  );
}

export default function BasicScene() {
  return (
    <div className="scene-canvas">
      <Canvas
        camera={{ position: [0, 0, 5], fov: 50 }}
        fallback={<p>你的瀏覽器或裝置目前無法顯示 3D 場景。</p>}
      >
        <color attach="background" args={["#0b1020"]} />

        <ambientLight intensity={1.2} />
        <directionalLight position={[3, 4, 5]} intensity={2} />

        <RotatingCube />

        <OrbitControls enableDamping />
      </Canvas>
    </div>
  );
}