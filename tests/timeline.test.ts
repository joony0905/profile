import { describe, expect, it } from 'vitest';
import { progressToMorph, cardOpacity, stopIndex, STOPS, SECTIONS, FORMATIONS } from '../src/three/progress';
import { cameraAt, targetAt, CAMERA_KEYS, TARGET_KEYS } from '../src/three/timeline';

type V3 = [number, number, number];
const v = (): V3 => [0, 0, 0];
const at = (k: number) => k / (SECTIONS - 1); // scroll progress of section k

describe('progressToMorph', () => {
  it('maps the ends of the page to the first and last stop', () => {
    expect(progressToMorph(0)).toBe(0);
    expect(progressToMorph(1)).toBe(FORMATIONS - 1);
  });
  it('clamps out-of-range progress (overscroll, rubber-banding)', () => {
    expect(progressToMorph(-0.2)).toBe(0);
    expect(progressToMorph(1.3)).toBe(FORMATIONS - 1);
  });
  it('is monotone non-decreasing', () => {
    let prev = -1;
    for (let i = 0; i <= 4000; i++) {
      const m = progressToMorph(i / 4000);
      expect(m).toBeGreaterThanOrEqual(prev - 1e-12);
      prev = m;
    }
  });
  it('lands exactly on each stop at its section boundary and holds there', () => {
    const per = at(1);
    for (let k = 0; k < SECTIONS; k++) {
      expect(progressToMorph(at(k))).toBeCloseTo(STOPS[k], 9);
      if (k < SECTIONS - 1) expect(progressToMorph(at(k) + per * 0.1)).toBe(STOPS[k]);
    }
  });
  it('has no stop on the vortex, but sweeps through it between the first two sections', () => {
    expect(STOPS).not.toContain(1);
    const seen = Array.from({ length: 400 }, (_, i) => progressToMorph((at(1) * i) / 400));
    expect(seen.some((m) => Math.abs(m - 1) < 0.02)).toBe(true);
    // and it lingers there: a good share of that scroll is spent near the vortex
    const near = seen.filter((m) => Math.abs(m - 1) < 0.35).length / seen.length;
    expect(near).toBeGreaterThan(0.2);
  });
});

describe('cards and stars', () => {
  it('shows exactly one card on each stop, and it is that section’s', () => {
    for (let k = 0; k < SECTIONS; k++) {
      const op = Array.from({ length: SECTIONS }, (_, j) => cardOpacity(STOPS[k], j));
      expect(op.filter((o) => o > 0.5)).toEqual([1]);
      expect(op[k]).toBe(1);
      expect(stopIndex(STOPS[k])).toBe(k);
    }
  });
  it('shows no card while the vortex sweeps past', () => {
    for (let j = 0; j < SECTIONS; j++) expect(cardOpacity(1, j)).toBe(0);
  });
  it('never shows two cards as live at once while scrolling', () => {
    for (let p = 0; p <= 1; p += 0.001) {
      const m = progressToMorph(p);
      const live = Array.from({ length: SECTIONS }, (_, j) => cardOpacity(m, j)).filter((o) => o > 0.5);
      expect(live.length).toBeLessThanOrEqual(1);
    }
  });
});

describe('camera keys', () => {
  it('has one camera and target key per formation', () => {
    expect(CAMERA_KEYS).toHaveLength(FORMATIONS);
    expect(TARGET_KEYS).toHaveLength(FORMATIONS);
  });
  it('passes through every key at integer morph values', () => {
    for (let k = 0; k < FORMATIONS; k++) {
      cameraAt(k, v()).forEach((x, i) => expect(x).toBeCloseTo(CAMERA_KEYS[k][i], 9));
      targetAt(k, v()).forEach((x, i) => expect(x).toBeCloseTo(TARGET_KEYS[k][i], 9));
    }
  });
  it('moves continuously (no jumps between frames)', () => {
    let prev = cameraAt(0, v());
    for (let m = 0.001; m <= FORMATIONS - 1; m += 0.001) {
      const c = cameraAt(m, v());
      expect(Math.hypot(c[0] - prev[0], c[1] - prev[1], c[2] - prev[2])).toBeLessThan(0.05);
      prev = c;
    }
  });
  it('never puts the camera on its target', () => {
    for (let m = 0; m <= FORMATIONS - 1; m += 0.01) {
      const c = cameraAt(m, v());
      const t = targetAt(m, v());
      expect(Math.hypot(c[0] - t[0], c[1] - t[1], c[2] - t[2])).toBeGreaterThan(3);
    }
  });
});
