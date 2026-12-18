/**
 * All three.js objects of one run: the static platform, the orb and exit beacon, the
 * surroundings and the per-frame effects. Created when a maze loads, disposed when the
 * next one replaces it.
 */
import { Mesh, type Group, type Object3D } from "three";
import { BALL_R } from "../../core/layout";
import { compose, fromMat3, rotX, rotY, scale, translate } from "../../core/mat4";
import type { GameSession } from "../../core/session/GameSession";
import type { FrameState } from "../FrameState";
import type { SceneKit } from "../SceneKit";
import { buildPlatform, type PlatformBuild } from "./buildPlatform";
import { RiftEffects } from "./RiftEffects";
import { Scenery } from "./Scenery";

export class RunVisuals {
  readonly build: PlatformBuild;
  private readonly scenery: Scenery;
  private readonly effects: RiftEffects;
  private readonly orb: Mesh;
  private readonly beacon: Mesh;

  constructor(private readonly session: GameSession, private readonly kit: SceneKit, world: Object3D, private readonly platform: Group) {
    const { primitives: P, materials } = kit;
    this.build = buildPlatform(session, kit.textures, P.sphere.attributes.position.count);
    platform.add(this.build.group);
    for (const m of this.build.lit) kit.register(m);

    this.orb = new Mesh(P.sphere, materials.orb);
    this.beacon = new Mesh(P.cube, materials.beacon);
    this.beacon.castShadow = true;
    for (const m of [this.orb, this.beacon]) {
      m.matrixAutoUpdate = false;
      world.add(m);
      kit.register(m);
    }
    this.scenery = new Scenery(session, kit, world);
    this.effects = new RiftEffects(kit, world, platform);
  }

  update(f: FrameState) {
    const s = this.session, { M, T, pulse } = f, [bx, by, bz] = f.ball, [ex, ez] = s.exitPosition();
    this.platform.matrix.fromArray(M);
    this.platform.matrixWorldNeedsUpdate = true;

    // Glowing orb: lava texture, strong emission, rim light; blinks while invulnerable.
    const blink = s.hazards.invul > 0 && Math.sin(T * 40) > 0 ? 0.25 : 1, k = pulse * blink;
    this.kit.materials.orb.emissive.setRGB(1.9 * k, 1.05 * k, 0.4 * k);
    this.orb.matrix.fromArray(compose(M, translate(bx, by, bz), fromMat3(s.ball.R), scale(BALL_R)));
    this.orb.matrixWorldNeedsUpdate = true;
    this.beacon.matrix.fromArray(compose(M, rotY(T * 1.5, 0.2, ex, 0.62 + Math.sin(T * 3) * 0.06, ez), rotX(0.6)));
    this.beacon.matrixWorldNeedsUpdate = true;

    this.scenery.update(f, s);
    this.effects.paint(f, s, this.build, this.scenery);
  }

  dispose() {
    for (const m of [...this.build.lit, this.orb, this.beacon]) this.kit.unregister(m);
    this.build.group.removeFromParent();
    this.orb.removeFromParent();
    this.beacon.removeFromParent();
    this.build.dispose();
    this.scenery.dispose();
    this.effects.dispose();
  }
}
