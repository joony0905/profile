import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { EffectComposer, Bloom, Vignette, Noise } from '@react-three/postprocessing';
import { Component, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import * as THREE from 'three';
import {
  mulberry32,
  ribbonRing,
  vortex,
  galaxy,
} from '../three/shapes';
import { riemannGraph, blackScholesGraph, hessianGraph, equationInk, MOTION } from '../three/equations';
import { inkVertex, inkFragment } from '../three/shaders';
import {
  pointsVertex,
  pointsFragment,
  linesVertex,
  linesFragment,
  starsVertex,
  starsFragment,
} from '../three/shaders';
import { cameraAt, targetAt, progressToMorph } from '../three/timeline';
import BigStars, { type StarSpec } from './BigStars';
import { frameFor } from '../three/layout';
import { classifyRenderer, detectTier, FrameBudget, type GpuClass, type Tier } from '../three/perf';

/** Probes WebGL once: is it there at all, and which GPU sits behind it. */
function probeGpu(): { ok: boolean; gpu: GpuClass } {
  try {
    const cv = document.createElement('canvas');
    const gl = (cv.getContext('webgl2') ?? cv.getContext('webgl')) as WebGLRenderingContext | null;
    if (!gl) return { ok: false, gpu: 'unknown' };
    const info = gl.getExtension('WEBGL_debug_renderer_info');
    const name = info ? gl.getParameter(info.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER);
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return { ok: true, gpu: classifyRenderer(String(name ?? '')) };
  } catch {
    return { ok: false, gpu: 'unknown' };
  }
}

const sceneFailed = () => window.dispatchEvent(new Event('scene-failed'));

/** If anything in the 3D tree throws, drop the canvas and let the page fall back to its static mode. */
class SceneBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  componentDidCatch(error: unknown) {
    console.warn('[scene] 3D disabled:', error);
    sceneFailed();
  }
  render() {
    return this.state.failed ? null : this.props.children;
  }
}

function NoWebGL() {
  useEffect(() => { sceneFailed(); }, []);
  return null;
}

/** Steps quality down while real frame times stay over budget: pixel ratio, then effects, then particle counts. */
function PerfGuard({ onEffectsOff, onLowTier }: { onEffectsOff: () => void; onLowTier: () => void }) {
  const setDpr = useThree((s) => s.setDpr);
  const budget = useMemo(() => new FrameBudget(), []);
  useFrame((_, dt) => {
    const step = budget.push(dt);
    if (!step) return;
    console.info('[scene] slow frames, lowering quality:', step);
    if (step === 'dpr') setDpr(1);
    else if (step === 'effects') onEffectsOff();
    else onLowTier();
  });
  return null;
}

const COUNTS: Record<Tier, number> = { high: 60000, mid: 30000, low: 14000 };
// formula and icon stars (scenes 03-05) get their own, denser layer
const INK: Record<Tier, number> = { high: 70000, mid: 42000, low: 26000 };
const COLOR_A = new THREE.Color('#5b8dff');
const COLOR_B = new THREE.Color('#e8eeff');

const reducedMotion = () =>
  typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

/** Shared scroll state, read every frame (no React re-renders). */
const scroll = {
  morph: 0, prevMorph: 0, mouseX: 0, mouseY: 0, time: 0,
  // drag-to-look: yaw/pitch the camera around the scene centre
  yaw: 0, pitch: 0, vYaw: 0, vPitch: 0, dragging: false,
};

const v3 = (a: number[]) => new THREE.Vector3(a[0], a[1], a[2]);
const UP = new THREE.Vector3(0, 1, 0);

function scrollProgress(): number {
  const max = document.documentElement.scrollHeight - window.innerHeight;
  return max > 0 ? window.scrollY / max : 0;
}

