"use client";

import { useState } from "react";
import { Canvas } from "@react-three/fiber";
import { Html, Line, OrbitControls } from "@react-three/drei";

const stations = [
  { id: "A01", name: "港灣站", x: -4 },
  { id: "A02", name: "中央公園站", x: -2 },
  { id: "A03", name: "市中心站", x: 0 },
  { id: "A04", name: "科技園區站", x: 2 },
  { id: "A05", name: "終點站", x: 4 },
];

const buildings = [
  { x: -4.2, z: -3.2, width: 1.2, height: 1.5, depth: 1.1 },
  { x: -2.3, z: -3.4, width: 1.4, height: 2.4, depth: 1.2 },
  { x: 0.2, z: -3.2, width: 1.5, height: 1.8, depth: 1.2 },
  { x: 2.3, z: -3.4, width: 1.2, height: 2.8, depth: 1.1 },
  { x: 4.1, z: -3.3, width: 1.4, height: 1.6, depth: 1.2 },
  { x: -3.1, z: 3.1, width: 1.4, height: 2, depth: 1.2 },
  { x: -0.8, z: 3.3, width: 1.3, height: 1.4, depth: 1.1 },
  { x: 1.5, z: 3.2, width: 1.5, height: 2.5, depth: 1.2 },
  { x: 3.7, z: 3.2, width: 1.4, height: 1.8, depth: 1.2 },
];

function CityBuildings() {
  return (
    <>
      {buildings.map((building, index) => (
        <mesh
          key={index}
          position={[
            building.x,
            building.height / 2,
            building.z,
          ]}
        >
          <boxGeometry
            args={[
              building.width,
              building.height,
              building.depth,
            ]}
          />
          <meshStandardMaterial
            color={index % 2 === 0 ? "#1d3442" : "#26364b"}
            roughness={0.8}
          />
        </mesh>
      ))}
    </>
  );
}

function Station({
  x,
  name,
  selected,
  onClick,
}: {
  x: number;
  name: string;
  selected: boolean;
  onClick: () => void;
}) {
  return (
    <group>
      {/* 車站月台 */}
      <mesh position={[x, 0.16, 0]}>
        <boxGeometry args={[0.9, 0.24, 1.8]} />
        <meshStandardMaterial
          color={selected ? "#1d806f" : "#344556"}
        />
      </mesh>

      {/* 可點選的車站標記 */}
      <mesh
        position={[x, 0.48, 0]}
        onClick={onClick}
      >
        <cylinderGeometry args={[0.25, 0.25, 0.28, 24]} />
        <meshStandardMaterial
          color={selected ? "#61e6c2" : "#91a5b8"}
          emissive={selected ? "#185f51" : "#101820"}
        />
      </mesh>

      {/* 車站名稱 */}
      <Html position={[x, 1, 0]} center distanceFactor={10}>
        <div className="station-label">{name}</div>
      </Html>
    </group>
  );
}

function Train() {
  return (
    <group position={[0.65, 0.55, 0]}>
      {[0, 1].map((car) => (
        <group key={car} position={[car * 1.15, 0, 0]}>
          <mesh>
            <boxGeometry args={[1.1, 0.62, 0.72]} />
            <meshStandardMaterial
              color="#d8e5eb"
              metalness={0.35}
              roughness={0.35}
            />
          </mesh>

          {/* 車窗 */}
          <mesh position={[0, 0.06, 0.367]}>
            <boxGeometry args={[0.72, 0.24, 0.025]} />
            <meshStandardMaterial
              color="#24465b"
              metalness={0.3}
              roughness={0.2}
            />
          </mesh>

          {/* 車頭燈 */}
          <mesh position={[0.48, -0.14, 0.38]}>
            <boxGeometry args={[0.1, 0.08, 0.03]} />
            <meshStandardMaterial
              color="#61e6c2"
              emissive="#61e6c2"
              emissiveIntensity={1}
            />
          </mesh>
        </group>
      ))}
    </group>
  );
}

function TwinWorld({
  selectedStationId,
  onSelectStation,
}: {
  selectedStationId: string;
  onSelectStation: (id: string) => void;
}) {
  const routePoints: [number, number, number][] = [
    [-5, 0.1, 0],
    [5, 0.1, 0],
  ];

  return (
    <>
      <color attach="background" args={["#0b1020"]} />

      <ambientLight intensity={1.5} />
      <directionalLight position={[4, 8, 5]} intensity={2} />

      {/* 地面 */}
      <mesh
        rotation={[-Math.PI / 2, 0, 0]}
        position={[0, -0.02, 0]}
      >
        <planeGeometry args={[14, 12]} />
        <meshStandardMaterial color="#101923" />
      </mesh>

      <gridHelper
        args={[12, 12, "#29404d", "#1b2c37"]}
        position={[0, 0.01, 0]}
      />

      <CityBuildings />

      {/* 路線 */}
      <Line
        points={routePoints}
        color="#61e6c2"
        lineWidth={4}
      />

      {/* 平行軌道線 */}
      <Line
        points={[
          [-5, 0.08, -0.18],
          [5, 0.08, -0.18],
        ]}
        color="#9bb2bc"
        lineWidth={1}
      />
      <Line
        points={[
          [-5, 0.08, 0.18],
          [5, 0.08, 0.18],
        ]}
        color="#9bb2bc"
        lineWidth={1}
      />

      {stations.map((station) => (
        <Station
          key={station.id}
          x={station.x}
          name={station.name}
          selected={selectedStationId === station.id}
          onClick={() => onSelectStation(station.id)}
        />
      ))}

      <Train />

      <OrbitControls
        target={[0, 0.5, 0]}
        enableDamping
        minDistance={6}
        maxDistance={18}
        maxPolarAngle={Math.PI / 2.05}
      />
    </>
  );
}

export default function TransitTwinScene() {
  const [selectedStationId, setSelectedStationId] = useState("A03");

  const selectedStation =
    stations.find((station) => station.id === selectedStationId) ??
    stations[0];

  return (
    <div className="twin-scene-layout">
      <div className="twin-canvas">
        <Canvas camera={{ position: [8, 8, 10], fov: 48 }}>
          <TwinWorld
            selectedStationId={selectedStationId}
            onSelectStation={setSelectedStationId}
          />
        </Canvas>

        <div className="scene-badge">
          靜態示意場景 · 非即時交通資料
        </div>
      </div>

      <aside className="station-panel">
        <p className="eyebrow">SELECTED STATION</p>
        <h2>{selectedStation.name}</h2>

        <dl>
          <div>
            <dt>車站代碼</dt>
            <dd>{selectedStation.id}</dd>
          </div>
          <div>
            <dt>路線</dt>
            <dd>示意捷運線</dd>
          </div>
          <div>
            <dt>列車狀態</dt>
            <dd>場景展示中</dd>
          </div>
          <div>
            <dt>資料時間</dt>
            <dd>靜態模型</dd>
          </div>
        </dl>

        <p className="panel-note">
          點擊 3D 場景中的車站標記，可切換車站資訊。
        </p>
      </aside>
    </div>
  );
}
