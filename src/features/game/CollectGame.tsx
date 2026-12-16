"use client";

import { useEffect, useRef, useState } from "react";
import { useFrame } from "@react-three/fiber";
import type { Mesh } from "three";
import { SceneCanvas } from "@/shared/three/SceneCanvas";
import { palette } from "@/shared/three/palette";
import { glassClass, GlassButton, GlassPanel } from "@/shared/ui/Glass";
import styles from "./game.module.css";

const ITEMS = [
  { x: -3, z: -3 },
  { x: 0, z: -3.2 },
  { x: 3, z: -2 },
  { x: -2.5, z: 2.5 },
  { x: 2.5, z: 3 },
];

type GameWorldProps = {
  collected: number[];
  onCollect: (index: number) => void;
  finished: boolean;
};

function Player({
  playerRef,
}: {
  playerRef: React.RefObject<Mesh | null>;
}) {
  return (
    <mesh ref={playerRef} position={[0, 0.45, 0]} castShadow>
      <boxGeometry args={[0.8, 0.8, 0.8]} />
      <meshStandardMaterial color={palette.wire} roughness={0.35} />
    </mesh>
  );
}

function Collectible({
  position,
}: {
  position: [number, number, number];
}) {
  const itemRef = useRef<Mesh>(null);

  useFrame((_, delta) => {
    if (!itemRef.current) return;

    itemRef.current.rotation.y += delta * 1.5;
    itemRef.current.rotation.x += delta * 0.5;
  });

  return (
    <mesh ref={itemRef} position={position} castShadow>
      <octahedronGeometry args={[0.35]} />
      <meshStandardMaterial
        color={palette.signal}
        emissive={palette.signal}
        emissiveIntensity={0.45}
        metalness={0.35}
        roughness={0.25}
      />
    </mesh>
  );
}

function GameWorld({ collected, onCollect, finished }: GameWorldProps) {
  const playerRef = useRef<Mesh>(null);
  const keysRef = useRef(new Set<string>());
  const collectedRef = useRef(new Set<number>());

  useEffect(() => {
    const movementKeys = [
      "w",
      "a",
      "s",
      "d",
      "arrowup",
      "arrowdown",
      "arrowleft",
      "arrowright",
    ];

    function handleKeyDown(event: KeyboardEvent) {
      const key = event.key.toLowerCase();

      if (movementKeys.includes(key)) {
        event.preventDefault();
        keysRef.current.add(key);
      }
    }

    function handleKeyUp(event: KeyboardEvent) {
      keysRef.current.delete(event.key.toLowerCase());
    }

    function handleBlur() {
      keysRef.current.clear();
    }

    window.addEventListener("keydown", handleKeyDown);
    window.addEventListener("keyup", handleKeyUp);
    window.addEventListener("blur", handleBlur);

    return () => {
      window.removeEventListener("keydown", handleKeyDown);
      window.removeEventListener("keyup", handleKeyUp);
      window.removeEventListener("blur", handleBlur);
    };
  }, []);

  useFrame((_, delta) => {
    const player = playerRef.current;
    if (!player || finished) return;

    const keys = keysRef.current;

    let moveX = 0;
    let moveZ = 0;

    if (keys.has("a") || keys.has("arrowleft")) moveX -= 1;
    if (keys.has("d") || keys.has("arrowright")) moveX += 1;
    if (keys.has("w") || keys.has("arrowup")) moveZ -= 1;
    if (keys.has("s") || keys.has("arrowdown")) moveZ += 1;

    // 讓斜向移動不會比直線移動更快
    const length = Math.hypot(moveX, moveZ) || 1;
    const speed = 4;

    player.position.x += (moveX / length) * speed * delta;
    player.position.z += (moveZ / length) * speed * delta;

    // 限制玩家留在場地內
    player.position.x = Math.max(-4.5, Math.min(4.5, player.position.x));
    player.position.z = Math.max(-4.5, Math.min(4.5, player.position.z));

    // 玩家靠近晶體時就收集
    ITEMS.forEach((item, index) => {
      if (collectedRef.current.has(index)) return;

      const distance = Math.hypot(
        player.position.x - item.x,
        player.position.z - item.z,
      );

      if (distance < 0.75) {
        collectedRef.current.add(index);
        onCollect(index);
      }
    });
  });

  return (
    <>
      <hemisphereLight args={[palette.sky, palette.fogDark, 2.2]} />
      <directionalLight
        position={[-4, 8, 4]}
        intensity={3}
        color="#ffd3a1"
        castShadow
        shadow-camera-left={-6}
        shadow-camera-right={6}
        shadow-camera-top={6}
        shadow-camera-bottom={-6}
      />

      {/* 地面 */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
        <planeGeometry args={[10, 10]} />
        <meshStandardMaterial color="#26304f" roughness={0.9} />
      </mesh>

      {/* 場地格線 */}
      <gridHelper args={[10, 10, "#4a5b82", "#33415f"]} position={[0, 0.02, 0]} />

      <Player playerRef={playerRef} />

      {ITEMS.map((item, index) =>
        collected.includes(index) ? null : (
          <Collectible
            key={index}
            position={[item.x, 0.55, item.z]}
          />
        ),
      )}
    </>
  );
}

export default function CollectGame() {
  const [collected, setCollected] = useState<number[]>([]);
  const [runId, setRunId] = useState(0);

  const finished = collected.length === ITEMS.length;

  function handleCollect(index: number) {
    setCollected((current) =>
      current.includes(index) ? current : [...current, index],
    );
  }

  function restartGame() {
    setCollected([]);
    setRunId((current) => current + 1);
  }

  return (
    <>
      <SceneCanvas camera={{ position: [0, 8, 9], fov: 50 }}>
        <GameWorld
          key={runId}
          collected={collected}
          onCollect={handleCollect}
          finished={finished}
        />
      </SceneCanvas>

      <div className={`${glassClass(1)} ${styles.score}`} aria-live="polite">
        已收集 <strong>{collected.length}</strong> / {ITEMS.length}
      </div>

      {finished && (
        <div className={styles.resultLayer}>
          <GlassPanel level={3} className={styles.result} role="dialog" aria-label="遊戲完成">
            <p>五個晶體都收集到了。</p>
            <GlassButton variant="signal" onClick={restartGame} autoFocus>
              再玩一次
            </GlassButton>
          </GlassPanel>
        </div>
      )}
    </>
  );
}
