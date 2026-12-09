// Equation scenes (03 Riemann, 04 Black–Scholes, 05 Hessian).
//
// Each scene is split in two:
//  - the GRAPH, drawn by the main morphing particle field;
//  - the INK (formulas and stack icons), drawn by a separate, denser layer of
//    small sharp stars so the writing stays legible.
// Every particle carries a 0..1 "writing order" the shaders use to reveal the
// scene as it scrolls in.

import type { Rng } from './shapes';
import { zeta } from './math';
import type { Frame } from './layout';
import { siOpenjdk, siPython, siSpringboot, siFastapi, siRedis, siReact, siTailwindcss } from 'simple-icons';

type V3 = [number, number, number];
/** `param` holds two graph coordinates per particle for live highlights (−9 = not on the graph). */
export interface Formation { pos: Float32Array; order: Float32Array; param: Float32Array }
export interface Ink { pos: Float32Array; order: Float32Array; scene: Float32Array; kind: Float32Array }

const FONT = '"Times New Roman", "Liberation Serif", "DejaVu Serif", serif';

function gauss(rng: Rng): number {
  const u = Math.max(rng(), 1e-6);
  return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * rng());
}

// ---------------------------------------------------------- sampling ----

interface Sample { u: Float32Array; v: Float32Array; aspect: number }

/** Draws onto an offscreen canvas and samples `count` lit pixels as (u, v) in 0..1.
 *  `edgeBias` of the samples come from outline pixels, which keeps big filled
 *  shapes (icons) crisp instead of reading as blobs. */
function sampleCanvas(
  w: number,
  h: number,
  draw: (ctx: CanvasRenderingContext2D) => void,
  count: number,
  rng: Rng,
  edgeBias = 0,
): Sample {
  const cv = document.createElement('canvas');
  cv.width = w;
  cv.height = h;
  const ctx = cv.getContext('2d', { willReadFrequently: true })!;
  ctx.fillStyle = '#fff';
  ctx.strokeStyle = '#fff';
  ctx.textBaseline = 'middle';
  draw(ctx);
  const data = ctx.getImageData(0, 0, w, h).data;
  const on = (x: number, y: number) => x >= 0 && y >= 0 && x < w && y < h && data[(y * w + x) * 4 + 3] > 110;
  const lit: number[] = [];
  const edge: number[] = [];
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      if (!on(x, y)) continue;
      const i = y * w + x;
      lit.push(i);
      if (edgeBias > 0 && (!on(x - 1, y) || !on(x + 1, y) || !on(x, y - 1) || !on(x, y + 1))) edge.push(i);
    }
  }
  const u = new Float32Array(count);
  const v = new Float32Array(count);
  for (let k = 0; k < count; k++) {
    const pool = edge.length && rng() < edgeBias ? edge : lit;
    const i = pool.length ? pool[Math.floor(rng() * pool.length)] : 0;
    u[k] = ((i % w) + rng()) / w;
    v[k] = (Math.floor(i / w) + rng()) / h;
  }
  return { u, v, aspect: h / w };
}

/** Orthonormal in-plane axes for a plane with normal `n` (right stays horizontal). */
function planeBasis(n: V3): { r: V3; up: V3 } {
  const l = Math.hypot(...n);
  const nx = n[0] / l, ny = n[1] / l, nz = n[2] / l;
  let rx = nz, rz = -nx;
  const rl = Math.hypot(rx, rz) || 1;
  rx /= rl; rz /= rl;
  return { r: [rx, 0, rz], up: [ny * rz, nz * rx - nx * rz, -ny * rx] };
}

/** Writes a sample onto a plane centred at `c` with normal `n`. */
function placeSample(
  s: Sample,
  width: number,
  c: V3,
  n: V3,
  ink: Ink,
  offset: number,
  scene: number,
  orderOf: (u: number, v: number) => number,
) {
  const { r, up } = planeBasis(n);
  const height = width * s.aspect;
  for (let k = 0; k < s.u.length; k++) {
    const a = (s.u[k] - 0.5) * width;
    const b = (0.5 - s.v[k]) * height;
    const i = offset + k;
    ink.pos[i * 3] = c[0] + r[0] * a + up[0] * b;
    ink.pos[i * 3 + 1] = c[1] + r[1] * a + up[1] * b;
    ink.pos[i * 3 + 2] = c[2] + r[2] * a + up[2] * b;
    ink.order[i] = orderOf(s.u[k], s.v[k]);
    ink.scene[i] = scene;
  }
}

const writing = (from: number, to: number) => (u: number, v: number) => from + (to - from) * (0.62 * v + 0.38 * u);

// ------------------------------------------------------------ helpers ----

