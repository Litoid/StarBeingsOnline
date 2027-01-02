// made by alienGraphs | client/src/render/WorldProps3D.ts
import {
  MAP_ID,
  MAP_SIZE,
  SAFE_ZONE_MAX,
  SAFE_ZONE_MIN,
  TOWN_SPAWN_TX,
  TOWN_SPAWN_TY,
  VOID_WEAVER_SANCTUM_TX,
  VOID_WEAVER_SANCTUM_TY,
} from '@rpg/shared';
import type { PbrMaterialSet } from './PbrMaterialFactory.js';
import { THREE, createSoftGlowTexture } from './ThreeTypes.js';
import { addToonOutline, makeToonMat } from './ToonMaterials.js';
import { isVaultWallTile } from './TwilightMaps.js';
export {
  buildInstancedCrystals,
  buildInstancedLanterns,
  buildInstancedMushrooms,
  buildInstancedPillars,
  buildInstancedPipes,
} from './WorldPropsInstanced.js';

// ===== DETERMINISTIC SMOOTH FBM VALUE NOISE =====
function hashNoise(ix: number, iy: number): number {
  let n = Math.imul(ix, 374761393) ^ Math.imul(iy, 668265263);
  n = Math.imul(n ^ (n >>> 13), 1274126177);
  return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
}

function smoothNoise(x: number, y: number): number {
  const ix = Math.floor(x);
  const iy = Math.floor(y);
  const fx = x - ix;
  const fy = y - iy;
  const ux = fx * fx * (3 - 2 * fx);
  const uy = fy * fy * (3 - 2 * fy);
  const a = hashNoise(ix, iy);
  const b = hashNoise(ix + 1, iy);
  const c = hashNoise(ix, iy + 1);
  const d = hashNoise(ix + 1, iy + 1);
  return a + (b - a) * ux + (c - a) * uy + (a - b - c + d) * ux * uy;
}

function fbm2(x: number, y: number): number {
  return smoothNoise(x, y) * 0.56 + smoothNoise(x * 2.07 + 13, y * 2.07 + 7) * 0.28 + smoothNoise(x * 4.13 + 31, y * 4.13 + 19) * 0.16;
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * Math.max(0, Math.min(1, t));
}

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = Math.max(0, Math.min(1, (x - edge0) / (edge1 - edge0)));
  return t * t * (3 - 2 * t);
}

