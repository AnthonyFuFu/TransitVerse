/**
 * Everything drawn fresh each frame, in blending order: falling rocks and pickups
 * (opaque), contact shadows, hazard shadows, mandalas, the sky rift, rune barriers, crack
 * light, boost and jump pads, hazard warnings, pickup glows, the exit circle, the orb's
 * rings, sparks, dust and light shafts.
 */
import { Mesh, type Material, type Object3D, type Texture } from "three";
import { BALL_R } from "../../core/layout";
import type { RGB } from "../../core/levels";
import { billboard, compose, rotX, rotY, rotZ, scale, translate, type Mat4, type Vec3 } from "../../core/mat4";
import type { GameSession } from "../../core/session/GameSession";
import type { Hazard } from "../../core/session/types";
import type { FrameState } from "../FrameState";
import type { SceneKit } from "../SceneKit";
import type { TextureKey } from "../three/textures";
import { DrawOrder, FxPool, itemMaterial, MeshPool, PointCloud } from "../three/pools";
import type { PlatformBuild } from "./buildPlatform";
import type { Scenery } from "./Scenery";

const ITEM_TEXTURE = { heart: "iHeart", helmet: "iHelm", rod: "iRod" } as const;
const ITEM_GLOW: Record<keyof typeof ITEM_TEXTURE, RGB> = { heart: [1, 0.25, 0.35], helmet: [1, 0.75, 0.25], rod: [0.45, 0.75, 1] };
const PAD_COLOR: RGB = [0.65, 1, 0.25];
const MUST_COLOR: RGB = [1, 0.72, 0.22];
const SKIP_COLOR: RGB = [0.3, 0.85, 1];

export class RiftEffects {
  private readonly order = new DrawOrder();
  private readonly fx: FxPool;
  private readonly rocks: MeshPool;
  private readonly items: MeshPool;
  private readonly sparks: PointCloud;
  private readonly dust: PointCloud;

  constructor(private readonly kit: SceneKit, world: Object3D, platform: Object3D) {
    const { primitives: P, materials, textures, pointScale } = kit;
    this.fx = new FxPool(world, this.order);
    this.rocks = new MeshPool(world, () => new Mesh(P.cube, materials.rock), (m) => kit.register(m));
    this.items = new MeshPool(world, () => new Mesh(P.quad, itemMaterial(textures.get("iHeart"))), (m) => kit.register(m));
    this.sparks = new PointCloud(420, textures.get("spark"), pointScale, this.order);
    this.dust = new PointCloud(200, textures.get("spark"), pointScale, this.order);
    platform.add(this.sparks.object);
    world.add(this.dust.object);
  }

