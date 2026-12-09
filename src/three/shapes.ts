// Target formations for the morphing particle system.
// Every generator returns `count * 3` floats; particle i keeps the same index in
// every formation so the shader can interpolate between them.

export type Rng = () => number;

/** Small deterministic PRNG so every visit renders the same composition. */
export function mulberry32(seed: number): Rng {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function gauss(rng: Rng): number {
  const u = Math.max(rng(), 1e-6);
  return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * rng());
}

const TAU = Math.PI * 2;

/** 01 · SIGNAL — a twisted, broken ribbon ring wrapped in a dust halo. */
export function ribbonRing(count: number, rng: Rng): Float32Array {
  const out = new Float32Array(count * 3);
  const strands = 15;
  const segments = 3;
  const gap = 0.09; // fraction of each segment left empty
  for (let i = 0; i < count; i++) {
    const onRibbon = rng() < 0.55;
    let u = rng() * TAU;
    let x: number, y: number, z: number;
    if (onRibbon) {
      // keep particles out of the gaps between the three ribbon pieces
      const seg = Math.floor((u / TAU) * segments);
      const local = (u / TAU) * segments - seg;
      u = ((seg + gap + local * (1 - 2 * gap)) / segments) * TAU;
      const strand = Math.floor(rng() * strands) / (strands - 1) - 0.5;
      const R = 2.2 + 0.28 * Math.sin(3 * u + 0.6);
      const width = 0.8 + 0.3 * Math.sin(2 * u);
      const twist = 1.5 * u + seg * 0.9;
      const cx = Math.cos(u) * R;
      const cz = Math.sin(u) * R;
      const off = strand * width;
      // ribbon cross-section: rotate between radial and vertical directions
      const radial = Math.cos(twist) * off;
      const vertical = Math.sin(twist) * off;
      x = cx + Math.cos(u) * radial;
      z = cz + Math.sin(u) * radial;
      y = vertical + 0.35 * Math.sin(2 * u);
      x += gauss(rng) * 0.006;
      y += gauss(rng) * 0.006;
    } else {
      const R = 2.2 + gauss(rng) * 0.42;
      x = Math.cos(u) * R;
      z = Math.sin(u) * R;
      y = gauss(rng) * 0.32 + 0.35 * Math.sin(2 * u);
    }
    out[i * 3] = x;
    out[i * 3 + 1] = y;
    out[i * 3 + 2] = z;
  }
  return out;
}

/** 02 · PRICE IN MOTION — a wide vortex disk. The shader spins it differentially. */
export function vortex(count: number, rng: Rng): Float32Array {
  const out = new Float32Array(count * 3);
  for (let i = 0; i < count; i++) {
    const r = 0.6 + Math.pow(rng(), 0.6) * 5.2;
    const a = rng() * TAU;
    out[i * 3] = Math.cos(a) * r;
    out[i * 3 + 1] = gauss(rng) * (0.15 + r * 0.06);
    out[i * 3 + 2] = Math.sin(a) * r;
  }
  return out;
}

interface Graph {
  nodes: [number, number, number][];
  edges: [number, number][];
  weight: number[];
}

/** Particles condensed on nodes and strung along gently curved edges (filaments). */
function sampleGraph(
  count: number,
  rng: Rng,
  g: Graph,
  shares: { node: number; edge: number },
  nodeSigma: number,
  edgeJitter: number,
): Float32Array {
  const out = new Float32Array(count * 3);
  const totalW = g.weight.reduce((s, w) => s + w, 0);
  // each edge bows sideways a little so the web reads as organic filaments
  const bows = g.edges.map(() => [gauss(rng) * 0.18, gauss(rng) * 0.18, gauss(rng) * 0.18]);
  for (let i = 0; i < count; i++) {
    let x: number, y: number, z: number;
    const roll = rng();
    if (roll < shares.node || g.edges.length === 0) {
      let pick = rng() * totalW;
      let n = 0;
      while (n < g.nodes.length - 1 && pick > g.weight[n]) pick -= g.weight[n++];
      const s = nodeSigma * Math.sqrt(g.weight[n]);
      [x, y, z] = g.nodes[n];
      x += gauss(rng) * s;
      y += gauss(rng) * s;
      z += gauss(rng) * s;
    } else if (roll < shares.node + shares.edge) {
      const e = Math.floor(rng() * g.edges.length);
      const [a, b] = g.edges[e];
      const t = rng();
      const A = g.nodes[a];
      const B = g.nodes[b];
      const bow = 4 * t * (1 - t);
      x = A[0] + (B[0] - A[0]) * t + bows[e][0] * bow + gauss(rng) * edgeJitter;
      y = A[1] + (B[1] - A[1]) * t + bows[e][1] * bow + gauss(rng) * edgeJitter;
      z = A[2] + (B[2] - A[2]) * t + bows[e][2] * bow + gauss(rng) * edgeJitter;
    } else {
      // faint dust between structures
      x = gauss(rng) * 4.5;
      y = gauss(rng) * 2.6;
      z = gauss(rng) * 4.5;
    }
    out[i * 3] = x;
    out[i * 3 + 1] = y;
    out[i * 3 + 2] = z;
  }
  return out;
}

