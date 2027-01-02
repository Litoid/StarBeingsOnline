// made by alienGraphs | client/src/render/WorldLandmarks3D.ts
// Static zone prop coordinates + Starhaven Plaza border, Starlight Fountain, Void Vault walls & sanctum rings.
import {
  SAFE_ZONE_MAX,
  SAFE_ZONE_MIN,
  TOWN_SPAWN_TX,
  TOWN_SPAWN_TY,
  VOID_WEAVER_SANCTUM_TX,
  VOID_WEAVER_SANCTUM_TY,
} from '@rpg/shared';
import type { PbrMaterialSet } from './PbrMaterialFactory.js';
import { THREE } from './ThreeTypes.js';
import { addToonOutline, makeToonMat } from './ToonMaterials.js';
import { isVaultWallTile } from './TwilightMaps.js';
import { createAnimatedWaterMaterial, type AnimatedWaterHandle } from './WorldWater3D.js';

export interface PropPos {
  tx: number;
  ty: number;
}

export interface FountainRefs {
  crystal: THREE.Mesh;
  halo: THREE.Mesh;
  ripple: THREE.Mesh;
  waterHandles: AnimatedWaterHandle[];
}

// ===== ZONE PROP COORDINATE TABLES =====
export const TOWN_HUTS: readonly PropPos[] = [
  { tx: 54, ty: 54 }, { tx: 74, ty: 54 }, { tx: 54, ty: 72 }, { tx: 74, ty: 72 },
];
export const TOWN_LANTERNS: readonly PropPos[] = [
  { tx: 60, ty: 58 }, { tx: 68, ty: 58 }, { tx: 60, ty: 70 }, { tx: 68, ty: 70 },
  { tx: 58, ty: 64 }, { tx: 70, ty: 64 }, { tx: 61, ty: 51 }, { tx: 67, ty: 51 },
];
export const TOWN_TREES: readonly PropPos[] = [
  { tx: 49, ty: 50 }, { tx: 79, ty: 50 }, { tx: 49, ty: 78 }, { tx: 79, ty: 78 },
  { tx: 48, ty: 62 }, { tx: 80, ty: 62 }, { tx: 56, ty: 49 }, { tx: 72, ty: 49 },
  { tx: 51, ty: 66 }, { tx: 77, ty: 66 }, { tx: 56, ty: 80 }, { tx: 72, ty: 80 },
];
export const GATE_PILLARS: readonly PropPos[] = [
  { tx: 64, ty: SAFE_ZONE_MIN }, { tx: 64, ty: SAFE_ZONE_MAX },
  { tx: SAFE_ZONE_MIN, ty: 64 }, { tx: SAFE_ZONE_MAX, ty: 64 },
  { tx: SAFE_ZONE_MIN, ty: SAFE_ZONE_MIN }, { tx: SAFE_ZONE_MAX, ty: SAFE_ZONE_MIN },
  { tx: SAFE_ZONE_MIN, ty: SAFE_ZONE_MAX }, { tx: SAFE_ZONE_MAX, ty: SAFE_ZONE_MAX },
];
export const OUTPOST_CRYSTALS: readonly PropPos[] = [
  { tx: 22, ty: 24 }, { tx: 28, ty: 22 }, { tx: 34, ty: 28 },
  { tx: 20, ty: 32 }, { tx: 30, ty: 36 }, { tx: 26, ty: 28 },
];
export const OUTPOST_RUINS: readonly PropPos[] = [
  { tx: 54, ty: 28 }, { tx: 74, ty: 28 }, { tx: 52, ty: 36 },
  { tx: 76, ty: 36 }, { tx: 58, ty: 22 }, { tx: 70, ty: 22 },
];
export const OUTPOST_FOREST: readonly PropPos[] = [
  { tx: 18, ty: 56 }, { tx: 24, ty: 62 }, { tx: 20, ty: 72 }, { tx: 28, ty: 76 },
  { tx: 16, ty: 84 }, { tx: 30, ty: 90 }, { tx: 22, ty: 98 }, { tx: 34, ty: 66 },
];
export const OUTPOST_PIPES: readonly PropPos[] = [
  { tx: 96, ty: 44 }, { tx: 102, ty: 44 }, { tx: 108, ty: 44 },
  { tx: 96, ty: 58 }, { tx: 104, ty: 58 }, { tx: 108, ty: 66 },
];
export const OUTPOST_MUSHROOMS: readonly PropPos[] = [
  { tx: 92, ty: 86 }, { tx: 98, ty: 90 }, { tx: 106, ty: 88 },
  { tx: 94, ty: 98 }, { tx: 102, ty: 102 }, { tx: 108, ty: 96 },
];
export const VAULT_TORCHES: readonly PropPos[] = [
  { tx: 56, ty: 108 }, { tx: 72, ty: 108 }, { tx: 56, ty: 90 }, { tx: 72, ty: 90 },
  { tx: 38, ty: 70 }, { tx: 38, ty: 58 }, { tx: 90, ty: 70 }, { tx: 90, ty: 58 },
  { tx: 54, ty: 46 }, { tx: 74, ty: 46 }, { tx: 52, ty: 28 }, { tx: 76, ty: 28 },
];
export const VAULT_PILLARS: readonly PropPos[] = [
  { tx: 52, ty: 98 }, { tx: 76, ty: 98 }, { tx: 46, ty: 64 }, { tx: 82, ty: 64 },
  { tx: 52, ty: 38 }, { tx: 76, ty: 38 }, { tx: 56, ty: 20 }, { tx: 72, ty: 20 },
];

