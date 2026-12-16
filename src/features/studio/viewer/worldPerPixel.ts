import { MathUtils, type Camera, type OrthographicCamera, type PerspectiveCamera, type Vector3 } from "three";

/**
 * World units covered by one screen pixel at a point — the scale for anything
 * that should look the same size on screen (snap dots, pick tolerance), for
 * perspective cameras (grows with distance) and orthographic ones (set by zoom).
 */
export function worldPerPixel(camera: Camera, viewportHeight: number, at: Vector3): number {
  if ((camera as OrthographicCamera).isOrthographicCamera) {
    const o = camera as OrthographicCamera;
    return (o.top - o.bottom) / o.zoom / viewportHeight;
  }
  const p = camera as PerspectiveCamera;
  const distance = at.distanceTo(p.position);
  return (2 * distance * Math.tan(MathUtils.degToRad(p.fov / 2))) / p.zoom / viewportHeight;
}
