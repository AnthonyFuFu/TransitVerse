"use client";

import { useEffect, useMemo, useRef, useState, type RefObject } from "react";
import { useFrame } from "@react-three/fiber";
import { Html, Line, OrbitControls } from "@react-three/drei";
import {
  Color,
  DoubleSide,
  Fog,
  Group,
  MOUSE,
  MeshStandardMaterial,
  Object3D,
  Shape,
  ShapeGeometry,
  Vector2,
  type InstancedMesh,
  type Mesh,
  type PerspectiveCamera,
  type Vector3,
} from "three";
import { SceneCanvas } from "@/shared/three/SceneCanvas";
import { palette } from "@/shared/three/palette";
import { TileStreamer, type StreamStats } from "./city/tileStreamer";
import type { CityDistrict, CityIndex } from "./city/types";
import type { Line as TransitLine } from "./transit/lines";
import type { TrainState } from "./transit/types";
import styles from "./twin.module.css";

export type Selection =
  | { kind: "train"; id: string }
  | { kind: "station"; name: string }
  | { kind: "district"; name: string }
  | null;

/** Where the camera looks (ground point) and from how far; drives level of detail. */
type View = { x: number; z: number; d: number };
type Controls = { target: Vector3; object: PerspectiveCamera };

const MAX_TRAINS = 512;
const RAIL_Y = 1.5;
const TRAIN_Y = 7;
const START: View = { x: 0, z: 0, d: 3300 };
/** How far beyond the city edge the camera target may wander (m). */
const PAN_MARGIN = 3000;

/* ----------------------------------------------------------------- view */

/**
 * Reads the camera every frame: keeps fog and clipping planes in step with
 * the zoom (the city spans 30 km, a station 100 m), keeps the target near
 * the city, and publishes a coarse view for label culling.
 */
function ViewTracker({ index, viewRef, onView }: { index: CityIndex; viewRef: RefObject<View>; onView: (v: View) => void }) {
  const published = useRef<View>(START);
  const last = useRef(0);

  useFrame((state) => {
    const { clock } = state;
    const controls = state.controls as Controls | null;
    const fog = state.scene.fog as Fog | null;
    if (!controls) return;
    const { target, object: camera } = controls;
    const { minX, maxX, minZ, maxZ } = index.bounds;
    const cx = Math.min(maxX + PAN_MARGIN, Math.max(minX - PAN_MARGIN, target.x));
    const cz = Math.min(maxZ + PAN_MARGIN, Math.max(minZ - PAN_MARGIN, target.z));
    if (cx !== target.x || cz !== target.z || target.y !== 0) {
      camera.position.x += cx - target.x;
      camera.position.z += cz - target.z;
      camera.position.y -= target.y;
      target.set(cx, 0, cz);
    }
    const d = camera.position.distanceTo(target);
    viewRef.current = { x: target.x, z: target.z, d };

    const near = Math.min(50, Math.max(1, d / 300));
    const far = d * 6 + 8000;
    if (Math.abs(camera.near - near) / near > 0.2 || Math.abs(camera.far - far) / far > 0.2) {
      camera.near = near;
      camera.far = far;
      camera.updateProjectionMatrix();
    }
    if (fog) {
      fog.near = d * 1.4;
      fog.far = d * 4 + 2500;
    }

    if (clock.elapsedTime - last.current < 0.25) return;
    last.current = clock.elapsedTime;
    const p = published.current;
    if (Math.hypot(p.x - target.x, p.z - target.z) > p.d * 0.08 || Math.abs(Math.log(d / p.d)) > 0.12) {
      published.current = { x: target.x, z: target.z, d };
      onView(published.current);
    }
  });
  return null;
}

/* ------------------------------------------------------------ districts */

const DISTRICT_TINTS = ["#212b51", "#1d2649", "#252f58"];

function districtGeometry(d: CityDistrict) {
  // Shape in (x, −z): rotated −90° about x it lies on the ground at (x, 0, z).
  const shapes = d.rings.map((r) => {
    const pts: Vector2[] = [];
    for (let i = 0; i < r.length; i += 2) pts.push(new Vector2(r[i], -r[i + 1]));
    return new Shape(pts);
  });
  return new ShapeGeometry(shapes);
}

