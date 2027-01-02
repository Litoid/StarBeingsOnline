// made by alienGraphs | client/src/render/ToonMaterials.ts
import { MAP_ID } from '@rpg/shared';
import { THREE } from './ThreeTypes.js';

export interface ToonMatOptions {
  emissive?: number;
  emissiveIntensity?: number;
  transparent?: boolean;
  opacity?: number;
  map?: THREE.Texture;
  side?: THREE.Side;
  depthWrite?: boolean;
}

export interface SkyDomeUniforms {
  uTime: { value: number };
  uZenith: { value: THREE.Color };
  uMid: { value: THREE.Color };
  uHorizon: { value: THREE.Color };
  uCloud: { value: THREE.Color };
  uCloudAlpha: { value: number };
  uStars: { value: number };
}

export interface SkyDomeHandle {
  mesh: THREE.Mesh;
  uniforms: SkyDomeUniforms;
}

// ===== CACHED 3-BAND ANIME CEL-SHADING GRADIENT =====
let cachedAnimeToonTex: THREE.DataTexture | null = null;
let cachedHexRuneTex: THREE.CanvasTexture | null = null;

export function createAnimeToonMap(): THREE.DataTexture {
  if (cachedAnimeToonTex) return cachedAnimeToonTex;
  // Bright luminous 3-band ramp: [146, 214, 255] keeps shadows colorful like RO M
  const data = new Uint8Array([
    146, 146, 146, 255,
    214, 214, 214, 255,
    255, 255, 255, 255,
  ]);
  const tex = new THREE.DataTexture(data, 3, 1, THREE.RGBAFormat);
  tex.minFilter = THREE.NearestFilter;
  tex.magFilter = THREE.NearestFilter;
  tex.generateMipmaps = false;
  tex.needsUpdate = true;
  cachedAnimeToonTex = tex;
  return tex;
}

export function makeToonMat(colorHex: number, opts: ToonMatOptions = {}): THREE.MeshToonMaterial {
  const mat = new THREE.MeshToonMaterial({
    color: colorHex,
    gradientMap: createAnimeToonMap(),
    emissive: opts.emissive !== undefined ? new THREE.Color(opts.emissive) : new THREE.Color(0x000000),
    emissiveIntensity: opts.emissiveIntensity ?? 0,
    transparent: opts.transparent ?? false,
    opacity: opts.opacity ?? 1,
    map: opts.map ?? null,
    side: opts.side ?? THREE.FrontSide,
    depthWrite: opts.depthWrite ?? true,
  });
  return mat;
}

// ===== INVERTED-HULL ANIME INK OUTLINE HELPER =====
const outlineMatCache = new Map<number, THREE.MeshBasicMaterial>();

function getOutlineMaterial(outlineHex: number): THREE.MeshBasicMaterial {
  let mat = outlineMatCache.get(outlineHex);
  if (!mat) {
    mat = new THREE.MeshBasicMaterial({
      color: outlineHex,
      side: THREE.BackSide,
    });
    mat.userData.noFlash = true;
    outlineMatCache.set(outlineHex, mat);
  }
  return mat;
}

export function addToonOutline(mesh: THREE.Mesh, thickness = 1.055, outlineHex = 0x261c34): THREE.Mesh {
  const outline = new THREE.Mesh(mesh.geometry, getOutlineMaterial(outlineHex));
  outline.scale.set(thickness, thickness, thickness);
  outline.castShadow = false;
  outline.receiveShadow = false;
  outline.userData.noFlash = true;
  mesh.add(outline);
  return outline;
}