// ===== SANCTUARY PLAZA BORDER =====
export function addPlazaBorder(group: THREE.Group, pbr: PbrMaterialSet | null): void {
  const span = SAFE_ZONE_MAX - SAFE_ZONE_MIN + 1;
  const mid = (SAFE_ZONE_MIN + SAFE_ZONE_MAX) * 0.5;
  const mat: THREE.Material = pbr ? pbr.limestone : makeToonMat(0xd9c7a3);
  const hGeo = new THREE.BoxGeometry(span, 0.16, 0.34);
  const vGeo = new THREE.BoxGeometry(0.34, 0.16, span);
  const n = new THREE.Mesh(hGeo, mat); n.position.set(mid, 0.08, SAFE_ZONE_MIN - 0.5); n.receiveShadow = true;
  const s = new THREE.Mesh(hGeo, mat); s.position.set(mid, 0.08, SAFE_ZONE_MAX + 0.5); s.receiveShadow = true;
  const w = new THREE.Mesh(vGeo, mat); w.position.set(SAFE_ZONE_MIN - 0.5, 0.08, mid); w.receiveShadow = true;
  const e = new THREE.Mesh(vGeo, mat); e.position.set(SAFE_ZONE_MAX + 0.5, 0.08, mid); e.receiveShadow = true;
  group.add(n, s, w, e);
}

