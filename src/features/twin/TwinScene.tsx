"use client";

import { useEffect, useMemo, useRef, type RefObject } from "react";
import { useFrame } from "@react-three/fiber";
import { Html, Line, OrbitControls } from "@react-three/drei";
import { Color, DoubleSide, Object3D, type InstancedMesh, type Mesh } from "three";
import { SceneCanvas } from "@/shared/three/SceneCanvas";
import { palette } from "@/shared/three/palette";
import { buildingsGeometry } from "./city/buildingsGeometry";
import type { CityData } from "./city/types";
import type { Line as TransitLine } from "./transit/lines";
import type { TrainState } from "./transit/types";
import styles from "./twin.module.css";

export type Selection = { kind: "train"; id: string } | { kind: "station"; name: string } | null;

const MAX_TRAINS = 256;
const RAIL_Y = 1.5;
const TRAIN_Y = 7;

function Ground({ city }: { city: CityData }) {
  return (
    <group rotation-x={-Math.PI / 2}>
      {/* The modelled district, and a fainter disc out to where the lines fade. */}
      <mesh position-z={-0.4}>
        <circleGeometry args={[city.railRadius, 96]} />
        <meshBasicMaterial color="#1f2848" />
      </mesh>
      <mesh position-z={-0.2}>
        <circleGeometry args={[city.buildingRadius + 40, 96]} />
        <meshStandardMaterial color="#27315a" roughness={1} />
      </mesh>
    </group>
  );
}

function Buildings({ city }: { city: CityData }) {
  const geometry = useMemo(() => buildingsGeometry(city.buildings), [city]);
  useEffect(() => () => geometry.dispose(), [geometry]);
  return (
    <mesh geometry={geometry}>
      <meshStandardMaterial vertexColors roughness={0.85} metalness={0.05} />
    </mesh>
  );
}

function Rails({ lines, hidden }: { lines: readonly TransitLine[]; hidden: ReadonlySet<string> }) {
  return (
    <>
      {lines.map((line) => {
        if (hidden.has(line.id)) return null;
        const points: [number, number, number][] = [];
        for (let i = 0; i < line.pts.length; i += 2) points.push([line.pts[i], RAIL_Y, line.pts[i + 1]]);
        const width = line.kind === "metro" ? 3.5 : 3;
        return (
          <group key={line.id}>
            <Line points={points} color={line.color} lineWidth={width} transparent opacity={0.95} />
            {/* Ghost pass: the route stays faintly visible where buildings hide it. */}
            <Line points={points} color={line.color} lineWidth={width} transparent opacity={0.3} depthTest={false} depthWrite={false} renderOrder={10} />
          </group>
        );
      })}
    </>
  );
}

function Stations({
  city,
  selected,
  onSelect,
  labels,
}: {
  city: CityData;
  selected: Selection;
  onSelect: (s: Selection) => void;
  labels: RefObject<HTMLDivElement | null>;
}) {
  return (
    <>
      {city.stations.map((st) => {
        const active = selected?.kind === "station" && selected.name === st.name;
        const major = st.kinds.length > 1;
        return (
          <group key={st.name} position={[st.x, 0, st.z]}>
            <mesh
              position-y={6}
              onClick={(e) => {
                e.stopPropagation();
                onSelect({ kind: "station", name: st.name });
              }}
              onPointerOver={() => (document.body.style.cursor = "pointer")}
              onPointerOut={() => (document.body.style.cursor = "")}
            >
              <cylinderGeometry args={[major ? 26 : 16, major ? 26 : 16, 12, 24]} />
              <meshStandardMaterial
                color={active ? palette.wire : palette.paper}
                emissive={active ? palette.wire : "#000000"}
                emissiveIntensity={active ? 0.6 : 0}
                transparent
                opacity={0.9}
              />
            </mesh>
            <Html portal={labels as RefObject<HTMLElement>} position={[0, 30, 0]} center zIndexRange={[5, 0]}>
              <button
                type="button"
                className={`${styles.label} ${major ? styles.labelMajor : ""} ${active ? styles.labelSelected : ""}`}
                onClick={() => onSelect({ kind: "station", name: st.name })}
              >
                {st.name}
              </button>
            </Html>
          </group>
        );
      })}
    </>
  );
}

const dummy = new Object3D();
const tint = new Color();

