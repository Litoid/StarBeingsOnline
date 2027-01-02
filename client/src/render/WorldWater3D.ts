// made by alienGraphs | client/src/render/WorldWater3D.ts
// LEVEL >= 4 procedural animated normal/caustic water shader with Schlick Fresnel sky reflections & Nebula basins.
import { TOWN_SPAWN_TX, TOWN_SPAWN_TY } from '@rpg/shared';
import type { PbrMaterialSet } from './PbrMaterialFactory.js';
import { THREE } from './ThreeTypes.js';
import type { MoodAtmospherePreset } from './WorldAtmosphere3D.js';

export interface AnimatedWaterHandle {
  uniforms: {
    uTime: { value: number };
    uSkyColor: { value: THREE.Color };
    uHorizonColor: { value: THREE.Color };
    uSunColor: { value: THREE.Color };
    uSunDir: { value: THREE.Vector3 };
    uDeepColor: { value: THREE.Color };
    uShallowColor: { value: THREE.Color };
    uFoamColor: { value: THREE.Color };
    uCausticStrength: { value: number };
    uRippleSpeed: { value: number };
    uCoreGlow: { value: number };
    uOpacity: { value: number };
  };
  material: THREE.ShaderMaterial;
}

export interface AnimatedWaterOptions {
  deepHex: number;
  shallowHex: number;
  foamHex?: number;
  causticStrength?: number;
  rippleSpeed?: number;
  coreGlow?: number;
  opacity?: number;
}

// ===== PROCEDURAL ANIMATED NORMAL + CAUSTIC + FRESNEL WATER SHADER =====
const WATER_VERT = `
  varying vec2 vUv;
  varying vec3 vWorldPos;
  void main() {
    vUv = uv;
    vec4 wp = modelMatrix * vec4(position, 1.0);
    vWorldPos = wp.xyz;
    gl_Position = projectionMatrix * viewMatrix * wp;
  }
`;

const WATER_FRAG = `
  uniform float uTime;
  uniform vec3 uSkyColor;
  uniform vec3 uHorizonColor;
  uniform vec3 uSunColor;
  uniform vec3 uSunDir;
  uniform vec3 uDeepColor;
  uniform vec3 uShallowColor;
  uniform vec3 uFoamColor;
  uniform float uCausticStrength;
  uniform float uRippleSpeed;
  uniform float uCoreGlow;
  uniform float uOpacity;

  varying vec2 vUv;
  varying vec3 vWorldPos;

  float waveHeight(vec2 p, float t) {
    float w1 = sin(p.x * 3.8 + t * 1.9 + sin(p.y * 2.4 - t * 1.1));
    float w2 = cos(p.y * 4.5 - t * 1.6 + cos(p.x * 3.1 + t * 0.9));
    float w3 = sin((p.x + p.y) * 5.2 - t * 2.3) * 0.5;
    return (w1 + w2 + w3) * 0.33;
  }

  void main() {
    vec2 centered = (vUv - 0.5) * 2.0;
    float radial = length(centered);
    float t = uTime * uRippleSpeed;

    // Concentric fountain rings + world-space organic wave interference
    float ringWave = sin(radial * 20.0 - t * 3.4) * (1.0 - smoothstep(0.15, 0.98, radial));
    vec2 wp = vWorldPos.xz * 1.25;
    float eps = 0.06;
    float h0 = waveHeight(wp, t) + ringWave * 0.35;
    float hx = waveHeight(wp + vec2(eps, 0.0), t) + sin((radial + 0.025) * 20.0 - t * 3.4) * 0.3;
    float hz = waveHeight(wp + vec2(0.0, eps), t) + sin((radial - 0.025) * 20.0 - t * 3.4) * 0.3;

    vec3 N = normalize(vec3((h0 - hx) * 2.4, 1.0, (h0 - hz) * 2.4));
    vec3 V = normalize(cameraPosition - vWorldPos);
    vec3 L = normalize(uSunDir);
    vec3 H = normalize(L + V);

    // Depth color gradient from luminous basin core to deeper rim
    vec3 waterBase = mix(uShallowColor, uDeepColor, smoothstep(0.15, 0.92, radial));

    // Dual-layer animated caustic web
    float cA = abs(sin((wp.x * 2.7 + wp.y * 1.9) + t * 1.5 + ringWave * 1.6));
    float cB = abs(cos((wp.x * 2.1 - wp.y * 2.9) - t * 1.3 - ringWave * 1.4));
    float caustic = pow(1.0 - min(cA, cB), 4.0) * uCausticStrength * (1.0 - radial * 0.45);
    waterBase += uShallowColor * caustic * 0.72 + vec3(0.45, 0.95, 1.0) * caustic * 0.35;

    // Schlick Fresnel sky + horizon reflection
    float ndv = max(dot(N, V), 0.0);
    float fresnel = clamp(0.06 + 0.94 * pow(1.0 - ndv, 3.6), 0.0, 1.0);
    vec3 reflSky = mix(uHorizonColor, uSkyColor, clamp(N.y * 0.75 + 0.15, 0.0, 1.0));

    // Crisp sun specular sparkle + secondary sky glint
    float spec = pow(max(dot(N, H), 0.0), 72.0) * 1.45;
    float glint = pow(max(dot(N, normalize(vec3(-L.x, L.y * 1.2, -L.z) + V)), 0.0), 28.0) * 0.25;

    vec3 col = mix(waterBase, reflSky, fresnel * 0.68);
    col += uSunColor * (spec + glint);

    // Subtle rim foam & center core emissive pulse (catches LEVEL 6 HDR bloom cleanly)
    float foam = smoothstep(0.84, 0.98, radial) * (0.45 + 0.35 * sin(radial * 28.0 - t * 2.6));
    float rippleCrest = smoothstep(0.74, 0.96, ringWave) * (1.0 - radial) * 0.28;
    col = mix(col, uFoamColor, clamp(foam + rippleCrest, 0.0, 0.78));
    col += uShallowColor * exp(-radial * 3.8) * uCoreGlow;

    gl_FragColor = vec4(col, uOpacity);
  }
`;

