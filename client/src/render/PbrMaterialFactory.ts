// made by alienGraphs | client/src/render/PbrMaterialFactory.ts
// LEVEL >= 2 tileable, height-matched procedural Color/Normal/Roughness/AO PBR material factory with macro breakup.
import { MAP_ID } from '@rpg/shared';
import { THREE } from './ThreeTypes.js';

export interface PbrMaterialSet {
  limestone: THREE.MeshStandardMaterial;
  plaster: THREE.MeshStandardMaterial;
  timber: THREE.MeshStandardMaterial;
  timberDark: THREE.MeshStandardMaterial;
  roofTerracotta: THREE.MeshStandardMaterial;
  roofSlate: THREE.MeshStandardMaterial;
  stone: THREE.MeshStandardMaterial;
  bark: THREE.MeshStandardMaterial;
  foliage: THREE.MeshStandardMaterial;
  grassBlade: THREE.MeshStandardMaterial;
  blossom: THREE.MeshStandardMaterial;
  nebulaCrystal: THREE.MeshStandardMaterial;
  voidObsidian: THREE.MeshStandardMaterial;
  marble: THREE.MeshStandardMaterial;
  gold: THREE.MeshStandardMaterial;
  allMaterials: THREE.MeshStandardMaterial[];
}

interface TileMaps {
  map: THREE.DataTexture;
  normalMap: THREE.DataTexture;
  roughnessMap: THREE.DataTexture;
  aoMap: THREE.DataTexture;
}

type PatternKind = 'limestone' | 'meadow' | 'plaster' | 'timber' | 'shingle' | 'stone' | 'bark' | 'crystal' | 'obsidian';

// ===== PERIODIC TILEABLE NOISE & HEIGHTFIELDS =====
function hashWrap(ix: number, iy: number, period: number, seed: number): number {
  const wx = ((ix % period) + period) % period;
  const wy = ((iy % period) + period) % period;
  let n = Math.imul(wx + seed * 31, 374761393) ^ Math.imul(wy + seed * 17, 668265263);
  n = Math.imul(n ^ (n >>> 13), 1274126177);
  return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
}

function tileNoise(u: number, v: number, freq: number, seed: number): number {
  const x = u * freq;
  const y = v * freq;
  const ix = Math.floor(x);
  const iy = Math.floor(y);
  const fx = x - ix;
  const fy = y - iy;
  const ux = fx * fx * (3 - 2 * fx);
  const uy = fy * fy * (3 - 2 * fy);
  const a = hashWrap(ix, iy, freq, seed);
  const b = hashWrap(ix + 1, iy, freq, seed);
  const c = hashWrap(ix, iy + 1, freq, seed);
  const d = hashWrap(ix + 1, iy + 1, freq, seed);
  return a + (b - a) * ux + (c - a) * uy + (a - b - c + d) * ux * uy;
}

function tileFbm(u: number, v: number, baseFreq: number, seed: number): number {
  return (
    tileNoise(u, v, baseFreq, seed) * 0.55 +
    tileNoise(u, v, baseFreq * 2, seed + 7) * 0.28 +
    tileNoise(u, v, baseFreq * 4, seed + 19) * 0.17
  );
}