// ===== CACHED GLOWING CYAN 6-POINT HEX MAGIC RUNE TEXTURE =====
export function createHexRuneTexture(): THREE.CanvasTexture {
  if (cachedHexRuneTex) return cachedHexRuneTex;
  const size = 256;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d');
  if (ctx) {
    const cx = size * 0.5;
    const cy = size * 0.5;
    // Soft outer halo
    const halo = ctx.createRadialGradient(cx, cy, 42, cx, cy, 124);
    halo.addColorStop(0, 'rgba(90, 245, 255, 0.28)');
    halo.addColorStop(0.6, 'rgba(80, 232, 255, 0.14)');
    halo.addColorStop(0.84, 'rgba(130, 250, 255, 0.34)');
    halo.addColorStop(1, 'rgba(80, 232, 255, 0)');
    ctx.fillStyle = halo;
    ctx.fillRect(0, 0, size, size);

    ctx.strokeStyle = 'rgba(195, 252, 255, 0.96)';
    ctx.shadowColor = '#3ce6ff';
    ctx.shadowBlur = 10;

    // Concentric rune rings
    ctx.lineWidth = 4.5;
    ctx.beginPath(); ctx.arc(cx, cy, 102, 0, Math.PI * 2); ctx.stroke();
    ctx.lineWidth = 2.4;
    ctx.beginPath(); ctx.arc(cx, cy, 86, 0, Math.PI * 2); ctx.stroke();
    ctx.lineWidth = 2.0;
    ctx.beginPath(); ctx.arc(cx, cy, 46, 0, Math.PI * 2); ctx.stroke();

    // Two overlapping equilateral triangles (6-point hexagram)
    const r = 84;
    ctx.lineWidth = 3.2;
    for (let t = 0; t < 2; t++) {
      ctx.beginPath();
      for (let i = 0; i < 3; i++) {
        const a = (t * Math.PI) / 3 + (i * Math.PI * 2) / 3 - Math.PI / 2;
        const px = cx + Math.cos(a) * r;
        const py = cy + Math.sin(a) * r;
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();
      ctx.stroke();
    }

    // Cardinal & hex node diamonds
    ctx.fillStyle = '#e8ffff';
    for (let i = 0; i < 6; i++) {
      const a = (i * Math.PI) / 3 - Math.PI / 2;
      const px = cx + Math.cos(a) * 94;
      const py = cy + Math.sin(a) * 94;
      ctx.beginPath();
      ctx.arc(px, py, 3.6, 0, Math.PI * 2);
      ctx.fill();
    }

    // Subtle tick marks around outer band
    ctx.lineWidth = 2.0;
    for (let i = 0; i < 24; i++) {
      const a = (i * Math.PI * 2) / 24;
      const r0 = i % 2 === 0 ? 105 : 107;
      const r1 = i % 2 === 0 ? 115 : 112;
      ctx.beginPath();
      ctx.moveTo(cx + Math.cos(a) * r0, cy + Math.sin(a) * r0);
      ctx.lineTo(cx + Math.cos(a) * r1, cy + Math.sin(a) * r1);
      ctx.stroke();
    }
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  cachedHexRuneTex = tex;
  return tex;
}

// ===== LUMINOUS PROCEDURAL SKY DOME =====
export function buildSkyDome(mapId: number): SkyDomeHandle {
  let zenith = 0x4ca8ff;
  let mid = 0x9ad9ff;
  let horizon = 0xfff0ce;
  let cloudHex = 0xffffff;
  let cloudAlpha = 0.42;
  let starAmt = 0.0;

  if (mapId === MAP_ID.NEBULA_OUTPOST) {
    zenith = 0x2d62ad;
    mid = 0x69c8dc;
    horizon = 0xffd8be;
    cloudHex = 0xf0fbff;
    cloudAlpha = 0.36;
    starAmt = 0.25;
  } else if (mapId === MAP_ID.VOID_VAULT) {
    zenith = 0x241448;
    mid = 0x4b2b88;
    horizon = 0x714bb0;
    cloudHex = 0xc59eff;
    cloudAlpha = 0.24;
    starAmt = 0.85;
  }

  const uniforms = {
    uTime: { value: 0 },
    uZenith: { value: new THREE.Color(zenith) },
    uMid: { value: new THREE.Color(mid) },
    uHorizon: { value: new THREE.Color(horizon) },
    uCloud: { value: new THREE.Color(cloudHex) },
    uCloudAlpha: { value: cloudAlpha },
    uStars: { value: starAmt },
  };

  const mat = new THREE.ShaderMaterial({
    uniforms,
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
    vertexShader: `
      varying vec3 vLocalPos;
      void main() {
        vLocalPos = normalize(position);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      uniform float uTime;
      uniform vec3 uZenith;
      uniform vec3 uMid;
      uniform vec3 uHorizon;
      uniform vec3 uCloud;
      uniform float uCloudAlpha;
      uniform float uStars;
      varying vec3 vLocalPos;

      float hash21(vec2 p) {
        p = fract(p * vec2(123.34, 456.21));
        p += dot(p, p + 45.32);
        return fract(p.x * p.y);
      }

      float noise2(vec2 p) {
        vec2 i = floor(p);
        vec2 f = fract(p);
        f = f * f * (3.0 - 2.0 * f);
        float a = hash21(i);
        float b = hash21(i + vec2(1.0, 0.0));
        float c = hash21(i + vec2(0.0, 1.0));
        float d = hash21(i + vec2(1.0, 1.0));
        return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
      }

      void main() {
        float h = clamp(vLocalPos.y, 0.0, 1.0);
        vec3 col = mix(uHorizon, uMid, smoothstep(0.0, 0.34, h));
        col = mix(col, uZenith, smoothstep(0.28, 0.92, h));

        vec2 uv = vLocalPos.xz / (h + 0.28);
        float n = noise2(uv * 1.45 + vec2(uTime * 0.018, uTime * 0.009)) * 0.65
                + noise2(uv * 3.1 - vec2(uTime * 0.011, 0.0)) * 0.35;
        float cloudMask = smoothstep(0.48, 0.78, n) * smoothstep(0.02, 0.22, h) * (1.0 - smoothstep(0.75, 0.98, h));
        col = mix(col, uCloud, cloudMask * uCloudAlpha);

        if (uStars > 0.01) {
          vec2 stUv = vLocalPos.xz / (h + 0.4) * 32.0;
          float st = hash21(floor(stUv));
          float twinkle = 0.55 + 0.45 * sin(uTime * 2.4 + st * 40.0);
          float spark = step(0.987, st) * smoothstep(0.18, 0.65, h) * twinkle;
          col += vec3(0.95, 0.96, 1.0) * spark * uStars;
        }
        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });

  const mesh = new THREE.Mesh(new THREE.SphereGeometry(165, 24, 16), mat);
  mesh.frustumCulled = false;
  mesh.renderOrder = -10;
  return { mesh, uniforms };
}
