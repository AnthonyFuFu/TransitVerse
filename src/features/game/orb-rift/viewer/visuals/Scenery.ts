/**
 * Visual-only surroundings of one run: light shafts, floating stone shards, dust motes,
 * embers and debris breaking off the platform edge. Nothing here affects gameplay.
 */
import { Mesh, type Object3D } from "three";
import { compose, rotX, rotY, scale, translate, type Vec3 } from "../../core/mat4";
import type { GameSession } from "../../core/session/GameSession";
import type { FrameState } from "../FrameState";
import type { SceneKit } from "../SceneKit";
import { MeshPool } from "../three/pools";

type Shaft = { x: number; z: number; w: number; a: number; ph: number };
type Shard = { x: number; y: number; z: number; s: Vec3; sp: number; ph: number };
type Mote = { x: number; y: number; z: number; ph: number };
type Ember = Mote & { vy: number; s: number };
type Debris = { p: Vec3; v: Vec3; s: number; r: number; rs: number };

const MOTES = 70;

export class Scenery {
  readonly shafts: Shaft[] = [];
  readonly motes: Mote[] = [];
  readonly embers: Ember[] = [];
  private readonly shards: Shard[] = [];
  private readonly shardMeshes: Mesh[] = [];
  private readonly debris: Debris[] = [];
  private readonly debrisPool: MeshPool;

  constructor(session: GameSession, private readonly kit: SceneKit, private readonly parent: Object3D) {
    const L = session.layout.size, Q = session.theme;
    for (let i = 0; i < 6; i++) {
      const an = -Math.PI * (0.15 + (0.7 * i) / 5) + (Math.random() - 0.5) * 0.2, r = L * (0.55 + Math.random() * 0.5) + 6;
      this.shafts.push({ x: Math.cos(an) * r, z: Math.sin(an) * r - L * 0.1, w: 2 + Math.random() * 3, a: 0.04 + Math.random() * 0.04, ph: Math.random() * 6 });
    }
    for (let i = 0; i < 26 + Math.round(Q.dmg * 22); i++) {
      const an = Math.random() * Math.PI * 2, r = L * (0.75 + Math.random() * 0.6) + 4;
      this.shards.push({
        x: Math.cos(an) * r,
        y: -9 + Math.random() * 8,
        z: Math.sin(an) * r,
        s: [0.4 + Math.random() * 1.6, 0.25 + Math.random() * 0.8, 0.4 + Math.random() * 1.6],
        sp: (Math.random() - 0.5) * (0.4 + Q.dmg * 1.2),
        ph: Math.random() * 6,
      });
    }
    for (let i = 0; i < this.shards.length; i++) {
      const m = new Mesh(kit.primitives.cube, kit.materials.shard);
      m.matrixAutoUpdate = false;
      parent.add(m);
      kit.register(m);
      this.shardMeshes.push(m);
    }
    for (let i = 0; i < MOTES; i++)
      this.motes.push({ x: (Math.random() - 0.5) * L * 1.6, y: Math.random() * 6 - 1, z: (Math.random() - 0.5) * L * 1.6, ph: Math.random() * 6 });
    for (let i = 0; i < Q.ember; i++)
      this.embers.push({
        x: (Math.random() - 0.5) * L * 2.2,
        y: -12 + Math.random() * 20,
        z: (Math.random() - 0.5) * L * 2.2,
        vy: 0.6 + Math.random() * 1.4,
        ph: Math.random() * 6,
        s: 0.05 + Math.random() * 0.08,
      });
    this.debrisPool = new MeshPool(parent, () => new Mesh(kit.primitives.cube, kit.materials.shard), (m) => kit.register(m));
  }

  update(frame: FrameState, session: GameSession) {
    const { T, dt } = frame, L = session.layout.size;
    this.shards.forEach((s, i) => {
      const a = T * s.sp + s.ph, o = this.shardMeshes[i];
      o.matrix.fromArray(compose(translate(s.x, s.y + Math.sin(T * 0.5 + s.ph) * 0.4, s.z), rotY(a), rotX(a * 0.6), scale(...s.s)));
      o.matrixWorldNeedsUpdate = true;
    });
    // Chunks breaking off the platform edge.
    if (session.running && Math.random() < session.theme.dmg * 7 * dt) {
      const side = (Math.random() * 4) | 0, u = Math.random() * L;
      const lp: Vec3 = side === 0 ? [u, 0, 0] : side === 1 ? [L, 0, u] : side === 2 ? [u, 0, L] : [0, 0, u];
      this.debris.push({ p: frame.toWorld(lp), v: [(Math.random() - 0.5) * 0.6, -0.2, (Math.random() - 0.5) * 0.6], s: 0.12 + Math.random() * 0.3, r: Math.random() * 6, rs: (Math.random() - 0.5) * 4 });
    }
    this.debrisPool.begin();
    for (let i = this.debris.length - 1; i >= 0; i--) {
      const d = this.debris[i];
      d.v[1] -= 3.5 * dt;
      for (let k = 0; k < 3; k++) d.p[k] += d.v[k] * dt;
      d.r += d.rs * dt;
      if (d.p[1] < -25) {
        this.debris.splice(i, 1);
        continue;
      }
      this.debrisPool.place(compose(translate(...d.p), rotY(d.r), rotX(d.r * 0.7), scale(d.s)));
    }
    this.debrisPool.end();
    for (const m of this.embers) {
      m.y += m.vy * dt;
      if (m.y > 9) m.y = -12;
    }
  }

  dispose() {
    for (const m of [...this.shardMeshes, ...this.debrisPool.meshes]) {
      this.kit.unregister(m);
      m.removeFromParent();
    }
  }
}
