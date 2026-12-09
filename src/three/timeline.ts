// Scroll → chapter timeline. Pure functions so they are easy to tune.
import { EQ_CAMERA } from './equations';

export const CHAPTERS = 6; // ring, vortex, nodes, nonlinear, graph, galaxy

/** Maps page scroll progress (0..1) to a morph value (0..5) with plateaus,
 *  so each formation holds still for a while before the next transition. */
export function progressToMorph(p: number): number {
  const raw = Math.min(Math.max(p, 0), 1) * (CHAPTERS - 1);
  const i = Math.floor(raw);
  if (i >= CHAPTERS - 1) return CHAPTERS - 1;
  const f = raw - i;
  const t = Math.min(Math.max((f - 0.3) / 0.55, 0), 1);
  return i + t * t * (3 - 2 * t);
}

type V3 = [number, number, number];

/** Camera position and look-at target per formation. */
export const CAMERA_KEYS: V3[] = [
  [0, 4.6, 4.4], // 01 signal ring, oblique like the reference
  [0, 7.2, 2.2], // 02 vortex from above
  EQ_CAMERA[0].eye, // 03 riemann zeta
  EQ_CAMERA[1].eye, // 04 black-scholes
  EQ_CAMERA[2].eye, // 05 hessian
  [0, 3.4, 9.4], // 06 galaxy wide
];
export const TARGET_KEYS: V3[] = [
  [0, 0, 0],
  [0, 0, 0],
  EQ_CAMERA[0].target,
  EQ_CAMERA[1].target,
  EQ_CAMERA[2].target,
  [0, 0, 0],
];

function lerpKeys(keys: V3[], m: number, out: V3): V3 {
  const i = Math.min(Math.floor(m), CHAPTERS - 2);
  const f = Math.min(Math.max(m - i, 0), 1);
  const s = f * f * (3 - 2 * f);
  const a = keys[i];
  const b = keys[i + 1];
  out[0] = a[0] + (b[0] - a[0]) * s;
  out[1] = a[1] + (b[1] - a[1]) * s;
  out[2] = a[2] + (b[2] - a[2]) * s;
  return out;
}

export const cameraAt = (m: number, out: V3) => lerpKeys(CAMERA_KEYS, m, out);
export const targetAt = (m: number, out: V3) => lerpKeys(TARGET_KEYS, m, out);
