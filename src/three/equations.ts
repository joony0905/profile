// Equation scenes: stars that write a formula and draw its graph in 3D.
// Each generator returns positions plus a 0..1 "writing order" (text first, then graph)
// that the shader uses to reveal the scene as it scrolls in.

import type { Rng } from './shapes';
import { zeta, bsCall } from './math';

type V3 = [number, number, number];
export interface Formation { pos: Float32Array; order: Float32Array }

const FONT = '"Times New Roman", "Liberation Serif", "DejaVu Serif", serif';

function gauss(rng: Rng): number {
  const u = Math.max(rng(), 1e-6);
  return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * rng());
}

// ---------------------------------------------------------------- text ----

interface TextSample { u: Float32Array; v: Float32Array; aspect: number }

/** Draws onto an offscreen canvas and samples `count` lit pixels as (u, v) in 0..1. */
function sampleCanvas(
  w: number,
  h: number,
  draw: (ctx: CanvasRenderingContext2D) => void,
  count: number,
  rng: Rng,
): TextSample {
  const cv = document.createElement('canvas');
  cv.width = w;
  cv.height = h;
  const ctx = cv.getContext('2d', { willReadFrequently: true })!;
  ctx.fillStyle = '#fff';
  ctx.strokeStyle = '#fff';
  ctx.textBaseline = 'middle';
  draw(ctx);
  const data = ctx.getImageData(0, 0, w, h).data;
  const lit: number[] = [];
  for (let i = 0; i < w * h; i++) if (data[i * 4 + 3] > 110) lit.push(i);
  const u = new Float32Array(count);
  const v = new Float32Array(count);
  for (let k = 0; k < count; k++) {
    const i = lit.length ? lit[Math.floor(rng() * lit.length)] : 0;
    u[k] = ((i % w) + rng()) / w;
    v[k] = (Math.floor(i / w) + rng()) / h;
  }
  return { u, v, aspect: h / w };
}

/** Places sampled text on a plane centred at `c`, turned to face `eye`. */
function placeText(
  s: TextSample,
  width: number,
  c: V3,
  eye: V3,
  out: Float32Array,
  order: Float32Array,
  offset: number,
  orderSpan: [number, number],
) {
  let nx = eye[0] - c[0], ny = eye[1] - c[1], nz = eye[2] - c[2];
  const nl = Math.hypot(nx, ny, nz);
  nx /= nl; ny /= nl; nz /= nl;
  // right = up × n, up' = n × right
  let rx = nz, ry = 0, rz = -nx;
  const rl = Math.hypot(rx, rz) || 1;
  rx /= rl; rz /= rl;
  const ux = ny * rz - nz * ry, uy = nz * rx - nx * rz, uz = nx * ry - ny * rx;
  const height = width * s.aspect;
  for (let k = 0; k < s.u.length; k++) {
    const a = (s.u[k] - 0.5) * width;
    const b = (0.5 - s.v[k]) * height;
    const i = offset + k;
    out[i * 3] = c[0] + rx * a + ux * b;
    out[i * 3 + 1] = c[1] + ry * a + uy * b;
    out[i * 3 + 2] = c[2] + rz * a + uz * b;
    // written top-to-bottom, left-to-right
    order[i] = orderSpan[0] + (orderSpan[1] - orderSpan[0]) * (0.62 * s.v[k] + 0.38 * s.u[k]);
  }
}

// ------------------------------------------------------------ helpers ----

function rotY(p: V3, a: number): V3 {
  const c = Math.cos(a), s = Math.sin(a);
  return [c * p[0] + s * p[2], p[1], -s * p[0] + c * p[2]];
}
function rotX(p: V3, a: number): V3 {
  const c = Math.cos(a), s = Math.sin(a);
  return [p[0], c * p[1] - s * p[2], s * p[1] + c * p[2]];
}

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

export const TEXT_EYES: V3[] = [
  [2.2, 1.6, 10.5], // 03 riemann
  [-2.2, 1.8, 10.5], // 04 black-scholes
  [2.0, 2.2, 10.5], // 05 hessian
];

// ------------------------------------------------- 03 · RIEMANN ZETA ----

const ZEROS = [14.134725, 21.02204, 25.010858, 30.424876];