function buildFormations(count: number) {
  const rng = mulberry32(905);
  const p0 = ribbonRing(count, rng);
  const p1 = vortex(count, rng);
  const z = riemannGraph(count, rng);
  const b = blackScholesGraph(count, rng);
  const h = hessianGraph(count, rng);
  const p2 = z.pos, p3 = b.pos, p4 = h.pos;
  // writing order per equation scene, packed as vec3 (03, 04, 05)
  const order = new Float32Array(count * 3);
  // graph coordinates for live highlights: x zeta t, y BS path (time, itm, stream), zw hessian (x, y)
  const param = new Float32Array(count * 4);
  for (let i = 0; i < count; i++) {
    order[i * 3] = z.order[i];
    order[i * 3 + 1] = b.order[i];
    order[i * 3 + 2] = h.order[i];
    param[i * 4] = z.param[i * 2];
    param[i * 4 + 1] = b.param[i * 2];
    param[i * 4 + 2] = h.param[i * 2];
    param[i * 4 + 3] = h.param[i * 2 + 1];
  }
  const p5 = galaxy(count, rng);
  const rand = new Float32Array(count * 4);
  for (let i = 0; i < rand.length; i++) rand[i] = rng();
  return { p0, p1, p2, p3, p4, p5, order, param, rand };
}

type Formations = ReturnType<typeof buildFormations>;

function pointsGeometry(f: Formations) {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(f.p0, 3));
  g.setAttribute('aP1', new THREE.BufferAttribute(f.p1, 3));
  g.setAttribute('aP2', new THREE.BufferAttribute(f.p2, 3));
  g.setAttribute('aP3', new THREE.BufferAttribute(f.p3, 3));
  g.setAttribute('aP4', new THREE.BufferAttribute(f.p4, 3));
  g.setAttribute('aP5', new THREE.BufferAttribute(f.p5, 3));
  g.setAttribute('aRand', new THREE.BufferAttribute(f.rand, 4));
  g.setAttribute('aOrder', new THREE.BufferAttribute(f.order, 3));
  g.setAttribute('aParam', new THREE.BufferAttribute(f.param, 4));
  g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 12);
  return g;
}

/** Every `stride`-th particle becomes a two-vertex streak segment. */
function linesGeometry(f: Formations, stride: number) {
  const total = f.rand.length / 4;
  const n = Math.floor(total / stride);
  const pick = (src: Float32Array, size: number) => {
    const out = new Float32Array(n * 2 * size);
    for (let k = 0; k < n; k++) {
      const i = k * stride;
      for (let e = 0; e < 2; e++)
        for (let c = 0; c < size; c++) out[(k * 2 + e) * size + c] = src[i * size + c];
    }
    return new THREE.BufferAttribute(out, size);
  };
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', pick(f.p0, 3));
  g.setAttribute('aP1', pick(f.p1, 3));
  g.setAttribute('aP2', pick(f.p2, 3));
  g.setAttribute('aP3', pick(f.p3, 3));
  g.setAttribute('aP4', pick(f.p4, 3));
  g.setAttribute('aP5', pick(f.p5, 3));
  g.setAttribute('aRand', pick(f.rand, 4));
  g.setAttribute('aOrder', pick(f.order, 3));
  const end = new Float32Array(n * 2);
  for (let k = 0; k < n; k++) end[k * 2 + 1] = 1;
  g.setAttribute('aEnd', new THREE.BufferAttribute(end, 1));
  g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 12);
  return g;
}

