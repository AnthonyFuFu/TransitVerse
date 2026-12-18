import { useEffect, useMemo } from "react";
import type { Vec3 } from "../core/types";
import { buildFaceGeometry } from "./buildGeometry";

/**
 * A face's triangulated geometry, rebuilt only when its point *values* change
 * (callers derive fresh arrays every render) and disposed when replaced.
 * The geometry is built from the key itself, so the memo's dependency is honest.
 */
export function useFaceGeometry(outer: readonly Vec3[], holes: readonly (readonly Vec3[])[] = []) {
  const key = JSON.stringify([outer, holes]);
  const geometry = useMemo(() => {
    const [o, h] = JSON.parse(key) as [Vec3[], Vec3[][]];
    return buildFaceGeometry(o, h);
  }, [key]);
  useEffect(() => () => geometry.dispose(), [geometry]);
  return geometry;
}