type P3 = [number, number, number];
const dist = (a: P3, b: P3) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);

/** Links every node in `ids` to its k nearest neighbours in that set (deduplicated). */
function linkNearest(nodes: P3[], ids: number[], k: number, edges: [number, number][], seen: Set<string>) {
  for (const i of ids) {
    const near = ids
      .filter((j) => j !== i)
      .sort((a, b) => dist(nodes[i], nodes[a]) - dist(nodes[i], nodes[b]))
      .slice(0, k);
    for (const j of near) {
      const key = i < j ? `${i}-${j}` : `${j}-${i}`;
      if (!seen.has(key)) {
        seen.add(key);
        edges.push([i, j]);
      }
    }
  }
}

/** 03 · DATA NODES — a cosmic web: many clusters joined by long filaments. */
export function dataNodes(count: number, rng: Rng): Float32Array {
  const nodes: P3[] = [];
  const weight: number[] = [];
  const edges: [number, number][] = [];
  const seen = new Set<string>();
  const hubs: number[] = [];
  // hubs spread through a flattened volume, kept apart by rejection sampling
  let guard = 0;
  while (hubs.length < 28 && guard++ < 4000) {
    const p: P3 = [(rng() - 0.5) * 10, (rng() - 0.5) * 4.6, (rng() - 0.5) * 10];
    if (Math.hypot(p[0] / 5, p[1] / 2.3, p[2] / 5) > 1) continue;
    if (hubs.some((h) => dist(nodes[h], p) < 1.25)) continue;
    hubs.push(nodes.length);
    nodes.push(p);
    weight.push(5);
  }
  for (const h of hubs) {
    const c = nodes[h];
    const leaves = 6 + Math.floor(rng() * 11);
    const spread = 0.35 + rng() * 0.45;
    let prev = -1;
    for (let k = 0; k < leaves; k++) {
      const p: P3 = [c[0] + gauss(rng) * spread, c[1] + gauss(rng) * spread, c[2] + gauss(rng) * spread];
      const id = nodes.length;
      nodes.push(p);
      weight.push(rng() < 0.2 ? 2 : 1);
      edges.push([h, id]);
      if (prev >= 0 && rng() < 0.4) edges.push([prev, id]);
      prev = id;
    }
  }
  linkNearest(nodes, hubs, 3, edges, seen);
  return sampleGraph(count, rng, { nodes, edges, weight }, { node: 0.34, edge: 0.63 }, 0.045, 0.005);
}

function integrate(
  steps: number,
  dt: number,
  start: P3,
  f: (x: number, y: number, z: number) => P3,
): Float32Array {
  const pts = new Float32Array(steps * 3);
  let [x, y, z] = start;
  for (let i = 0; i < steps + 2000; i++) {
    const [dx, dy, dz] = f(x, y, z);
    x += dx * dt; y += dy * dt; z += dz * dt;
    if (i >= 2000) {
      const j = (i - 2000) * 3;
      pts[j] = x; pts[j + 1] = y; pts[j + 2] = z;
    }
  }
  return pts;
}

/** 04 · NONLINEAR — a Lorenz attractor nested inside a wide Thomas attractor. */
export function lorenz(count: number, rng: Rng): { pos: Float32Array; order: Float32Array } {
  const L = integrate(40000, 0.004, [0.1, 0, 0], (x, y, z) => [10 * (y - x), x * (28 - z) - y, x * y - (8 / 3) * z]);
  const b = 0.19;
  const T = integrate(60000, 0.03, [1.1, 0.2, -0.4], (x, y, z) => [
    Math.sin(y) - b * x,
    Math.sin(z) - b * y,
    Math.sin(x) - b * z,
  ]);
  const pos = new Float32Array(count * 3);
  const order = new Float32Array(count);
  for (let i = 0; i < count; i++) {
    const t = rng();
    const roll = rng();
    let x: number, y: number, z: number, jit: number;
    if (roll < 0.6) {
      const j = Math.floor(t * 39999) * 3;
      const k = 0.12;
      x = L[j] * k; y = (L[j + 2] - 23.5) * k; z = L[j + 1] * k;
      jit = 0.008;
    } else if (roll < 0.94) {
      const j = Math.floor(t * 59999) * 3;
      const k = 1.4;
      x = T[j] * k; y = T[j + 1] * k * 0.7; z = T[j + 2] * k;
      jit = 0.012;
    } else {
      x = gauss(rng) * 3.5; y = gauss(rng) * 2.2; z = gauss(rng) * 3.5;
      jit = 0;
    }
    pos[i * 3] = x + gauss(rng) * jit;
    pos[i * 3 + 1] = y + gauss(rng) * jit;
    pos[i * 3 + 2] = z + gauss(rng) * jit;
    order[i] = t;
  }
  return { pos, order };
}