function Particles({ tier }: { tier: Tier }) {
  const motion = reducedMotion() ? 0 : 1;
  const { gl } = useThree();
  const formations = useMemo(() => buildFormations(COUNTS[tier]), [tier]);
  const pGeo = useMemo(() => pointsGeometry(formations), [formations]);
  const lGeo = useMemo(() => linesGeometry(formations, tier === 'low' ? 4 : 5), [formations, tier]);

  const shared = useMemo(
    () => ({
      uMorph: { value: 0 },
      uTime: { value: 0 },
      uMotion: { value: motion },
      uColorA: { value: COLOR_A },
      uColorB: { value: COLOR_B },
      uPivot2: { value: v3(MOTION.pivot2) },
      uAxis2: { value: v3(MOTION.axis2) },
      uPivot3: { value: v3(MOTION.pivot3) },
      uPivot4: { value: v3(MOTION.pivot4) },
    }),
    [motion],
  );
  const pMat = useMemo(
    () =>
      new THREE.ShaderMaterial({
        vertexShader: pointsVertex,
        fragmentShader: pointsFragment,
        uniforms: {
          ...shared,
          uSize: { value: tier === 'low' ? 40 : 24 },
          uPixelRatio: { value: Math.min(gl.getPixelRatio(), 2) },
        },
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      }),
    [shared, gl, tier],
  );
  const lMat = useMemo(
    () =>
      new THREE.ShaderMaterial({
        vertexShader: linesVertex,
        fragmentShader: linesFragment,
        uniforms: {
          ...shared,
          uTrailMorph: { value: 0 },
          uTrailTime: { value: 0.12 },
          uLineAlpha: { value: 0.2 },
        },
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      }),
    [shared],
  );

  useEffect(
    () => () => {
      pGeo.dispose();
      lGeo.dispose();
      pMat.dispose();
      lMat.dispose();
    },
    [pGeo, lGeo, pMat, lMat],
  );

  useFrame((_, dt) => {
    pMat.uniforms.uPixelRatio.value = Math.min(gl.getPixelRatio(), 2);
    shared.uTime.value = scroll.time;
    shared.uMorph.value = scroll.morph;
    const velocity = scroll.morph - scroll.prevMorph;
    // vortex chapter and any fast scroll get long streaks
    const w1 = Math.max(0, 1 - Math.abs(scroll.morph - 1));
    const transition = Math.sin(Math.PI * (scroll.morph % 1));
    lMat.uniforms.uTrailMorph.value = THREE.MathUtils.clamp(velocity * 5, -0.18, 0.18);
    // orbiting scenes (ring, vortex, galaxy) leave star trails
    const w0 = Math.max(0, 1 - Math.abs(scroll.morph - 0));
    const w5 = Math.max(0, 1 - Math.abs(scroll.morph - 5));
    lMat.uniforms.uTrailTime.value = 0.05 + (w0 * 0.16 + w1 * 0.22 + w5 * 0.2) * motion;
    lMat.uniforms.uLineAlpha.value = 0.1 + 0.2 * w0 + 0.38 * w1 + 0.22 * w5 + 0.28 * transition;
  });

  return (
    <group>
      <lineSegments geometry={lGeo} material={lMat} frustumCulled={false} />
      <points geometry={pGeo} material={pMat} frustumCulled={false} />
    </group>
  );
}

