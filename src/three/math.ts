// Numerics for the equation scenes.

/** Riemann zeta on the complex plane via Borwein's accelerated Dirichlet-eta series.
 *  Accurate to ~1e-10 for |Im s| ≲ 40, which is all the scene needs. */
export function zeta(re: number, im: number, n = 80): [number, number] {
  // d_k = n Σ_{i=0..k} (n+i-1)! 4^i / ((n-i)! (2i)!)
  const d = new Float64Array(n + 1);
  let term = 1 / n; // i = 0 term (scaled by n below)
  let sum = term;
  d[0] = n * sum;
  for (let i = 1; i <= n; i++) {
    term *= ((n + i - 1) * 4 * (n - i + 1)) / ((2 * i - 1) * (2 * i));
    sum += term;
    d[i] = n * sum;
  }
  let er = 0, ei = 0;
  for (let k = 0; k < n; k++) {
    // (-1)^k (d_k - d_n) / (k+1)^s
    const w = ((k % 2 ? -1 : 1) * (d[k] - d[n])) / Math.pow(k + 1, re);
    const ang = -im * Math.log(k + 1);
    er += w * Math.cos(ang);
    ei += w * Math.sin(ang);
  }
  er /= -d[n];
  ei /= -d[n];
  // ζ = η / (1 - 2^{1-s})
  const mag = Math.pow(2, 1 - re);
  const ang = -im * Math.LN2;
  const dr = 1 - mag * Math.cos(ang);
  const di = -mag * Math.sin(ang);
  const den = dr * dr + di * di;
  return [(er * dr + ei * di) / den, (ei * dr - er * di) / den];
}

/** Standard normal CDF (Abramowitz–Stegun 7.1.26 via erf). */
export function normCdf(x: number): number {
  const t = 1 / (1 + 0.3275911 * Math.abs(x / Math.SQRT2));
  const y =
    1 -
    ((((1.061405429 * t - 1.453152027) * t + 1.421413741) * t - 0.284496736) * t + 0.254829592) *
      t *
      Math.exp(-(x * x) / 2);
  return x >= 0 ? 0.5 * (1 + y) : 0.5 * (1 - y);
}

/** Black–Scholes European call price. */
export function bsCall(S: number, K: number, r: number, sigma: number, tau: number): number {
  if (tau <= 1e-6) return Math.max(S - K, 0);
  const sq = sigma * Math.sqrt(tau);
  const d1 = (Math.log(S / K) + (r + 0.5 * sigma * sigma) * tau) / sq;
  const d2 = d1 - sq;
  return S * normCdf(d1) - K * Math.exp(-r * tau) * normCdf(d2);
}
