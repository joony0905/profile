// Quality tiers: a first guess from the device, then a correction from real frame times.

export type Tier = 'high' | 'mid' | 'low';
export type GpuClass = 'software' | 'mobile' | 'integrated' | 'discrete' | 'unknown';

/** Classifies an (unmasked) WebGL renderer string. */
export function classifyRenderer(renderer: string | null | undefined): GpuClass {
  if (!renderer) return 'unknown';
  const r = renderer.toLowerCase();
  if (/swiftshader|llvmpipe|softpipe|software|basic render|microsoft basic/.test(r)) return 'software';
  // Safari reports a bare "Apple GPU" on Macs and iPhones alike, so that stays unknown
  if (/mali|adreno|powervr|videocore|tegra/.test(r)) return 'mobile';
  if (/\barc\b|nvidia|geforce|quadro|rtx|apple m\d/.test(r)) return 'discrete';
  // AMD APUs report "Radeon Graphics" / "Radeon Vega 8 Graphics"; cards carry a model number
  if (/intel|uhd|iris|radeon(\(tm\))? (vega \d+ )?graphics/.test(r)) return 'integrated';
  if (/radeon/.test(r)) return 'discrete';
  return 'unknown';
}

export interface DeviceHints {
  width: number;
  cores?: number;
  memoryGB?: number; // navigator.deviceMemory (Chromium only)
  gpu?: GpuClass;
}

/** First guess at a tier before any frame has been drawn. */
export function detectTier({ width, cores = 4, memoryGB, gpu = 'unknown' }: DeviceHints): Tier {
  if (gpu === 'software') return 'low';
  if (width < 768 || gpu === 'mobile') return 'low';
  if (memoryGB !== undefined && memoryGB <= 2) return 'low';
  if (gpu === 'discrete' && cores >= 4) return 'high';
  if (gpu === 'integrated' || cores <= 4 || (memoryGB !== undefined && memoryGB <= 4)) return 'mid';
  return 'high';
}

/** Steps taken, in order, while frames stay too slow. */
export const DEGRADE_STEPS = ['dpr', 'effects', 'tier'] as const;
export type DegradeStep = (typeof DEGRADE_STEPS)[number];

/**
 * Watches frame times. Once a full window of frames has a median above the
 * budget, it asks for the next degrade step and starts a fresh window, so
 * each step gets a fair measurement. It only ever steps down, never back up,
 * which keeps quality from flickering.
 */
export class FrameBudget {
  private samples: number[] = [];
  private step = 0;
  private skip: number;
  constructor(
    private budgetMs = 22, // ~45 fps
    private window = 90,
    warmup = 30, // ignore shader compile and first uploads
  ) {
    this.skip = warmup;
  }
  /** Feed one frame's duration in seconds. Returns a step to apply, or null. */
  push(dt: number): DegradeStep | null {
    if (this.step >= DEGRADE_STEPS.length) return null;
    if (this.skip > 0) {
      this.skip--;
      return null;
    }
    // a hidden tab or a breakpoint produces huge gaps; they say nothing about the GPU
    if (dt > 0.5) return null;
    this.samples.push(dt * 1000);
    if (this.samples.length < this.window) return null;
    const sorted = [...this.samples].sort((a, b) => a - b);
    const median = sorted[sorted.length >> 1];
    this.samples = [];
    if (median <= this.budgetMs) return null;
    this.skip = 20; // let the change settle before measuring again
    return DEGRADE_STEPS[this.step++];
  }
  get done() {
    return this.step >= DEGRADE_STEPS.length;
  }
}
