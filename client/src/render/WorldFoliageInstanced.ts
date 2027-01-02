// made by alienGraphs | client/src/render/WorldFoliageInstanced.ts
// LEVEL >= 1 spatial-sector InstancedMesh foliage, trees (smooth SphereGeometry crowns), bushes, fences & boulders.
import { MAP_ID, SAFE_ZONE_MAX, SAFE_ZONE_MIN, TOWN_SPAWN_TX, TOWN_SPAWN_TY } from '@rpg/shared';
import type { PbrMaterialSet } from './PbrMaterialFactory.js';
import { THREE } from './ThreeTypes.js';
import { makeToonMat } from './ToonMaterials.js';

export interface InstancedTreeCoord {
  tx: number;
  ty: number;
}

export interface InstancedFoliageHandle {
  group: THREE.Group;
  grassMeshes: THREE.InstancedMesh[];
  canopyMeshes: THREE.InstancedMesh[];
}

interface SectorBucket {
  matrices: THREE.Matrix4[];
  colors: number[];
}

// ===== DETERMINISTIC HASH =====
function hash2(ix: number, iz: number): number {
  let n = Math.imul(ix, 374761393) ^ Math.imul(iz, 668265263);
  n = Math.imul(n ^ (n >>> 13), 1274126177);
  return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
}

function sectorIndex(x: number, z: number): number {
  return (x >= 64 ? 1 : 0) + (z >= 64 ? 2 : 0);
}

function makeBuckets(): SectorBucket[] {
  return [
    { matrices: [], colors: [] },
    { matrices: [], colors: [] },
    { matrices: [], colors: [] },
    { matrices: [], colors: [] },
  ];
}

function isInPlazaOrRoad(x: number, z: number): boolean {
  if (x >= SAFE_ZONE_MIN - 1 && x <= SAFE_ZONE_MAX + 1 && z >= SAFE_ZONE_MIN - 1 && z <= SAFE_ZONE_MAX + 1) return true;
  if (Math.abs(x - TOWN_SPAWN_TX) <= 2.8 || Math.abs(z - TOWN_SPAWN_TY) <= 2.8) return true;
  return false;
}

// ===== SHARED INSTANCED MESH BUILDER WITH BOUNDING SPHERE =====
function flushSectorBuckets(
  buckets: SectorBucket[],
  geo: THREE.BufferGeometry,
  mat: THREE.Material,
  parent: THREE.Group,
  castShadow: boolean,
  receiveShadow: boolean,
  renderOrder = 0,
): THREE.InstancedMesh[] {
  const created: THREE.InstancedMesh[] = [];
  const color = new THREE.Color();
  for (let s = 0; s < buckets.length; s++) {
    const b = buckets[s]!;
    if (b.matrices.length === 0) continue;
    const mesh = new THREE.InstancedMesh(geo, mat, b.matrices.length);
    for (let i = 0; i < b.matrices.length; i++) {
      mesh.setMatrixAt(i, b.matrices[i]!);
      if (b.colors.length > i) {
        color.setHex(b.colors[i]!);
        mesh.setColorAt(i, color);
      }
    }
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    mesh.castShadow = castShadow;
    mesh.receiveShadow = receiveShadow;
    mesh.frustumCulled = true;
    mesh.renderOrder = renderOrder;
    mesh.computeBoundingBox();
    mesh.computeBoundingSphere();
    parent.add(mesh);
    created.push(mesh);
  }
  return created;
}

