import * as THREE from 'three';
import { EDGES, LEVEL, NODE, type EdgeDef } from '../data/arena';

export const CABLE_H = 0.5;

export function nodePos(id: string, h = 0): THREE.Vector3 {
  const n = NODE[id];
  return new THREE.Vector3(n.x, LEVEL[n.zone] + h, n.z);
}

function curveOf(e: EdgeDef): THREE.CatmullRomCurve3 {
  const a = nodePos(e.a, CABLE_H);
  const b = nodePos(e.b, CABLE_H);
  const pts = [a];
  if (e.via) {
    const y = Math.max(a.y, b.y) + 0.1;
    for (const [x, z] of e.via) pts.push(new THREE.Vector3(x, e.id === 'mob0' ? (Math.hypot(x, z) > 11.4 ? 1.2 : y) : y, z));
  } else if (Math.abs(a.y - b.y) > 0.1) {
    // Lift the cable over the step between two rings.
    pts.push(a.clone().lerp(b, 0.45).setY(Math.max(a.y, b.y) + 0.12));
  }
  pts.push(b);
  return new THREE.CatmullRomCurve3(pts, false, 'centripetal');
}

const N = 32;
export const CURVES: Record<string, THREE.CatmullRomCurve3> = {};
const LUT: Record<string, THREE.Vector3[]> = {};
for (const e of EDGES) {
  CURVES[e.id] = curveOf(e);
  LUT[e.id] = CURVES[e.id].getSpacedPoints(N);
}

/** Point at fraction u (0–1) along an edge, from a lookup table. */
export function edgePoint(id: string, u: number, out: THREE.Vector3): THREE.Vector3 {
  const lut = LUT[id];
  const f = Math.max(0, Math.min(0.9999, u)) * N;
  const i = Math.floor(f);
  return out.copy(lut[i]).lerp(lut[i + 1], f - i);
}