function Stars({ count }: { count: number }) {
  const { gl } = useThree();
  const ref = useRef<THREE.Points>(null);
  const geo = useMemo(() => {
    const rng = mulberry32(42);
    const pos = new Float32Array(count * 3);
    const seed = new Float32Array(count);
    for (let i = 0; i < count; i++) {
      const u = rng() * 2 - 1;
      const a = rng() * Math.PI * 2;
      const r = 22 + rng() * 40;
      const s = Math.sqrt(1 - u * u);
      pos[i * 3] = Math.cos(a) * s * r;
      pos[i * 3 + 1] = u * r;
      pos[i * 3 + 2] = Math.sin(a) * s * r;
      seed[i] = rng();
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    g.setAttribute('aSeed', new THREE.BufferAttribute(seed, 1));
    return g;
  }, [count]);
  const mat = useMemo(
    () =>
      new THREE.ShaderMaterial({
        vertexShader: starsVertex,
        fragmentShader: starsFragment,
        uniforms: { uTime: { value: 0 }, uPixelRatio: { value: Math.min(gl.getPixelRatio(), 2) } },
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      }),
    [gl],
  );
  useFrame((_, dt) => {
    mat.uniforms.uTime.value += dt;
    mat.uniforms.uPixelRatio.value = Math.min(gl.getPixelRatio(), 2);
    if (ref.current) ref.current.rotation.y = scroll.morph * 0.35;
  });
  return <points ref={ref} geometry={geo} material={mat} />;
}

/** Formula and icon stars: small, sharp, and only alive in their own scene. */
function InkLayer({ tier }: { tier: Tier }) {
  const { gl, size } = useThree();
  // portrait screens get their own formula layout; rebuild only when that changes
  const frame = frameFor(size.width, size.height);
  const key = frame.kind === 'tall' ? `tall:${(Math.round(frame.aspect * 20) / 20).toFixed(2)}` : 'wide';
  const { geo, mat } = useMemo(() => {
    const rng = mulberry32(2026);
    const f = key === 'wide' ? undefined : frameFor(Number(key.slice(5)) * 1000, 1000);
    const ink = equationInk(INK[tier], rng, f);
    const n = ink.order.length;
    const seed = new Float32Array(n * 3);
    for (let i = 0; i < seed.length; i++) seed[i] = rng();
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(ink.pos, 3));
    g.setAttribute('aOrder', new THREE.BufferAttribute(ink.order, 1));
    g.setAttribute('aScene', new THREE.BufferAttribute(ink.scene, 1));
    g.setAttribute('aSeed', new THREE.BufferAttribute(seed, 3));
    g.setAttribute('aKind', new THREE.BufferAttribute(ink.kind, 1));
    g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 20);
    const m = new THREE.ShaderMaterial({
      vertexShader: inkVertex,
      fragmentShader: inkFragment,
      uniforms: {
        uMorph: { value: 0 },
        uTime: { value: 0 },
        uSize: { value: tier === 'low' ? 15 : 12 },
        uMotion: { value: reducedMotion() ? 0 : 1 },
        uPivot2: { value: v3(MOTION.pivot2) },
        uAxis2: { value: v3(MOTION.axis2) },
        uPivot3: { value: v3(MOTION.pivot3) },
        uPivot4: { value: v3(MOTION.pivot4) },
        uPixelRatio: { value: Math.min(gl.getPixelRatio(), 2) },
      },
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    return { geo: g, mat: m };
  }, [tier, gl, key]);
  useEffect(() => () => { geo.dispose(); mat.dispose(); }, [geo, mat]);
  useFrame(() => {
    mat.uniforms.uMorph.value = scroll.morph;
    mat.uniforms.uTime.value = scroll.time;
    mat.uniforms.uPixelRatio.value = Math.min(gl.getPixelRatio(), 2);
  });
  return <points geometry={geo} material={mat} frustumCulled={false} />;
}

/** Soft coloured gas clouds that swell during the deep-space chapters (03-05). */
function Nebula() {
  const group = useRef<THREE.Group>(null);
  const { sprites, materials } = useMemo(() => {
    const size = 128;
    const cv = document.createElement('canvas');
    cv.width = cv.height = size;
    const ctx = cv.getContext('2d')!;
    const g = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
    g.addColorStop(0, 'rgba(255,255,255,1)');
    g.addColorStop(0.35, 'rgba(255,255,255,0.35)');
    g.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, size, size);
    const tex = new THREE.CanvasTexture(cv);
    const palette = ['#2a4dff', '#5b3dd6', '#1aa6c9', '#7a5cff', '#1d3a8a', '#b06ad9'];
    const rng = mulberry32(7);
    const materials: THREE.SpriteMaterial[] = [];
    const sprites: { pos: [number, number, number]; scale: number; mat: THREE.SpriteMaterial; base: number }[] = [];
    for (let i = 0; i < 26; i++) {
      const mat = new THREE.SpriteMaterial({
        map: tex,
        color: palette[i % palette.length],
        transparent: true,
        opacity: 0,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      });
      materials.push(mat);
      const a = rng() * Math.PI * 2;
      const r = 2 + rng() * 7;
      sprites.push({
        pos: [Math.cos(a) * r, (rng() - 0.5) * 5, Math.sin(a) * r - 1],
        scale: 4 + rng() * 7,
        mat,
        base: 0.018 + rng() * 0.035,
      });
    }
    return { sprites, materials };
  }, []);
  useEffect(() => () => materials.forEach((m) => { m.map?.dispose(); m.dispose(); }), [materials]);
  useFrame(() => {
    const deep = Math.max(0, 1 - Math.abs(scroll.morph - 3) / 1.6);
    const level = 0.2 + 0.8 * deep;
    sprites.forEach((s) => (s.mat.opacity = s.base * level));
    if (group.current) group.current.rotation.y = scroll.morph * 0.25;
  });
  return (
    <group ref={group}>
      {sprites.map((s, i) => (
        <sprite key={i} material={s.mat} position={s.pos} scale={[s.scale, s.scale, 1]} />
      ))}
    </group>
  );
}

