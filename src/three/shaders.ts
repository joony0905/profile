// Shared GLSL for the morphing particle field.
// `position` holds formation 0; aP1..aP5 hold formations 1..5.
// uMorph runs 0..5; integer values are fully-formed shapes.

// Shared helpers + motion for the equation scenes (also used by the ink layer).
const common = /* glsl */ `
uniform vec3 uPivot2;
uniform vec3 uAxis2;
uniform vec3 uPivot3;
uniform vec3 uPivot4;

vec3 rotY(vec3 p, float a) {
  float c = cos(a), s = sin(a);
  return vec3(c * p.x + s * p.z, p.y, -s * p.x + c * p.z);
}
vec3 rotX(vec3 p, float a) {
  float c = cos(a), s = sin(a);
  return vec3(p.x, c * p.y - s * p.z, s * p.y + c * p.z);
}
vec3 rotAxis(vec3 v, vec3 k, float a) {
  return v * cos(a) + cross(k, v) * sin(a) + k * dot(k, v) * (1.0 - cos(a));
}
// 03: the zeta spiral turns about the view axis and sways in depth
vec3 zetaMotion(vec3 p, float tm) {
  vec3 d = p - uPivot2;
  d = rotAxis(d, uAxis2, 0.5 * sin(tm * 0.2) + tm * 0.04);
  d = rotY(d, 0.32 * sin(tm * 0.13));
  return uPivot2 + d;
}
// 04/05: a slow swing of the surface around its centre
vec3 swing(vec3 p, vec3 pivot, float tm, float phase) {
  return pivot + rotY(p - pivot, 0.24 * sin(tm * 0.16 + phase));
}
`;

const formation = /* glsl */ `
${common}
uniform float uMorph;
uniform float uTime;
uniform float uMotion;

attribute vec3 aP1;
attribute vec3 aP2;
attribute vec3 aP3;
attribute vec3 aP4;
attribute vec3 aP5;
attribute vec4 aRand;
attribute vec3 aOrder; // writing order for scenes 03, 04, 05
attribute vec4 aParam; // graph coords: x zeta t, y BS path (time, itm, stream), zw hessian (x, y); negative/9 = none

// staggered morph value for this particle: each one departs a bit later
float localMorph(float m) {
  float i = floor(m);
  float f = m - i;
  float d = aRand.w * 0.35;
  float g = clamp((f - d) / (1.0 - 0.35), 0.0, 1.0);
  return i + g * g * (3.0 - 2.0 * g);
}

vec3 formationAt(float mRaw, float t) {
  float m = localMorph(clamp(mRaw, 0.0, 5.0));
  float tm = t * uMotion;

  // 01: the ring and its halo orbit the centre, inner stars faster
  vec3 p0 = rotY(position, tm * 0.285 / (length(position.xz) * 0.5 + 0.35));
  float r1 = length(aP1.xz);
  vec3 p1 = rotY(aP1, tm * 0.414 / (r1 * 0.55 + 0.35));
  // equation scenes hold still so the formulas stay readable
  vec3 p2 = zetaMotion(aP2, tm);
  vec3 p3 = swing(aP3, uPivot3, tm, 0.0);
  vec3 p4 = swing(aP4, uPivot4, tm, 1.7);
  float r5 = length(aP5.xz);
  vec3 p5 = rotY(aP5, tm * (0.1 + 0.9 / (r5 + 0.8))); // 06: the galaxy turns, inner rings faster

  vec3 p = p0 * clamp(1.0 - abs(m - 0.0), 0.0, 1.0)
         + p1 * clamp(1.0 - abs(m - 1.0), 0.0, 1.0)
         + p2 * clamp(1.0 - abs(m - 2.0), 0.0, 1.0)
         + p3 * clamp(1.0 - abs(m - 3.0), 0.0, 1.0)
         + p4 * clamp(1.0 - abs(m - 4.0), 0.0, 1.0)
         + p5 * clamp(1.0 - abs(m - 5.0), 0.0, 1.0);

  // in-between: particles burst outward and swirl, like the reference's ring break-up
  float s = sin(3.14159265 * fract(m));
  vec3 burst = (aRand.xyz - 0.5) * (2.5 + aRand.w * 3.0);
  p += burst * s * s;
  p = rotY(p, s * (0.6 + aRand.w));

  // idle breathing (quieter while a formula is on screen)
  float still = clamp(1.0 - abs(m - 3.0) / 1.2, 0.0, 1.0);
  p += 0.025 * (1.0 - 0.75 * still) * sin(tm * 0.9 + aRand.xyz * 31.0);
  return p;
}
`;

