"use client";

import { useEffect, useRef, useState } from "react";
import { Canvas, useFrame } from "@react-three/fiber";
import type { Mesh } from "three";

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
    <mesh ref={playerRef} position={[0, 0.45, 0]}>
      <boxGeometry args={[0.8, 0.8, 0.8]} />
      <meshStandardMaterial color="#61e6c2" roughness={0.35} />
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
    <mesh ref={itemRef} position={position}>
      <octahedronGeometry args={[0.35]} />
      <meshStandardMaterial
        color="#ffc857"
        emissive="#7a4d00"
        emissiveIntensity={0.35}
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
      <color attach="background" args={["#0b1020"]} />

      <ambientLight intensity={1.5} />
      <directionalLight position={[3, 7, 4]} intensity={2} />

      {/* 地面 */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0, 0]}>
        <planeGeometry args={[10, 10]} />
        <meshStandardMaterial color="#172433" roughness={0.9} />
      </mesh>

      {/* 場地格線 */}
      <gridHelper args={[10, 10, "#476071", "#253746"]} position={[0, 0.02, 0]} />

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
    <div className="game-stage">
      <Canvas camera={{ position: [0, 8, 9], fov: 50 }}>
        <GameWorld
          key={runId}
          collected={collected}
          onCollect={handleCollect}
          finished={finished}
        />
      </Canvas>

      <div className="game-hud">
        <span>晶體：{collected.length} / {ITEMS.length}</span>
        <span>操作：WASD 或方向鍵</span>
      </div>

      {finished && (
        <div className="game-result">
          <p>完成！你收集了所有晶體。</p>
          <button type="button" onClick={restartGame}>
            再玩一次
          </button>
        </div>
      )}
    </div>
  );
}