function rotY(p: V3, a: number): V3 {
  const c = Math.cos(a), s = Math.sin(a);
  return [c * p[0] + s * p[2], p[1], -s * p[0] + c * p[2]];
}
function rotX(p: V3, a: number): V3 {
  const c = Math.cos(a), s = Math.sin(a);
  return [p[0], c * p[1] - s * p[2], s * p[1] + c * p[2]];
}
const sub = (a: V3, b: V3): V3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const add = (a: V3, b: V3): V3 => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const scale = (a: V3, k: number): V3 => [a[0] * k, a[1] * k, a[2] * k];
const norm = (a: V3): V3 => scale(a, 1 / (Math.hypot(...a) || 1));

function put(out: Float32Array, i: number, p: V3, jitter: number, rng: Rng) {
  out[i * 3] = p[0] + gauss(rng) * jitter;
  out[i * 3 + 1] = p[1] + gauss(rng) * jitter;
  out[i * 3 + 2] = p[2] + gauss(rng) * jitter;
}

/** Splits `count` by fractions; the last bucket takes the rest. */
function budget(count: number, shares: number[]): number[] {
  const out = shares.map((s) => Math.floor(count * s));
  out.push(count - out.reduce((a, b) => a + b, 0));
  return out;
}

/** A deep star field filling the whole frame around the graph. */
export function fieldDust(pos: Float32Array, order: Float32Array, from: number, n: number, rng: Rng) {
  for (let k = 0, i = from; k < n; k++, i++) {
    put(pos, i, [(rng() - 0.5) * 22, (rng() - 0.5) * 13, (rng() - 0.5) * 12 - 1], 0, rng);
    order[i] = rng() * 0.3;
  }
}

/** Camera position and look-at target for each equation scene (shared with timeline). */
export const EQ_CAMERA: { eye: V3; target: V3 }[] = [
  { eye: [1.6, 1.4, 11.0], target: [0.3, 0.2, 0] }, // 03 riemann
  { eye: [-2.2, 1.8, 10.5], target: [0, 0.4, 0] }, // 04 black-scholes
  { eye: [2.0, 2.2, 10.5], target: [0, 0.4, 0] }, // 05 hessian
];
const toEye = (k: number, c: V3) => sub(EQ_CAMERA[k].eye, c);

/** Centres the equation graphs move around (see `common` in shaders.ts). */
export const MOTION = {
  pivot2: [-0.3, 0.5, 0] as V3, // zeta spiral
  axis2: norm(toEye(0, EQ_CAMERA[0].target)), // view axis for the spiral's turn
  pivot3: [-0.4, 0.2, 0.8] as V3, // monte carlo path bundle
  pivot4: [0.4, -1.6, 0] as V3, // hessian saddle
};
/** A point set back behind the graph, so the graph passes in front of it. */
const behind = (k: number, lift: V3, depth = 4): V3 => {
  const t = EQ_CAMERA[k].target;
  return add(add(t, scale(norm(toEye(k, t)), -depth)), lift);
};

// ------------------------------------------------- 03 · RIEMANN ZETA ----

const ZEROS = [14.134725, 21.02204, 25.010858, 30.424876];
const T_MAX = 32;
const ZSTEPS = 1600;

let zetaCache: V3[] | null = null;
function zetaCurve(): V3[] {
  if (!zetaCache) {
    zetaCache = [];
    for (let i = 0; i <= ZSTEPS; i++) {
      const t = (i / ZSTEPS) * T_MAX;
      const [re, im] = zeta(0.5, t);
      zetaCache.push([re, im, t]);
    }
  }
  return zetaCache;
}

/** (Re ζ, Im ζ, t) → world. Large enough to fill the screen, tilted so t reads in depth. */
function zetaPlace(re: number, im: number, t: number): V3 {
  let p: V3 = [re * 2.8 - 2.1, im * 2.8, (t - T_MAX / 2) * 0.2];
  p = rotY(p, 0.5);
  p = rotX(p, 0.14);
  return [p[0] - 0.4, p[1] + 0.5, p[2]];
}

function zetaAt(t: number): V3 {
  const c = zetaCurve();
  const f = Math.min(Math.max(t / T_MAX, 0), 1) * ZSTEPS;
  const a = c[Math.floor(f)];
  const b = c[Math.min(Math.floor(f) + 1, ZSTEPS)];
  const w = f - Math.floor(f);
  return zetaPlace(a[0] + (b[0] - a[0]) * w, a[1] + (b[1] - a[1]) * w, t);
}