function CameraRig() {
  const { camera, size } = useThree();
  const pos = useRef<[number, number, number]>([0, 0, 0]);
  const tgt = useRef<[number, number, number]>([0, 0, 0]);
  const look = useMemo(() => new THREE.Vector3(), []);
  const off = useMemo(() => new THREE.Vector3(), []);
  const side = useMemo(() => new THREE.Vector3(), []);
  const upv = useMemo(() => new THREE.Vector3(), []);
  useFrame((_, dt) => {
    // damp the scroll-driven morph so wheel steps feel continuous
    scroll.time += Math.min(dt, 0.05); // one clock for every layer
    const goal = progressToMorph(scrollProgress());
    scroll.prevMorph = scroll.morph;
    scroll.morph += (goal - scroll.morph) * (1 - Math.exp(-dt * 3.5));
    if (Math.abs(goal - scroll.morph) < 1e-4) scroll.morph = goal;

    cameraAt(scroll.morph, pos.current);
    targetAt(scroll.morph, tgt.current);
    // pull back on portrait screens so every formation fits the width, and
    // move the formation out from under the card (up on portrait, left on low screens)
    const frame = frameFor(size.width, size.height);
    const { fit, aspect } = frame;
    const [tx, ty, tz] = tgt.current;
    // formulas stay readable: less mouse parallax in the equation scenes
    const still = Math.max(0, 1 - Math.abs(scroll.morph - 3) / 1.3);
    const par = 1 - 0.6 * still;
    // drag inertia
    if (!scroll.dragging) {
      scroll.yaw += scroll.vYaw;
      scroll.pitch += scroll.vPitch;
      const fr = Math.exp(-dt * 4);
      scroll.vYaw *= fr;
      scroll.vPitch *= fr;
    }
    scroll.pitch = THREE.MathUtils.clamp(scroll.pitch, -0.55, 0.55);
    off.set((pos.current[0] - tx) * fit, (pos.current[1] - ty) * fit, (pos.current[2] - tz) * fit);
    off.applyAxisAngle(UP, scroll.yaw);
    side.crossVectors(UP, off).normalize();
    off.applyAxisAngle(side, -scroll.pitch);
    // the look-at point slides off the target so the target lands at (shiftX, liftY) on screen
    const dist = off.length();
    const tan = Math.tan(THREE.MathUtils.degToRad((camera as THREE.PerspectiveCamera).fov / 2));
    side.crossVectors(UP, off).normalize();
    upv.crossVectors(off, side).normalize();
    look.set(tx, ty, tz)
      .addScaledVector(side, -frame.shiftX * dist * tan * aspect)
      .addScaledVector(upv, -frame.liftY * dist * tan);
    const x = tx + off.x + scroll.mouseX * 0.6 * par;
    const y = ty + off.y - scroll.mouseY * 0.4 * par;
    const z = tz + off.z;
    const k = 1 - Math.exp(-dt * 4);
    camera.position.x += (x - camera.position.x) * k;
    camera.position.y += (y - camera.position.y) * k;
    camera.position.z += (z - camera.position.z) * k;
    camera.lookAt(look);
    window.dispatchEvent(new CustomEvent('morph', { detail: scroll.morph }));
  });
  return null;
}

