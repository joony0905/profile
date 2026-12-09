import { describe, expect, it } from 'vitest';
import { progressToMorph, cardOpacity, CHAPTERS } from '../src/three/progress';
import { cameraAt, targetAt, CAMERA_KEYS, TARGET_KEYS } from '../src/three/timeline';

type V3 = [number, number, number];
const v = (): V3 => [0, 0, 0];

describe('progressToMorph', () => {
  it('maps the ends of the page to the first and last chapter', () => {
    expect(progressToMorph(0)).toBe(0);
    expect(progressToMorph(1)).toBe(CHAPTERS - 1);
  });
  it('clamps out-of-range progress (overscroll, rubber-banding)', () => {
    expect(progressToMorph(-0.2)).toBe(0);
    expect(progressToMorph(1.3)).toBe(CHAPTERS - 1);
  });
  it('is monotone non-decreasing', () => {
    let prev = -1;
    for (let i = 0; i <= 2000; i++) {
      const m = progressToMorph(i / 2000);
      expect(m).toBeGreaterThanOrEqual(prev - 1e-12);
      prev = m;
    }
  });
  it('holds each chapter on a plateau before moving on', () => {
    const per = 1 / (CHAPTERS - 1);
    for (let k = 0; k < CHAPTERS - 1; k++) {
      expect(progressToMorph(k * per + per * 0.1)).toBe(k);
      expect(progressToMorph(k * per + per * 0.29)).toBe(k);
      expect(progressToMorph(k * per + per * 0.9)).toBe(k + 1);
    }
  });
  it('lands exactly on each chapter at its section boundary', () => {
    for (let k = 0; k < CHAPTERS; k++) expect(progressToMorph(k / (CHAPTERS - 1))).toBeCloseTo(k, 9);
  });
});

describe('cardOpacity', () => {
  it('shows exactly one card on each plateau', () => {
    for (let k = 0; k < CHAPTERS; k++) {
      const shown = Array.from({ length: CHAPTERS }, (_, j) => cardOpacity(k, j)).filter((o) => o > 0.5);
      expect(shown).toEqual([1]);
    }
  });
  it('never shows two cards as live at once while scrolling', () => {
    for (let m = 0; m <= CHAPTERS - 1; m += 0.01) {
      const live = Array.from({ length: CHAPTERS }, (_, j) => cardOpacity(m, j)).filter((o) => o > 0.5);
      expect(live.length).toBeLessThanOrEqual(1);
    }
  });
});

describe('camera keys', () => {
  it('has one camera and target key per chapter', () => {
    expect(CAMERA_KEYS).toHaveLength(CHAPTERS);
    expect(TARGET_KEYS).toHaveLength(CHAPTERS);
  });
  it('passes through every key at integer morph values', () => {
    for (let k = 0; k < CHAPTERS; k++) {
      const c = cameraAt(k, v());
      const t = targetAt(k, v());
      c.forEach((x, i) => expect(x).toBeCloseTo(CAMERA_KEYS[k][i], 9));
      t.forEach((x, i) => expect(x).toBeCloseTo(TARGET_KEYS[k][i], 9));
    }
  });
  it('moves continuously (no jumps between frames)', () => {
    let prev = cameraAt(0, v());
    for (let m = 0.001; m <= CHAPTERS - 1; m += 0.001) {
      const c = cameraAt(m, v());
      expect(Math.hypot(c[0] - prev[0], c[1] - prev[1], c[2] - prev[2])).toBeLessThan(0.05);
      prev = c;
    }
  });
  it('never puts the camera on its target', () => {
    for (let m = 0; m <= CHAPTERS - 1; m += 0.01) {
      const c = cameraAt(m, v());
      const t = targetAt(m, v());
      expect(Math.hypot(c[0] - t[0], c[1] - t[1], c[2] - t[2])).toBeGreaterThan(3);
    }
  });
});