/** Main field: ζ(½ + it) for t ∈ [0, 32], its zeros, and the complex plane behind. */
export function riemannGraph(count: number, rng: Rng): Formation {
  const pos = new Float32Array(count * 3);
  const order = new Float32Array(count);
  const param = new Float32Array(count * 2).fill(-9);
  const [nCurve, nZeros, nGrid, nDust] = budget(count, [0.56, 0.04, 0.2]);
  let i = 0;
  for (let k = 0; k < nCurve; k++, i++) {
    const t = rng() * T_MAX;
    put(pos, i, zetaAt(t), 0.012, rng);
    order[i] = 0.3 + 0.7 * (t / T_MAX);
    param[i * 2] = t / T_MAX;
  }
  for (let k = 0; k < nZeros; k++, i++) {
    const z = ZEROS[k % ZEROS.length];
    put(pos, i, zetaAt(z), 0.07, rng);
    order[i] = 0.3 + 0.7 * (z / T_MAX);
  }
  for (let k = 0; k < nGrid; k++, i++) {
    const roll = rng();
    let re: number, im: number;
    if (roll < 0.2) {
      re = -3 + rng() * 7.5; im = 0;
    } else if (roll < 0.32) {
      re = 0; im = -2.8 + rng() * 5.6;
    } else {
      const ring = Math.floor(rng() * 16);
      const r = 0.25 + ring * 0.32;
      const a = rng() * Math.PI * 2;
      re = 1.0 + ring * 0.12 + Math.cos(a) * r; im = Math.sin(a) * r * 0.92;
    }
    put(pos, i, zetaPlace(re, im, 0), 0.014, rng);
    order[i] = rng() * 0.3;
  }
  fieldDust(pos, order, i, nDust, rng);
  return { pos, order, param };
}

// The developer's stack, skewered on the zeta spiral like beads.
// SQL has no single brand mark, so it gets a plain database glyph.
const DB_ICON =
  'M12 2C7.6 2 4 3.3 4 5v14c0 1.7 3.6 3 8 3s8-1.3 8-3V5c0-1.7-3.6-3-8-3zm0 2c3.3 0 5.6.8 6 1-.4.2-2.7 1-6 1S6.4 5.2 6 5c.4-.2 2.7-1 6-1zM6 7.6C7.6 8.5 9.7 9 12 9s4.4-.5 6-1.4V12c-.4.3-2.7 1-6 1s-5.6-.7-6-1V7.6zm0 7c1.6.9 3.7 1.4 6 1.4s4.4-.5 6-1.4V19c-.4.3-2.7 1-6 1s-5.6-.7-6-1v-4.4z';

export const STACK = [
  { name: 'Java', path: siOpenjdk.path },
  { name: 'Python', path: siPython.path },
  { name: 'SQL', path: DB_ICON },
  { name: 'Spring Boot', path: siSpringboot.path },
  { name: 'FastAPI', path: siFastapi.path },
  { name: 'Redis', path: siRedis.path },
  { name: 'React', path: siReact.path },
  { name: 'Tailwind CSS', path: siTailwindcss.path },
];

const TAN = Math.tan((25 * Math.PI) / 180); // fov 50°

/** The view of equation scene `k` as CameraRig frames it: pulled back by
 *  `fit` on portrait screens, with the target shown at (shiftX, liftY).
 *  Without a frame: the 16:10 desktop view. */
