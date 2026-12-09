// Scroll progress → morph value. Kept free of three.js and the scene data so the
// page script can drive the cards on its own when WebGL is unavailable.

/** Particle formations, in order: ring, vortex, riemann, black-scholes, hessian, galaxy. */
export const FORMATIONS = 6;

/** Morph values the page rests on, one per scroll section / card / big star.
 *  The vortex (1) has no stop of its own: it sweeps past while scrolling 0 → 2. */
export const STOPS = [0, 2, 3, 4, 5] as const;
export const SECTIONS = STOPS.length;

const smooth = (t: number) => t * t * (3 - 2 * t);
/** Eases a 0..1 transition; spans that pass through an in-between formation
 *  slow down in the middle so that formation can be seen on the way. */
function ease(t: number, span: number): number {
  const s = smooth(t);
  if (span < 2) return s;
  const a = 0.6; // < 1 keeps it monotone
  return s + (a * Math.sin(2 * Math.PI * s)) / (2 * Math.PI);
}

/** Maps page scroll progress (0..1) to a morph value (0..5): each stop holds
 *  still for a while, then the formations transition to the next stop. */
export function progressToMorph(p: number): number {
  const raw = Math.min(Math.max(p, 0), 1) * (SECTIONS - 1);
  const i = Math.floor(raw);
  if (i >= SECTIONS - 1) return STOPS[SECTIONS - 1];
  const f = raw - i;
  const a = STOPS[i];
  const span = STOPS[i + 1] - a;
  // a longer journey starts sooner so the in-between formation gets time on screen
  const [from, len] = span >= 2 ? [0.18, 0.74] : [0.3, 0.55];
  const t = Math.min(Math.max((f - from) / len, 0), 1);
  return a + span * ease(t, span);
}

/** Index of the stop nearest to morph `m` (the section, card and big star that are active). */
export function stopIndex(m: number): number {
  let best = 0;
  for (let k = 1; k < SECTIONS; k++) if (Math.abs(STOPS[k] - m) < Math.abs(STOPS[best] - m)) best = k;
  return best;
}

/** Opacity of the card for section `k` at morph `m` (1 on its stop). */
export const cardOpacity = (m: number, k: number) => Math.max(0, 1 - Math.abs(m - STOPS[k]) * 3.2);
