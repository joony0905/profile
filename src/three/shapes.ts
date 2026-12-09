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

/** Particles condensed on nodes and spread along edges of a graph. */
function sampleGraph(
  count: number,
  rng: Rng,
  g: Graph,
  nodeShare: number,
  nodeSigma: number,
  edgeJitter: number,
): Float32Array {
  const out = new Float32Array(count * 3);
  const totalW = g.weight.reduce((s, w) => s + w, 0);
  for (let i = 0; i < count; i++) {
    let x: number, y: number, z: number;
    const roll = rng();
    if (roll < nodeShare || g.edges.length === 0) {
      // weighted node pick (hubs get more particles)
      let pick = rng() * totalW;
      let n = 0;
      while (n < g.nodes.length - 1 && pick > g.weight[n]) pick -= g.weight[n++];
      const s = nodeSigma * Math.sqrt(g.weight[n]);
      [x, y, z] = g.nodes[n];
      x += gauss(rng) * s;
      y += gauss(rng) * s;
      z += gauss(rng) * s;
    } else if (roll < 0.94) {
      const [a, b] = g.edges[Math.floor(rng() * g.edges.length)];
      const t = rng();
      const A = g.nodes[a];
      const B = g.nodes[b];
      x = A[0] + (B[0] - A[0]) * t + gauss(rng) * edgeJitter;
      y = A[1] + (B[1] - A[1]) * t + gauss(rng) * edgeJitter;
      z = A[2] + (B[2] - A[2]) * t + gauss(rng) * edgeJitter;
    } else {
      // ambient dust
      x = gauss(rng) * 3.5;
      y = gauss(rng) * 2.2;
      z = gauss(rng) * 3.5;
    }
    out[i * 3] = x;
    out[i * 3 + 1] = y;
    out[i * 3 + 2] = z;
  }
  return out;
}

/** 03 · DATA NODES — five clusters (Frontend, Backend, Data, AI, Infra). */
export function dataNodes(count: number, rng: Rng): Float32Array {
  const clusters = 5;
  const nodes: [number, number, number][] = [];
  const weight: number[] = [];
  const edges: [number, number][] = [];
  const centers: [number, number, number][] = [];
  for (let c = 0; c < clusters; c++) {
    const a = (c / clusters) * TAU + 0.3;
    centers.push([Math.cos(a) * 2.6, (c % 2 ? 0.7 : -0.6), Math.sin(a) * 2.6]);
  }
  centers.forEach((ctr) => {
    const hub = nodes.length;
    nodes.push(ctr);
    weight.push(4);
    const leaves = 7 + Math.floor(rng() * 4);
    for (let k = 0; k < leaves; k++) {
      const p: [number, number, number] = [
        ctr[0] + gauss(rng) * 0.75,
        ctr[1] + gauss(rng) * 0.75,
        ctr[2] + gauss(rng) * 0.75,
      ];
      nodes.push(p);
      weight.push(1);
      edges.push([hub, nodes.length - 1]);
      if (k > 0 && rng() < 0.35) edges.push([nodes.length - 2, nodes.length - 1]);
    }
  });
  // connect hubs to each other (they are at known indices after build)
  const hubs = nodes.map((_, i) => i).filter((i) => weight[i] === 4);
  for (let h = 0; h < hubs.length; h++) {
    edges.push([hubs[h], hubs[(h + 1) % hubs.length]]);
    edges.push([hubs[h], hubs[(h + 2) % hubs.length]]);
  }
  return sampleGraph(count, rng, { nodes, edges, weight }, 0.45, 0.07, 0.012);
}