function Districts({
  index,
  selected,
  onSelect,
  labels,
  showLabels,
}: {
  index: CityIndex;
  selected: Selection;
  onSelect: (s: Selection) => void;
  labels: RefObject<HTMLDivElement | null>;
  showLabels: boolean;
}) {
  const geometries = useMemo(() => index.districts.map(districtGeometry), [index]);
  useEffect(() => () => geometries.forEach((g) => g.dispose()), [geometries]);
  const borders = useMemo(
    () =>
      index.districts.map((d) =>
        d.rings.map((r) => {
          const pts: [number, number, number][] = [];
          for (let i = 0; i < r.length; i += 2) pts.push([r[i], 0.8, r[i + 1]]);
          pts.push(pts[0]);
          return pts;
        }),
      ),
    [index],
  );

  return (
    <>
      {/* Beyond the city. */}
      <mesh rotation-x={-Math.PI / 2} position-y={-1}>
        <planeGeometry args={[90000, 90000]} />
        <meshBasicMaterial color="#161d38" />
      </mesh>
      {index.districts.map((d, i) => {
        const active = selected?.kind === "district" && selected.name === d.name;
        return (
          <group key={d.name}>
            <mesh
              geometry={geometries[i]}
              rotation-x={-Math.PI / 2}
              onClick={(e) => {
                e.stopPropagation();
                if (e.delta > 4) return;
                onSelect({ kind: "district", name: d.name });
              }}
            >
              <meshStandardMaterial color={active ? "#34437a" : DISTRICT_TINTS[i % DISTRICT_TINTS.length]} roughness={1} side={DoubleSide} />
            </mesh>
            {borders[i].map((pts, k) => (
              <Line
                key={k}
                points={pts}
                color={active ? palette.wire : "#8b97c9"}
                lineWidth={active ? 2.5 : 1.2}
                transparent
                opacity={active ? 0.95 : 0.45}
              />
            ))}
            {showLabels && (
              <Html portal={labels as RefObject<HTMLElement>} position={[d.label[0], 40, d.label[1]]} center zIndexRange={[4, 0]}>
                <button
                  type="button"
                  className={`${styles.district} ${active ? styles.districtSelected : ""}`}
                  onClick={() => onSelect({ kind: "district", name: d.name })}
                >
                  {d.name}
                  <small>{d.en}</small>
                </button>
              </Html>
            )}
          </group>
        );
      })}
    </>
  );
}

/* ------------------------------------------------------------ buildings */

/** Building tiles stream in around the camera target and are freed when left behind. */
function CityTiles({ index, viewRef, onStats }: { index: CityIndex; viewRef: RefObject<View>; onStats: (s: StreamStats) => void }) {
  const group = useMemo(() => new Group(), []);
  const streamer = useRef<TileStreamer | null>(null);
  const last = useRef(-1);
  const stats = useRef(onStats);
  useEffect(() => {
    stats.current = onStats;
  }, [onStats]);

  useEffect(() => {
    const material = new MeshStandardMaterial({ vertexColors: true, roughness: 0.85, metalness: 0.05 });
    const s = new TileStreamer(
      index,
      group,
      material,
      (st) => stats.current(st),
      () => new Worker(new URL("./city/tileWorker.ts", import.meta.url), { type: "module" }),
    );
    streamer.current = s;
    return () => {
      s.dispose();
      material.dispose();
      streamer.current = null;
    };
  }, [index, group]);

  useFrame(({ clock }) => {
    const s = streamer.current;
    if (!s) return;
    if (clock.elapsedTime - last.current > 0.25) {
      last.current = clock.elapsedTime;
      const v = viewRef.current;
      s.update(v.x, v.z, v.d);
    }
    s.animate(performance.now());
  });

  return <primitive object={group} />;
}

/* ---------------------------------------------------------------- rails */

function Rails({ lines, hidden }: { lines: readonly TransitLine[]; hidden: ReadonlySet<string> }) {
  const points = useMemo(
    () =>
      lines.map((line) => {
        const pts: [number, number, number][] = [];
        for (let i = 0; i < line.pts.length; i += 2) pts.push([line.pts[i], RAIL_Y, line.pts[i + 1]]);
        return pts;
      }),
    [lines],
  );
  return (
    <>
      {lines.map((line, i) => {
        if (hidden.has(line.group)) return null;
        const width = line.kind === "metro" ? 3.5 : 3;
        return (
          <group key={line.id}>
            <Line points={points[i]} color={line.color} lineWidth={width} transparent opacity={0.95} />
            {/* Ghost pass: the route stays faintly visible where buildings hide it. */}
            <Line points={points[i]} color={line.color} lineWidth={width} transparent opacity={0.3} depthTest={false} depthWrite={false} renderOrder={10} />
          </group>
        );
      })}
    </>
  );
}

/* ------------------------------------------------------------- stations */

const dummy = new Object3D();
const tint = new Color();