export const pointsVertex = /* glsl */ `
${formation}
uniform float uSize;
uniform float uPixelRatio;
varying float vAlpha;
varying float vTint;
varying float vSpark;
varying vec3 vIri;
varying float vIriMix;

float drawnFor(float k, float ord) {
  float w = clamp(1.0 - abs(uMorph - k), 0.0, 1.0);
  float reveal = clamp((uMorph - (k - 0.8)) / 0.8, 0.0, 1.0);
  return mix(1.0, mix(0.04, 1.0, smoothstep(ord, ord + 0.02, reveal)), w);
}

// cosine palette: cyan → periwinkle → lavender → pale rose, a thin-film shimmer
vec3 iridescent(float t) {
  return vec3(0.64, 0.72, 0.96) + vec3(0.30, 0.24, 0.10) * cos(6.28318 * (t + vec3(0.55, 0.38, 0.18)));
}

void main() {
  vec3 p = formationAt(uMorph, uTime);
  vec4 mv = modelViewMatrix * vec4(p, 1.0);
  gl_Position = projectionMatrix * mv;

  // equation scenes are written in: formula first, then the graph
  float drawn = drawnFor(2.0, aOrder.x) * drawnFor(3.0, aOrder.y) * drawnFor(4.0, aOrder.z);

  float twinkle = 0.7 + 0.3 * sin(uTime * (1.5 + aRand.y * 3.0) + aRand.x * 40.0);
  float depth = smoothstep(26.0, 6.0, -mv.z);
  vAlpha = drawn * twinkle * (0.35 + 0.65 * aRand.z) * (0.45 + 0.55 * depth);
  vTint = aRand.y;

  // chapters 03-05 (data nodes, nonlinear, knowledge graph) take on an iridescent shimmer
  float deep = clamp(1.0 - abs(uMorph - 3.0) / 1.6, 0.0, 1.0);
  vIriMix = deep * (0.35 + 0.5 * aRand.x);
  vIri = iridescent(aRand.x * 0.6 + length(p) * 0.09 + uTime * 0.025);

  // a rare few become bright four-point stars
  vSpark = step(0.993, aRand.z) * (0.4 + 0.6 * deep);

  // live highlights on the graphs
  float w2 = clamp(1.0 - abs(uMorph - 2.0) * 1.5, 0.0, 1.0);
  float w3 = clamp(1.0 - abs(uMorph - 3.0) * 1.5, 0.0, 1.0);
  float w4 = clamp(1.0 - abs(uMorph - 4.0) * 1.5, 0.0, 1.0);
  float boost = 0.0;
  if (aParam.x >= 0.0) {
    // 03: a single soft beam of light travels the spiral as t increases
    float head = fract(uTime * 0.045);
    float behind = head - aParam.x;
    behind += behind < -0.5 ? 1.0 : 0.0;
    float beam = behind >= 0.0 ? exp(-behind * 28.0) : exp(behind * 160.0);
    boost += w2 * 0.85 * beam;
  }
  if (aParam.y >= 0.0) {
    // 04: soft pulses of light run along groups of paths; in-the-money paths glow near maturity
    float bucket = floor(aParam.y / 4.0);
    float rem = aParam.y - bucket * 4.0;
    float itm = step(2.0, rem);
    float tf = rem - itm * 2.0;
    vSpark *= 1.0 - 0.9 * w3; // keep the paths as clean threads
    float head = fract(uTime * 0.07 + bucket * 0.371);
    float lag = head - tf;
    float pulse = lag >= 0.0 ? exp(-lag * 18.0) : exp(lag * 120.0);
    boost += w3 * 0.6 * pulse * (0.4 + 0.6 * step(mod(bucket, 3.0), 0.5));
    boost += w3 * 0.35 * itm * smoothstep(0.55, 1.0, tf) * (0.75 + 0.25 * sin(uTime * 0.5));
  }
  if (aParam.z > -5.0) {
    // 05: curvature ripples out from x0 while a probe of light wanders the saddle
    float r = length(aParam.zw);
    boost += w4 * 0.55 * pow(fract(r * 1.6 - uTime * 0.22), 9.0);
    vec2 m = 0.72 * vec2(sin(uTime * 0.29), sin(uTime * 0.21 + 1.3));
    vec2 dm = aParam.zw - m;
    boost += w4 * 0.8 * exp(-dot(dm, dm) * 12.0);
  }
  vAlpha *= 1.0 + boost;
  float size = uSize * uPixelRatio * (0.55 + aRand.z * 0.9) / -mv.z * (1.0 + 0.25 * min(boost, 1.0));
  gl_PointSize = size * (1.0 + vSpark * 5.0);
}
`;