export default function Scene({ stars = [] }: { stars?: StarSpec[] }) {
  const probe = useMemo(() => probeGpu(), []);
  // ?quality=high|mid|low pins the tier (and turns off auto-degrade) for testing and captures
  const pinned = useMemo(() => {
    const q = new URLSearchParams(location.search).get('quality');
    return q === 'high' || q === 'mid' || q === 'low' ? (q as Tier) : null;
  }, []);
  const [tier, setTier] = useState<Tier>(() =>
    pinned ??
    detectTier({
      width: window.innerWidth,
      cores: navigator.hardwareConcurrency,
      memoryGB: (navigator as Navigator & { deviceMemory?: number }).deviceMemory,
      gpu: probe.gpu,
    }),
  );
  const [effects, setEffects] = useState(true);

  useEffect(() => {
    const onMove = (e: PointerEvent) => {
      if (e.pointerType === 'touch') return; // no hover parallax from fingers
      scroll.mouseX = (e.clientX / window.innerWidth - 0.5) * 2;
      scroll.mouseY = (e.clientY / window.innerHeight - 0.5) * 2;
    };
    // drag the empty background (not cards, stars or links) to look around.
    // On touch screens only a sideways swipe turns the view; an up/down swipe
    // stays a page scroll (the stage is touch-action: pan-y, see global.css).
    let lastX = 0, lastY = 0, startX = 0, startY = 0;
    let touch: 'none' | 'pending' | 'turn' = 'none';
    const onDown = (e: PointerEvent) => {
      if (e.button !== 0) return;
      if ((e.target as Element).closest('.card, .bigstar, a, button')) return;
      lastX = startX = e.clientX;
      lastY = startY = e.clientY;
      scroll.vYaw = scroll.vPitch = 0;
      if (e.pointerType === 'touch') {
        touch = 'pending';
        return;
      }
      scroll.dragging = true;
      document.documentElement.classList.add('dragging');
    };
    const onDrag = (e: PointerEvent) => {
      if (touch === 'pending') {
        const dx = e.clientX - startX, dy = e.clientY - startY;
        if (Math.hypot(dx, dy) < 10) return;
        if (Math.abs(dx) > Math.abs(dy) * 1.2) {
          touch = 'turn';
          scroll.dragging = true;
          lastX = e.clientX;
        } else {
          touch = 'none'; // a scroll: leave it to the browser
          return;
        }
      }
      if (!scroll.dragging) return;
      const dx = (e.clientX - lastX) / window.innerWidth;
      const dy = touch === 'turn' ? 0 : (e.clientY - lastY) / window.innerHeight;
      lastX = e.clientX;
      lastY = e.clientY;
      scroll.vYaw = -dx * 3.2;
      scroll.vPitch = dy * 2.0;
      scroll.yaw += scroll.vYaw;
      scroll.pitch += scroll.vPitch;
    };
    const onUp = () => {
      touch = 'none';
      scroll.dragging = false;
      document.documentElement.classList.remove('dragging');
    };
    window.addEventListener('pointermove', onMove, { passive: true });
    window.addEventListener('pointerdown', onDown);
    window.addEventListener('pointermove', onDrag, { passive: true });
    window.addEventListener('pointerup', onUp);
    window.addEventListener('pointercancel', onUp);
    return () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerdown', onDown);
      window.removeEventListener('pointermove', onDrag);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('pointercancel', onUp);
    };
  }, []);

  if (!probe.ok) return <NoWebGL />;

  return (
    <SceneBoundary>
      <Canvas
        dpr={[1, tier === 'high' ? 1.75 : 1.25]}
        camera={{ fov: 50, near: 0.1, far: 200, position: [0, 4.6, 4.4] }}
        gl={{ antialias: false, powerPreference: 'high-performance', alpha: true }}
        fallback={<NoWebGL />}
        onCreated={({ gl }) => {
          gl.domElement.addEventListener('webglcontextlost', sceneFailed);
          window.dispatchEvent(new Event('scene-ready'));
        }}
      >
        {pinned ? null : <PerfGuard onEffectsOff={() => setEffects(false)} onLowTier={() => setTier('low')} />}
        <CameraRig />
        <Stars count={tier === 'low' ? 1500 : 3500} />
        <Nebula />
        <BigStars stars={stars} getMorph={() => scroll.morph} />
        <Particles tier={tier} />
        <InkLayer tier={tier} />
        {tier !== 'low' && effects ? (
          <EffectComposer multisampling={0}>
            <Bloom mipmapBlur intensity={0.85} luminanceThreshold={0.05} luminanceSmoothing={0.4} radius={0.7} />
            <Noise opacity={0.035} />
            <Vignette offset={0.25} darkness={0.75} />
          </EffectComposer>
        ) : (
          <></>
        )}
      </Canvas>
    </SceneBoundary>
  );
}
