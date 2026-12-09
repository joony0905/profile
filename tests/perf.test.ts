import { describe, expect, it } from 'vitest';
import { classifyRenderer, detectTier, FrameBudget } from '../src/three/perf';

describe('classifyRenderer', () => {
  it.each([
    ['Google SwiftShader', 'software'],
    ['ANGLE (Google, Vulkan 1.3.0 (SwiftShader Device (Subzero)), SwiftShader driver)', 'software'],
    ['llvmpipe (LLVM 15.0.7, 256 bits)', 'software'],
    ['Microsoft Basic Render Driver', 'software'],
    ['Mali-G78', 'mobile'],
    ['Adreno (TM) 740', 'mobile'],
    ['ANGLE (NVIDIA, NVIDIA GeForce RTX 4070 Direct3D11 vs_5_0 ps_5_0, D3D11)', 'discrete'],
    ['ANGLE (Apple, ANGLE Metal Renderer: Apple M2 Pro, Unspecified Version)', 'discrete'],
    ['ANGLE (Intel, Intel(R) Arc(TM) A770 Graphics Direct3D11 vs_5_0 ps_5_0, D3D11)', 'discrete'],
    ['AMD Radeon RX 7800 XT', 'discrete'],
    ['ANGLE (Intel, Intel(R) UHD Graphics 620 Direct3D11 vs_5_0 ps_5_0, D3D11)', 'integrated'],
    ['AMD Radeon(TM) Graphics', 'integrated'],
    ['AMD Radeon Vega 8 Graphics', 'integrated'],
    ['Apple GPU', 'unknown'],
    ['', 'unknown'],
  ])('%s → %s', (name, cls) => expect(classifyRenderer(name)).toBe(cls));
});

describe('detectTier', () => {
  it('drops to low for software rendering even on a big screen', () => {
    expect(detectTier({ width: 1920, cores: 16, gpu: 'software' })).toBe('low');
  });
  it('drops to low on phones and very low memory', () => {
    expect(detectTier({ width: 390, cores: 8, gpu: 'discrete' })).toBe('low');
    expect(detectTier({ width: 1440, cores: 8, memoryGB: 2 })).toBe('low');
  });
  it('keeps integrated GPUs at mid', () => {
    expect(detectTier({ width: 1440, cores: 8, gpu: 'integrated' })).toBe('mid');
  });
  it('gives discrete GPUs high', () => {
    expect(detectTier({ width: 1440, cores: 8, gpu: 'discrete' })).toBe('high');
  });
});

describe('FrameBudget', () => {
  const feed = (b: FrameBudget, dt: number, n: number) => {
    const steps: string[] = [];
    for (let i = 0; i < n; i++) {
      const s = b.push(dt);
      if (s) steps.push(s);
    }
    return steps;
  };
  it('does nothing while frames are fast', () => {
    expect(feed(new FrameBudget(), 1 / 60, 1000)).toEqual([]);
  });
  it('steps down dpr → effects → tier while frames stay slow, then stops', () => {
    const b = new FrameBudget();
    expect(feed(b, 1 / 20, 2000)).toEqual(['dpr', 'effects', 'tier']);
    expect(b.done).toBe(true);
  });
  it('stops stepping once a change fixes the frame rate', () => {
    const b = new FrameBudget();
    expect(feed(b, 1 / 20, 130)).toEqual(['dpr']);
    expect(feed(b, 1 / 60, 1000)).toEqual([]);
  });
  it('ignores warm-up frames and long gaps from a hidden tab', () => {
    const b = new FrameBudget();
    expect(feed(b, 0.2, 30)).toEqual([]); // shader compile during warm-up
    expect(feed(b, 2, 500)).toEqual([]); // tab in background
    expect(feed(b, 1 / 60, 200)).toEqual([]);
  });
  it('is not fooled by a few spikes in an otherwise smooth window', () => {
    const b = new FrameBudget();
    const steps: string[] = [];
    for (let i = 0; i < 1000; i++) {
      const s = b.push(i % 10 === 0 ? 0.1 : 1 / 60);
      if (s) steps.push(s);
    }
    expect(steps).toEqual([]);
  });
});