/** ζ(½ + it) for t ∈ [0, 32] traced in 3D (Re, Im, t), plus the formula in stars. */
export function riemann(count: number, rng: Rng): Formation {
  const pos = new Float32Array(count * 3);
  const order = new Float32Array(count);
  const [nText, nCurve, nZeros, nGrid, nDust] = budget(count, [0.3, 0.42, 0.05, 0.17]);

  const text = sampleCanvas(1600, 300, (ctx) => {
    ctx.textAlign = 'center';
    ctx.font = `italic 92px ${FONT}`;
    ctx.fillText('ζ(s) = Σ 1/nˢ = Π (1 − p⁻ˢ)⁻¹', 800, 95);
    ctx.font = `italic 64px ${FONT}`;
    ctx.fillText('ζ(ρ) = 0   ⇒   Re(ρ) = ½', 800, 220);
  }, nText, rng);
  placeText(text, 8.2, [0, 3.15, 0], TEXT_EYES[0], pos, order, 0, [0, 0.45]);

  // the graph: x = Re ζ, y = Im ζ, z = t, tilted so the t-axis reads in depth
  const tMax = 32;
  const steps = 1600;
  const curve: V3[] = [];
  for (let i = 0; i <= steps; i++) {
    const t = (i / steps) * tMax;
    const [re, im] = zeta(0.5, t);
    curve.push([re, im, t]);
  }
  const place = (re: number, im: number, t: number): V3 => {
    let p: V3 = [re * 1.25 - 0.7, im * 1.25, (t - tMax / 2) * 0.16];
    p = rotY(p, 0.62);
    p = rotX(p, 0.18);
    return [p[0] + 0.6, p[1] - 0.9, p[2]];
  };
  let i = nText;
  for (let k = 0; k < nCurve; k++, i++) {
    const f = rng() * steps;
    const a = curve[Math.floor(f)];
    const b = curve[Math.min(Math.floor(f) + 1, steps)];
    const w = f - Math.floor(f);
    put(pos, i, place(a[0] + (b[0] - a[0]) * w, a[1] + (b[1] - a[1]) * w, a[2] + (b[2] - a[2]) * w), 0.008, rng);
    order[i] = 0.45 + 0.55 * (f / steps);
  }
  // the zeros: bright knots where the curve passes through the origin
  for (let k = 0; k < nZeros; k++, i++) {
    const z = ZEROS[k % ZEROS.length];
    put(pos, i, place(0, 0, z), 0.035, rng);
    order[i] = 0.45 + 0.55 * (z / tMax);
  }
  // the complex plane behind: axes and eccentric circles (after the reference plate)
  for (let k = 0; k < nGrid; k++, i++) {
    const roll = rng();
    let re: number, im: number;
    if (roll < 0.25) {
      re = -2.2 + rng() * 5.4; im = 0;
    } else if (roll < 0.4) {
      re = 0; im = -2.2 + rng() * 4.4;
    } else {
      const ring = Math.floor(rng() * 11);
      const r = 0.25 + ring * 0.3;
      const cx = 1.0 + ring * 0.12;
      const a = rng() * Math.PI * 2;
      re = cx + Math.cos(a) * r; im = Math.sin(a) * r * 0.92;
    }
    put(pos, i, place(re, im, 0), 0.01, rng);
    order[i] = 0.4 + rng() * 0.2;
  }
  for (let k = 0; k < nDust; k++, i++) {
    put(pos, i, [gauss(rng) * 4.5, gauss(rng) * 2.6, gauss(rng) * 3], 0, rng);
    order[i] = rng();
  }
  return { pos, order };
}

// --------------------------------------------- 04 · BLACK–SCHOLES ----

/** The derivation written in stars above the call-price surface C(S, τ). */
export function blackScholes(count: number, rng: Rng): Formation {
  const pos = new Float32Array(count * 3);
  const order = new Float32Array(count);
  const [nText, nSurf, nPayoff, nDust] = budget(count, [0.38, 0.48, 0.07]);

  const text = sampleCanvas(1600, 520, (ctx) => {
    ctx.textAlign = 'center';
    const rows: [string, number][] = [
      ['dS = μS dt + σS dW', 50],
      ['dV = (∂V/∂t + ½σ²S² ∂²V/∂S²) dt + (∂V/∂S) dS', 50],
      ['Π = V − ΔS,   Δ = ∂V/∂S   ⇒   dΠ = rΠ dt', 50],
      ['∂V/∂t + ½σ²S² ∂²V/∂S² + rS ∂V/∂S − rV = 0', 66],
      ['C = S·N(d₁) − K e⁻ʳᵀ N(d₂)', 54],
    ];
    let y = 52;
    for (const [s, size] of rows) {
      ctx.font = `italic ${size}px ${FONT}`;
      ctx.fillText(s, 800, y);
      y += size * 1.75;
    }
  }, nText, rng);
  placeText(text, 8.4, [0, 2.65, 0], TEXT_EYES[1], pos, order, 0, [0, 0.5]);

  const K = 100, r = 0.03, sigma = 0.28;
  const place = (S: number, tau: number): V3 => {
    const C = bsCall(S, K, r, sigma, tau);
    let p: V3 = [((S - 100) / 45) * 3.3, (C / 48) * 3.4, (tau - 0.5) * 4.0];
    p = rotY(p, -0.6);
    p = rotX(p, 0.62); // tip the far (long-dated) edge up so the surface faces the viewer
    return [p[0] - 0.2, p[1] - 1.5, p[2]];
  };
  let i = nText;
  for (let k = 0; k < nSurf; k++, i++) {
    const roll = rng();
    let S: number, tau: number;
    if (roll < 0.4) {
      S = 55 + rng() * 90; tau = Math.floor(rng() * 13) / 12;
    } else if (roll < 0.8) {
      S = 55 + (Math.floor(rng() * 16) / 15) * 90; tau = rng();
    } else {
      S = 55 + rng() * 90; tau = rng();
    }
    put(pos, i, place(S, Math.max(tau, 0.002)), roll < 0.8 ? 0.006 : 0.02, rng);
    order[i] = 0.5 + 0.5 * tau;
  }
  // the payoff max(S − K, 0) at expiry, drawn bright
  for (let k = 0; k < nPayoff; k++, i++) {
    const S = 55 + rng() * 90;
    put(pos, i, place(S, 0), 0.01, rng);
    order[i] = 0.5;
  }
  for (let k = 0; k < nDust; k++, i++) {
    put(pos, i, [gauss(rng) * 4.5, gauss(rng) * 2.6, gauss(rng) * 3], 0, rng);
    order[i] = rng();
  }
  return { pos, order };
}

