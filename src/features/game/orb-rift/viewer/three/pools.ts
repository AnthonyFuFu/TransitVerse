/**
 * Per-frame object pools. Each frame: begin() → draw/emit in order → end() hides unused
 * objects. Translucent draws get increasing renderOrder so they blend in call order.
 */
import {
  AdditiveBlending,
  BufferAttribute,
  BufferGeometry,
  DynamicDrawUsage,
  Mesh,
  MeshBasicMaterial,
  NormalBlending,
  Points,
  DoubleSide,
  type Material,
  type Object3D,
  type ShaderMaterial,
  type Texture,
} from "three";
import type { RGB } from "../../core/levels";
import type { Mat4 } from "../../core/mat4";
import { fxMaterial, pointsMaterial, type FxUniforms } from "./materials";

/** Shared draw-order counter for one frame. */
export class DrawOrder {
  private n = 0;
  reset(start = 0) {
    this.n = start;
  }
  next() {
    return ++this.n;
  }
}

/** Translucent textured quads: colour × texture alpha × strength. */
export class FxPool {
  private readonly items: Mesh<BufferGeometry, ShaderMaterial>[] = [];
  private used = 0;
  /** UV scroll applied to the next draws (rune barrier flow). */
  offset: [number, number] = [0, 0];

  constructor(private readonly parent: Object3D, private readonly order: DrawOrder) {}

  begin() {
    this.used = 0;
  }

  draw(geometry: BufferGeometry, map: Texture, m: Mat4, c: RGB, alpha: number, additive = true) {
    let o = this.items[this.used++];
    if (!o) {
      o = new Mesh(geometry, fxMaterial());
      o.matrixAutoUpdate = false;
      o.frustumCulled = false;
      this.parent.add(o);
      this.items.push(o);
    }
    o.geometry = geometry;
    const u = o.material.uniforms as FxUniforms;
    u.map.value = map;
    u.uColor.value.set(c[0], c[1], c[2]);
    u.uAlpha.value = Math.max(0, alpha);
    u.uOff.value.set(this.offset[0], this.offset[1]);
    o.material.blending = additive ? AdditiveBlending : NormalBlending;
    o.matrix.fromArray(m);
    o.matrixWorldNeedsUpdate = true;
    o.renderOrder = this.order.next();
    o.visible = true;
  }

  end() {
    for (let i = this.used; i < this.items.length; i++) this.items[i].visible = false;
  }

  dispose() {
    for (const o of this.items) {
      o.removeFromParent();
      o.material.dispose();
    }
  }
}

/** Opaque meshes placed by matrix (falling rocks, debris, item billboards). */
export class MeshPool {
  private readonly items: Mesh[] = [];
  private used = 0;

  constructor(
    private readonly parent: Object3D,
    private readonly create: () => Mesh,
    private readonly onCreate: (mesh: Mesh) => void = () => {},
  ) {}

  begin() {
    this.used = 0;
  }

  place(m: Mat4, map?: Texture) {
    let o = this.items[this.used++];
    if (!o) {
      o = this.create();
      o.matrixAutoUpdate = false;
      o.userData.own = o.material;
      this.parent.add(o);
      this.items.push(o);
      this.onCreate(o);
    }
    // The shading modes may have swapped the material; the texture belongs to the mesh's own one.
    if (map) (o.userData.own as MeshBasicMaterial).map = map;
    o.matrix.fromArray(m);
    o.matrixWorldNeedsUpdate = true;
    o.visible = true;
  }

  end() {
    for (let i = this.used; i < this.items.length; i++) this.items[i].visible = false;
  }

  /** Meshes created so far (for disposal / unregistering). */
  get meshes(): readonly Mesh[] {
    return this.items;
  }
}

/** Billboard material for pickups. */
export const itemMaterial = (map: Texture) => new MeshBasicMaterial({ map, alphaTest: 0.5, side: DoubleSide });

/** Additive point sprites with per-point colour, strength and world size. */
export class PointCloud {
  readonly object: Points<BufferGeometry, Material>;
  private n = 0;

  constructor(private readonly capacity: number, sprite: Texture, scale: { value: number }, private readonly order: DrawOrder) {
    const G = new BufferGeometry();
    for (const [k, s] of [["position", 3], ["aColor", 3], ["aAlpha", 1], ["aSize", 1]] as const)
      G.setAttribute(k, new BufferAttribute(new Float32Array(capacity * s), s).setUsage(DynamicDrawUsage));
    G.setDrawRange(0, 0);
    this.object = new Points(G, pointsMaterial(sprite, scale));
    this.object.frustumCulled = false;
  }

  emit(x: number, y: number, z: number, c: RGB, alpha: number, size: number) {
    if (this.n >= this.capacity) return;
    const i = this.n++, A = this.object.geometry.attributes;
    const pos = A.position.array as Float32Array, col = A.aColor.array as Float32Array;
    pos[i * 3] = x;
    pos[i * 3 + 1] = y;
    pos[i * 3 + 2] = z;
    col[i * 3] = c[0];
    col[i * 3 + 1] = c[1];
    col[i * 3 + 2] = c[2];
    (A.aAlpha.array as Float32Array)[i] = Math.max(0, alpha);
    (A.aSize.array as Float32Array)[i] = size;
  }

  /** Uploads this frame's points and takes the next draw order. */
  flush() {
    const G = this.object.geometry;
    for (const k in G.attributes) G.attributes[k].needsUpdate = true;
    G.setDrawRange(0, this.n);
    this.object.renderOrder = this.order.next();
    this.n = 0;
  }

  dispose() {
    this.object.removeFromParent();
    this.object.geometry.dispose();
    this.object.material.dispose();
  }
}