// ===== FACTORY & MOOD SYNCHRONIZATION =====
export function createAnimatedWaterMaterial(opts: AnimatedWaterOptions): AnimatedWaterHandle {
  const uniforms = {
    uTime: { value: 0 },
    uSkyColor: { value: new THREE.Color(0x4ca8ff) },
    uHorizonColor: { value: new THREE.Color(0xf7ebd2) },
    uSunColor: { value: new THREE.Color(0xfff4dc) },
    uSunDir: { value: new THREE.Vector3(18, 28, 12) },
    uDeepColor: { value: new THREE.Color(opts.deepHex) },
    uShallowColor: { value: new THREE.Color(opts.shallowHex) },
    uFoamColor: { value: new THREE.Color(opts.foamHex ?? 0xe8fcff) },
    uCausticStrength: { value: opts.causticStrength ?? 0.85 },
    uRippleSpeed: { value: opts.rippleSpeed ?? 1.0 },
    uCoreGlow: { value: opts.coreGlow ?? 0.52 },
    uOpacity: { value: opts.opacity ?? 0.92 },
  };
  const material = new THREE.ShaderMaterial({
    uniforms,
    vertexShader: WATER_VERT,
    fragmentShader: WATER_FRAG,
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  return { uniforms, material };
}

export function syncWaterMood(handles: readonly AnimatedWaterHandle[], preset: MoodAtmospherePreset): void {
  for (let i = 0; i < handles.length; i++) {
    const u = handles[i]!.uniforms;
    u.uSkyColor.value.setHex(preset.midHex);
    u.uHorizonColor.value.setHex(preset.horizonHex);
    u.uSunColor.value.setHex(preset.keyColor);
    u.uSunDir.value.set(preset.sunDir[0], preset.sunDir[1], preset.sunDir[2]);
  }
}

export function updateAnimatedWater(handles: readonly AnimatedWaterHandle[], nowSec: number): void {
  for (let i = 0; i < handles.length; i++) {
    handles[i]!.uniforms.uTime.value = nowSec;
  }
}

// ===== NEBULA OUTPOST CRYSTAL WATER BASINS (LEVEL >= 4) =====
const NEBULA_BASINS: readonly { tx: number; ty: number; radius: number; hasSpire: boolean }[] = [
  { tx: TOWN_SPAWN_TX, ty: TOWN_SPAWN_TY - 6, radius: 2.3, hasSpire: true },
  { tx: 26, ty: 28, radius: 3.4, hasSpire: true },
  { tx: 22, ty: 24, radius: 1.9, hasSpire: false },
  { tx: 30, ty: 36, radius: 2.1, hasSpire: false },
];

export function buildNebulaCrystalBasins(
  group: THREE.Group,
  pbr: PbrMaterialSet | null,
  waterHandles: AnimatedWaterHandle[],
): void {
  const rimMat: THREE.Material = pbr
    ? pbr.marble
    : new THREE.MeshStandardMaterial({ color: 0xb6c8db, roughness: 0.45, metalness: 0.1 });
  const crystalMat: THREE.Material = pbr
    ? pbr.nebulaCrystal
    : new THREE.MeshStandardMaterial({
        color: 0x7ef5ff, emissive: 0x26d4f0, emissiveIntensity: 0.9, roughness: 0.2, metalness: 0.15,
      });

  const waterHandle = createAnimatedWaterMaterial({
    deepHex: 0x0f5c82,
    shallowHex: 0x4df4ff,
    foamHex: 0xdffeff,
    causticStrength: 1.05,
    rippleSpeed: 0.92,
    coreGlow: 0.65,
    opacity: 0.93,
  });
  waterHandles.push(waterHandle);

  for (let i = 0; i < NEBULA_BASINS.length; i++) {
    const b = NEBULA_BASINS[i]!;
    const bg = new THREE.Group();
    bg.position.set(b.tx, 0, b.ty);

    const rim = new THREE.Mesh(new THREE.TorusGeometry(b.radius, 0.22, 10, 32), rimMat);
    rim.rotation.x = Math.PI / 2;
    rim.position.y = 0.18;
    rim.castShadow = true;
    rim.receiveShadow = true;

    const surface = new THREE.Mesh(new THREE.CircleGeometry(b.radius - 0.08, 32), waterHandle.material);
    surface.rotation.x = -Math.PI / 2;
    surface.position.y = 0.24;

    bg.add(rim, surface);
    if (b.hasSpire) {
      const spire = new THREE.Mesh(new THREE.OctahedronGeometry(0.42, 0), crystalMat);
      spire.scale.set(0.7, 1.7, 0.7);
      spire.position.y = 0.95;
      spire.castShadow = true;
      bg.add(spire);
    }
    group.add(bg);
  }
}
