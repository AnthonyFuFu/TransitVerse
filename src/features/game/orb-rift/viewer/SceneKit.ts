/**
 * Resources shared by every visual and every run: textures, unit geometries, the shared
 * materials and the registry of opaque meshes the debug shading modes re-material.
 */
import type { Material, Mesh } from "three";
import type { ShadingMode } from "../store/orbRiftStore";
import { createPrimitives } from "./three/geometry";
import { createModeMaterials, phong } from "./three/materials";
import { TextureBank } from "./three/textures";

export class SceneKit {
  readonly textures: TextureBank;
  readonly primitives = createPrimitives();
  readonly modes = createModeMaterials();
  /** Pixel scale for point sprites, updated with the viewport. */
  readonly pointScale = { value: 500 };
  readonly materials;
  private readonly lit = new Map<Mesh, Material>();
  private shading: ShadingMode = 0;

  constructor(maxAnisotropy: number) {
    this.textures = new TextureBank(maxAnisotropy);
    const t = this.textures;
    this.materials = {
      orb: phong({ map: t.get("orb"), emit: [1.9, 1.05, 0.4], spec: 1.4, rim: 1.1, rimColor: [1.4, 0.75, 0.2] }),
      beacon: phong({ emit: [0.2, 1.1, 0.9], spec: 0.3 }),
      shard: phong({ map: t.get("stone"), spec: 0.2, rim: 0.35 }),
      rock: phong({ map: t.get("stone"), spec: 0.3, emit: [0.05, 0.02, 0.01] }),
    };
  }

  /** Opaque meshes follow the shading mode; their own material is restored for mode 0. */
  register(mesh: Mesh) {
    this.lit.set(mesh, mesh.material as Material);
    if (this.shading) mesh.material = this.modes.materials[this.shading - 1];
  }

  unregister(mesh: Mesh) {
    const own = this.lit.get(mesh);
    if (own) mesh.material = own;
    this.lit.delete(mesh);
  }

  setShading(mode: ShadingMode) {
    if (mode === this.shading) return;
    this.shading = mode;
    for (const [mesh, own] of this.lit) mesh.material = mode ? this.modes.materials[mode - 1] : own;
  }

  /** Point sprites scale with the viewport; depth shading spans the camera distance. */
  setViewport(heightPx: number, fovDeg: number, cameraDistance: number) {
    this.pointScale.value = heightPx / (2 * Math.tan((fovDeg * Math.PI) / 360));
    this.modes.uFar.value = cameraDistance * 2.2;
  }

  dispose() {
    this.textures.dispose();
    for (const g of Object.values(this.primitives)) g.dispose();
    for (const m of this.modes.materials) m.dispose();
    for (const m of Object.values(this.materials)) m.dispose();
    this.lit.clear();
  }
}