  paint(f: FrameState, s: GameSession, build: PlatformBuild, scenery: Scenery) {
    const { M, eye, T, camTarget } = f, Q = s.theme, rc = Q.rune, L = s.layout.size;
    const [bx, by, bz] = f.ball, [ex, ez] = s.exitPosition();
    const tex = (k: TextureKey) => this.kit.textures.get(k);
    const P = this.kit.primitives;
    const flatAt = (x: number, y: number, z: number, size: number, rot = 0) => compose(M, translate(x, y, z), rotY(rot), scale(size));
    this.order.reset();
    this.fx.begin();
    this.rocks.begin();
    this.items.begin();

    // Opaque: falling rocks and pickup billboards.
    for (const h of s.hazards.active)
      if (h.type === "rock" && !h.hit) {
        const p = Math.min(1, h.t / h.warn);
        if (p > 0.45) {
          const k = (p - 0.45) / 0.55, y = 16 * (1 - k * k) + 0.2;
          this.rocks.place(compose(M, translate(h.x, y, h.z), rotY(h.rot + T * 3), rotX(T * 2.3 + h.rot), scale(0.5, 0.42, 0.55)));
        }
      }
    for (const p of s.hazards.picks)
      if (!p.got) this.items.place(billboard(eye, f.toWorld([p.x, 0.38 + Math.sin(T * 2.5 + p.ph) * 0.07, p.z]), 0.5), tex(ITEM_TEXTURE[p.k]));

    // Translucent, in order.
    this.fx.draw(build.ao, tex("ao"), M, [0, 0, 0], 0.55, false);
    for (const h of s.hazards.active) this.hazardShadow(h, flatAt, tex);
    const mandala = Q.dmg >= 0.45 ? "mandalaB" : "mandala", jit = Q.dmg >= 0.45 ? Math.sin(T * 7.3) * 0.02 * Q.dmg : 0;
    this.fx.draw(P.flat, tex(mandala), flatAt(L / 2, -1.25, L / 2, L * 1.75, T * Q.spin + jit), rc, 0.5 + f.flash * 0.4);
    this.fx.draw(P.flat, tex(mandala), flatAt(L / 2, -1.3, L / 2, L * 1.25, -T * Q.spin * 1.6 + 1 - jit), scaleRGB(rc, 0.9), 0.3 + f.flash * 0.3);
    if (Q.rift) {
      const rp: Vec3 = [camTarget[0] * 0.5, 5, camTarget[2] - L * 0.8 - 18], rs = (L * 0.9 + 14) * Q.rift;
      this.fx.draw(P.quad, tex("rift"), billboard(eye, rp, rs), rc, 0.55 + 0.25 * Math.sin(T * 1.7) + f.flash * 0.4);
      this.fx.draw(P.quad, tex("glow"), billboard(eye, [rp[0], rp[1] + rs * 0.45, rp[2]], rs * 0.9), rc, 0.18 + f.flash * 0.2);
    }
    const bp = 0.85 + 0.15 * Math.sin(T * 3.1);
    this.fx.draw(build.barrierGlow, tex("glowB"), M, rc, 0.7 * bp);
    this.fx.offset = [T * 0.35, 0];
    this.fx.draw(build.barrier, tex("barrier"), M, rc, 1);
    this.fx.draw(build.barrier, tex("barrier"), M, rc, 0.9 * bp);
    this.fx.offset = [-T * 0.22, 0];
    this.fx.draw(build.barrier, tex("barrier"), M, rc.map((v) => Math.min(1, v * 0.6 + 0.4)) as RGB, 0.55 * bp);
    this.fx.offset = [0, 0];
    this.crackLight(f, s, build);

    for (const p of s.boosts.list) {
      this.fx.draw(P.flat, tex("pad"), flatAt(p.x, 0.018, p.z, 0.95, T * 0.6 + p.ph), PAD_COLOR, 0.75 + 0.25 * p.flash);
      for (let k = 0; k < 2; k++) {
        const ph = (T * 1.2 + p.ph + k * 0.5) % 1;
        this.fx.draw(P.flat, tex("ring"), flatAt(p.x, 0.018, p.z, 0.35 + 0.65 * ph, -T), PAD_COLOR, (1 - ph) * 0.7);
      }
      if (p.flash > 0) this.fx.draw(P.flat, tex("glow"), flatAt(p.x, 0.018, p.z, 1.6), PAD_COLOR, p.flash);
    }
    this.jumpPads(f, s, flatAt, tex);
    for (const h of s.hazards.active) this.hazardGlow(h, f, flatAt, tex);
    for (const p of s.hazards.picks) {
      if (p.got) continue;
      const c = ITEM_GLOW[p.k];
      this.fx.draw(P.quad, tex("glow"), billboard(eye, f.toWorld([p.x, 0.38, p.z]), 1.2), c, 0.55 + 0.2 * Math.sin(T * 3 + p.ph));
      this.fx.draw(P.flat, tex("ring"), flatAt(p.x, 0.03, p.z, 0.7, T * 1.5 + p.ph), c, 0.6);
    }
    this.fx.draw(P.flat, tex("goal"), flatAt(ex, 0.015, ez, 1.15, T * 0.8), [0.3, 1.5, 1.25], 0.95);
    const orbAt = compose(M, translate(bx, by, bz));
    this.fx.draw(P.flat, tex("ring"), compose(orbAt, rotY(T * 2.2), rotX(0.5), scale(BALL_R * 3.4)), [1.8, 0.9, 0.25], 0.85);
    this.fx.draw(P.flat, tex("ring"), compose(orbAt, rotY(-T * 1.6 + 2), rotZ(0.9), scale(BALL_R * 2.9)), [1.8, 0.8, 0.2], 0.6);
    this.fx.draw(P.quad, tex("glow"), billboard(eye, f.toWorld([bx, by, bz]), BALL_R * 6.5 * f.pulse), [1.6, 0.75, 0.2], 0.55);

    // Sparks (platform space), dust and embers (world space), light shafts.
    for (const p of s.parts) {
      const k = 1 - p.t / p.life;
      this.sparks.emit(p.x, p.y, p.z, p.c, k, p.s * (0.5 + k));
    }
    this.sparks.flush();
    for (const m of scenery.motes)
      this.dust.emit(m.x + camTarget[0] * 0.4, m.y + Math.sin(T * 0.4 + m.ph) * 0.5, m.z + camTarget[2] * 0.4, rc, 0.25 + 0.25 * Math.sin(T * 1.3 + m.ph), 0.07);
    const ec = rc.map((v) => Math.min(1, v * 1.2)) as RGB;
    for (const m of scenery.embers)
      this.dust.emit(m.x + Math.sin(T * 0.7 + m.ph) * 0.4 + camTarget[0] * 0.5, m.y, m.z + camTarget[2] * 0.5, ec, 0.5 + 0.4 * Math.sin(T * 3 + m.ph), m.s);
    this.dust.flush();
    const shaftColor = [0.55, 0.45, 0.95].map((v, i) => v * (1 - Q.dmg * 0.5) + rc[i] * Q.dmg * 0.6) as RGB;
    for (const sh of scenery.shafts) {
      const x = sh.x + camTarget[0] * 0.6, z = sh.z + camTarget[2] * 0.6;
      this.fx.draw(P.quad, tex("shaft"), rotY(Math.atan2(eye[0] - x, eye[2] - z), sh.w, x, -18, z, 48), shaftColor, sh.a * (0.75 + 0.25 * Math.sin(T * 0.4 + sh.ph)));
    }

    this.fx.end();
    this.rocks.end();
    this.items.end();
  }