/** 05 · KNOWLEDGE GRAPH — Obsidian-style: category hubs, topics, and hundreds of notes. */
export function knowledgeGraph(count: number, rng: Rng): Float32Array {
  const hubs = 12;
  const topicsPerHub = 3;
  const notes = 380;
  const topics = hubs * topicsPerHub;
  const n = hubs + topics + notes;
  const P = new Float32Array(n * 3);
  for (let i = 0; i < n * 3; i++) P[i] = (rng() - 0.5) * 8;
  const edges: [number, number][] = [];
  for (let t = 0; t < topics; t++) edges.push([Math.floor(t / topicsPerHub), hubs + t]);
  for (let k = 0; k < notes; k++) {
    const id = hubs + topics + k;
    edges.push([hubs + Math.floor(rng() * topics), id]);
    if (rng() < 0.14) edges.push([id, hubs + topics + Math.floor(rng() * notes)]); // backlinks
  }
  for (let h = 0; h < hubs; h++) {
    edges.push([h, (h + 1) % hubs]);
    if (rng() < 0.5) edges.push([h, (h + 5) % hubs]);
  }

  // force-directed layout (n ≈ 430, run once at load)
  const V = new Float32Array(n * 3);
  const iters = 220;
  for (let it = 0; it < iters; it++) {
    const alpha = 1 - it / iters;
    for (let i = 0; i < n; i++) {
      for (let j = i + 1; j < n; j++) {
        const dx = P[i * 3] - P[j * 3], dy = P[i * 3 + 1] - P[j * 3 + 1], dz = P[i * 3 + 2] - P[j * 3 + 2];
        const d2 = dx * dx + dy * dy + dz * dz + 0.01;
        const f = (0.035 * alpha) / d2;
        V[i * 3] += dx * f; V[i * 3 + 1] += dy * f; V[i * 3 + 2] += dz * f;
        V[j * 3] -= dx * f; V[j * 3 + 1] -= dy * f; V[j * 3 + 2] -= dz * f;
      }
    }
    for (const [a, b] of edges) {
      const dx = P[b * 3] - P[a * 3], dy = P[b * 3 + 1] - P[a * 3 + 1], dz = P[b * 3 + 2] - P[a * 3 + 2];
      const d = Math.sqrt(dx * dx + dy * dy + dz * dz) + 1e-4;
      const rest = a < hubs && b < hubs ? 1.6 : 0.5;
      const f = ((d - rest) * 0.05 * alpha) / d;
      V[a * 3] += dx * f; V[a * 3 + 1] += dy * f; V[a * 3 + 2] += dz * f;
      V[b * 3] -= dx * f; V[b * 3 + 1] -= dy * f; V[b * 3 + 2] -= dz * f;
    }
    for (let i = 0; i < n * 3; i++) {
      V[i] -= P[i] * 0.003 * alpha;
      P[i] += V[i];
      V[i] *= 0.6;
    }
  }
  let maxR = 0;
  for (let i = 0; i < n; i++) maxR = Math.max(maxR, Math.hypot(P[i * 3], P[i * 3 + 1], P[i * 3 + 2]));
  const sc = 4.2 / maxR;
  const nodes: P3[] = [];
  const weight: number[] = [];
  for (let i = 0; i < n; i++) {
    nodes.push([P[i * 3] * sc, P[i * 3 + 1] * sc * 0.85, P[i * 3 + 2] * sc]);
    weight.push(i < hubs ? 4 : i < hubs + topics ? 2 : 1);
  }
  return sampleGraph(count, rng, { nodes, edges, weight }, { node: 0.44, edge: 0.54 }, 0.024, 0.003);
}

/** 06 · UNIVERSE — the closing galaxy ring with spiral arms. */
export function galaxy(count: number, rng: Rng): Float32Array {
  const out = new Float32Array(count * 3);
  for (let i = 0; i < count; i++) {
    const a = rng() * TAU;
    let r: number, y: number;
    const roll = rng();
    if (roll < 0.72) {
      r = 3.0 + gauss(rng) * 0.75;
      y = gauss(rng) * 0.38;
    } else if (roll < 0.92) {
      // two faint spiral arms
      const arm = rng() < 0.5 ? 0 : Math.PI;
      const t = rng();
      r = 1.2 + t * 4.6;
      const ang = arm + t * 4.2;
      out[i * 3] = Math.cos(ang) * r + gauss(rng) * 0.05;
      out[i * 3 + 1] = gauss(rng) * 0.05;
      out[i * 3 + 2] = Math.sin(ang) * r + gauss(rng) * 0.05;
      continue;
    } else {
      r = Math.abs(gauss(rng)) * 1.1;
      y = gauss(rng) * 0.3;
    }
    out[i * 3] = Math.cos(a) * r;
    out[i * 3 + 1] = y;
    out[i * 3 + 2] = Math.sin(a) * r;
  }
  return out;
}