// ===== CROSS-BLADE GRASS TUFT GEOMETRY =====
function buildGrassTuftGeometry(): THREE.BufferGeometry {
  const positions: number[] = [];
  const angles = [0, (Math.PI * 2) / 3, (Math.PI * 4) / 3];
  for (let i = 0; i < angles.length; i++) {
    const a = angles[i]!;
    const ox = Math.cos(a) * 0.11;
    const oz = Math.sin(a) * 0.11;
    const tx = -Math.sin(a) * 0.085;
    const tz = Math.cos(a) * 0.085;
    positions.push(
      ox - tx, 0, oz - tz,
      ox + tx, 0, oz + tz,
      ox * 1.9, 0.52, oz * 1.9,
    );
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.computeVertexNormals();
  return geo;
}

// ===== EXPANDED TREE GROVE COORDS FOR HIGHER LEVEL >= 1 DENSITY =====
function collectTreeCoords(mapId: number, baseTrees: readonly InstancedTreeCoord[]): InstancedTreeCoord[] {
  const out: InstancedTreeCoord[] = [...baseTrees];
  const twilight = mapId === MAP_ID.NEBULA_OUTPOST;
  const extraCount = twilight ? 18 : 22;
  const spanMin = twilight ? 16 : 36;
  const spanMax = twilight ? 112 : 92;
  let added = 0;
  for (let i = 0; i < 240 && added < extraCount; i++) {
    const tx = Math.round(spanMin + hash2(i + 311, mapId + 19) * (spanMax - spanMin));
    const ty = Math.round(spanMin + hash2(i + 619, mapId + 43) * (spanMax - spanMin));
    if (isInPlazaOrRoad(tx, ty)) continue;
    let tooClose = false;
    for (let j = 0; j < out.length; j++) {
      const dx = out[j]!.tx - tx;
      const dy = out[j]!.ty - ty;
      if (dx * dx + dy * dy < 18) { tooClose = true; break; }
    }
    if (tooClose) continue;
    out.push({ tx, ty });
    added++;
  }
  return out;
}

// ===== MAIN INSTANCED FOLIAGE + TREES + FENCES + BOULDERS BUILDER =====
export function buildZoneFoliageInstanced(
  mapId: number,
  baseTrees: readonly InstancedTreeCoord[],
  pbr: PbrMaterialSet | null,
): InstancedFoliageHandle {
  const group = new THREE.Group();
  const layerGround = new THREE.Group();
  const layerMid = new THREE.Group();
  const layerCanopy = new THREE.Group();
  group.add(layerGround, layerMid, layerCanopy);

  const dummy = new THREE.Object3D();

  // Void Vault: instanced mystic obsidian boulders only
  if (mapId === MAP_ID.VOID_VAULT) {
    const rockCoords: readonly [number, number, number][] = [
      [48, 92, 1.15], [80, 92, 1.2], [42, 62, 1.05], [86, 62, 1.15],
      [48, 30, 1.25], [80, 30, 1.0], [45, 78, 0.95], [83, 78, 1.1],
      [45, 44, 1.0], [83, 44, 0.95],
    ];
    const rockGeo = new THREE.DodecahedronGeometry(0.55, 1);
    const rockMat = pbr ? pbr.voidObsidian : makeToonMat(0x5c4b85);
    const rockBuckets = makeBuckets();
    for (const [x, z, sc] of rockCoords) {
      dummy.position.set(x, 0.24 * sc, z);
      dummy.rotation.set(hash2(x, z) * 0.6, hash2(z, x) * Math.PI, 0.18);
      dummy.scale.set(1.2 * sc, 0.75 * sc, 1.0 * sc);
      dummy.updateMatrix();
      rockBuckets[sectorIndex(x, z)]!.matrices.push(dummy.matrix.clone());
    }
    flushSectorBuckets(rockBuckets, rockGeo, rockMat, layerMid, true, true);
    return { group, grassMeshes: [], canopyMeshes: [] };
  }

  const twilight = mapId === MAP_ID.NEBULA_OUTPOST;
  const spanMin = twilight ? 18 : 38;
  const spanMax = twilight ? 110 : 90;

  // --- LAYER 0: SPATIAL-SECTOR GRASS TUFTS (2x DENSITY) ---
  const grassTarget = twilight ? 2600 : 2400;
  const grassBuckets = makeBuckets();
  let placedGrass = 0;
  for (let i = 0; i < grassTarget * 2 && placedGrass < grassTarget; i++) {
    const rx = spanMin + hash2(i, mapId + 11) * (spanMax - spanMin);
    const rz = spanMin + hash2(i + 777, mapId + 29) * (spanMax - spanMin);
    if (isInPlazaOrRoad(rx, rz)) continue;
    const clump = 2 + (i % 2);
    for (let c = 0; c < clump && placedGrass < grassTarget; c++) {
      const gx = rx + (c === 0 ? 0 : (hash2(i + c * 17, 7) - 0.5) * 1.4);
      const gz = rz + (c === 0 ? 0 : (hash2(i + c * 23, 13) - 0.5) * 1.4);
      const sc = 0.78 + hash2(i + c + 91, i + 7) * 0.85;
      dummy.position.set(gx, 0, gz);
      dummy.rotation.set(0, hash2(i + c, i + 31) * Math.PI * 2, 0);
      dummy.scale.set(sc, sc * (0.88 + hash2(i, 19 + c) * 0.42), sc);
      dummy.updateMatrix();
      const bright = hash2(i + 44 + c, mapId + 3);
      const hex = twilight
        ? (bright > 0.65 ? 0x6ef2ca : bright > 0.3 ? 0x4cc490 : 0x399e78)
        : (bright > 0.66 ? 0x9ce352 : bright > 0.33 ? 0x74cc46 : 0x5cb33c);
      const b = grassBuckets[sectorIndex(gx, gz)]!;
      b.matrices.push(dummy.matrix.clone());
      b.colors.push(hex);
      placedGrass++;
    }
  }
  const grassGeo = buildGrassTuftGeometry();
  const grassMat = pbr
    ? pbr.grassBlade
    : new THREE.MeshToonMaterial({ color: 0xffffff, side: THREE.DoubleSide });
  const grassMeshes = flushSectorBuckets(grassBuckets, grassGeo, grassMat, layerGround, false, true);

  // --- LAYER 1: FLOWER BUSHES (2x DENSITY, BATCHED PUFFS + BLOSSOMS) ---
  const bushTarget = twilight ? 168 : 148;
  const bushBuckets = makeBuckets();
  const blossomBuckets = makeBuckets();
  const flowerColors = twilight
    ? [0xaef9ff, 0xf2b5ff, 0xffffff]
    : [0xffffff, 0xffe266, 0xff9ec2, 0x8de2ff];
  let bushes = 0;
  for (let i = 0; i < 620 && bushes < bushTarget; i++) {
    const bx = spanMin + hash2(i + 123, mapId + 53) * (spanMax - spanMin);
    const bz = spanMin + hash2(i + 456, mapId + 71) * (spanMax - spanMin);
    if (isInPlazaOrRoad(bx, bz)) continue;
    const seed = hash2(i, 99);
    const sec = sectorIndex(bx, bz);
    // Main + side smooth bush spheres
    dummy.position.set(bx, 0.26, bz);
    dummy.rotation.set(0, seed * Math.PI * 2, 0);
    dummy.scale.set(1.25, 0.85, 1.15);
    dummy.updateMatrix();
    bushBuckets[sec]!.matrices.push(dummy.matrix.clone());
    bushBuckets[sec]!.colors.push(twilight ? 0x2fa88d : 0x4ca83e);

    dummy.position.set(bx + 0.26, 0.22, bz + 0.14);
    dummy.scale.set(0.86, 0.72, 0.86);
    dummy.updateMatrix();
    bushBuckets[sec]!.matrices.push(dummy.matrix.clone());
    bushBuckets[sec]!.colors.push(twilight ? 0x52d6b6 : 0x73cc4e);

    const fCount = 3 + Math.floor(seed * 3);
    for (let f = 0; f < fCount; f++) {
      const a = (f / fCount) * Math.PI * 2 + seed * 3;
      dummy.position.set(bx + Math.cos(a) * 0.28 + 0.06, 0.42 + (f % 2) * 0.08, bz + Math.sin(a) * 0.26 + 0.04);
      dummy.rotation.set(0, 0, 0);
      dummy.scale.setScalar(1);
      dummy.updateMatrix();
      blossomBuckets[sec]!.matrices.push(dummy.matrix.clone());
      blossomBuckets[sec]!.colors.push(flowerColors[(f + Math.floor(seed * 10)) % flowerColors.length]!);
    }
    bushes++;
  }
  const bushGeo = new THREE.SphereGeometry(0.36, 10, 8);
  const bushMat = pbr ? pbr.foliage : makeToonMat(0xffffff);
  flushSectorBuckets(bushBuckets, bushGeo, bushMat, layerMid, true, true);

  const blossomGeo = new THREE.SphereGeometry(0.085, 7, 6);
  const blossomMat = pbr
    ? pbr.blossom
    : makeToonMat(0xffffff, twilight ? { emissive: 0x8ef2ff, emissiveIntensity: 0.35 } : {});
  flushSectorBuckets(blossomBuckets, blossomGeo, blossomMat, layerMid, false, false);

  // --- LAYER 1: SANCTUARY WOODEN FENCES (2 INSTANCED MESHES TOTAL) ---
  if (mapId === MAP_ID.STARHAVEN_BASE) {
    const fenceOffsets = [54, 56.2, 58.4, 69.6, 71.8, 74];
    const segs: [number, number, number][] = [];
    for (const fx of fenceOffsets) {
      segs.push([fx, SAFE_ZONE_MIN - 1.2, 0], [fx, SAFE_ZONE_MAX + 1.2, 0]);
    }
    for (const fz of fenceOffsets) {
      segs.push([SAFE_ZONE_MIN - 1.2, fz, Math.PI * 0.5], [SAFE_ZONE_MAX + 1.2, fz, Math.PI * 0.5]);
    }
    const postGeo = new THREE.CylinderGeometry(0.08, 0.1, 0.92, 6);
    const railGeo = new THREE.BoxGeometry(2.08, 0.11, 0.08);
    const postMat = pbr ? pbr.timberDark : makeToonMat(0x8e6036);
    const railMat = pbr ? pbr.timber : makeToonMat(0xb68553);
    const posts = new THREE.InstancedMesh(postGeo, postMat, segs.length * 2);
    const rails = new THREE.InstancedMesh(railGeo, railMat, segs.length * 2);
    let pi = 0;
    let ri = 0;
    for (const [x, z, ry] of segs) {
      const cos = Math.cos(ry);
      const sin = Math.sin(ry);
      for (const ox of [-0.95, 0.95]) {
        dummy.position.set(x + ox * cos, 0.46, z - ox * sin);
        dummy.rotation.set(0, ry, 0);
        dummy.scale.setScalar(1);
        dummy.updateMatrix();
        posts.setMatrixAt(pi++, dummy.matrix);
      }
      for (const hy of [0.36, 0.72]) {
        dummy.position.set(x, hy, z);
        dummy.rotation.set(0, ry, 0);
        dummy.scale.setScalar(1);
        dummy.updateMatrix();
        rails.setMatrixAt(ri++, dummy.matrix);
      }
    }
    posts.instanceMatrix.needsUpdate = true;
    rails.instanceMatrix.needsUpdate = true;
    posts.castShadow = true; posts.receiveShadow = true;
    rails.castShadow = true; rails.receiveShadow = true;
    posts.computeBoundingBox(); posts.computeBoundingSphere();
    rails.computeBoundingBox(); rails.computeBoundingSphere();
    layerMid.add(posts, rails);
  }

  // --- LAYER 1: SCULPTED BOULDERS (INSTANCED) ---
  const baseRocks: readonly [number, number, number][] = twilight
    ? [[24, 30, 1.3], [36, 26, 0.9], [46, 48, 1.0], [82, 46, 1.1], [20, 68, 1.25], [88, 72, 1.05], [96, 84, 1.1], [32, 92, 0.95], [50, 88, 1.15], [76, 86, 0.9], [40, 60, 1.05], [84, 34, 1.2]]
    : [[47, 52, 1.1], [81, 52, 1.0], [47, 76, 1.2], [81, 76, 1.05], [58, 47, 0.85], [70, 47, 0.9], [58, 81, 0.95], [70, 81, 0.85], [43, 60, 1.15], [85, 68, 1.1], [52, 42, 0.95], [76, 86, 1.05]];
  const rockGeo = new THREE.DodecahedronGeometry(0.55, 1);
  const rockMat = pbr ? pbr.stone : makeToonMat(twilight ? 0x7c96b5 : 0xa3adb8);
  const rockMesh = new THREE.InstancedMesh(rockGeo, rockMat, baseRocks.length);
  for (let i = 0; i < baseRocks.length; i++) {
    const [bx, bz, sc] = baseRocks[i]!;
    dummy.position.set(bx, 0.24 * sc, bz);
    dummy.rotation.set(hash2(Math.round(bx), Math.round(bz)) * 0.6, hash2(Math.round(bz), Math.round(bx)) * Math.PI, 0.18);
    dummy.scale.set(1.2 * sc, 0.75 * sc, 1.0 * sc);
    dummy.updateMatrix();
    rockMesh.setMatrixAt(i, dummy.matrix);
  }
  rockMesh.instanceMatrix.needsUpdate = true;
  rockMesh.castShadow = true; rockMesh.receiveShadow = true;
  rockMesh.computeBoundingBox(); rockMesh.computeBoundingSphere();
  layerMid.add(rockMesh);

  // --- LAYER 1 & 2: TREES (TRUNKS + SMOOTH INDEXED SPHEREGEOMETRY CROWNS) ---
  const trees = collectTreeCoords(mapId, baseTrees);
  const trunkBuckets = makeBuckets();
  const crownBuckets = makeBuckets();
  const topHex = twilight ? 0x52d6a6 : 0x74d14d;
  const midHex = twilight ? 0x2f9e8e : 0x4ca83c;
  const lowHex = twilight ? 0x227875 : 0x378532;
  const puffs: readonly [number, number, number, number, number, number, number, number][] = [
    [0.0, 2.48, 0.0, 0.95, 1.18, 0.85, 1.12, midHex],
    [0.74, 2.15, 0.32, 0.68, 1.12, 0.82, 1.05, lowHex],
    [-0.7, 2.12, -0.28, 0.72, 1.1, 0.82, 1.08, lowHex],
    [-0.26, 2.38, 0.64, 0.62, 1.08, 0.82, 1.02, midHex],
    [0.3, 2.4, -0.6, 0.64, 1.05, 0.84, 1.05, midHex],
    [0.1, 3.02, 0.08, 0.76, 1.15, 0.82, 1.1, topHex],
  ];

  for (let t = 0; t < trees.length; t++) {
    const { tx, ty } = trees[t]!;
    const seed = hash2(tx, ty);
    const sc = 0.88 + seed * 0.34;
    const sec = sectorIndex(tx, ty);

    // Tapered trunk
    dummy.position.set(tx, 0.85 * sc, ty);
    dummy.rotation.set(0, seed * Math.PI * 2, -0.06 + (seed - 0.5) * 0.1);
    dummy.scale.set(sc, sc, sc);
    dummy.updateMatrix();
    trunkBuckets[sec]!.matrices.push(dummy.matrix.clone());

    // Smooth indexed SphereGeometry overlapping canopy puffs
    for (let p = 0; p < puffs.length; p++) {
      const [px, py, pz, r, sx, sy, sz, hex] = puffs[p]!;
      dummy.position.set(tx + px * sc, py * sc, ty + pz * sc);
      dummy.rotation.set(seed * p * 0.3, seed * 2.1, p * 0.25);
      dummy.scale.set(r * sx * sc, r * sy * sc, r * sz * sc);
      dummy.updateMatrix();
      crownBuckets[sec]!.matrices.push(dummy.matrix.clone());
      crownBuckets[sec]!.colors.push(hex);
    }
  }

  const trunkGeo = new THREE.CylinderGeometry(0.16, 0.42, 1.75, 8);
  const trunkMat = pbr ? pbr.bark : makeToonMat(twilight ? 0x5c4b59 : 0x8a5b3b);
  flushSectorBuckets(trunkBuckets, trunkGeo, trunkMat, layerMid, true, true);

  const crownGeo = new THREE.SphereGeometry(1, 14, 10);
  const crownMat = pbr ? pbr.foliage : makeToonMat(0xffffff);
  const canopyMeshes = flushSectorBuckets(crownBuckets, crownGeo, crownMat, layerCanopy, true, true);

  return { group, grassMeshes, canopyMeshes };
}