function samplePatternHeight(kind: PatternKind, u: number, v: number, seed: number): number {
  const n = tileFbm(u, v, 8, seed);
  const fine = tileNoise(u, v, 32, seed + 53);
  if (kind === 'limestone') {
    const gx = (u * 4) % 1;
    const gy = (v * 4) % 1;
    const mortar = gx < 0.045 || gx > 0.955 || gy < 0.045 || gy > 0.955 ? 0.18 : 1.0;
    return Math.min(1, mortar * (0.72 + n * 0.22 + fine * 0.06));
  }
  if (kind === 'timber') {
    const grain = Math.sin((u * 18 + n * 1.4) * Math.PI * 2) * 0.5 + 0.5;
    const plank = (u * 3) % 1 < 0.03 ? 0.22 : 1.0;
    return plank * (0.48 + grain * 0.38 + fine * 0.14);
  }
  if (kind === 'shingle') {
    const row = Math.floor(v * 6);
    const su = (u * 5 + (row % 2) * 0.5) % 1;
    const sv = (v * 6) % 1;
    const edge = su < 0.05 || sv < 0.09 ? 0.25 : 0.6 + sv * 0.35;
    return Math.min(1, edge * (0.82 + n * 0.18));
  }
  if (kind === 'bark') {
    const furrow = tileNoise(u, v * 0.25, 16, seed + 11);
    return 0.25 + furrow * 0.55 + fine * 0.2;
  }
  if (kind === 'crystal') {
    const facet = Math.abs(Math.sin((u * 4 + v * 3) * Math.PI) * Math.cos((u * 3 - v * 5) * Math.PI));
    return 0.35 + facet * 0.55 + fine * 0.1;
  }
  if (kind === 'obsidian') {
    const gx = (u * 3) % 1;
    const gy = (v * 3) % 1;
    const seam = gx < 0.035 || gy < 0.035 ? 0.16 : 0.78;
    const vein = Math.pow(1 - Math.abs(n * 2 - 1), 3) * 0.28;
    return Math.min(1, seam + vein + fine * 0.08);
  }
  if (kind === 'plaster') {
    return 0.62 + n * 0.26 + fine * 0.12;
  }
  if (kind === 'stone') {
    const ridge = 1 - Math.abs(n * 2 - 1);
    return 0.3 + ridge * 0.52 + fine * 0.18;
  }
  // meadow
  return 0.36 + n * 0.44 + fine * 0.2;
}

// ===== GENERATE HEIGHT-MATCHED COLOR / NORMAL / ROUGHNESS / AO MAPS =====
function buildTileMaps(
  kind: PatternKind,
  baseHex: number,
  darkHex: number,
  roughMin: number,
  roughMax: number,
  normalStrength: number,
  repeatX: number,
  repeatY: number,
  seed: number,
): TileMaps {
  const size = 128;
  const heights = new Float32Array(size * size);
  for (let y = 0; y < size; y++) {
    const v = y / size;
    for (let x = 0; x < size; x++) {
      heights[y * size + x] = samplePatternHeight(kind, x / size, v, seed);
    }
  }

  const colA = new THREE.Color(darkHex);
  const colB = new THREE.Color(baseHex);
  const colorData = new Uint8Array(size * size * 4);
  const normalData = new Uint8Array(size * size * 4);
  const roughData = new Uint8Array(size * size * 4);
  const aoData = new Uint8Array(size * size * 4);

  for (let y = 0; y < size; y++) {
    const ym = (y - 1 + size) % size;
    const yp = (y + 1) % size;
    for (let x = 0; x < size; x++) {
      const xm = (x - 1 + size) % size;
      const xp = (x + 1) % size;
      const h = heights[y * size + x]!;

      // Macro breakup modulation blended into albedo
      const macro = tileNoise(x / size, y / size, 2, seed + 97);
      const t = Math.max(0, Math.min(1, h * 0.85 + macro * 0.15));
      const idx = (y * size + x) * 4;
      colorData[idx] = Math.round((colA.r + (colB.r - colA.r) * t) * 255);
      colorData[idx + 1] = Math.round((colA.g + (colB.g - colA.g) * t) * 255);
      colorData[idx + 2] = Math.round((colA.b + (colB.b - colA.b) * t) * 255);
      colorData[idx + 3] = 255;

      // Sobel normal from exact same heightfield
      const hL = heights[y * size + xm]!;
      const hR = heights[y * size + xp]!;
      const hU = heights[ym * size + x]!;
      const hD = heights[yp * size + x]!;
      const dx = (hL - hR) * normalStrength;
      const dy = (hU - hD) * normalStrength;
      const dz = 1.0;
      const invLen = 1 / Math.hypot(dx, dy, dz);
      normalData[idx] = Math.round((dx * invLen * 0.5 + 0.5) * 255);
      normalData[idx + 1] = Math.round((dy * invLen * 0.5 + 0.5) * 255);
      normalData[idx + 2] = Math.round((dz * invLen * 0.5 + 0.5) * 255);
      normalData[idx + 3] = 255;

      // Cavities rougher & darker AO, raised surfaces slightly smoother
      const rough = roughMax - h * (roughMax - roughMin);
      const rByte = Math.round(Math.max(0, Math.min(1, rough)) * 255);
      roughData[idx] = rByte; roughData[idx + 1] = rByte; roughData[idx + 2] = rByte; roughData[idx + 3] = 255;

      const ao = 0.58 + h * 0.42;
      const aByte = Math.round(Math.max(0, Math.min(1, ao)) * 255);
      aoData[idx] = aByte; aoData[idx + 1] = aByte; aoData[idx + 2] = aByte; aoData[idx + 3] = 255;
    }
  }

  const configure = (data: Uint8Array, isColor: boolean): THREE.DataTexture => {
    const tex = new THREE.DataTexture(data, size, size, THREE.RGBAFormat);
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(repeatX, repeatY);
    tex.anisotropy = 8;
    tex.generateMipmaps = true;
    tex.minFilter = THREE.LinearMipmapLinearFilter;
    tex.magFilter = THREE.LinearFilter;
    tex.colorSpace = isColor ? THREE.SRGBColorSpace : THREE.NoColorSpace;
    tex.needsUpdate = true;
    return tex;
  };

  const aoMap = configure(aoData, false);
  aoMap.channel = 0;

  return {
    map: configure(colorData, true),
    normalMap: configure(normalData, false),
    roughnessMap: configure(roughData, false),
    aoMap,
  };
}

