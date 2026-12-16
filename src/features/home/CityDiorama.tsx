"use client";

import { useLayoutEffect, useMemo, useRef } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import { Instance, Instances, OrbitControls } from "@react-three/drei";
import { CatmullRomCurve3, Vector3, type Group } from "three";
import { SceneCanvas } from "@/shared/three/SceneCanvas";
import { palette } from "@/shared/three/palette";
import { usePrefersReducedMotion } from "@/shared/hooks/usePrefersReducedMotion";

const TRACK_HEIGHT = 1.35;
const PLATFORM_RADIUS = 8.6;

/** Small deterministic PRNG so the city looks the same on every visit. */
function mulberry32(seed: number) {
  return () => {
    seed |= 0;
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function useTrackCurve() {
  return useMemo(
    () =>
      new CatmullRomCurve3(
        [
          [-6.2, -2.6],
          [-2.4, -5.6],
          [2.8, -4.8],
          [6.1, -1.2],
          [5.2, 3.8],
          [0.4, 5.6],
          [-4.4, 4.2],
          [-6.6, 0.9],
        ].map(([x, z]) => new Vector3(x, TRACK_HEIGHT, z)),
        true,
        "centripetal",
      ),
    [],
  );
}

type Building = {
  x: number;
  z: number;
  w: number;
  d: number;
  h: number;
  shade: string;
  lit: number[]; // heights of glowing floor bands
};

function useCity(curve: CatmullRomCurve3) {
  return useMemo(() => {
    const rand = mulberry32(2026);
    const samples = curve.getSpacedPoints(240);
    const shades = [palette.fog, palette.fogDark, palette.fogLight, "#3d4c70"];
    const buildings: Building[] = [];
    const step = 1.15;

    for (let gx = -7; gx <= 7; gx++) {
      for (let gz = -7; gz <= 7; gz++) {
        if (gx % 4 === 0 || gz % 4 === 0) continue; // streets
        const x = gx * step;
        const z = gz * step;
        const r = Math.hypot(x, z);
        if (r > PLATFORM_RADIUS - 1.1) continue;
        const nearTrack = samples.some((p) => Math.hypot(p.x - x, p.z - z) < 1.05);
        if (nearTrack || rand() < 0.12) continue;

        const centrality = 1 - r / PLATFORM_RADIUS;
        const h = 0.35 + rand() * 0.6 + centrality * centrality * (1.4 + rand() * 3.2);
        const lit: number[] = [];
        if (rand() < 0.38) {
          const floors = Math.max(1, Math.floor(h / 0.55));
          for (let f = 1; f <= floors; f++) if (rand() < 0.45) lit.push(f * 0.5);
        }
        buildings.push({
          x,
          z,
          w: 0.62 + rand() * 0.3,
          d: 0.62 + rand() * 0.3,
          h,
          shade: shades[Math.floor(rand() * shades.length)],
          lit: lit.filter((y) => y < h - 0.1),
        });
      }
    }
    return buildings;
  }, [curve]);
}

function City({ curve }: { curve: CatmullRomCurve3 }) {
  const buildings = useCity(curve);
  const bands = buildings.flatMap((b) => b.lit.map((y) => ({ ...b, y })));

  return (
    <>
      <Instances limit={buildings.length} castShadow receiveShadow>
        <boxGeometry />
        <meshStandardMaterial roughness={0.85} metalness={0.05} />
        {buildings.map((b, i) => (
          <Instance
            key={i}
            position={[b.x, b.h / 2 + 0.2, b.z]}
            scale={[b.w, b.h, b.d]}
            color={b.shade}
          />
        ))}
      </Instances>

      {/* Lit floors: thin glowing bands wrapped around some buildings */}
      <Instances limit={Math.max(bands.length, 1)}>
        <boxGeometry />
        <meshStandardMaterial
          color={palette.signal}
          emissive={palette.signal}
          emissiveIntensity={1.6}
          toneMapped={false}
        />
        {bands.map((b, i) => (
          <Instance
            key={i}
            position={[b.x, b.y + 0.2, b.z]}
            scale={[b.w + 0.02, 0.06, b.d + 0.02]}
          />
        ))}
      </Instances>
    </>
  );
}

function Guideway({ curve }: { curve: CatmullRomCurve3 }) {
  const pillars = useMemo(() => curve.getSpacedPoints(26).slice(0, -1), [curve]);

  return (
    <group>
      <mesh castShadow receiveShadow>
        <tubeGeometry args={[curve, 320, 0.13, 8, true]} />
        <meshStandardMaterial color={palette.paper} roughness={0.5} />
      </mesh>
      <Instances limit={pillars.length} castShadow>
        <cylinderGeometry args={[0.07, 0.09, 1, 8]} />
        <meshStandardMaterial color="#c3cbe0" roughness={0.6} />
        {pillars.map((p, i) => (
          <Instance
            key={i}
            position={[p.x, (TRACK_HEIGHT + 0.2) / 2, p.z]}
            scale={[1, TRACK_HEIGHT - 0.2, 1]}
          />
        ))}
      </Instances>
    </group>
  );
}

const CAR_COUNT = 3;
const CAR_GAP = 0.03; // in curve-length fraction

function Train({ curve, moving }: { curve: CatmullRomCurve3; moving: boolean }) {
  const cars = useRef<(Group | null)[]>([]);
  const progress = useRef(0.62);
  const point = useMemo(() => new Vector3(), []);
  const ahead = useMemo(() => new Vector3(), []);
  const speed = 1.6 / curve.getLength(); // world units per second → fraction

  useFrame((_, delta) => {
    if (moving) progress.current = (progress.current + delta * speed) % 1;
    cars.current.forEach((car, i) => {
      if (!car) return;
      const u = (progress.current - i * CAR_GAP + 1) % 1;
      curve.getPointAt(u, point);
      curve.getPointAt((u + 0.002) % 1, ahead);
      car.position.set(point.x, point.y + 0.28, point.z);
      car.lookAt(ahead.x, ahead.y + 0.28, ahead.z);
    });
  });

  return (
    <>
      {Array.from({ length: CAR_COUNT }, (_, i) => (
        <group key={i} ref={(el) => void (cars.current[i] = el)}>
          <mesh castShadow>
            <boxGeometry args={[0.34, 0.3, 0.62]} />
            <meshStandardMaterial color={palette.paper} metalness={0.3} roughness={0.35} />
          </mesh>
          {/* window strip */}
          <mesh position={[0, 0.04, 0]}>
            <boxGeometry args={[0.35, 0.09, 0.5]} />
            <meshStandardMaterial
              color={palette.wire}
              emissive={palette.wire}
              emissiveIntensity={0.9}
              toneMapped={false}
            />
          </mesh>
          {i === 0 && (
            <mesh position={[0, -0.04, 0.315]}>
              <boxGeometry args={[0.22, 0.05, 0.02]} />
              <meshStandardMaterial
                color={palette.signal}
                emissive={palette.signal}
                emissiveIntensity={3}
                toneMapped={false}
              />
            </mesh>
          )}
        </group>
      ))}
    </>
  );
}

/** Push the rendered frame right on wide screens so the hero copy has room on the left. */
function FrameOffset() {
  const get = useThree((s) => s.get);
  const { width, height } = useThree((s) => s.size);

  useLayoutEffect(() => {
    const { camera } = get(); // imperative three.js object, read at effect time
    if (!("setViewOffset" in camera)) return;
    if (width > 900) {
      camera.setViewOffset(width, height, -width * 0.17, 0, width, height);
      camera.zoom = 1;
    } else {
      // Portrait screens: zoom out so the whole diorama fits, and push it below the copy.
      camera.setViewOffset(width, height, 0, -height * 0.16, width, height);
      camera.zoom = Math.min(1, Math.max(0.42, (width / height) * 0.95));
    }
    camera.updateProjectionMatrix();
  }, [get, width, height]);

  return null;
}

export default function CityDiorama() {
  const curve = useTrackCurve();
  const reducedMotion = usePrefersReducedMotion();

  return (
    <SceneCanvas camera={{ position: [13, 10, 13], fov: 34 }}>
      <fog attach="fog" args={[palette.night, 22, 44]} />
      <hemisphereLight args={[palette.sky, palette.fogDark, 2.2]} />
      <ambientLight intensity={0.35} color={palette.sky} />
      <directionalLight
        position={[-9, 7, 5]}
        intensity={3.2}
        color="#ffd3a1"
        castShadow
        shadow-mapSize={[2048, 2048]}
        shadow-camera-left={-11}
        shadow-camera-right={11}
        shadow-camera-top={11}
        shadow-camera-bottom={-11}
        shadow-bias={-0.0004}
      />

      {/* The diorama's base */}
      <mesh position={[0, 0, 0]} receiveShadow>
        <cylinderGeometry args={[PLATFORM_RADIUS, PLATFORM_RADIUS + 0.25, 0.4, 96]} />
        <meshStandardMaterial color="#34406a" roughness={0.95} />
      </mesh>

      <City curve={curve} />
      <Guideway curve={curve} />
      <Train curve={curve} moving={!reducedMotion} />

      <FrameOffset />
      <OrbitControls
        makeDefault
        enablePan={false}
        enableZoom={false}
        autoRotate={!reducedMotion}
        autoRotateSpeed={0.35}
        minPolarAngle={Math.PI / 5}
        maxPolarAngle={Math.PI / 2.5}
      />
    </SceneCanvas>
  );
}
