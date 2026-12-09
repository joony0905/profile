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

/** A deep star field that fills the frame around a formation. */
function field(rng: Rng, out: Float32Array, i: number, sx = 22, sy = 13, sz = 12) {
  out[i * 3] = (rng() - 0.5) * sx;
  out[i * 3 + 1] = (rng() - 0.5) * sy;
  out[i * 3 + 2] = (rng() - 0.5) * sz;
}

/** 01 · SIGNAL — a twisted, broken ribbon ring wrapped in a dust halo. */
export function ribbonRing(count: number, rng: Rng): Float32Array {
  const out = new Float32Array(count * 3);
  const strands = 15;
  const segments = 3;
  const gap = 0.09; // fraction of each segment left empty
  for (let i = 0; i < count; i++) {
    if (rng() < 0.16) {
      field(rng, out, i, 20, 10, 20);
      continue;
    }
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
      const R = 2.2 + gauss(rng) * 0.6;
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
    const r = 0.6 + Math.pow(rng(), 0.6) * 6.4;
    const a = rng() * TAU;
    out[i * 3] = Math.cos(a) * r;
    out[i * 3 + 1] = gauss(rng) * (0.15 + r * 0.06);
    out[i * 3 + 2] = Math.sin(a) * r;
  }
  return out;
}

/** 06 · UNIVERSE — the closing galaxy ring with spiral arms. */
export function galaxy(count: number, rng: Rng): Float32Array {
  const out = new Float32Array(count * 3);
  for (let i = 0; i < count; i++) {
    if (rng() < 0.14) {
      field(rng, out, i, 26, 12, 22);
      continue;
    }
    const a = rng() * TAU;
    let r: number, y: number;
    const roll = rng();
    if (roll < 0.72) {
      r = 4.4 + gauss(rng) * 1.1;
      y = gauss(rng) * 0.5;
    } else if (roll < 0.92) {
      // two faint spiral arms
      const arm = rng() < 0.5 ? 0 : Math.PI;
      const t = rng();
      r = 1.6 + t * 6.8;
      const ang = arm + t * 4.2;
      out[i * 3] = Math.cos(ang) * r + gauss(rng) * 0.05;
      out[i * 3 + 1] = gauss(rng) * 0.05;
      out[i * 3 + 2] = Math.sin(ang) * r + gauss(rng) * 0.05;
      continue;
    } else {
      r = Math.abs(gauss(rng)) * 1.6;
      y = gauss(rng) * 0.3;
    }
    out[i * 3] = Math.cos(a) * r;
    out[i * 3 + 1] = y;
    out[i * 3 + 2] = Math.sin(a) * r;
  }
  return out;
}