/** 04 · NONLINEAR — samples along a Lorenz attractor trajectory. */
export function lorenz(count: number, rng: Rng): { pos: Float32Array; order: Float32Array } {
  const steps = 24000;
  const pts = new Float32Array(steps * 3);
  let x = 0.1, y = 0, z = 0;
  const dt = 0.005, s = 10, r = 28, b = 8 / 3;
  for (let i = 0; i < 1500; i++) {
    const dx = s * (y - x), dy = x * (r - z) - y, dz = x * y - b * z;
    x += dx * dt; y += dy * dt; z += dz * dt;
  }
  for (let i = 0; i < steps; i++) {
    const dx = s * (y - x), dy = x * (r - z) - y, dz = x * y - b * z;
    x += dx * dt; y += dy * dt; z += dz * dt;
    pts[i * 3] = x; pts[i * 3 + 1] = y; pts[i * 3 + 2] = z;
  }
  const pos = new Float32Array(count * 3);
  const order = new Float32Array(count);
  const k = 0.13;
  for (let i = 0; i < count; i++) {
    const t = rng();
    const j = Math.floor(t * (steps - 1));
    const onCurve = rng() < 0.9;
    const jit = onCurve ? 0.012 : 0.35;
    // centre the attractor (z mean ~ 23.5) and lay it on its side
    pos[i * 3] = pts[j * 3] * k + gauss(rng) * jit;
    pos[i * 3 + 1] = (pts[j * 3 + 2] - 23.5) * k + gauss(rng) * jit;
    pos[i * 3 + 2] = pts[j * 3 + 1] * k + gauss(rng) * jit;
    order[i] = t;
  }
  return { pos, order };
}

/** 05 · KNOWLEDGE GRAPH — Obsidian-style force layout: category hubs + posts. */
export function knowledgeGraph(count: number, rng: Rng): Float32Array {
  const hubs = 8; // blog categories
  const posts = 150;
  const n = hubs + posts;
  const P = new Float32Array(n * 3);
  for (let i = 0; i < n * 3; i++) P[i] = (rng() - 0.5) * 6;
  const edges: [number, number][] = [];
  for (let p = hubs; p < n; p++) {
    const h = Math.floor(rng() * hubs);
    edges.push([h, p]);
    if (rng() < 0.18) edges.push([p, hubs + Math.floor(rng() * posts)]); // cross-reference
  }
  for (let h = 0; h < hubs; h++) if (rng() < 0.6) edges.push([h, (h + 3) % hubs]);

  // tiny force-directed layout (n is small, O(n^2) is fine at load)
  const V = new Float32Array(n * 3);
  for (let it = 0; it < 260; it++) {
    const alpha = 1 - it / 260;
    for (let i = 0; i < n; i++) {
      for (let j = i + 1; j < n; j++) {
        const dx = P[i * 3] - P[j * 3], dy = P[i * 3 + 1] - P[j * 3 + 1], dz = P[i * 3 + 2] - P[j * 3 + 2];
        const d2 = dx * dx + dy * dy + dz * dz + 0.01;
        const f = (0.06 * alpha) / d2;
        V[i * 3] += dx * f; V[i * 3 + 1] += dy * f; V[i * 3 + 2] += dz * f;
        V[j * 3] -= dx * f; V[j * 3 + 1] -= dy * f; V[j * 3 + 2] -= dz * f;
      }
    }
    for (const [a, b] of edges) {
      const dx = P[b * 3] - P[a * 3], dy = P[b * 3 + 1] - P[a * 3 + 1], dz = P[b * 3 + 2] - P[a * 3 + 2];
      const d = Math.sqrt(dx * dx + dy * dy + dz * dz) + 1e-4;
      const f = ((d - 0.75) * 0.04 * alpha) / d;
      V[a * 3] += dx * f; V[a * 3 + 1] += dy * f; V[a * 3 + 2] += dz * f;
      V[b * 3] -= dx * f; V[b * 3 + 1] -= dy * f; V[b * 3 + 2] -= dz * f;
    }
    for (let i = 0; i < n * 3; i++) {
      V[i] -= P[i] * 0.004 * alpha; // gravity to centre
      P[i] += V[i];
      V[i] *= 0.6;
    }
  }
  // normalise to radius ~3.4
  let maxR = 0;
  for (let i = 0; i < n; i++) maxR = Math.max(maxR, Math.hypot(P[i * 3], P[i * 3 + 1], P[i * 3 + 2]));
  const sc = 3.4 / maxR;
  const nodes: [number, number, number][] = [];
  const weight: number[] = [];
  for (let i = 0; i < n; i++) {
    nodes.push([P[i * 3] * sc, P[i * 3 + 1] * sc * 0.8, P[i * 3 + 2] * sc]);
    weight.push(i < hubs ? 3 : 1);
  }
  return sampleGraph(count, rng, { nodes, edges, weight }, 0.5, 0.045, 0.005);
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
