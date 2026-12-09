// Scroll progress → morph value. Kept free of three.js and the scene data so the
// page script can drive the cards on its own when WebGL is unavailable.

export const CHAPTERS = 6; // ring, vortex, riemann, black-scholes, hessian, galaxy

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

/** Opacity of the description card for chapter `k` at morph `m` (1 on its plateau). */
export const cardOpacity = (m: number, k: number) => Math.max(0, 1 - Math.abs(m - k) * 3.2);
