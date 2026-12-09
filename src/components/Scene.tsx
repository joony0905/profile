import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { EffectComposer, Bloom, Vignette, Noise } from '@react-three/postprocessing';
import { useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import {
  mulberry32,
  ribbonRing,
  vortex,
  dataNodes,
  lorenz,
  knowledgeGraph,
  galaxy,
} from '../three/shapes';
import {
  pointsVertex,
  pointsFragment,
  linesVertex,
  linesFragment,
  starsVertex,
  starsFragment,
} from '../three/shaders';
import { cameraAt, progressToMorph } from '../three/timeline';

type Tier = 'high' | 'mid' | 'low';

function detectTier(): Tier {
  const w = window.innerWidth;
  const cores = navigator.hardwareConcurrency ?? 4;
  if (w < 768 || cores <= 4) return w < 768 ? 'low' : 'mid';
  return 'high';
}

const COUNTS: Record<Tier, number> = { high: 36000, mid: 18000, low: 9000 };
const COLOR_A = new THREE.Color('#5b8dff');
const COLOR_B = new THREE.Color('#e8eeff');

const reducedMotion = () =>
  typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

/** Shared scroll state, read every frame (no React re-renders). */
const scroll = { morph: 0, prevMorph: 0, mouseX: 0, mouseY: 0 };

function scrollProgress(): number {
  const max = document.documentElement.scrollHeight - window.innerHeight;
  return max > 0 ? window.scrollY / max : 0;
}

function buildFormations(count: number) {
  const rng = mulberry32(905);
  const p0 = ribbonRing(count, rng);
  const p1 = vortex(count, rng);
  const p2 = dataNodes(count, rng);
  const { pos: p3, order } = lorenz(count, rng);
  const p4 = knowledgeGraph(count, rng);
  const p5 = galaxy(count, rng);
  const rand = new Float32Array(count * 4);
  for (let i = 0; i < rand.length; i++) rand[i] = rng();
  return { p0, p1, p2, p3, p4, p5, order, rand };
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
  g.setAttribute('aOrder', new THREE.BufferAttribute(f.order, 1));
  g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 12);
  return g;
}

/** Every `stride`-th particle becomes a two-vertex streak segment. */
function linesGeometry(f: Formations, stride: number) {
  const total = f.order.length;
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
  g.setAttribute('aOrder', pick(f.order, 1));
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
  const lGeo = useMemo(() => linesGeometry(formations, tier === 'low' ? 3 : 4), [formations, tier]);

  const shared = useMemo(
    () => ({
      uMorph: { value: 0 },
      uTime: { value: 0 },
      uMotion: { value: motion },
      uColorA: { value: COLOR_A },
      uColorB: { value: COLOR_B },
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
          uSize: { value: tier === 'low' ? 34 : 26 },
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
    const t = shared.uTime.value + Math.min(dt, 0.05);
    shared.uTime.value = t;
    shared.uMorph.value = scroll.morph;
    const velocity = scroll.morph - scroll.prevMorph;
    // vortex chapter and any fast scroll get long streaks
    const w1 = Math.max(0, 1 - Math.abs(scroll.morph - 1));
    const transition = Math.sin(Math.PI * (scroll.morph % 1));
    lMat.uniforms.uTrailMorph.value = THREE.MathUtils.clamp(velocity * 5, -0.18, 0.18);
    lMat.uniforms.uTrailTime.value = 0.05 + w1 * 0.22 * motion;
    lMat.uniforms.uLineAlpha.value = 0.1 + 0.38 * w1 + 0.28 * transition;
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
    if (ref.current) ref.current.rotation.y = scroll.morph * 0.35;
  });
  return <points ref={ref} geometry={geo} material={mat} />;
}

function CameraRig() {
  const { camera, size } = useThree();
  const target = useRef<[number, number, number]>([0, 0, 0]);
  const look = useMemo(() => new THREE.Vector3(), []);
  useFrame((_, dt) => {
    // damp the scroll-driven morph so wheel steps feel continuous
    const goal = progressToMorph(scrollProgress());
    scroll.prevMorph = scroll.morph;
    scroll.morph += (goal - scroll.morph) * (1 - Math.exp(-dt * 3.5));
    if (Math.abs(goal - scroll.morph) < 1e-4) scroll.morph = goal;

    cameraAt(scroll.morph, target.current);
    // pull back on portrait screens so every formation fits the width
    const aspect = size.width / size.height;
    const fit = aspect < 1.2 ? Math.pow(1.2 / aspect, 0.85) : 1;
    const [x, y, z] = target.current.map((v) => v * fit);
    const k = 1 - Math.exp(-dt * 4);
    camera.position.x += (x + scroll.mouseX * 0.6 - camera.position.x) * k;
    camera.position.y += (y - scroll.mouseY * 0.4 - camera.position.y) * k;
    camera.position.z += (z - camera.position.z) * k;
    camera.lookAt(look);
    window.dispatchEvent(new CustomEvent('morph', { detail: scroll.morph }));
  });
  return null;
}

export default function Scene() {
  const tier = useMemo<Tier>(() => (typeof window === 'undefined' ? 'mid' : detectTier()), []);

  useEffect(() => {
    const onMove = (e: PointerEvent) => {
      scroll.mouseX = (e.clientX / window.innerWidth - 0.5) * 2;
      scroll.mouseY = (e.clientY / window.innerHeight - 0.5) * 2;
    };
    window.addEventListener('pointermove', onMove, { passive: true });
    return () => window.removeEventListener('pointermove', onMove);
  }, []);

  return (
    <Canvas
      dpr={[1, tier === 'high' ? 1.75 : 1.25]}
      camera={{ fov: 50, near: 0.1, far: 200, position: [0, 4.6, 4.4] }}
      gl={{ antialias: false, powerPreference: 'high-performance', alpha: true }}
      onCreated={() => window.dispatchEvent(new Event('scene-ready'))}
    >
      <CameraRig />
      <Stars count={tier === 'low' ? 1500 : 3500} />
      <Particles tier={tier} />
      {tier !== 'low' ? (
        <EffectComposer multisampling={0}>
          <Bloom mipmapBlur intensity={0.85} luminanceThreshold={0.05} luminanceSmoothing={0.4} radius={0.7} />
          <Noise opacity={0.035} />
          <Vignette offset={0.25} darkness={0.75} />
        </EffectComposer>
      ) : (
        <></>
      )}
    </Canvas>
  );
}
