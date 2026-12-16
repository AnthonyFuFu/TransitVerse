/** Static, fictional demo data — not a real transit system. */
export type Station = { id: string; name: string; x: number };

export const stations: Station[] = [
  { id: "A01", name: "港灣站", x: -4 },
  { id: "A02", name: "中央公園站", x: -2 },
  { id: "A03", name: "市中心站", x: 0 },
  { id: "A04", name: "科技園區站", x: 2 },
  { id: "A05", name: "終點站", x: 4 },
];

export const buildings = [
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