// ===== 1024x1024 PAINTERLY ORGANIC GROUND TEXTURE (ZERO CHECKERBOARD) =====
export function buildZoneGroundTexture(mapId: number): THREE.CanvasTexture {
  const size = 1024;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d');
  if (!ctx) return new THREE.CanvasTexture(c);

  const img = ctx.createImageData(size, size);
  const data = img.data;
  const tileScale = MAP_SIZE / size;

  for (let py = 0; py < size; py++) {
    const ty = py * tileScale;
    for (let px = 0; px < size; px++) {
      const tx = px * tileScale;
      const n = fbm2(tx * 0.16, ty * 0.16);
      const d = fbm2(tx * 0.52 + 40, ty * 0.52 + 12);
      const wobble = (smoothNoise(tx * 0.22, ty * 0.22) - 0.5) * 1.4;

      let r = 104, g = 184, b = 71;

      if (mapId === MAP_ID.STARHAVEN_BASE) {
        // Sunlit emerald & olive watercolor meadow
        r = lerp(86, 148, n) + (d - 0.5) * 18;
        g = lerp(158, 220, n) + (d - 0.5) * 20;
        b = lerp(58, 94, n) + (d - 0.5) * 10;

        // Soft feathered sandy dirt country trails along N/S/E/W approaches
        const distCross = Math.min(Math.abs(tx - TOWN_SPAWN_TX + wobble * 0.45), Math.abs(ty - TOWN_SPAWN_TY + wobble * 0.45));
        const roadMask = 1 - smoothstep(1.35, 2.75, distCross);
        if (roadMask > 0) {
          const edgeWarm = smoothstep(0.1, 0.85, roadMask);
          r = lerp(r, lerp(191, 224, edgeWarm) + (d - 0.5) * 14, roadMask);
          g = lerp(g, lerp(160, 196, edgeWarm) + (d - 0.5) * 12, roadMask);
          b = lerp(b, lerp(109, 144, edgeWarm) + (d - 0.5) * 10, roadMask);
        }
      } else if (mapId === MAP_ID.NEBULA_OUTPOST) {
        // Vibrant sunlit-to-twilight bioluminescent highland meadow
        r = lerp(59, 99, n) + (d - 0.5) * 16;
        g = lerp(140, 194, n) + (d - 0.5) * 20;
        b = lerp(102, 142, n) + (d - 0.5) * 18;

        // Turquoise crystal basin NW
        const nwBlend = (1 - smoothstep(26, 48, Math.hypot(tx - 26, ty - 28)));
        r = lerp(r, 72 + d * 24, nwBlend * 0.72);
        g = lerp(g, 196 + d * 24, nwBlend * 0.72);
        b = lerp(b, 212 + d * 24, nwBlend * 0.72);

        // Lavender glade SE
        const seBlend = (1 - smoothstep(20, 42, Math.hypot(tx - 100, ty - 94)));
        r = lerp(r, 142 + d * 28, seBlend * 0.65);
        g = lerp(g, 108 + d * 18, seBlend * 0.65);
        b = lerp(b, 192 + d * 26, seBlend * 0.65);

        const distCross = Math.min(Math.abs(tx - TOWN_SPAWN_TX + wobble * 0.5), Math.abs(ty - TOWN_SPAWN_TY + wobble * 0.5));
        const roadMask = 1 - smoothstep(1.25, 2.6, distCross);
        if (roadMask > 0) {
          r = lerp(r, 198 + (d - 0.5) * 14, roadMask * 0.88);
          g = lerp(g, 184 + (d - 0.5) * 14, roadMask * 0.88);
          b = lerp(b, 148 + (d - 0.5) * 12, roadMask * 0.88);
        }
      } else {
        // Void Vault: rich readable royal-amethyst sanctum stone
        const wall = isVaultWallTile(Math.floor(tx), Math.floor(ty));
        r = wall ? lerp(46, 66, d) : lerp(58, 78, n) + (d - 0.5) * 14;
        g = wall ? lerp(36, 54, d) : lerp(46, 64, n) + (d - 0.5) * 12;
        b = wall ? lerp(78, 106, d) : lerp(92, 124, n) + (d - 0.5) * 18;
        const sanctumDist = Math.hypot(tx - VOID_WEAVER_SANCTUM_TX, ty - VOID_WEAVER_SANCTUM_TY);
        const sMask = 1 - smoothstep(8, 14, sanctumDist);
        r = lerp(r, 98 + d * 22, sMask * 0.65);
        g = lerp(g, 66 + d * 16, sMask * 0.65);
        b = lerp(b, 156 + d * 28, sMask * 0.65);
      }

      const idx = (py * size + px) * 4;
      data[idx] = Math.max(0, Math.min(255, r));
      data[idx + 1] = Math.max(0, Math.min(255, g));
      data[idx + 2] = Math.max(0, Math.min(255, b));
      data[idx + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);

  // Paint sunlit cream-limestone Sanctuary Plaza + astral compass mandala
  const toPx = (t: number): number => (t / MAP_SIZE) * size;
  if (mapId === MAP_ID.STARHAVEN_BASE || mapId === MAP_ID.NEBULA_OUTPOST) {
    const pMin = toPx(SAFE_ZONE_MIN - 0.5);
    const pMax = toPx(SAFE_ZONE_MAX + 0.5);
    const pSpan = pMax - pMin;
    ctx.save();
    ctx.beginPath();
    ctx.roundRect(pMin, pMin, pSpan, pSpan, 14);
    ctx.fillStyle = mapId === MAP_ID.STARHAVEN_BASE ? '#e7dcc6' : '#d5d9e3';
    ctx.fill();
    ctx.strokeStyle = '#c4a86e';
    ctx.lineWidth = 5;
    ctx.stroke();
    ctx.clip();

    // Subtle warm stone mortar joints (soft, NOT harsh checkerboard!)
    ctx.strokeStyle = 'rgba(138, 114, 82, 0.22)';
    ctx.lineWidth = 1.2;
    const step = pSpan / 12;
    for (let i = 1; i < 12; i++) {
      ctx.beginPath(); ctx.moveTo(pMin + i * step, pMin); ctx.lineTo(pMin + i * step, pMax); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(pMin, pMin + i * step); ctx.lineTo(pMax, pMin + i * step); ctx.stroke();
    }

    // Sky-blue & gold circular astral compass mandala
    const cx = toPx(TOWN_SPAWN_TX);
    const cy = toPx(TOWN_SPAWN_TY);
    ctx.strokeStyle = 'rgba(72, 168, 224, 0.52)';
    ctx.lineWidth = 4;
    ctx.beginPath(); ctx.arc(cx, cy, pSpan * 0.27, 0, Math.PI * 2); ctx.stroke();
    ctx.strokeStyle = 'rgba(222, 174, 72, 0.72)';
    ctx.lineWidth = 2.6;
    ctx.beginPath(); ctx.arc(cx, cy, pSpan * 0.22, 0, Math.PI * 2); ctx.stroke();
    ctx.beginPath(); ctx.arc(cx, cy, pSpan * 0.12, 0, Math.PI * 2); ctx.stroke();
    for (let i = 0; i < 8; i++) {
      const a = (i * Math.PI) / 4;
      ctx.beginPath();
      ctx.moveTo(cx + Math.cos(a) * pSpan * 0.12, cy + Math.sin(a) * pSpan * 0.12);
      ctx.lineTo(cx + Math.cos(a) * pSpan * 0.27, cy + Math.sin(a) * pSpan * 0.27);
      ctx.stroke();
    }
    ctx.restore();

    // Crisp painted meadow blade texture & tiny wildflower specks (no blurry white blobs)
    for (let i = 0; i < 1200; i++) {
      const fx = hashNoise(i * 3, mapId + 17) * size;
      const fy = hashNoise(i * 3 + 1, mapId + 41) * size;
      if (fx > pMin - 6 && fx < pMax + 6 && fy > pMin - 6 && fy < pMax + 6) continue;
      if (i % 4 !== 0) {
        ctx.fillStyle = i % 2 === 0 ? 'rgba(42, 118, 52, 0.28)' : 'rgba(176, 240, 128, 0.22)';
        ctx.fillRect(fx, fy, 1, 3);
      } else {
        ctx.fillStyle = i % 8 === 0 ? 'rgba(255,250,210,0.62)' : 'rgba(255,180,214,0.52)';
        ctx.fillRect(fx, fy, 1.5, 1.5);
      }
    }
  } else {
    // Luminous violet/gold rune inlays inside Void Vault sanctum
    const cx = toPx(VOID_WEAVER_SANCTUM_TX);
    const cy = toPx(VOID_WEAVER_SANCTUM_TY);
    ctx.strokeStyle = 'rgba(182, 126, 255, 0.58)';
    ctx.lineWidth = 4;
    ctx.beginPath(); ctx.arc(cx, cy, 52, 0, Math.PI * 2); ctx.stroke();
    ctx.strokeStyle = 'rgba(104, 232, 255, 0.55)';
    ctx.lineWidth = 2.5;
    ctx.beginPath(); ctx.arc(cx, cy, 34, 0, Math.PI * 2); ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  return tex;
}

// ===== CEL-SHADED / PBR RO-STYLE COTTAGE & PROP BUILDERS =====
export function makeHut3D(tx: number, ty: number, pbr: PbrMaterialSet | null = null, compactOutlines = false): THREE.Group {
  const g = new THREE.Group();
  g.position.set(tx, 0, ty);
  const azureRoof = ((tx + ty) % 4) === 0;
  const wallMat: THREE.Material = pbr ? pbr.plaster : makeToonMat(0xf5ecd9);
  const beamMat: THREE.Material = pbr ? pbr.timberDark : makeToonMat(0x5c3e2a);
  const roofMat: THREE.Material = pbr
    ? (azureRoof ? pbr.roofSlate : pbr.roofTerracotta)
    : makeToonMat(azureRoof ? 0x3e66b8 : 0xc85842);
  const stoneMat: THREE.Material = pbr ? pbr.stone : makeToonMat(0x9ea7b8);
  const outlineHex = 0x2f2320;
  const addOutline = (m: THREE.Mesh, th: number): void => {
    if (!compactOutlines && !pbr) addToonOutline(m, th, outlineHex);
  };

  // Stone foundation
  const base = new THREE.Mesh(new THREE.BoxGeometry(2.65, 0.34, 2.38), stoneMat);
  base.position.y = 0.17; base.castShadow = true; base.receiveShadow = true;
  addOutline(base, 1.03);

  // Cream plaster body + cedar timber corner posts
  const body = new THREE.Mesh(new THREE.BoxGeometry(2.48, 1.72, 2.18), wallMat);
  body.position.y = 1.18; body.castShadow = true; body.receiveShadow = true;
  addOutline(body, 1.035);

  const postGeo = new THREE.BoxGeometry(0.16, 1.76, 0.16);
  for (const sx of [-1.22, 1.22]) {
    for (const sz of [-1.07, 1.07]) {
      const p = new THREE.Mesh(postGeo, beamMat);
      p.position.set(sx, 1.18, sz); p.castShadow = true;
      g.add(p);
    }
  }

  // Pitched gabled roof with generous overhangs
  const roofL = new THREE.Mesh(new THREE.BoxGeometry(3.05, 0.18, 1.85), roofMat);
  roofL.position.set(0, 2.48, -0.68); roofL.rotation.x = 0.62; roofL.castShadow = true; roofL.receiveShadow = true;
  addOutline(roofL, 1.035);
  const roofR = new THREE.Mesh(new THREE.BoxGeometry(3.05, 0.18, 1.85), roofMat);
  roofR.position.set(0, 2.48, 0.68); roofR.rotation.x = -0.62; roofR.castShadow = true; roofR.receiveShadow = true;
  addOutline(roofR, 1.035);
  const gable = new THREE.Mesh(new THREE.ConeGeometry(1.56, 1.12, 4), wallMat);
  gable.scale.set(1.12, 1.0, 0.92); gable.position.y = 2.42; gable.rotation.y = Math.PI / 4;
  const ridge = new THREE.Mesh(new THREE.BoxGeometry(3.16, 0.16, 0.22), beamMat);
  ridge.position.y = 2.98;

  // Stone chimney
  const chimney = new THREE.Mesh(new THREE.BoxGeometry(0.46, 1.1, 0.46), stoneMat);
  chimney.position.set(-0.85, 2.86, -0.45); chimney.castShadow = true;
  addOutline(chimney, 1.05);

  // Arched wooden door & glowing paned window + flower box
  const door = new THREE.Mesh(new THREE.BoxGeometry(0.68, 1.08, 0.12), beamMat);
  door.position.set(-0.52, 0.86, 1.11);
  addOutline(door, 1.04);
  const win = new THREE.Mesh(
    new THREE.BoxGeometry(0.64, 0.58, 0.12),
    pbr
      ? new THREE.MeshStandardMaterial({ color: 0xffe9aa, emissive: 0xffb34d, emissiveIntensity: 1.25, roughness: 0.3 })
      : makeToonMat(0xffe9aa, { emissive: 0xffb34d, emissiveIntensity: 0.95 }),
  );
  win.position.set(0.55, 1.24, 1.11);
  const fBox = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.18, 0.26), beamMat);
  fBox.position.set(0.55, 0.9, 1.2);
  const blooms = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.16, 0.2), makeToonMat(0xff8cb6));
  blooms.position.set(0.55, 1.03, 1.2);

  g.add(base, body, gable, roofL, roofR, ridge, chimney, door, win, fBox, blooms);
  return g;
}