/** All trains as one instanced mesh, repositioned every frame from the transit model. */
function Trains({
  lines,
  hidden,
  trainsAt,
  selected,
  onSelect,
}: {
  lines: readonly TransitLine[];
  hidden: ReadonlySet<string>;
  trainsAt: (now: number) => TrainState[];
  selected: Selection;
  onSelect: (s: Selection) => void;
}) {
  const mesh = useRef<InstancedMesh>(null);
  const ghost = useRef<InstancedMesh>(null);
  const marker = useRef<Mesh>(null);
  const shown = useRef<TrainState[]>([]);
  const byId = useMemo(() => new Map(lines.map((l) => [l.id, l])), [lines]);

  useFrame(({ clock }) => {
    const m = mesh.current;
    if (!m) return;
    const trains = trainsAt(Date.now() / 1000).filter((t) => !hidden.has(t.lineId)).slice(0, MAX_TRAINS);
    shown.current = trains;
    let selectedAt: { x: number; z: number } | null = null;
    trains.forEach((t, i) => {
      const line = byId.get(t.lineId)!;
      const p = line.path.pointAt(t.s);
      dummy.position.set(p.x, TRAIN_Y, p.z);
      dummy.rotation.set(0, p.heading, 0);
      // Slightly oversized across so trains stay visible from far away (schematic).
      dummy.scale.set(line.config.trainLength, 10, 14);
      dummy.updateMatrix();
      m.setMatrixAt(i, dummy.matrix);
      const isSelected = selected?.kind === "train" && selected.id === t.id;
      m.setColorAt(i, isSelected ? tint.set(palette.paper) : tint.set(line.color));
      if (isSelected) selectedAt = p;
    });
    m.count = trains.length;
    m.instanceMatrix.needsUpdate = true;
    if (m.instanceColor) m.instanceColor.needsUpdate = true;
    // The ghost copy shares the same instance buffers.
    const g = ghost.current;
    if (g) {
      g.instanceMatrix = m.instanceMatrix;
      g.instanceColor = m.instanceColor;
      g.count = m.count;
    }

    const ring = marker.current;
    if (ring) {
      ring.visible = !!selectedAt;
      if (selectedAt) {
        const { x, z } = selectedAt as { x: number; z: number };
        ring.position.set(x, TRAIN_Y + 14 + Math.sin(clock.elapsedTime * 3) * 3, z);
      }
    }
  });

  return (
    <>
      <instancedMesh
        ref={mesh}
        args={[undefined, undefined, MAX_TRAINS]}
        frustumCulled={false}
        onClick={(e) => {
          e.stopPropagation();
          const t = e.instanceId !== undefined ? shown.current[e.instanceId] : undefined;
          if (t) onSelect({ kind: "train", id: t.id });
        }}
        onPointerOver={() => (document.body.style.cursor = "pointer")}
        onPointerOut={() => (document.body.style.cursor = "")}
      >
        <boxGeometry args={[1, 1, 1]} />
        <meshStandardMaterial roughness={0.4} metalness={0.2} emissive="#ffffff" emissiveIntensity={0.08} />
      </instancedMesh>
      {/* Ghost pass: trains behind buildings show through faintly (not clickable). */}
      <instancedMesh ref={ghost} args={[undefined, undefined, MAX_TRAINS]} frustumCulled={false} renderOrder={11} raycast={() => null}>
        <boxGeometry args={[1, 1, 1]} />
        <meshBasicMaterial transparent opacity={0.45} depthTest={false} depthWrite={false} />
      </instancedMesh>
      {/* Marker bobbing above the selected train. */}
      <mesh ref={marker} rotation-x={Math.PI} visible={false} renderOrder={12}>
        <coneGeometry args={[9, 18, 4]} />
        <meshBasicMaterial color={palette.wire} side={DoubleSide} depthTest={false} />
      </mesh>
    </>
  );
}

export default function TwinScene({
  city,
  lines,
  hidden,
  trainsAt,
  selected,
  onSelect,
  labels,
}: {
  city: CityData;
  lines: readonly TransitLine[];
  hidden: ReadonlySet<string>;
  trainsAt: (now: number) => TrainState[];
  selected: Selection;
  onSelect: (s: Selection) => void;
  labels: RefObject<HTMLDivElement | null>;
}) {
  return (
    <SceneCanvas
      camera={{ position: [-420, 1450, 1150], fov: 40, near: 5, far: 12000 }}
      shadows={false}
      onPointerMissed={() => onSelect(null)}
    >
      <fog attach="fog" args={[palette.night, 2600, 5600]} />
      <hemisphereLight args={[palette.sky, palette.fogDark, 1.7]} />
      <directionalLight position={[-600, 900, 400]} intensity={2.2} color="#ffd9b0" />
      <directionalLight position={[500, 300, -700]} intensity={0.6} color={palette.sky} />

      <Ground city={city} />
      <Buildings city={city} />
      <Rails lines={lines} hidden={hidden} />
      <Stations city={city} selected={selected} onSelect={onSelect} labels={labels} />
      <Trains lines={lines} hidden={hidden} trainsAt={trainsAt} selected={selected} onSelect={onSelect} />

      <OrbitControls
        makeDefault
        enableDamping
        target={[0, 0, 0]}
        minDistance={120}
        maxDistance={3600}
        maxPolarAngle={Math.PI / 2 - 0.08}
      />
    </SceneCanvas>
  );
}