interface SceneCam { eye: V3; f: V3; r: V3; u: V3; aspect: number; dist: number }
function basis(f: V3): { r: V3; u: V3 } {
  const r = norm([-f[2], 0, f[0]]);
  return { r, u: [r[1] * f[2] - r[2] * f[1], r[2] * f[0] - r[0] * f[2], r[0] * f[1] - r[1] * f[0]] };
}
function sceneCam(k: number, frame?: Frame): SceneCam {
  const { eye, target } = EQ_CAMERA[k];
  const aspect = frame ? frame.aspect : 1.6;
  const e = add(target, scale(sub(eye, target), frame?.fit ?? 1));
  const dist = Math.hypot(...sub(e, target));
  const b0 = basis(norm(sub(target, e)));
  const look = sub(target, add(scale(b0.r, (frame?.shiftX ?? 0) * dist * TAN * aspect), scale(b0.u, (frame?.liftY ?? 0) * dist * TAN)));
  const f = norm(sub(look, e));
  return { eye: e, f, ...basis(f), aspect, dist };
}
const dot = (a: V3, b: V3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
/** World point → NDC (−1..1 on both axes). */
function project(c: SceneCam, p: V3): [number, number] {
  const d = sub(p, c.eye);
  const z = dot(d, c.f);
  return [dot(d, c.r) / (z * TAN * c.aspect), dot(d, c.u) / (z * TAN)];
}
/** NDC point at view depth `z` → world. */
function unproject(c: SceneCam, x: number, y: number, z: number): V3 {
  return add(add(add(c.eye, scale(c.f, z)), scale(c.r, x * z * TAN * c.aspect)), scale(c.u, y * z * TAN));
}
/** Width of the whole screen at view depth `z`, in world units. */
const screenWidth = (c: SceneCam, z: number) => 2 * z * TAN * c.aspect;

/** Picks where on the spiral to skewer each icon: on screen, clear of the formula,
 *  the star menu and the description card, spread as far apart as possible
 *  (greedy farthest-point), returned in increasing t. */
function iconStops(n: number, avoid: V3, frame?: Frame): number[] {
  const cam = sceneCam(0, frame);
  const tall = frame?.kind === 'tall';
  const [fx, fy] = project(cam, avoid);
  const cand: { t: number; q: [number, number] }[] = [];
  for (let t = 1; t <= 31.6; t += 0.1) {
    const q = project(cam, zetaAt(t));
    if (tall) {
      // portrait: the card sits in the middle (see global.css), so the icons go
      // under it, or in the strip between it and the formula; clear of the edges
      if (Math.abs(q[0]) > 0.6 || q[1] > fy - 0.32 || q[1] < -0.84) continue;
      if (q[1] > -0.42 && q[1] < 0.2) continue;
    } else {
      if (Math.abs(q[0]) > 0.8 || q[1] > 0.4 || q[1] < -0.78) continue; // frame + star menu
      if (Math.abs(q[0]) < 0.36 && q[1] < 0.3 && q[1] > -0.46) continue; // description card (centred)
      if (Math.abs(q[1] - fy) < 0.24 && Math.abs(q[0] - fx) < 0.48) continue; // formula
    }
    cand.push({ t, q });
  }
  const d2 = (a: [number, number], b: [number, number]) => ((a[0] - b[0]) * cam.aspect) ** 2 + (a[1] - b[1]) ** 2;
  const chosen = [cand.reduce((best, c) => (d2(c.q, [fx, fy]) > d2(best.q, [fx, fy]) ? c : best))];
  while (chosen.length < n && chosen.length < cand.length) {
    let best = cand[0], bestD = -1;
    for (const c of cand) {
      const d = Math.min(...chosen.map((q) => d2(c.q, q.q)));
      if (d > bestD) { bestD = d; best = c; }
    }
    chosen.push(best);
  }
  return chosen.map((c) => c.t).sort((a, b) => a - b);
}

/** Where a formula block goes on a portrait screen: a little behind the graph,
 *  at height `y` (NDC), `share` of the screen wide, facing the viewer. */
function tallSpot(k: number, frame: Frame, y: number, share: number): { c: V3; n: V3; width: number } {
  const cam = sceneCam(k, frame);
  const z = cam.dist + 3;
  return { c: unproject(cam, 0, y, z), n: scale(cam.f, -1), width: screenWidth(cam, z) * share };
}

function riemannInk(ink: Ink, from: number, count: number, rng: Rng, frame?: Frame) {
  const [nText, nIcons] = budget(count, [0.46]);
  const text = sampleCanvas(1600, 300, (ctx) => {
    ctx.textAlign = 'center';
    ctx.font = `italic 96px ${FONT}`;
    ctx.fillText('ζ(s) = Σ 1/nˢ = Π (1 − p⁻ˢ)⁻¹', 800, 95);
    ctx.font = `italic 66px ${FONT}`;
    ctx.fillText('ζ(ρ) = 0,  0 < Re ρ < 1   ⇒   Re ρ = ½', 800, 222);
  }, nText, rng);
  // set back behind the spiral; scaled up so it reads at the same size
  const tall = frame?.kind === 'tall' ? tallSpot(0, frame, 0.6, 1.06) : null;
  const back = tall ? tall.c : behind(0, [-0.5, -0.9, 0]);
  placeSample(text, tall ? tall.width : 11.6, back, tall ? tall.n : toEye(0, back), ink, from, 2, writing(0, 0.35));
  const stops = iconStops(STACK.length, back, frame);

  // icons sit on the curve, faces turned between the viewer and the curve's tangent
  let i = from + nText;
  const per = Math.floor(nIcons / STACK.length);
  STACK.forEach((icon, k) => {
    const n = k === STACK.length - 1 ? nIcons - per * (STACK.length - 1) : per;
    const nRing = Math.floor(n * 0.22);
    const t = stops[k];
    const c = zetaAt(t);
    const tan = norm(sub(zetaAt(t + 0.05), zetaAt(t - 0.05)));
    const face = norm(add(scale(norm(toEye(0, c)), 0.85), scale(tan, 0.15)));
    const glyph = sampleCanvas(220, 220, (ctx) => {
      ctx.translate(14, 14);
      ctx.scale(8, 8);
      ctx.fill(new Path2D(icon.path));
    }, n - nRing, rng, 0.55);
    const when = 0.3 + 0.7 * (t / T_MAX);
    placeSample(glyph, 1.3, c, face, ink, i, 2, () => when + rng() * 0.04);
    ink.kind.fill(1, i, i + n - nRing);
    i += n - nRing;
    // a bead ring around the icon, so it reads as threaded onto the curve
    const { r, up } = planeBasis(face);
    for (let q = 0; q < nRing; q++, i++) {
      const a = rng() * Math.PI * 2;
      const rad = 0.92 + gauss(rng) * 0.01;
      ink.pos.set(add(c, add(scale(r, Math.cos(a) * rad), scale(up, Math.sin(a) * rad))), i * 3);
      ink.order[i] = when;
      ink.scene[i] = 2;
      ink.kind[i] = 1;
    }
  });
}

// --------------------------------------------- 04 · BLACK–SCHOLES ----

const BS = { S0: 100, K: 112, mu: 0.08, sigma: 0.3 };
const BS_X = 10.5; // time axis length
const BS_Y = 4.4; // per unit of log-price
const BS_Z = 2.2; // per unit of the depth Brownian component
const BS_SHIFT: V3 = [-1.3, 0.2, 0];
function bsPlace(t: number, logS: number, w: number): V3 {
  let p: V3 = [(t - 0.5) * BS_X, logS * BS_Y, w * BS_Z];
  p = rotY(p, -0.3); // maturity end swings toward the viewer
  return add(p, BS_SHIFT);
}
/** Packs time fraction, in-the-money flag and a stream bucket for the shader. */
const bsParam = (tf: number, itm: boolean, bucket: number) => Math.min(tf, 0.999) + (itm ? 2 : 0) + bucket * 4;

/** Main field: a Monte Carlo bundle of GBM price paths fanning out from S₀,
 *  with the terminal price distribution and the strike K at maturity. */
export function blackScholesGraph(count: number, rng: Rng): Formation {
  const pos = new Float32Array(count * 3);
  const order = new Float32Array(count);
  const param = new Float32Array(count * 2).fill(-9);
  const [nPath, nBars, nCurve, nStrike, nDust] = budget(count, [0.62, 0.08, 0.04, 0.03]);
  const STEPS = 90;
  const nPaths = Math.max(24, Math.min(44, Math.round(nPath / 420)));
  const dt = 1 / STEPS;
  const drift = (BS.mu - 0.5 * BS.sigma * BS.sigma) * dt;
  const vol = BS.sigma * Math.sqrt(dt);
  const logK = Math.log(BS.K / BS.S0);
  const paths: { y: Float32Array; z: Float32Array; itm: boolean; bucket: number }[] = [];
  for (let k = 0; k < nPaths; k++) {
    const y = new Float32Array(STEPS + 1);
    const z = new Float32Array(STEPS + 1);
    for (let s = 1; s <= STEPS; s++) {
      y[s] = y[s - 1] + drift + vol * gauss(rng);
      z[s] = z[s - 1] + Math.sqrt(dt) * gauss(rng);
    }
    paths.push({ y, z, itm: y[STEPS] > logK, bucket: Math.floor(rng() * 8) });
  }
  let i = 0;
  // the paths themselves, sampled continuously along time
  for (let k = 0; k < nPath; k++, i++) {
    const path = paths[k % nPaths];
    const tf = rng();
    const f = tf * STEPS;
    const s = Math.min(Math.floor(f), STEPS - 1);
    const a = f - s;
    const ly = path.y[s] + (path.y[s + 1] - path.y[s]) * a;
    const lz = path.z[s] + (path.z[s + 1] - path.z[s]) * a;
    put(pos, i, bsPlace(tf, ly, lz), 0, rng);
    order[i] = 0.35 + 0.6 * tf;
    param[i * 2] = bsParam(tf, path.itm, path.bucket);
  }
  // terminal distribution: histogram bars of the simulated S_T, standing out past maturity
  const mean = (BS.mu - 0.5 * BS.sigma * BS.sigma);
  const sd = BS.sigma;
  const BINS = 36;
  const lo = mean - 3.2 * sd, hi = mean + 3.2 * sd;
  const hist = new Float32Array(BINS);
  for (const pth of paths) {
    const b = Math.floor(((pth.y[STEPS] - lo) / (hi - lo)) * BINS);
    if (b >= 0 && b < BINS) hist[b]++;
  }
  const pdf = (ly: number) => Math.exp(-0.5 * ((ly - mean) / sd) ** 2);
  // smooth the noisy histogram toward the analytic shape so the bars read cleanly
  const peak = Math.max(...hist) || 1;
  const H = 0.34; // bar height in time units past T
  for (let k = 0; k < nBars; k++, i++) {
    const b = Math.floor(rng() * BINS);
    const ly = lo + ((b + 0.15 + rng() * 0.7) / BINS) * (hi - lo);
    const h = H * (0.55 * pdf(ly) + 0.45 * hist[b] / peak);
    const t = 1 + 0.03 + rng() * h;
    put(pos, i, bsPlace(t, ly, (rng() - 0.5) * 0.12), 0.004, rng);
    order[i] = 0.92 + 0.06 * rng();
    param[i * 2] = bsParam(1, ly > logK, b % 8);
  }
  // the analytic lognormal density as a bright outline over the bars
  for (let k = 0; k < nCurve; k++, i++) {
    const ly = lo + rng() * (hi - lo);
    put(pos, i, bsPlace(1 + 0.03 + H * pdf(ly), ly, 0), 0.006, rng);
    order[i] = 0.95;
    param[i * 2] = bsParam(1, ly > logK, 0);
  }
  // strike K: a dotted line along time and a bar across the depth at maturity
  for (let k = 0; k < nStrike; k++, i++) {
    const across = rng() < 0.45;
    const p = across
      ? bsPlace(1.0, logK, (rng() - 0.5) * 3.6)
      : bsPlace(Math.floor(rng() * 90) / 90 + rng() * 0.004, logK, 0);
    put(pos, i, p, 0.004, rng);
    order[i] = across ? 0.96 : 0.3 + 0.6 * rng();
  }
  fieldDust(pos, order, i, nDust, rng);
  return { pos, order, param };
}

// A tiny math typesetter for the canvas: just enough layout (sub/superscripts,
// stacked fractions, sums with limits, hats, roots) to set the formulas the way
// they read in LaTeX instead of as flat text.
type MathItem =
  | string
  | { sub: string }
  | { sup: string }
  | { subsup: [string, string] }
  | { frac: [string, string] }
  | { sum: [string, string] }
  | { hat: string }
  | { sqrt: string }
  | { big: string };

function mathLine(ctx: CanvasRenderingContext2D, items: MathItem[], cx: number, y: number, size: number) {
  const font = (k: number) => `italic ${Math.round(size * k)}px ${FONT}`;
  const w = (t: string, k: number) => {
    ctx.font = font(k);
    return ctx.measureText(t).width;
  };
  const SM = 0.62;
  const width = (it: MathItem): number => {
    if (typeof it === 'string') return w(it, 1);
    if ('sub' in it) return w(it.sub, SM) + size * 0.04;
    if ('sup' in it) return w(it.sup, SM) + size * 0.04;
    if ('subsup' in it) return Math.max(w(it.subsup[0], SM), w(it.subsup[1], SM)) + size * 0.06;
    if ('frac' in it) return Math.max(w(it.frac[0], 0.72), w(it.frac[1], 0.72)) + size * 0.3;
    if ('sum' in it) return Math.max(w('Σ', 1.45), w(it.sum[0], 0.5), w(it.sum[1], 0.5)) + size * 0.2;
    if ('hat' in it) return w(it.hat, 1);
    if ('sqrt' in it) return w(it.sqrt, 1) + size * 0.62;
    return w(it.big, 1.32);
  };
  let x = cx - items.reduce((acc, it) => acc + width(it), 0) / 2;
  ctx.textAlign = 'left';
  ctx.lineWidth = Math.max(2, size * 0.05);
  const text = (t: string, k: number, tx: number, ty: number) => {
    ctx.font = font(k);
    ctx.fillText(t, tx, ty);
  };
  const line = (x0: number, y0: number, x1: number, y1: number, ...rest: number[]) => {
    ctx.beginPath();
    ctx.moveTo(x0, y0);
    ctx.lineTo(x1, y1);
    for (let i = 0; i < rest.length; i += 2) ctx.lineTo(rest[i], rest[i + 1]);
    ctx.stroke();
  };
  for (const it of items) {
    const iw = width(it);
    if (typeof it === 'string') text(it, 1, x, y);
    else if ('sub' in it) text(it.sub, SM, x, y + size * 0.3);
    else if ('sup' in it) text(it.sup, SM, x + size * 0.04, y - size * 0.36);
    else if ('subsup' in it) {
      text(it.subsup[0], SM, x, y + size * 0.3);
      text(it.subsup[1], SM, x + size * 0.04, y - size * 0.4);
    } else if ('frac' in it) {
      const [n, d] = it.frac;
      const inner = iw - size * 0.3;
      text(n, 0.72, x + size * 0.15 + (inner - w(n, 0.72)) / 2, y - size * 0.4);
      text(d, 0.72, x + size * 0.15 + (inner - w(d, 0.72)) / 2, y + size * 0.42);
      line(x + size * 0.1, y, x + iw - size * 0.1, y);
    } else if ('sum' in it) {
      const [lo, hi] = it.sum;
      const mid = x + iw / 2;
      text('Σ', 1.45, mid - w('Σ', 1.45) / 2, y);
      text(hi, 0.5, mid - w(hi, 0.5) / 2, y - size * 0.92);
      text(lo, 0.5, mid - w(lo, 0.5) / 2, y + size * 0.92);
    } else if ('hat' in it) {
      text(it.hat, 1, x, y);
      const hx = x + iw * 0.55;
      line(hx - size * 0.17, y - size * 0.5, hx, y - size * 0.64, hx + size * 0.17, y - size * 0.5);
    } else if ('sqrt' in it) {
      const tx = x + size * 0.42;
      text(it.sqrt, 1, tx, y);
      const top = y - size * 0.5;
      line(x + size * 0.04, y + size * 0.02, x + size * 0.14, y - size * 0.06, x + size * 0.26, y + size * 0.4, x + size * 0.38, top, tx + w(it.sqrt, 1) + size * 0.06, top);
    } else text(it.big, 1.32, x, y + size * 0.02);
    x += iw;
  }
}

/** Monte Carlo pricing, step by step, matching the path bundle in front of it. */
function blackScholesInk(ink: Ink, from: number, count: number, rng: Rng, frame?: Frame) {
  const tall = frame?.kind === 'tall' ? tallSpot(1, frame, 0.54, 0.94) : null;
  const W = tall ? 1180 : 1600; // portrait crops the empty margins so the lines read larger
  const cx = W / 2;
  const text = sampleCanvas(W, 560, (ctx) => {
    const label = (s: string, y: number) => {
      ctx.textAlign = 'center';
      ctx.font = `italic 40px ${FONT}`;
      ctx.fillText(s, cx, y);
    };
    label('01', 30);
    mathLine(ctx, ['dS', { sub: 't' }, ' = μS', { sub: 't' }, ' dt + σS', { sub: 't' }, ' dW', { sub: 't' }], cx, 100, 60);
    label('02', 196);
    mathLine(ctx, [
      'S', { sub: 'T' }, ' = S', { sub: '0' }, ' exp', { big: '[' }, { big: '(' }, 'μ − ', { frac: ['σ²', '2'] },
      { big: ')' }, 'T + σ', { sqrt: 'T' }, ' Z', { big: ']' },
    ], cx, 280, 60);
    label('03', 390);
    mathLine(ctx, [
      { hat: 'E' }, '[f(S', { sub: 'T' }, ')] = ', { frac: ['1', 'N'] }, { sum: ['i=1', 'N'] },
      ' f(S', { subsup: ['T', '(i)'] }, ')',
    ], cx, 490, 60);
  }, count, rng);
  if (tall) {
    placeSample(text, tall.width, tall.c, tall.n, ink, from, 3, writing(0, 0.4));
    return;
  }
  // set back behind the path bundle; scaled up so it reads at the same size
  const back = behind(1, [0, 2.6, 0]);
  placeSample(text, 12.6, back, toEye(1, back), ink, from, 3, writing(0, 0.4));
}

// ---------------------------------------------------- 05 · HESSIAN ----

/** The (x₁, x₂) slice of f. At x₀ = 0 its Hessian is diag(0.26, −0.26): a saddle, as the ink says. */
const hessF = (x: number, y: number) => 0.13 * (x * x - y * y) + 0.06 * Math.sin(x * 0.9) * Math.cos(y * 0.8);
function hessPlace(x: number, y: number, lift = 0): V3 {
  let p: V3 = [x, hessF(x, y) + lift, y];
  p = rotY(p, 0.7);
  return [p[0] + 0.4, p[1] - 1.6, p[2]];
}

/** Main field: a saddle surface with its principal curvature axes at x₀. */
export function hessianGraph(count: number, rng: Rng): Formation {
  const pos = new Float32Array(count * 3);
  const order = new Float32Array(count);
  const param = new Float32Array(count * 2).fill(-9);
  const [nSurf, nAxes, nDust] = budget(count, [0.72, 0.1]);
  const R = 4.4;
  let i = 0;
  for (let k = 0; k < nSurf; k++, i++) {
    const roll = rng();
    let x: number, y: number;
    if (roll < 0.42) {
      x = -R + rng() * 2 * R; y = -R + (Math.floor(rng() * 21) / 20) * 2 * R;
    } else if (roll < 0.84) {
      x = -R + (Math.floor(rng() * 21) / 20) * 2 * R; y = -R + rng() * 2 * R;
    } else {
      x = -R + rng() * 2 * R; y = -R + rng() * 2 * R;
    }
    put(pos, i, hessPlace(x, y), roll < 0.84 ? 0.008 : 0.03, rng);
    order[i] = 0.35 + 0.65 * (Math.hypot(x, y) / (R * 1.42));
    param[i * 2] = x / R;
    param[i * 2 + 1] = y / R;
  }
  for (let k = 0; k < nAxes; k++, i++) {
    const s = (rng() * 2 - 1) * R;
    const roll = rng();
    const [x, y] = roll < 0.42 ? [s, 0] : roll < 0.84 ? [0, s] : [gauss(rng) * 0.1, gauss(rng) * 0.1];
    put(pos, i, hessPlace(x, y, roll < 0.84 ? 0.02 : 0), 0.008, rng);
    order[i] = 0.35 + 0.65 * Math.abs(s) / R;
    param[i * 2] = x / R;
    param[i * 2 + 1] = y / R;
  }
  fieldDust(pos, order, i, nDust, rng);
  return { pos, order, param };
}

/** Portrait version of the Hessian block: the matrix gets the full width, and
 *  the left-hand side and the slice note go on lines of their own. */
function hessianTallCanvas(ctx: CanvasRenderingContext2D) {
  ctx.textAlign = 'center';
  ctx.font = `italic 50px ${FONT}`;
  ctx.fillText('hᵢⱼ = ∂²f / ∂xⱼ∂xᵢ (x₀)', 580, 40);
  ctx.font = `italic 58px ${FONT}`;
  ctx.fillText('H f(x₀) =', 580, 140);
  const subs = ['₁', '₂', '₃', '₄'];
  const cols = [190, 450, 710, 970];
  const rowsY = [250, 360, 470, 580];
  ctx.font = `italic 44px ${FONT}`;
  for (let r = 0; r < 4; r++) {
    for (let c = 0; c < 4; c++) {
      const s = r === c ? `∂²f/∂x${subs[r]}²` : `∂²f/∂x${subs[c]}∂x${subs[r]}`;
      ctx.fillText(s, cols[c], rowsY[r]);
    }
  }
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.ellipse(62, 415, 40, 210, 0, Math.PI * 0.62, Math.PI * 1.38);
  ctx.stroke();
  ctx.beginPath();
  ctx.ellipse(1098, 415, 40, 210, 0, -Math.PI * 0.38, Math.PI * 0.38);
  ctx.stroke();
  ctx.font = `italic 46px ${FONT}`;
  ctx.fillText('slice f(x₁, x₂, 0, 0):', 580, 715);
  ctx.fillText('λ₁ > 0 > λ₂   ⇒   saddle at x₀', 580, 785);
}

function hessianInk(ink: Ink, from: number, count: number, rng: Rng, frame?: Frame) {
  if (frame?.kind === 'tall') {
    const spot = tallSpot(2, frame, 0.55, 0.8);
    const text = sampleCanvas(1160, 820, hessianTallCanvas, count, rng);
    placeSample(text, spot.width, spot.c, spot.n, ink, from, 4, writing(0, 0.4));
    return;
  }
  // the full 4×4 Hessian, every entry written out
  // The graph is the (x₁, x₂) slice of f through x₀; the last line says so,
  // and names what that slice shows: one positive and one negative eigenvalue.
  const text = sampleCanvas(1700, 720, (ctx) => {
    ctx.textAlign = 'center';
    ctx.font = `italic 50px ${FONT}`;
    ctx.fillText('hᵢⱼ = ∂²f / ∂xⱼ∂xᵢ (x₀)', 850, 40);
    ctx.font = `italic 46px ${FONT}`;
    ctx.fillText('slice f(x₁, x₂, 0, 0):   λ₁ > 0 > λ₂   ⇒   saddle at x₀', 850, 672);
    ctx.font = `italic 64px ${FONT}`;
    ctx.fillText('H f(x₀) =', 200, 345);
    const subs = ['₁', '₂', '₃', '₄'];
    const cols = [580, 850, 1120, 1390];
    const rowsY = [165, 285, 405, 525];
    ctx.font = `italic 42px ${FONT}`;
    for (let r = 0; r < 4; r++) {
      for (let c = 0; c < 4; c++) {
        const s = r === c ? `∂²f/∂x${subs[r]}²` : `∂²f/∂x${subs[c]}∂x${subs[r]}`;
        ctx.fillText(s, cols[c], rowsY[r]);
      }
    }
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.ellipse(445, 345, 48, 230, 0, Math.PI * 0.62, Math.PI * 1.38);
    ctx.stroke();
    ctx.beginPath();
    ctx.ellipse(1525, 345, 48, 230, 0, -Math.PI * 0.38, Math.PI * 0.38);
    ctx.stroke();
  }, count, rng);
  // set back behind the saddle; scaled up so it reads at the same size
  const back = behind(2, [0, 1.8, 0]);
  placeSample(text, 12.8, back, toEye(2, back), ink, from, 4, writing(0, 0.4));
}

// --------------------------------------------------------------- ink ----

/** All formula and icon stars for scenes 03–05 in one buffer. */
export function equationInk(count: number, rng: Rng, frame?: Frame): Ink {
  const ink: Ink = {
    pos: new Float32Array(count * 3),
    order: new Float32Array(count),
    scene: new Float32Array(count),
    kind: new Float32Array(count),
  };
  const [a, b, c] = budget(count, [0.44, 0.26]);
  // only the portrait layout needs its own placement; the others share the desktop one
  const f = frame?.kind === 'tall' ? frame : undefined;
  riemannInk(ink, 0, a, rng, f);
  blackScholesInk(ink, a, b, rng, f);
  hessianInk(ink, a + b, c, rng, f);
  return ink;
}