export function makeLantern3D(
  tx: number, ty: number, color: number, withLight: boolean, lanternLights: THREE.PointLight[],
): THREE.Group {
  const g = new THREE.Group();
  g.position.set(tx, 0, ty);
  const base = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.25, 0.26, 8), makeToonMat(0x8893a6));
  base.position.y = 0.13; base.castShadow = true;
  addToonOutline(base, 1.06, 0x26293a);
  const post = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.095, 2.0, 8), makeToonMat(0x52617d));
  post.position.y = 1.12; post.castShadow = true;
  addToonOutline(post, 1.06, 0x202636);
  const crystal = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.34, 0.26), new THREE.MeshBasicMaterial({ color: 0xfff1b8 }));
  crystal.position.y = 2.26;
  const cap = new THREE.Mesh(new THREE.ConeGeometry(0.28, 0.24, 4), makeToonMat(0x3f4c69));
  cap.position.y = 2.52; cap.rotation.y = Math.PI / 4;
  addToonOutline(cap, 1.06, 0x1e2436);
  const halo = new THREE.Sprite(
    new THREE.SpriteMaterial({
      map: createSoftGlowTexture(), color: 0xffd27a, transparent: true, opacity: 0.56,
      blending: THREE.AdditiveBlending, depthWrite: false,
    }),
  );
  halo.scale.set(1.55, 1.55, 1); halo.position.y = 2.26;
  g.add(base, post, crystal, cap, halo);
  if (withLight) {
    const pt = new THREE.PointLight(color, 1.25, 9, 1.6);
    pt.position.y = 2.3;
    lanternLights.push(pt);
    g.add(pt);
  }
  return g;
}