function makeStandard(
  maps: TileMaps,
  opts: {
    color?: number;
    roughness?: number;
    metalness?: number;
    normalScale?: number;
    aoIntensity?: number;
    emissive?: number;
    emissiveIntensity?: number;
    side?: THREE.Side;
    useColorMap?: boolean;
  } = {},
): THREE.MeshStandardMaterial {
  return new THREE.MeshStandardMaterial({
    color: opts.color ?? 0xffffff,
    map: opts.useColorMap === false ? null : maps.map,
    normalMap: maps.normalMap,
    normalScale: new THREE.Vector2(opts.normalScale ?? 0.65, opts.normalScale ?? 0.65),
    roughnessMap: maps.roughnessMap,
    roughness: opts.roughness ?? 1.0,
    metalness: opts.metalness ?? 0.04,
    aoMap: maps.aoMap,
    aoMapIntensity: opts.aoIntensity ?? 0.55,
    emissive: opts.emissive !== undefined ? new THREE.Color(opts.emissive) : new THREE.Color(0x000000),
    emissiveIntensity: opts.emissiveIntensity ?? 0,
    side: opts.side ?? THREE.FrontSide,
  });
}

// ===== CACHED PBR MATERIAL BUNDLE & ZONE GROUND BUILDER =====
let cachedSet: PbrMaterialSet | null = null;
const groundDetailCache = new Map<number, TileMaps>();