export const pointsFragment = /* glsl */ `
uniform vec3 uColorA;
uniform vec3 uColorB;
varying float vAlpha;
varying float vTint;
varying float vSpark;
varying vec3 vIri;
varying float vIriMix;
void main() {
  vec2 c = gl_PointCoord - 0.5;
  float d = length(c);
  vec3 col = mix(uColorA, uColorB, smoothstep(0.35, 1.0, vTint));
  col = mix(col, vIri, vIriMix);
  float a;
  if (vSpark > 0.0) {
    // core + diffraction spikes
    float core = exp(-d * d * 260.0);
    float spikes = exp(-abs(c.x) * 70.0) * exp(-abs(c.y) * 5.5) + exp(-abs(c.y) * 70.0) * exp(-abs(c.x) * 5.5);
    float halo = exp(-d * 9.0) * 0.25;
    a = (core + spikes * 0.8 + halo) * vSpark;
    col = mix(col, vec3(1.0), 0.45);
    gl_FragColor = vec4(col, a * clamp(vAlpha * 1.6, 0.0, 1.0));
    return;
  }
  a = smoothstep(0.5, 0.0, d);
  a *= a;
  gl_FragColor = vec4(col, a * vAlpha);
}
`;

// Streak lines: each particle is a segment from its current position to where it
// was a moment ago (in morph and time), so fast scrolling and the vortex leave trails.
export const linesVertex = /* glsl */ `
${formation}
uniform float uTrailMorph;
uniform float uTrailTime;
uniform float uLineAlpha;
attribute float aEnd;
varying float vAlpha;
varying float vTint;

void main() {
  vec3 p = formationAt(uMorph - aEnd * uTrailMorph, uTime - aEnd * uTrailTime);
  gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
  vAlpha = (1.0 - aEnd) * uLineAlpha * (0.3 + 0.7 * aRand.z);
  vTint = aRand.y;
}
`;

export const linesFragment = /* glsl */ `
uniform vec3 uColorA;
uniform vec3 uColorB;
varying float vAlpha;
varying float vTint;
void main() {
  gl_FragColor = vec4(mix(uColorA, uColorB, vTint * 0.6), vAlpha);
}
`;

export const starsVertex = /* glsl */ `
uniform float uTime;
uniform float uPixelRatio;
attribute float aSeed;
varying float vAlpha;
void main() {
  vec4 mv = modelViewMatrix * vec4(position, 1.0);
  gl_Position = projectionMatrix * mv;
  vAlpha = 0.35 + 0.65 * (0.5 + 0.5 * sin(uTime * (0.4 + aSeed * 1.6) + aSeed * 90.0));
  gl_PointSize = (1.0 + aSeed * 2.2) * uPixelRatio;
}
`;

export const starsFragment = /* glsl */ `
varying float vAlpha;
void main() {
  float d = length(gl_PointCoord - 0.5);
  float a = smoothstep(0.5, 0.0, d);
  gl_FragColor = vec4(vec3(0.86, 0.9, 1.0), a * vAlpha * 0.8);
}
`;

// Ink layer: formulas and icons for scenes 03-05. Each star flies in from a
// scatter position as its scene arrives, in writing order, and leaves with it.
export const inkVertex = /* glsl */ `
${common}
uniform float uMotion;
attribute float aKind; // 0 formula, 1 icon riding the zeta spiral
uniform float uMorph;
uniform float uTime;
uniform float uSize;
uniform float uPixelRatio;
attribute float aOrder;
attribute float aScene;
attribute vec3 aSeed;
varying float vAlpha;
varying float vTint;
void main() {
  float w = clamp(1.0 - abs(uMorph - aScene) * 1.7, 0.0, 1.0);
  float reveal = clamp((uMorph - (aScene - 0.8)) / 0.8, 0.0, 1.0);
  float written = smoothstep(aOrder, aOrder + 0.05, reveal);
  float e = w * w * (3.0 - 2.0 * w);
  e *= (uMorph < aScene) ? written : 1.0;
  vec3 home = aKind > 0.5 ? zetaMotion(position, uTime * uMotion) : position;
  vec3 scatter = home + (aSeed - 0.5) * 7.0;
  vec3 p = mix(scatter, home, e);
  vec4 mv = modelViewMatrix * vec4(p, 1.0);
  gl_Position = projectionMatrix * mv;
  float twinkle = 0.8 + 0.2 * sin(uTime * (1.2 + aSeed.x * 2.5) + aSeed.y * 40.0);
  vAlpha = e * twinkle * (0.55 + 0.45 * aSeed.z);
  vTint = aSeed.x;
  gl_PointSize = uSize * uPixelRatio * (0.7 + aSeed.z * 0.6) / -mv.z;
}
`;

export const inkFragment = /* glsl */ `
varying float vAlpha;
varying float vTint;
void main() {
  float d = length(gl_PointCoord - 0.5);
  float a = smoothstep(0.5, 0.1, d);
  vec3 col = mix(vec3(0.78, 0.86, 1.0), vec3(1.0), vTint * 0.6);
  gl_FragColor = vec4(col, a * vAlpha);
}
`;