export function makePillar3D(tx: number, ty: number, stoneHex: number, runeHex: number, h: number): THREE.Group {
  const g = new THREE.Group();
  g.position.set(tx, 0, ty);
  const base = new THREE.Mesh(new THREE.CylinderGeometry(0.48, 0.56, 0.28, 8), makeToonMat(stoneHex));
  base.position.y = 0.14; base.castShadow = true;
  addToonOutline(base, 1.05, 0x2c2838);
  const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.36, h, 8), makeToonMat(stoneHex));
  shaft.position.y = h * 0.5 + 0.1; shaft.castShadow = true; shaft.receiveShadow = true;
  addToonOutline(shaft, 1.05, 0x2c2838);
  const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.44, 0.36, 0.24, 8), makeToonMat(stoneHex));
  cap.position.y = h + 0.18;
  addToonOutline(cap, 1.05, 0x2c2838);
  const rune = new THREE.Mesh(
    new THREE.TorusGeometry(0.35, 0.055, 8, 16),
    makeToonMat(runeHex, { emissive: runeHex, emissiveIntensity: 1.0 }),
  );
  rune.rotation.x = Math.PI / 2; rune.position.y = h * 0.68;
  g.add(base, shaft, cap, rune);
  return g;
}

export function makeCrystal3D(tx: number, ty: number): THREE.Group {
  const g = new THREE.Group();
  g.position.set(tx, 0, ty);
  const mat = makeToonMat(0x7af5ff, { emissive: 0x2acbe6, emissiveIntensity: 0.72 });
  const main = new THREE.Mesh(new THREE.OctahedronGeometry(0.55, 0), mat);
  main.scale.set(0.68, 2.05, 0.68); main.position.y = 0.88; main.castShadow = true;
  addToonOutline(main, 1.055, 0x1a4866);
  const side = new THREE.Mesh(new THREE.OctahedronGeometry(0.36, 0), mat);
  side.scale.set(0.58, 1.48, 0.58); side.position.set(0.38, 0.46, 0.2); side.rotation.z = -0.35;
  addToonOutline(side, 1.06, 0x1a4866);
  g.add(main, side);
  return g;
}