  /** Two additive layers of flowing crack light, slotted into the draw order. */
  private crackLight(f: FrameState, s: GameSession, build: PlatformBuild) {
    const Q = s.theme;
    const layers: [RGB, number][] = [
      [Q.rune.map((v) => Math.min(1, v * 1.1)) as RGB, 0.85 * Q.glow + 0.15],
      [Q.rune.map((v) => Math.min(1, v * 0.55 + 0.45)) as RGB, 0.22 * Q.glow + 0.05],
    ];
    build.crackFlow.forEach((m, i) => {
      const u = m.material.uniforms;
      const [c, a] = layers[i];
      u.uColor.value.set(c[0], c[1], c[2]);
      u.uAlpha.value = a;
      u.uTime.value = f.T;
      m.renderOrder = this.order.next();
    });
  }

  private jumpPads(f: FrameState, s: GameSession, flatAt: FlatAt, tex: (k: TextureKey) => Texture) {
    const { T } = f, { layout, jumps } = s, P = this.kit.primitives;
    for (const p of jumps.pits) {
      const x = layout.center(p.x), z = layout.center(p.z);
      this.fx.draw(P.flat, tex("glow"), flatAt(x, -0.6, z, 1.1), [1, 0.4, 0.12], 0.35 + 0.15 * Math.sin(T * 3));
      this.fx.draw(P.flat, tex("pitrim"), flatAt(x, 0.012, z, 1), [1, 0.38, 0.1], 0.75 + 0.25 * Math.sin(T * 4));
      this.fx.draw(P.flat, tex("pitrim"), flatAt(x, -0.35, z, 1), [1, 0.38, 0.1], 0.35);
    }
    for (const a of jumps.pads) {
      const x = layout.center(a.ux), z = layout.center(a.uz), r = Math.atan2(-a.d[1], a.d[0]), c = a.kind === "must" ? MUST_COLOR : SKIP_COLOR;
      this.fx.draw(P.flat, tex("jpad"), flatAt(x, 0.02, z, 0.9, r), c, 0.8 + 0.2 * a.flash);
      for (let k = 0; k < 2; k++) {
        const ph = (T * 1.4 + a.ph + k * 0.5) % 1;
        this.fx.draw(P.flat, tex("jchev"), flatAt(x + a.d[0] * ph * 0.42, 0.03, z + a.d[1] * ph * 0.42, 0.42, r), c, (1 - ph) * 0.85);
      }
      if (a.kind !== "must") this.fx.draw(P.flat, tex("ring"), flatAt(layout.center(a.vx), 0.02, layout.center(a.vz), 0.62, T * 0.5), c, 0.3 + 0.12 * Math.sin(T * 2 + a.ph));
    }
  }

