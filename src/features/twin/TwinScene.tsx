"use client";

import type { RefObject } from "react";
import { Html, Line, OrbitControls } from "@react-three/drei";
import { SceneCanvas } from "@/shared/three/SceneCanvas";
import { palette } from "@/shared/three/palette";
import { buildings, stations } from "./data";
import styles from "./twin.module.css";

function CityBuildings() {
  return (
    <>
      {buildings.map((b, index) => (
        <mesh key={index} position={[b.x, b.height / 2, b.z]} castShadow receiveShadow>
          <boxGeometry args={[b.width, b.height, b.depth]} />
          <meshStandardMaterial
            color={index % 2 === 0 ? palette.fog : palette.fogDark}
            roughness={0.85}
          />
        </mesh>
      ))}
    </>
  );
}

function StationMarker({
  x,
  name,
  selected,
  onSelect,
  labels,
}: {
  x: number;
  name: string;
  selected: boolean;
  onSelect: () => void;
  labels: RefObject<HTMLDivElement | null>;
}) {
  return (
    <group>
      <mesh position={[x, 0.16, 0]} receiveShadow>
        <boxGeometry args={[0.9, 0.24, 1.8]} />
        <meshStandardMaterial color={selected ? "#3b5f86" : "#2c3858"} />
      </mesh>

      <mesh
        position={[x, 0.48, 0]}
        onClick={(event) => {
          event.stopPropagation();
          onSelect();
        }}
        onPointerOver={() => (document.body.style.cursor = "pointer")}
        onPointerOut={() => (document.body.style.cursor = "")}
      >
        <cylinderGeometry args={[0.25, 0.25, 0.28, 24]} />
        <meshStandardMaterial
          color={selected ? palette.wire : "#9aa8c8"}
          emissive={selected ? palette.wire : "#000000"}
          emissiveIntensity={selected ? 0.6 : 0}
        />
      </mesh>

      {/* Labels render into a DOM overlay (portal) — see threejs-react-three-fiber skill on Html */}
      <Html portal={labels as RefObject<HTMLElement>} position={[x, 1, 0]} center distanceFactor={10}>
        <div className={`${styles.label} ${selected ? styles.labelSelected : ""}`}>{name}</div>
      </Html>
    </group>
  );
}

function Train() {
  return (
    <group position={[0.65, 0.55, 0]}>
      {[0, 1].map((car) => (
        <group key={car} position={[car * 1.15, 0, 0]}>
          <mesh castShadow>
            <boxGeometry args={[1.1, 0.62, 0.72]} />
            <meshStandardMaterial color={palette.paper} metalness={0.35} roughness={0.35} />
          </mesh>
          <mesh position={[0, 0.06, 0.367]}>
            <boxGeometry args={[0.72, 0.24, 0.025]} />
            <meshStandardMaterial
              color={palette.wire}
              emissive={palette.wire}
              emissiveIntensity={0.5}
            />
          </mesh>
          <mesh position={[0.48, -0.14, 0.38]}>
            <boxGeometry args={[0.1, 0.08, 0.03]} />
            <meshStandardMaterial
              color={palette.signal}
              emissive={palette.signal}
              emissiveIntensity={2}
              toneMapped={false}
            />
          </mesh>
        </group>
      ))}
    </group>
  );
}

export default function TwinScene({
  selectedId,
  onSelect,
  labels,
}: {
  selectedId: string;
  onSelect: (id: string) => void;
  labels: RefObject<HTMLDivElement | null>;
}) {
  return (
    <SceneCanvas camera={{ position: [8, 8, 10], fov: 46 }}>
      <fog attach="fog" args={[palette.night, 16, 34]} />
      <hemisphereLight args={[palette.sky, palette.fogDark, 2.2]} />
      <ambientLight intensity={0.35} color={palette.sky} />
      <directionalLight
        position={[-6, 8, 5]}
        intensity={3}
        color="#ffd3a1"
        castShadow
        shadow-mapSize={[1024, 1024]}
        shadow-camera-left={-8}
        shadow-camera-right={8}
        shadow-camera-top={8}
        shadow-camera-bottom={-8}
      />

      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.02, 0]} receiveShadow>
        <planeGeometry args={[40, 40]} />
        <meshStandardMaterial color="#2b3560" />
      </mesh>
      <gridHelper args={[12, 12, "#3a4870", "#2a3456"]} position={[0, 0.01, 0]} />

      <CityBuildings />

      <Line points={[[-5, 0.1, 0], [5, 0.1, 0]]} color={palette.signal} lineWidth={3} />
      <Line points={[[-5, 0.08, -0.18], [5, 0.08, -0.18]]} color="#9aa8c8" lineWidth={1} />
      <Line points={[[-5, 0.08, 0.18], [5, 0.08, 0.18]]} color="#9aa8c8" lineWidth={1} />

      {stations.map((station) => (
        <StationMarker
          key={station.id}
          x={station.x}
          name={station.name}
          selected={selectedId === station.id}
          onSelect={() => onSelect(station.id)}
          labels={labels}
        />
      ))}

      <Train />

      <OrbitControls
        makeDefault
        target={[0, 0.5, 0]}
        minDistance={6}
        maxDistance={18}
        maxPolarAngle={Math.PI / 2.05}
      />
    </SceneCanvas>
  );
}