// ===== STARHAVEN STARLIGHT FOUNTAIN =====
export function addStarlightFountain(
  group: THREE.Group,
  pbr: PbrMaterialSet | null,
  useShaderWater = false,
): FountainRefs {
  const f = new THREE.Group();
  f.position.set(TOWN_SPAWN_TX, 0, TOWN_SPAWN_TY - 6);
  const marbleMat: THREE.Material = pbr ? pbr.marble : makeToonMat(0xf0eadb);
  const goldMat: THREE.Material = pbr ? pbr.gold : makeToonMat(0xf5c84c, { emissive: 0xa67c18, emissiveIntensity: 0.25 });
  const waterHandles: AnimatedWaterHandle[] = [];

  const basinPts = [
    new THREE.Vector2(0.0, 0.0), new THREE.Vector2(2.25, 0.0), new THREE.Vector2(2.12, 0.28),
    new THREE.Vector2(2.28, 0.56), new THREE.Vector2(2.16, 0.68), new THREE.Vector2(1.86, 0.68),
    new THREE.Vector2(1.82, 0.34), new THREE.Vector2(0.0, 0.34),
  ];
  const basin = new THREE.Mesh(new THREE.LatheGeometry(basinPts, 28), marbleMat);
  basin.castShadow = true; basin.receiveShadow = true;
  if (!pbr) addToonOutline(basin, 1.028, 0x3b352c);

  let lowerWaterMat: THREE.Material;
  let upperWaterMat: THREE.Material;
  if (useShaderWater) {
    const lowerH = createAnimatedWaterMaterial({
      deepHex: 0x166d99,
      shallowHex: 0x52e8ff,
      foamHex: 0xeaffff,
      causticStrength: 1.0,
      rippleSpeed: 1.08,
      coreGlow: 0.58,
      opacity: 0.94,
    });
    const upperH = createAnimatedWaterMaterial({
      deepHex: 0x2288b8,
      shallowHex: 0x7ef6ff,
      foamHex: 0xf4ffff,
      causticStrength: 1.15,
      rippleSpeed: 1.32,
      coreGlow: 0.72,
      opacity: 0.95,
    });
    waterHandles.push(lowerH, upperH);
    lowerWaterMat = lowerH.material;
    upperWaterMat = upperH.material;
  } else {
    lowerWaterMat = makeToonMat(0x4dd6f0, { emissive: 0x26b4d6, emissiveIntensity: 0.45, transparent: true, opacity: 0.9 });
    upperWaterMat = makeToonMat(0x62e8ff, { emissive: 0x38c8e8, emissiveIntensity: 0.5 });
  }

  const water = new THREE.Mesh(new THREE.CircleGeometry(1.85, 32), lowerWaterMat);
  water.rotation.x = -Math.PI / 2; water.position.y = 0.56;

  const ripple = new THREE.Mesh(
    new THREE.RingGeometry(0.86, 0.98, 28),
    new THREE.MeshBasicMaterial({ color: 0xe6fcff, transparent: true, opacity: 0.85, side: THREE.DoubleSide, depthWrite: false }),
  );
  ripple.rotation.x = -Math.PI / 2; ripple.position.y = 0.58;

  const pedPts = [
    new THREE.Vector2(0.0, 0.34), new THREE.Vector2(0.62, 0.34), new THREE.Vector2(0.36, 0.9),
    new THREE.Vector2(0.95, 1.38), new THREE.Vector2(0.84, 1.5), new THREE.Vector2(0.24, 1.44),
    new THREE.Vector2(0.2, 2.02), new THREE.Vector2(0.0, 2.06),
  ];
  const ped = new THREE.Mesh(new THREE.LatheGeometry(pedPts, 20), marbleMat);
  ped.castShadow = true;
  if (!pbr) addToonOutline(ped, 1.035, 0x3b352c);

  const upperWater = new THREE.Mesh(new THREE.CircleGeometry(0.82, 24), upperWaterMat);
  upperWater.rotation.x = -Math.PI / 2; upperWater.position.y = 1.46;

  // LEVEL >= 4: 4 delicate falling water streams from upper tier into lower basin
  if (useShaderWater) {
    const streamMat = new THREE.MeshBasicMaterial({
      color: 0xbaf8ff, transparent: true, opacity: 0.52, blending: THREE.AdditiveBlending, depthWrite: false,
    });
    const streamGeo = new THREE.CylinderGeometry(0.032, 0.055, 0.9, 6, 1, true);
    for (let i = 0; i < 4; i++) {
      const a = (i * Math.PI) / 2 + Math.PI / 4;
      const stream = new THREE.Mesh(streamGeo, streamMat);
      stream.position.set(Math.cos(a) * 0.82, 1.01, Math.sin(a) * 0.82);
      stream.rotation.z = -Math.cos(a) * 0.14;
      stream.rotation.x = Math.sin(a) * 0.14;
      f.add(stream);
    }
  }

  const crystalMat: THREE.Material = useShaderWater
    ? new THREE.MeshStandardMaterial({
        color: 0xb8fcff, emissive: 0x3ee8ff, emissiveIntensity: 1.45, roughness: 0.14, metalness: 0.18,
      })
    : pbr ? pbr.nebulaCrystal : makeToonMat(0xa6f9ff, { emissive: 0x38dcff, emissiveIntensity: 0.95 });
  const crystal = new THREE.Mesh(new THREE.OctahedronGeometry(0.46, 0), crystalMat);
  crystal.scale.set(0.75, 1.25, 0.75);
  crystal.position.y = 2.65;
  if (!pbr) addToonOutline(crystal, 1.05, 0x1d5878);

  const halo = new THREE.Mesh(new THREE.TorusGeometry(0.62, 0.045, 8, 28), goldMat);
  halo.position.y = 2.65;
  halo.rotation.x = 0.55;

  f.add(basin, water, ripple, ped, upperWater, crystal, halo);
  group.add(f);
  return { crystal, halo, ripple, waterHandles };
}