export function makePipe3D(tx: number, ty: number): THREE.Group {
  const g = new THREE.Group();
  g.position.set(tx, 0, ty);
  const pipe = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.46, 1.9, 12), makeToonMat(0x6e809c));
  pipe.position.y = 0.95; pipe.castShadow = true;
  addToonOutline(pipe, 1.05, 0x262e42);
  const ring = new THREE.Mesh(new THREE.TorusGeometry(0.46, 0.065, 8, 16), makeToonMat(0xffb35c, { emissive: 0xff8c2e, emissiveIntensity: 0.9 }));
  ring.rotation.x = Math.PI / 2; ring.position.y = 1.45;
  g.add(pipe, ring);
  return g;
}

export function makeMushroom3D(tx: number, ty: number): THREE.Group {
  const g = new THREE.Group();
  g.position.set(tx, 0, ty);
  const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.24, 0.8, 10), makeToonMat(0xf0e0f5));
  stem.position.y = 0.4; stem.castShadow = true;
  addToonOutline(stem, 1.06, 0x3b2442);
  const cap = new THREE.Mesh(
    new THREE.SphereGeometry(0.68, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.56),
    makeToonMat(0xf078e2, { emissive: 0xb63cb0, emissiveIntensity: 0.55 }),
  );
  cap.position.y = 0.72; cap.castShadow = true;
  addToonOutline(cap, 1.055, 0x471847);
  g.add(stem, cap);
  return g;
}