function Stations({
  index,
  selected,
  onSelect,
  labels,
  view,
}: {
  index: CityIndex;
  selected: Selection;
  onSelect: (s: Selection) => void;
  labels: RefObject<HTMLDivElement | null>;
  view: View;
}) {
  const mesh = useRef<InstancedMesh>(null);
  const count = index.stations.length;

  useEffect(() => {
    const m = mesh.current;
    if (!m) return;
    index.stations.forEach((st, i) => {
      const r = st.kinds.length > 1 ? 30 : 18;
      dummy.position.set(st.x, 6, st.z);
      dummy.rotation.set(0, 0, 0);
      dummy.scale.set(r, 12, r);
      dummy.updateMatrix();
      m.setMatrixAt(i, dummy.matrix);
      const active = selected?.kind === "station" && selected.name === st.name;
      m.setColorAt(i, tint.set(active ? palette.wire : palette.paper));
    });
    m.instanceMatrix.needsUpdate = true;
    if (m.instanceColor) m.instanceColor.needsUpdate = true;
    m.computeBoundingSphere();
  }, [index, selected]);

  // Labels only near the view centre: a hundred-odd DOM labels would swamp the map.
  const shown = useMemo(() => {
    if (view.d > 7000) return [];
    const r = Math.min(4000, Math.max(700, view.d * 0.9));
    return index.stations.filter((st) => Math.hypot(st.x - view.x, st.z - view.z) < (st.kinds.length > 1 ? r * 1.6 : r));
  }, [index, view]);

  return (
    <>
      <instancedMesh
        ref={mesh}
        args={[undefined, undefined, count]}
        onClick={(e) => {
          e.stopPropagation();
          const st = e.instanceId !== undefined ? index.stations[e.instanceId] : undefined;
          if (st) onSelect({ kind: "station", name: st.name });
        }}
        onPointerOver={() => (document.body.style.cursor = "pointer")}
        onPointerOut={() => (document.body.style.cursor = "")}
      >
        <cylinderGeometry args={[1, 1, 1, 20]} />
        <meshStandardMaterial transparent opacity={0.9} />
      </instancedMesh>
      {shown.map((st) => {
        const active = selected?.kind === "station" && selected.name === st.name;
        return (
          <Html key={st.name} portal={labels as RefObject<HTMLElement>} position={[st.x, 30, st.z]} center zIndexRange={[5, 0]}>
            <button
              type="button"
              className={`${styles.label} ${st.kinds.length > 1 ? styles.labelMajor : ""} ${active ? styles.labelSelected : ""}`}
              onClick={() => onSelect({ kind: "station", name: st.name })}
            >
              {st.name}
            </button>
          </Html>
        );
      })}
    </>
  );
}

/* --------------------------------------------------------------- trains */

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
    const trains = trainsAt(Date.now() / 1000)
      .filter((t) => !hidden.has(byId.get(t.lineId)?.group ?? ""))
      .slice(0, MAX_TRAINS);
    shown.current = trains;
    let selectedAt: { x: number; z: number } | null = null;
    trains.forEach((t, i) => {
      const line = byId.get(t.lineId)!;
      const p = line.path.pointAt(t.s);
      dummy.position.set(p.x, TRAIN_Y, p.z);
      dummy.rotation.set(0, p.heading, 0);
      // Oversized across so trains stay visible from far away (schematic).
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

/* ---------------------------------------------------------------- scene */

export default function TwinScene({
  index,
  lines,
  hidden,
  trainsAt,
  selected,
  onSelect,
  onStats,
  labels,
}: {
  index: CityIndex;
  lines: readonly TransitLine[];
  hidden: ReadonlySet<string>;
  trainsAt: (now: number) => TrainState[];
  selected: Selection;
  onSelect: (s: Selection) => void;
  onStats: (s: StreamStats) => void;
  labels: RefObject<HTMLDivElement | null>;
}) {
  const live = useRef<View>(START);
  const [view, setView] = useState<View>(START);
  const fog = useMemo(() => new Fog(palette.night, 4600, 15700), []);

  return (
    <SceneCanvas
      camera={{ position: [-1400, 2300, 1900], fov: 40, near: 5, far: 30000 }}
      shadows={false}
      onPointerMissed={(e) => e.button === 0 && onSelect(null)}
    >
      <primitive object={fog} attach="fog" />
      <hemisphereLight args={[palette.sky, palette.fogDark, 1.7]} />
      <directionalLight position={[-600, 900, 400]} intensity={2.2} color="#ffd9b0" />
      <directionalLight position={[500, 300, -700]} intensity={0.6} color={palette.sky} />

      <ViewTracker index={index} viewRef={live} onView={setView} />
      <Districts index={index} selected={selected} onSelect={onSelect} labels={labels} showLabels={view.d > 2600} />
      <CityTiles index={index} viewRef={live} onStats={onStats} />
      <Rails lines={lines} hidden={hidden} />
      <Stations index={index} selected={selected} onSelect={onSelect} labels={labels} view={view} />
      <Trains lines={lines} hidden={hidden} trainsAt={trainsAt} selected={selected} onSelect={onSelect} />

      {/* Same mouse mapping as the Studio: left selects (no LEFT entry: it never moves the camera), middle pans, right orbits. */}
      <OrbitControls
        makeDefault
        enableDamping
        target={[0, 0, 0]}
        minDistance={60}
        maxDistance={32000}
        maxPolarAngle={Math.PI / 2 - 0.06}
        screenSpacePanning={false}
        zoomToCursor
        mouseButtons={{ MIDDLE: MOUSE.PAN, RIGHT: MOUSE.ROTATE }}
      />
    </SceneCanvas>
  );
}