// ===== VOID VAULT OBSIDIAN WALLS & SANCTUM RINGS =====
export function addVaultWalls(group: THREE.Group, pbr: PbrMaterialSet | null): void {
  const wallCoords: PropPos[] = [];
  for (let ty = 10; ty <= 120; ty++) {
    for (let tx = 24; tx <= 104; tx++) {
      if (!isVaultWallTile(tx, ty)) continue;
      if (tx > 25 && tx < 103 && ty > 11 && ty < 119 && ty !== 48 && ty !== 82 && tx !== 44 && tx !== 84) continue;
      wallCoords.push({ tx, ty });
    }
  }
  const mesh = new THREE.InstancedMesh(
    new THREE.BoxGeometry(1, 2.4, 1),
    pbr ? pbr.voidObsidian : makeToonMat(0x524578),
    Math.max(1, wallCoords.length),
  );
  mesh.castShadow = true; mesh.receiveShadow = true;
  const mat4 = new THREE.Matrix4();
  for (let i = 0; i < wallCoords.length; i++) {
    mat4.makeTranslation(wallCoords[i]!.tx, 1.2, wallCoords[i]!.ty);
    mesh.setMatrixAt(i, mat4);
  }
  mesh.instanceMatrix.needsUpdate = true;
  mesh.computeBoundingBox(); mesh.computeBoundingSphere();
  group.add(mesh);
}

export function addSanctumRings(
  group: THREE.Group,
  targetList: THREE.Mesh[],
  useShaderWater = false,
  waterHandles?: AnimatedWaterHandle[],
): void {
  if (useShaderWater && waterHandles) {
    const mirrorH = createAnimatedWaterMaterial({
      deepHex: 0x1b0f38,
      shallowHex: 0x7b4dff,
      foamHex: 0xc29eff,
      causticStrength: 0.9,
      rippleSpeed: 0.72,
      coreGlow: 0.55,
      opacity: 0.72,
    });
    waterHandles.push(mirrorH);
    const pool = new THREE.Mesh(new THREE.CircleGeometry(4.45, 36), mirrorH.material);
    pool.rotation.x = -Math.PI / 2;
    pool.position.set(VOID_WEAVER_SANCTUM_TX, 0.04, VOID_WEAVER_SANCTUM_TY);
    group.add(pool);
  }
  const radii = [4.6, 3.1];
  const colors = [0xc880ff, 0x6ef0ff];
  for (let i = 0; i < 2; i++) {
    const ring = new THREE.Mesh(
      new THREE.RingGeometry(radii[i]! - 0.16, radii[i]!, 40),
      new THREE.MeshBasicMaterial({ color: colors[i]!, transparent: true, opacity: 0.65, side: THREE.DoubleSide }),
    );
    ring.rotation.x = -Math.PI / 2;
    ring.position.set(VOID_WEAVER_SANCTUM_TX, 0.06, VOID_WEAVER_SANCTUM_TY);
    targetList.push(ring);
    group.add(ring);
  }
}