  /** Ground shadow of a falling rock, or the scorch left by lightning (normal blending). */
  private hazardShadow(h: Hazard, flatAt: FlatAt, tex: (k: TextureKey) => Texture) {
    const p = Math.min(1, h.t / h.warn), after = h.t - h.warn, P = this.kit.primitives;
    if (h.type === "rock" && !h.hit) this.fx.draw(P.flat, tex("blob"), flatAt(h.x, 0.02, h.z, h.r * 1.7 * (0.4 + 0.7 * p)), [0.08, 0, 0], 0.3 + 0.65 * p * p, false);
    if (h.type === "bolt" && h.hit) this.fx.draw(P.flat, tex("blob"), flatAt(h.x, 0.02, h.z, h.r * 2.2), [0, 0, 0], 0.75 * Math.max(0, 1 - after / 1.8), false);
  }

  /** Warning rings (faster and redder as impact nears), ion fields and the strike itself. */
  private hazardGlow(h: Hazard, f: FrameState, flatAt: FlatAt, tex: (k: TextureKey) => Texture) {
    const { T, eye } = f, p = Math.min(1, h.t / h.warn), after = h.t - h.warn, P = this.kit.primitives;
    const at = (size: number, rot = 0) => flatAt(h.x, 0.02, h.z, size, rot);
    if (h.type === "rock") {
      if (!h.hit) {
        const beat = 0.55 + 0.45 * Math.sin(T * (5 + 22 * p) * 2);
        this.fx.draw(P.flat, tex("glow"), at(h.r * 1.9 * (1.1 - 0.3 * p)), [1, 0.08, 0.04], (0.25 + 0.75 * p * p) * (0.7 + 0.3 * beat));
        this.fx.draw(P.flat, tex("warnR"), at(h.r * 1.75, T * (0.5 + 2 * p)), [1, 0.18 * (1 - p), 0.06], (0.35 + 0.65 * p) * beat);
      } else this.fx.draw(P.flat, tex("ring"), at(h.r * 2 * (1 + 3 * after)), [1, 0.55, 0.3], 0.8 * (1 - after / 0.9));
      return;
    }
    if (!h.hit) {
      const fl = 0.65 + 0.35 * Math.random();
      this.fx.draw(P.flat, tex("ion"), at(h.r * 2.4, T * (1.5 + 7 * p) + h.rot), [0.45 + 0.4 * p, 0.7 + 0.25 * p, 1], (0.12 + 0.88 * Math.pow(p, 1.4)) * fl);
      this.fx.draw(P.flat, tex("ion"), at(h.r * 1.6, -T * (3 + 9 * p)), [0.8, 0.9, 1], 0.5 * Math.pow(p, 2.5) * fl);
      if (p > 0.7) {
        const w = f.toWorld([h.x, 0, h.z]);
        this.fx.draw(P.quad, tex("shaft"), rotY(Math.atan2(eye[0] - w[0], eye[2] - w[2]), 0.7, w[0], w[1] - 1, w[2], 9), [0.6, 0.8, 1], (p - 0.7) * 1.6 * fl);
      }
    } else if (after < 0.35) {
      const w = f.toWorld([h.x, 0, h.z]), k = 1 - after / 0.35, fl = Math.random() > 0.3 ? 1 : 0.4;
      this.fx.draw(P.quad, tex("rift"), rotY(Math.atan2(eye[0] - w[0], eye[2] - w[2]), 2.2, w[0], w[1], w[2], 15), [0.85, 0.92, 1], k * fl);
      this.fx.draw(P.quad, tex("glow"), billboard(eye, w, 3.2), [0.85, 0.92, 1], 0.9 * k);
    }
  }

  dispose() {
    for (const m of [...this.rocks.meshes, ...this.items.meshes]) {
      this.kit.unregister(m);
      m.removeFromParent();
    }
    for (const m of this.items.meshes) (m.material as Material).dispose();
    this.fx.dispose();
    this.sparks.dispose();
    this.dust.dispose();
  }
}

type FlatAt = (x: number, y: number, z: number, size: number, rot?: number) => Mat4;
const scaleRGB = (c: RGB, k: number) => c.map((v) => v * k) as RGB;
