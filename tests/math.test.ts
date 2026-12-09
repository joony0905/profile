import { describe, expect, it } from 'vitest';
import { zeta, normCdf, bsCall } from '../src/three/math';

const abs = ([re, im]: [number, number] | number[]) => Math.hypot(re, im);

describe('zeta (Borwein eta)', () => {
  it('matches known values off the critical line', () => {
    const [re2, im2] = zeta(2, 0);
    expect(re2).toBeCloseTo(Math.PI ** 2 / 6, 6);
    expect(im2).toBeCloseTo(0, 9);
    expect(zeta(4, 0)[0]).toBeCloseTo(Math.PI ** 4 / 90, 6);
  });

  it('matches ζ(1/2) = −1.4603545...', () => {
    expect(zeta(0.5, 0)[0]).toBeCloseTo(-1.4603545088, 5);
  });

  it('vanishes at the first non-trivial zeros on Re s = 1/2', () => {
    for (const t of [14.134725142, 21.022039639, 25.010857580, 30.424876126]) {
      expect(abs(zeta(0.5, t))).toBeLessThan(1e-4);
    }
  });

  it('does not vanish between them', () => {
    for (const t of [10, 18, 23, 28]) expect(abs(zeta(0.5, t))).toBeGreaterThan(0.1);
  });

  it('respects conjugate symmetry ζ(s̄) = conj ζ(s)', () => {
    const [a, b] = zeta(0.5, 7.3);
    const [c, d] = zeta(0.5, -7.3);
    expect(c).toBeCloseTo(a, 9);
    expect(d).toBeCloseTo(-b, 9);
  });
});

describe('normCdf', () => {
  it('hits reference points (A&S 7.1.26, |err| < 1.5e-7)', () => {
    expect(normCdf(0)).toBeCloseTo(0.5, 7);
    expect(normCdf(1)).toBeCloseTo(0.8413447461, 6);
    expect(normCdf(-1.96)).toBeCloseTo(0.0249978952, 6);
    expect(normCdf(3)).toBeCloseTo(0.9986501020, 6);
  });
  it('is symmetric', () => {
    for (const x of [0.3, 1.1, 2.4]) expect(normCdf(x) + normCdf(-x)).toBeCloseTo(1, 7);
  });
});

describe('bsCall', () => {
  it('matches the textbook example (S=K=100, r=5%, σ=20%, T=1 → 10.4506)', () => {
    expect(bsCall(100, 100, 0.05, 0.2, 1)).toBeCloseTo(10.4506, 3);
  });
  it('satisfies put-call parity via the put computed independently', () => {
    const [S, K, r, s, T] = [92, 105, 0.03, 0.28, 0.75];
    const sq = s * Math.sqrt(T);
    const d1 = (Math.log(S / K) + (r + 0.5 * s * s) * T) / sq;
    const put = K * Math.exp(-r * T) * normCdf(-(d1 - sq)) - S * normCdf(-d1);
    expect(bsCall(S, K, r, s, T) - put).toBeCloseTo(S - K * Math.exp(-r * T), 6);
  });
  it('collapses to the payoff at expiry and respects no-arbitrage bounds', () => {
    expect(bsCall(120, 100, 0.03, 0.3, 0)).toBe(20);
    expect(bsCall(80, 100, 0.03, 0.3, 0)).toBe(0);
    for (const S of [60, 100, 140]) {
      const c = bsCall(S, 100, 0.03, 0.3, 1);
      expect(c).toBeGreaterThanOrEqual(Math.max(S - 100 * Math.exp(-0.03), 0) - 1e-9);
      expect(c).toBeLessThanOrEqual(S);
    }
  });
  it('increases with spot and with volatility', () => {
    expect(bsCall(101, 100, 0.03, 0.3, 1)).toBeGreaterThan(bsCall(100, 100, 0.03, 0.3, 1));
    expect(bsCall(100, 100, 0.03, 0.35, 1)).toBeGreaterThan(bsCall(100, 100, 0.03, 0.3, 1));
  });
});