export function getPbrMaterialSet(): PbrMaterialSet {
  if (cachedSet) return cachedSet;

  const limestone = makeStandard(buildTileMaps('limestone', 0xe2d6be, 0x9b8c72, 0.72, 0.92, 2.2, 2, 2, 11), {
    normalScale: 0.75, aoIntensity: 0.6,
  });
  const plaster = makeStandard(buildTileMaps('plaster', 0xede3cf, 0xc4b59b, 0.8, 0.94, 1.4, 2, 2, 17), {
    normalScale: 0.5, aoIntensity: 0.45,
  });
  const timber = makeStandard(buildTileMaps('timber', 0xa67649, 0x6b4728, 0.7, 0.88, 2.4, 2, 2, 23), {
    normalScale: 0.7, aoIntensity: 0.55,
  });
  const timberDark = makeStandard(buildTileMaps('timber', 0x6f4a2d, 0x422916, 0.72, 0.9, 2.5, 2, 2, 29), {
    normalScale: 0.75, aoIntensity: 0.6,
  });
  const roofTerracotta = makeStandard(buildTileMaps('shingle', 0xc2553f, 0x7a3023, 0.58, 0.8, 2.8, 3, 2, 37), {
    normalScale: 0.85, aoIntensity: 0.65,
  });
  const roofSlate = makeStandard(buildTileMaps('shingle', 0x466ab5, 0x263b6e, 0.55, 0.76, 2.8, 3, 2, 41), {
    normalScale: 0.85, aoIntensity: 0.65,
  });
  const stone = makeStandard(buildTileMaps('stone', 0x9aa4b3, 0x5c6473, 0.74, 0.92, 2.6, 2, 2, 47), {
    normalScale: 0.8, aoIntensity: 0.6,
  });
  const bark = makeStandard(buildTileMaps('bark', 0x7c5338, 0x452b1b, 0.82, 0.96, 3.0, 2, 3, 53), {
    normalScale: 0.85, aoIntensity: 0.65,
  });
  const foliageMaps = buildTileMaps('meadow', 0xffffff, 0xc8d4c0, 0.76, 0.94, 1.8, 2, 2, 59);
  const foliage = makeStandard(foliageMaps, {
    color: 0xffffff, normalScale: 0.55, aoIntensity: 0.5, useColorMap: false,
  });
  const grassBlade = makeStandard(foliageMaps, {
    color: 0xffffff, normalScale: 0.35, aoIntensity: 0.35, side: THREE.DoubleSide, useColorMap: false,
  });
  const blossom = new THREE.MeshStandardMaterial({
    color: 0xffffff, roughness: 0.62, metalness: 0.02,
  });
  const nebulaCrystal = makeStandard(buildTileMaps('crystal', 0x76e8f5, 0x2b86a8, 0.16, 0.36, 3.2, 2, 2, 67), {
    metalness: 0.18, normalScale: 0.95, aoIntensity: 0.4, emissive: 0x1ea8c9, emissiveIntensity: 0.45,
  });
  const voidObsidian = makeStandard(buildTileMaps('obsidian', 0x4f3d75, 0x23193b, 0.28, 0.52, 2.8, 2, 2, 73), {
    metalness: 0.22, normalScale: 0.9, aoIntensity: 0.65, emissive: 0x2d1852, emissiveIntensity: 0.22,
  });
  const marble = makeStandard(buildTileMaps('limestone', 0xebe4d4, 0xc2b8a3, 0.32, 0.52, 1.2, 2, 2, 79), {
    metalness: 0.06, normalScale: 0.45, aoIntensity: 0.4,
  });
  const gold = new THREE.MeshStandardMaterial({
    color: 0xeec14b, roughness: 0.26, metalness: 0.82, emissive: 0x8a6414, emissiveIntensity: 0.2,
  });

  cachedSet = {
    limestone,
    plaster,
    timber,
    timberDark,
    roofTerracotta,
    roofSlate,
    stone,
    bark,
    foliage,
    grassBlade,
    blossom,
    nebulaCrystal,
    voidObsidian,
    marble,
    gold,
    allMaterials: [
      limestone, plaster, timber, timberDark, roofTerracotta, roofSlate,
      stone, bark, foliage, grassBlade, blossom, nebulaCrystal, voidObsidian, marble, gold,
    ],
  };
  return cachedSet;
}

// ===== ZONE GROUND PBR MATERIAL WITH WORLD MACRO MAP + TILED MICRO PBR =====
export function buildZoneGroundPbrMaterial(mapId: number, macroColorTex: THREE.CanvasTexture): THREE.MeshStandardMaterial {
  macroColorTex.anisotropy = 8;
  let detail = groundDetailCache.get(mapId);
  if (!detail) {
    if (mapId === MAP_ID.VOID_VAULT) {
      detail = buildTileMaps('obsidian', 0x5c4b85, 0x261c42, 0.34, 0.62, 2.2, 18, 18, 101);
    } else if (mapId === MAP_ID.NEBULA_OUTPOST) {
      detail = buildTileMaps('meadow', 0x7ac7c4, 0x3b6e6c, 0.68, 0.92, 1.4, 14, 14, 107);
    } else {
      detail = buildTileMaps('meadow', 0xc9d6b8, 0x748564, 0.72, 0.94, 1.6, 16, 16, 113);
    }
    groundDetailCache.set(mapId, detail);
  }
  return new THREE.MeshStandardMaterial({
    map: macroColorTex,
    normalMap: detail.normalMap,
    normalScale: new THREE.Vector2(mapId === MAP_ID.VOID_VAULT ? 0.75 : 0.45, mapId === MAP_ID.VOID_VAULT ? 0.75 : 0.45),
    roughnessMap: detail.roughnessMap,
    roughness: 1.0,
    metalness: mapId === MAP_ID.VOID_VAULT ? 0.14 : 0.03,
    aoMap: detail.aoMap,
    aoMapIntensity: mapId === MAP_ID.VOID_VAULT ? 0.35 : 0.22,
  });
}
