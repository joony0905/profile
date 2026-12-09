import { useFrame, useThree } from '@react-three/fiber';
import { stopIndex } from '../three/progress';
import { useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { mulberry32 } from '../three/shapes';
import { compactStars, starScreenPos } from '../three/layout';

/** Screen position of a big star in % of the viewport (desktop layout). */
export interface StarSpec { pos: [number, number] }

// Big stars live in the WebGL scene (so bloom and the nebula wrap them), riding a
// layer fixed to the camera so they keep their place on screen as the table of
// contents. The HTML buttons on top are only hit areas and labels.

const DEPTH = 16;
const DISK = 260; // swirling dust particles per star
const LINK = 140; // drifting dust particles per constellation link

function spikeTexture(): THREE.CanvasTexture {
  const s = 256;
  const cv = document.createElement('canvas');
  cv.width = cv.height = s;
  const ctx = cv.getContext('2d')!;
  const c = s / 2;
  const halo = ctx.createRadialGradient(c, c, 0, c, c, c);
  halo.addColorStop(0, 'rgba(255,255,255,1)');
  halo.addColorStop(0.06, 'rgba(235,242,255,0.95)');
  halo.addColorStop(0.18, 'rgba(150,185,255,0.35)');
  halo.addColorStop(0.5, 'rgba(90,120,255,0.08)');
  halo.addColorStop(1, 'rgba(60,80,200,0)');
  ctx.fillStyle = halo;
  ctx.fillRect(0, 0, s, s);
  // diffraction spikes
  ctx.globalCompositeOperation = 'lighter';
  for (const [w, h, a] of [[s, 3, 0.9], [3, s, 0.9], [s * 0.55, 1.5, 0.4], [1.5, s * 0.55, 0.4]] as const) {
    const g = w > h
      ? ctx.createLinearGradient(c - w / 2, 0, c + w / 2, 0)
      : ctx.createLinearGradient(0, c - h / 2, 0, c + h / 2);
    g.addColorStop(0, 'rgba(200,220,255,0)');
    g.addColorStop(0.5, `rgba(235,242,255,${a})`);
    g.addColorStop(1, 'rgba(200,220,255,0)');
    ctx.fillStyle = g;
    ctx.save();
    if (w < s && h < s) {
      ctx.translate(c, c);
      ctx.rotate(Math.PI / 4);
      ctx.translate(-c, -c);
    }
    ctx.fillRect(c - w / 2, c - h / 2, w, h);
    ctx.restore();
  }
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

const dustVertex = /* glsl */ `
uniform vec3 uCenters[6];
uniform float uGlow[6];
uniform float uTime;
uniform float uPixelRatio;
uniform float uDisk; // disk radius scale (smaller when the stars sit in a tight row)
attribute vec4 aDust; // kind (0 disk, 1 link), star, p1, p2
varying float vAlpha;
void main() {
  int star = int(aDust.y + 0.5);
  vec3 c = uCenters[star];
  vec3 p;
  float glow = uGlow[star];
  if (aDust.x < 0.5) {
    // a small tilted spiral disk around the star
    float r = aDust.z;
    float a = aDust.w + uTime * (0.35 / (r + 0.25));
    p = c + vec3(cos(a) * r, sin(a) * r * 0.38, sin(a) * r * 0.5) * uDisk;
    vAlpha = (0.25 + 0.75 * glow) * (1.0 - r / 1.2);
  } else {
    // dust drifting along the constellation line to the next star
    int nxt = int(min(aDust.y + 1.0, 5.0) + 0.5);
    vec3 b = uCenters[nxt];
    float t = fract(aDust.z + uTime * 0.015);
    p = mix(c, b, t) + vec3(0.0, sin(t * 9.0 + aDust.w * 6.0) * 0.05, 0.0) + (aDust.w - 0.5) * 0.12;
    vAlpha = 0.22 * sin(3.14159 * t);
  }
  vec4 mv = modelViewMatrix * vec4(p, 1.0);
  gl_Position = projectionMatrix * mv;
  gl_PointSize = (2.0 + glow * 1.5) * uPixelRatio * (aDust.x < 0.5 ? 1.0 : 0.8);
}
`;

const dustFragment = /* glsl */ `
varying float vAlpha;
void main() {
  float d = length(gl_PointCoord - 0.5);
  float a = smoothstep(0.5, 0.0, d);
  gl_FragColor = vec4(0.72, 0.8, 1.0, a * vAlpha);
}
`;

export default function BigStars({ stars, getMorph }: { stars: StarSpec[]; getMorph: () => number }) {
  const { camera, size, gl } = useThree();
  const layer = useRef<THREE.Group>(null);
  const hover = useRef(-1);
  const n = Math.min(stars.length, 6);

  const tex = useMemo(() => spikeTexture(), []);
  const spriteMats = useMemo(
    () =>
      Array.from({ length: n }, (_, i) =>
        new THREE.SpriteMaterial({
          map: tex,
          color: new THREE.Color().setHSL(0.6 + (i % 3) * 0.03, 0.6, 0.82),
          transparent: true,
          depthWrite: false,
          blending: THREE.AdditiveBlending,
        }),
      ),
    [tex, n],
  );

  const dust = useMemo(() => {
    const rng = mulberry32(1905);
    const total = n * DISK + Math.max(0, n - 1) * LINK;
    const attr = new Float32Array(total * 4);
    let k = 0;
    for (let s = 0; s < n; s++) {
      for (let i = 0; i < DISK; i++, k++) {
        attr.set([0, s, 0.12 + Math.pow(rng(), 0.7) * 1.0, rng() * Math.PI * 2], k * 4);
      }
    }
    for (let s = 0; s < n - 1; s++) {
      for (let i = 0; i < LINK; i++, k++) attr.set([1, s, rng(), rng()], k * 4);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(total * 3), 3));
    g.setAttribute('aDust', new THREE.BufferAttribute(attr, 4));
    g.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 0, -DEPTH), 40);
    const m = new THREE.ShaderMaterial({
      vertexShader: dustVertex,
      fragmentShader: dustFragment,
      uniforms: {
        uCenters: { value: Array.from({ length: 6 }, () => new THREE.Vector3()) },
        uGlow: { value: new Array(6).fill(0) },
        uTime: { value: 0 },
        uPixelRatio: { value: Math.min(gl.getPixelRatio(), 2) },
        uDisk: { value: 1 },
      },
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    return { g, m };
  }, [n, gl]);

  useEffect(() => {
    const onHover = (e: Event) => (hover.current = (e as CustomEvent<number>).detail);
    window.addEventListener('star-hover', onHover);
    return () => {
      window.removeEventListener('star-hover', onHover);
      tex.dispose();
      spriteMats.forEach((m) => m.dispose());
      dust.g.dispose();
      dust.m.dispose();
    };
  }, [tex, spriteMats, dust]);

  const spriteRefs = useRef<(THREE.Sprite | null)[]>([]);
  const glow = useRef<number[]>(new Array(6).fill(0));

  useFrame((_, dt) => {
    const cam = camera as THREE.PerspectiveCamera;
    if (!layer.current) return;
    layer.current.position.copy(cam.position);
    layer.current.quaternion.copy(cam.quaternion);

    const halfH = DEPTH * Math.tan(THREE.MathUtils.degToRad(cam.fov / 2));
    const halfW = halfH * (size.width / size.height);
    const narrow = compactStars(size.width, size.height);
    // in the folded row the stars are closer together than on desktop: keep them apart
    const spacing = narrow ? Math.min(1, (halfW * 2 * 0.164) / 2.6) : 1;
    dust.m.uniforms.uDisk.value = spacing;
    dust.m.uniforms.uPixelRatio.value = Math.min(gl.getPixelRatio(), 2);
    const t = (dust.m.uniforms.uTime.value += dt);
    const active = stopIndex(getMorph());
    const centers = dust.m.uniforms.uCenters.value as THREE.Vector3[];
    for (let i = 0; i < n; i++) {
      const [px, py] = starScreenPos(i, n, stars[i].pos, narrow); // same layout as the HTML buttons
      const x = (px / 50 - 1) * halfW;
      const y = (1 - py / 50) * halfH;
      const bob = Math.sin(t * 0.6 + i * 1.7) * 0.04;
      centers[i].set(x, y + bob, -DEPTH);
      const want = i === active ? 1 : i === hover.current ? 0.8 : 0;
      glow.current[i] += (want - glow.current[i]) * (1 - Math.exp(-dt * 5));
      dust.m.uniforms.uGlow.value[i] = glow.current[i];
      const sp = spriteRefs.current[i];
      if (sp) {
        sp.position.copy(centers[i]);
        const pulse = 1 + 0.08 * Math.sin(t * 1.7 + i * 2.1);
        const sc = (narrow ? 1.9 * spacing : 1.9) * (1 + 0.55 * glow.current[i]) * pulse;
        sp.scale.set(sc, sc, 1);
        spriteMats[i].opacity = 0.75 + 0.25 * glow.current[i];
      }
    }
  });

  return (
    <group ref={layer}>
      <points geometry={dust.g} material={dust.m} frustumCulled={false} />
      {spriteMats.map((m, i) => (
        <sprite key={i} ref={(el) => (spriteRefs.current[i] = el)} material={m} />
      ))}
    </group>
  );
}