// ---------------------------------------------------- 05 · HESSIAN ----

/** The Hessian matrix written in stars above a saddle surface and its principal axes. */
export function hessian(count: number, rng: Rng): Formation {
  const pos = new Float32Array(count * 3);
  const order = new Float32Array(count);
  const [nText, nSurf, nAxes, nDust] = budget(count, [0.38, 0.46, 0.09]);

  const text = sampleCanvas(1600, 560, (ctx) => {
    ctx.textAlign = 'center';
    ctx.font = `italic 50px ${FONT}`;
    ctx.fillText('hᵢⱼ = ∂²f / ∂xⱼ∂xᵢ (x₀)', 800, 40);
    ctx.font = `italic 64px ${FONT}`;
    ctx.fillText('H f(x₀) =', 250, 330);
    const cols = [560, 830, 1060, 1300];
    const rowsY = [160, 270, 375, 480];
    const cells = [
      ['∂²f/∂x₁²', '∂²f/∂x₂∂x₁', '…', '∂²f/∂xₙ∂x₁'],
      ['∂²f/∂x₁∂x₂', '∂²f/∂x₂²', '…', '∂²f/∂xₙ∂x₂'],
      ['⋮', '', '', '⋮'],
      ['∂²f/∂x₁∂xₙ', '…', '…', '∂²f/∂xₙ²'],
    ];
    ctx.font = `italic 50px ${FONT}`;
    cells.forEach((row, r) => row.forEach((c, k) => c && ctx.fillText(c, cols[k], rowsY[r])));
    // matrix brackets
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.ellipse(470, 320, 46, 210, 0, Math.PI * 0.62, Math.PI * 1.38);
    ctx.stroke();
    ctx.beginPath();
    ctx.ellipse(1390, 320, 46, 210, 0, -Math.PI * 0.38, Math.PI * 0.38);
    ctx.stroke();
  }, nText, rng);
  placeText(text, 8.4, [0, 3.0, 0], TEXT_EYES[2], pos, order, 0, [0, 0.5]);

  const f = (x: number, y: number) => 0.2 * (x * x - y * y) + 0.05 * Math.sin(x * 1.3) * Math.cos(y * 1.1);
  const place = (x: number, y: number, lift = 0): V3 => {
    let p: V3 = [x, f(x, y) + lift, y];
    p = rotY(p, 0.7);
    return [p[0] + 0.4, p[1] - 1.3, p[2]];
  };
  const R = 2.7;
  let i = nText;
  for (let k = 0; k < nSurf; k++, i++) {
    const roll = rng();
    let x: number, y: number;
    if (roll < 0.42) {
      x = -R + rng() * 2 * R; y = -R + (Math.floor(rng() * 15) / 14) * 2 * R;
    } else if (roll < 0.84) {
      x = -R + (Math.floor(rng() * 15) / 14) * 2 * R; y = -R + rng() * 2 * R;
    } else {
      x = -R + rng() * 2 * R; y = -R + rng() * 2 * R;
    }
    put(pos, i, place(x, y), roll < 0.84 ? 0.006 : 0.02, rng);
    order[i] = 0.5 + 0.5 * (Math.hypot(x, y) / (R * 1.42));
  }
  // principal curvature directions at x₀: eigenvectors of H (up along x, down along y)
  for (let k = 0; k < nAxes; k++, i++) {
    const s = (rng() * 2 - 1) * R;
    const roll = rng();
    const p = roll < 0.42 ? place(s, 0, 0.02) : roll < 0.84 ? place(0, s, 0.02) : place(gauss(rng) * 0.08, gauss(rng) * 0.08);
    put(pos, i, p, 0.006, rng);
    order[i] = 0.5 + 0.5 * Math.abs(s) / R;
  }
  for (let k = 0; k < nDust; k++, i++) {
    put(pos, i, [gauss(rng) * 4.5, gauss(rng) * 2.6, gauss(rng) * 3], 0, rng);
    order[i] = rng();
  }
  return { pos, order };
}
