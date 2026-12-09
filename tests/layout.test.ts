import { describe, expect, it } from 'vitest';
import { compactStars, frameFor, layoutKind, starScreenPos } from '../src/three/layout';

describe('layout', () => {
  it('picks a layout per window shape', () => {
    expect(layoutKind(1440, 900)).toBe('wide');
    expect(layoutKind(1024, 600)).toBe('wide');
    expect(layoutKind(390, 844)).toBe('tall');
    expect(layoutKind(768, 1024)).toBe('tall');
    expect(layoutKind(844, 390)).toBe('short');
  });

  it('keeps the desktop camera untouched and moves the graph off the card elsewhere', () => {
    expect(frameFor(1440, 900)).toMatchObject({ fit: 1, liftY: 0, shiftX: 0 });
    const tall = frameFor(390, 844);
    expect(tall.fit).toBeGreaterThan(1.5);
    expect(tall.liftY).toBeGreaterThan(0);
    expect(frameFor(844, 390).shiftX).toBeLessThan(0);
  });

  it('folds the stars into one row that stays on screen on narrow or low windows', () => {
    expect(compactStars(390, 844)).toBe(true);
    expect(compactStars(844, 390)).toBe(true);
    expect(compactStars(1440, 900)).toBe(false);
    const row = Array.from({ length: 6 }, (_, i) => starScreenPos(i, 6, [50, 50], true));
    row.forEach(([x, y]) => {
      expect(x).toBeGreaterThanOrEqual(5);
      expect(x).toBeLessThanOrEqual(95);
      expect(y).toBeLessThan(10);
    });
    for (let i = 1; i < 6; i++) expect(row[i][0]).toBeGreaterThan(row[i - 1][0]);
    expect(starScreenPos(2, 6, [52, 14], false)).toEqual([52, 14]);
  });
});
