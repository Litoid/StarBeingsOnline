// made by alienGraphs | client/src/render/WorldGroundingAndShafts3D.ts
// LEVEL >= 5 instanced soft contact grounding AO under props/structures + mood-matched god-ray shafts & dust motes.
import { MAP_ID, TOWN_SPAWN_TX, TOWN_SPAWN_TY } from '@rpg/shared';
import type { LightingMood } from './GraphicsConfig.js';
import { THREE } from './ThreeTypes.js';
import type { MoodAtmospherePreset } from './WorldAtmosphere3D.js';
import type { PropPos } from './WorldLandmarks3D.js';

// ===== PROCEDURAL SOFT RADIAL CONTACT AO TEXTURE =====
let cachedContactAoTex: THREE.CanvasTexture | null = null;

function getContactAoTexture(): THREE.CanvasTexture {
  if (cachedContactAoTex) return cachedContactAoTex;
  const size = 64;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d');
  if (ctx) {
    const g = ctx.createRadialGradient(size * 0.5, size * 0.5, size * 0.06, size * 0.5, size * 0.5, size * 0.5);
    g.addColorStop(0, 'rgba(14, 18, 32, 0.52)');
    g.addColorStop(0.42, 'rgba(16, 20, 36, 0.32)');
    g.addColorStop(0.75, 'rgba(18, 22, 38, 0.11)');
    g.addColorStop(1, 'rgba(18, 22, 38, 0.0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, size, size);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.needsUpdate = true;
  cachedContactAoTex = tex;
  return tex;
}

// ===== INSTANCED CONTACT GROUNDING (1 DRAW CALL PER ZONE) =====
interface ContactPad {
  x: number;
  z: number;
  sx: number;
  sz: number;
}

export function buildStaticContactGrounding(
  mapId: number,
  huts: readonly PropPos[],
  trees: readonly PropPos[],
  pillars: readonly PropPos[],
  crystals: readonly PropPos[],
): THREE.InstancedMesh {
  const pads: ContactPad[] = [];

  if (mapId === MAP_ID.STARHAVEN_BASE) {
    pads.push({ x: TOWN_SPAWN_TX, z: TOWN_SPAWN_TY - 6, sx: 5.2, sz: 5.2 });
    for (let i = 0; i < huts.length; i++) {
      pads.push({ x: huts[i]!.tx, z: huts[i]!.ty, sx: 3.9, sz: 3.5 });
    }
  }
  for (let i = 0; i < trees.length; i++) {
    pads.push({ x: trees[i]!.tx, z: trees[i]!.ty, sx: 2.55, sz: 2.55 });
  }
  for (let i = 0; i < pillars.length; i++) {
    pads.push({ x: pillars[i]!.tx, z: pillars[i]!.ty, sx: 1.55, sz: 1.55 });
  }
  for (let i = 0; i < crystals.length; i++) {
    pads.push({ x: crystals[i]!.tx, z: crystals[i]!.ty, sx: 1.95, sz: 1.95 });
  }

  const geo = new THREE.PlaneGeometry(1, 1);
  geo.rotateX(-Math.PI / 2);
  const mat = new THREE.MeshBasicMaterial({
    map: getContactAoTexture(),
    transparent: true,
    opacity: 0.88,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -1,
  });

  const count = Math.max(1, pads.length);
  const mesh = new THREE.InstancedMesh(geo, mat, count);
  const dummy = new THREE.Object3D();
  for (let i = 0; i < pads.length; i++) {
    const p = pads[i]!;
    dummy.position.set(p.x, 0.018, p.z);
    dummy.rotation.set(0, 0, 0);
    dummy.scale.set(p.sx, 1, p.sz);
    dummy.updateMatrix();
    mesh.setMatrixAt(i, dummy.matrix);
  }
  mesh.count = pads.length;
  mesh.instanceMatrix.needsUpdate = true;
  mesh.frustumCulled = false;
  mesh.renderOrder = 1;
  return mesh;
}

// ===== VOLUMETRIC GOD-RAY SHAFTS & GPU-ANIMATED DUST MOTES =====
const SHAFT_VERT = `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const SHAFT_FRAG = `
  uniform float uTime;
  uniform vec3 uColor;
  uniform float uOpacity;
  uniform float uSeed;
  varying vec2 vUv;

  void main() {
    float edgeX = sin(vUv.x * 3.14159265);
    edgeX = pow(max(edgeX, 0.0), 2.2);
    float edgeY = smoothstep(0.0, 0.28, vUv.y) * smoothstep(1.0, 0.12, vUv.y);
    float shimmer = 0.78 + 0.22 * sin(uTime * 0.85 + vUv.x * 6.0 + uSeed * 4.0);
    float alpha = edgeX * edgeY * shimmer * uOpacity;
    gl_FragColor = vec4(uColor, alpha);
  }
`;

const MOTE_VERT = `
  attribute vec3 aSeed;
  uniform float uTime;
  uniform vec3 uAnchor;
  uniform float uSize;
  varying float vAlpha;

  void main() {
    vec3 local = position;
    float t = uTime * (0.35 + aSeed.x * 0.45) + aSeed.y * 6.2831;
    local.x += sin(t) * (0.6 + aSeed.z * 0.8);
    local.y = mod(local.y + uTime * (0.14 + aSeed.z * 0.16), 7.5) + 0.45;
    local.z += cos(t * 0.85) * (0.6 + aSeed.x * 0.8);

    vec3 worldPos = uAnchor + local;
    vec4 mvPos = modelViewMatrix * vec4(worldPos, 1.0);
    gl_Position = projectionMatrix * mvPos;
    gl_PointSize = clamp(uSize * (16.0 / max(1.0, -mvPos.z)), 1.5, 6.5);

    float twinkle = 0.45 + 0.55 * sin(uTime * (1.8 + aSeed.z * 2.2) + aSeed.y * 12.0);
    float heightFade = smoothstep(0.35, 1.2, local.y) * smoothstep(7.9, 5.8, local.y);
    vAlpha = twinkle * heightFade;
  }
`;

const MOTE_FRAG = `
  uniform vec3 uColor;
  uniform float uOpacity;
  varying float vAlpha;

  void main() {
    float d = length(gl_PointCoord - 0.5);
    if (d > 0.5) discard;
    float soft = pow(max(0.0, 1.0 - d * 2.0), 2.2);
    gl_FragColor = vec4(uColor, soft * vAlpha * uOpacity);
  }
`;

const SHAFT_OFFSETS: readonly [number, number, number][] = [
  [-6.5, 5.2, -5.0],
  [1.5, 5.6, -6.5],
  [7.2, 5.0, -1.5],
  [-3.8, 5.4, 4.2],
  [5.4, 5.2, 5.6],
];

export class AtmosphereShafts3D {
  readonly group = new THREE.Group();
  private readonly shafts: THREE.Mesh[] = [];
  private readonly shaftMats: THREE.ShaderMaterial[] = [];
  private readonly motes: THREE.Points;
  private readonly moteMat: THREE.ShaderMaterial;
  private readonly moteCount = 120;

  constructor(scene: THREE.Scene) {
    const shaftGeo = new THREE.PlaneGeometry(3.8, 12.5);
    for (let i = 0; i < SHAFT_OFFSETS.length; i++) {
      const mat = new THREE.ShaderMaterial({
        uniforms: {
          uTime: { value: 0 },
          uColor: { value: new THREE.Color(0xfff0c4) },
          uOpacity: { value: 0.13 },
          uSeed: { value: i * 1.37 },
        },
        vertexShader: SHAFT_VERT,
        fragmentShader: SHAFT_FRAG,
        transparent: true,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        side: THREE.DoubleSide,
      });
      const mesh = new THREE.Mesh(shaftGeo, mat);
      const off = SHAFT_OFFSETS[i]!;
      mesh.position.set(off[0], off[1], off[2]);
      mesh.renderOrder = 3;
      this.shafts.push(mesh);
      this.shaftMats.push(mat);
      this.group.add(mesh);
    }

    const pos = new Float32Array(this.moteCount * 3);
    const seeds = new Float32Array(this.moteCount * 3);
    for (let i = 0; i < this.moteCount; i++) {
      const h1 = Math.abs(Math.sin(i * 12.9898 + 1.23) * 43758.5453) % 1;
      const h2 = Math.abs(Math.sin(i * 78.233 + 4.56) * 43758.5453) % 1;
      const h3 = Math.abs(Math.sin(i * 39.425 + 7.89) * 43758.5453) % 1;
      pos[i * 3] = (h1 - 0.5) * 26;
      pos[i * 3 + 1] = h2 * 7.5;
      pos[i * 3 + 2] = (h3 - 0.5) * 26;
      seeds[i * 3] = h1;
      seeds[i * 3 + 1] = h2;
      seeds[i * 3 + 2] = h3;
    }
    const moteGeo = new THREE.BufferGeometry();
    moteGeo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    moteGeo.setAttribute('aSeed', new THREE.BufferAttribute(seeds, 3));
    this.moteMat = new THREE.ShaderMaterial({
      uniforms: {
        uTime: { value: 0 },
        uAnchor: { value: new THREE.Vector3() },
        uColor: { value: new THREE.Color(0xfff4d2) },
        uOpacity: { value: 0.72 },
        uSize: { value: 4.2 },
      },
      vertexShader: MOTE_VERT,
      fragmentShader: MOTE_FRAG,
      transparent: true,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    this.motes = new THREE.Points(moteGeo, this.moteMat);
    this.motes.frustumCulled = false;
    this.motes.renderOrder = 4;
    this.group.add(this.motes);
    this.group.visible = false;
    scene.add(this.group);
  }

  configure(level: number, mapId: number, mood: LightingMood, preset: MoodAtmospherePreset, fastMode: boolean): void {
    const active = level >= 5;
    this.group.visible = active;
    if (!active) return;

    let shaftHex = 0xfff2c6;
    let shaftOpacity = 0.12;
    let moteHex = 0xfff5d4;
    let moteOpacity = 0.68;

    if (mapId === MAP_ID.VOID_VAULT) {
      shaftHex = mood === 'night' ? 0x9e72ff : 0xc08cff;
      shaftOpacity = 0.14;
      moteHex = 0xd2a8ff;
      moteOpacity = 0.78;
    } else if (mood === 'evening') {
      shaftHex = 0xffae66;
      shaftOpacity = 0.17;
      moteHex = 0xffcf8a;
      moteOpacity = 0.82;
    } else if (mood === 'night') {
      shaftHex = 0x8cb8ff;
      shaftOpacity = 0.13;
      moteHex = 0xb8dcff;
      moteOpacity = 0.74;
    }

    // Align god-ray planes along the active directional sun/moon vector
    const tiltZ = Math.atan2(preset.sunDir[0], Math.max(8, preset.sunDir[1])) * 0.62;
    const tiltX = Math.atan2(preset.sunDir[2], Math.max(8, preset.sunDir[1])) * 0.25;
    for (let i = 0; i < this.shafts.length; i++) {
      this.shafts[i]!.visible = !fastMode || i < 3;
      this.shafts[i]!.rotation.set(tiltX, Math.PI * 0.25, -tiltZ);
      this.shaftMats[i]!.uniforms.uColor!.value.setHex(shaftHex);
      this.shaftMats[i]!.uniforms.uOpacity!.value = shaftOpacity;
    }
    this.moteMat.uniforms.uColor!.value.setHex(moteHex);
    this.moteMat.uniforms.uOpacity!.value = moteOpacity;
    this.motes.geometry.setDrawRange(0, fastMode ? 60 : this.moteCount);
  }

  update(nowSec: number, selfX: number, selfY: number): void {
    if (!this.group.visible) return;
    this.group.position.set(selfX, 0, selfY);
    this.moteMat.uniforms.uTime!.value = nowSec;
    this.moteMat.uniforms.uAnchor!.value.set(0, 0, 0);
    for (let i = 0; i < this.shaftMats.length; i++) {
      this.shaftMats[i]!.uniforms.uTime!.value = nowSec;
    }
  }
}
