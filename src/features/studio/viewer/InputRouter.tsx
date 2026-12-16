"use client";

import type { ReactNode } from "react";
import { useFrame, useThree, type RootState, type ThreeEvent } from "@react-three/fiber";
import { Plane, Vector3, type Intersection } from "three";
import type { Vec3 } from "../core/types";
import { useEditor } from "../store/editorStore";
import { toolById } from "../tools/registry";
import type { Hit, Pick, ToolEvent } from "../tools/types";

const CLICK_TOLERANCE_PX = 4;
const ground = new Plane(new Vector3(0, 1, 0), 0);
const scratch = new Vector3();

const toVec3 = (v: Vector3): Vec3 => [v.x, v.y, v.z];

/**
 * Turn the raw, distance-sorted raycast hits into one semantic Hit.
 * An edge wins over the face it borders when both are under the pointer,
 * as in SketchUp, so thin lines stay clickable.
 */
function resolveHit(intersections: Intersection[]): Hit {
  const firstFace = intersections.find((i) => i.object.userData.entity === "face");
  for (const i of intersections) {
    const data = i.object.userData;
    if (data.entity === "edges" && i.index !== undefined) {
      if (!firstFace || i.distance <= firstFace.distance + 0.05) {
        return { kind: "edge", id: data.ids[Math.floor(i.index / 2)], point: toVec3(i.point) };
      }
    }
  }
  if (firstFace) {
    return { kind: "face", id: firstFace.object.userData.id, point: toVec3(firstFace.point) };
  }
  const g = intersections.find((i) => i.object.userData.entity === "ground");
  return g ? { kind: "ground", point: toVec3(g.point) } : { kind: "none" };
}

function makePick(e: ThreeEvent<PointerEvent | MouseEvent>, state: RootState): Pick {
  const { camera, size } = state;
  const project = (p: Vec3): [number, number] => {
    const v = new Vector3(p[0], p[1], p[2]).project(camera);
    return [((v.x + 1) / 2) * size.width, ((1 - v.y) / 2) * size.height];
  };
  return {
    hit: resolveHit(e.intersections),
    ray: { origin: toVec3(e.ray.origin), dir: toVec3(e.ray.direction) },
    screen: [((e.pointer.x + 1) / 2) * size.width, ((1 - e.pointer.y) / 2) * size.height],
    project,
  };
}

function toolEvent(e: ThreeEvent<MouseEvent | PointerEvent>, pick: Pick): ToolEvent {
  return {
    hit: pick.hit,
    pick,
    shift: e.nativeEvent.shiftKey,
    mod: e.nativeEvent.metaKey || e.nativeEvent.ctrlKey,
  };
}

/**
 * The single entry point for pointer input in the studio: wraps the model,
 * resolves hits, and forwards them to the active tool.
 */
export function InputRouter({ children }: { children: ReactNode }) {
  const getState = useThree((s) => s.get);

  // Keep edge picking tolerance roughly constant on screen as the camera zooms.
  useFrame(({ raycaster, camera, controls }) => {
    const target = (controls as { getTarget?: (v: Vector3) => Vector3 } | null)?.getTarget?.(scratch);
    const distance = target ? camera.position.distanceTo(target) : 10;
    raycaster.params.Line.threshold = distance * 0.006;
  });

  return (
    <group
      onPointerMove={(e) => {
        e.stopPropagation();
        const editor = useEditor.getState();
        const pick = makePick(e, getState());
        const tool = toolById[editor.tool];
        const hit = pick.hit;
        const hoverable =
          !editor.toolBusy && (hit.kind === "face" || hit.kind === "edge") && tool.hoverTargets?.includes(hit.kind);
        editor.setHover(hoverable && "id" in hit ? hit.id : null);
        const onGround = e.ray.intersectPlane(ground, scratch.clone());
        editor.setCursor(onGround ? toVec3(onGround) : null);
        tool.onMove?.(toolEvent(e, pick), editor);
      }}
      onPointerLeave={() => {
        const editor = useEditor.getState();
        editor.setHover(null);
        editor.setCursor(null);
      }}
      onClick={(e) => {
        e.stopPropagation();
        if (e.delta > CLICK_TOLERANCE_PX) return; // that was a camera drag
        const editor = useEditor.getState();
        toolById[editor.tool].onClick?.(toolEvent(e, makePick(e, getState())), editor);
      }}
    >
      {children}
      {/* Invisible ground catcher so tools always get a point on the XZ plane. */}
      <mesh rotation-x={-Math.PI / 2} userData={{ entity: "ground" }}>
        <planeGeometry args={[4000, 4000]} />
        <meshBasicMaterial visible={false} />
      </mesh>
    </group>
  );
}
