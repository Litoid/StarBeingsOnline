// made by alienGraphs | client/src/render/WorldFoliage3D.ts
import { MAP_ID, SAFE_ZONE_MAX, SAFE_ZONE_MIN, TOWN_SPAWN_TX, TOWN_SPAWN_TY } from '@rpg/shared';
import { THREE } from './ThreeTypes.js';
import { addToonOutline, makeToonMat } from './ToonMaterials.js';
export {
  buildZoneFoliageInstanced,
  type InstancedFoliageHandle,
  type InstancedTreeCoord,
} from './WorldFoliageInstanced.js';

export type TreePalette = 'meadow' | 'twilight';

export interface ZoneFoliageHandle {
  group: THREE.Group;
  grassMesh: THREE.InstancedMesh | null;
}

// ===== DETERMINISTIC HASH FOR ORGANIC SCATTER =====
function hash2(ix: number, iz: number): number {
  let n = Math.imul(ix, 374761393) ^ Math.imul(iz, 668265263);
  n = Math.imul(n ^ (n >>> 13), 1274126177);
  return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
}

// ===== GNARLED MULTI-PUFF CEL-SHADED TREE =====
export function makeStylizedTree3D(tx: number, ty: number, palette: TreePalette): THREE.Group {
  const g = new THREE.Group();
  g.position.set(tx, 0, ty);

  const barkHex = palette === 'meadow' ? 0x8a5b3b : 0x5c4b59;
  const topHex = palette === 'meadow' ? 0x74d14d : 0x52d6a6;
  const midHex = palette === 'meadow' ? 0x4ca83c : 0x2f9e8e;
  const lowHex = palette === 'meadow' ? 0x378532 : 0x227875;
  const outlineHex = palette === 'meadow' ? 0x25321e : 0x162436;

  const barkMat = makeToonMat(barkHex);
  const topMat = makeToonMat(topHex);
  const midMat = makeToonMat(midHex);
  const lowMat = makeToonMat(lowHex);

  const seed = hash2(tx, ty);
  const scale = 0.88 + seed * 0.34;
  g.scale.setScalar(scale);

  // Flared roots + curved multi-segment trunk
  const rootBase = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.44, 0.5, 7), barkMat);
  rootBase.position.y = 0.25;
  rootBase.castShadow = true;
  rootBase.receiveShadow = true;
  addToonOutline(rootBase, 1.055, outlineHex);

  const trunkMid = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.26, 1.15, 7), barkMat);
  trunkMid.position.set(0.06, 0.95, 0.04);
  trunkMid.rotation.z = -0.14;
  trunkMid.castShadow = true;
  addToonOutline(trunkMid, 1.055, outlineHex);

  const branchA = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.14, 0.88, 6), barkMat);
  branchA.position.set(0.32, 1.65, 0.16);
  branchA.rotation.set(0.25, 0, -0.62);
  branchA.castShadow = true;
  addToonOutline(branchA, 1.055, outlineHex);

  const branchB = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.13, 0.78, 6), barkMat);
  branchB.position.set(-0.26, 1.6, -0.14);
  branchB.rotation.set(-0.22, 0, 0.58);
  branchB.castShadow = true;
  addToonOutline(branchB, 1.055, outlineHex);

  g.add(rootBase, trunkMid, branchA, branchB);

  // Overlapping rounded cel-shaded canopy cloud puffs
  const puffs: readonly { x: number; y: number; z: number; r: number; sx: number; sy: number; sz: number; mat: THREE.MeshToonMaterial }[] = [
    { x: 0.0, y: 2.48, z: 0.0, r: 0.95, sx: 1.18, sy: 0.85, sz: 1.12, mat: midMat },
    { x: 0.76, y: 2.15, z: 0.34, r: 0.68, sx: 1.12, sy: 0.82, sz: 1.05, mat: lowMat },
    { x: -0.72, y: 2.12, z: -0.28, r: 0.72, sx: 1.1, sy: 0.82, sz: 1.08, mat: lowMat },
    { x: -0.28, y: 2.38, z: 0.66, r: 0.62, sx: 1.08, sy: 0.82, sz: 1.02, mat: midMat },
    { x: 0.32, y: 2.4, z: -0.62, r: 0.64, sx: 1.05, sy: 0.84, sz: 1.05, mat: midMat },
    { x: 0.12, y: 3.04, z: 0.08, r: 0.74, sx: 1.15, sy: 0.82, sz: 1.1, mat: topMat },
    { x: -0.34, y: 2.86, z: 0.18, r: 0.5, sx: 1.05, sy: 0.86, sz: 1.0, mat: topMat },
  ];

  const puffGeo = new THREE.IcosahedronGeometry(1, 1);
  for (let i = 0; i < puffs.length; i++) {
    const p = puffs[i]!;
    const mesh = new THREE.Mesh(puffGeo, p.mat);
    mesh.position.set(p.x, p.y, p.z);
    mesh.scale.set(p.r * p.sx, p.r * p.sy, p.r * p.sz);
    mesh.rotation.set(seed * i, seed * 2.1, i * 0.4);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    addToonOutline(mesh, 1.055, outlineHex);
    g.add(mesh);
  }
  return g;
}

// ===== RUSTIC WOODEN SANCTUARY FENCE SEGMENT =====
export function makeFenceSegment3D(x: number, z: number, rotY: number): THREE.Group {
  const g = new THREE.Group();
  g.position.set(x, 0, z);
  g.rotation.y = rotY;
  const woodMat = makeToonMat(0xb68553);
  const darkWoodMat = makeToonMat(0x8e6036);

  const postGeo = new THREE.CylinderGeometry(0.08, 0.1, 0.92, 6);
  const pL = new THREE.Mesh(postGeo, darkWoodMat);
  pL.position.set(-0.95, 0.46, 0);
  pL.castShadow = true;
  addToonOutline(pL, 1.06, 0x3b2616);

  const pR = new THREE.Mesh(postGeo, darkWoodMat);
  pR.position.set(0.95, 0.46, 0);
  pR.castShadow = true;
  addToonOutline(pR, 1.06, 0x3b2616);

  const railGeo = new THREE.BoxGeometry(2.08, 0.11, 0.08);
  const topRail = new THREE.Mesh(railGeo, woodMat);
  topRail.position.set(0, 0.72, 0);
  topRail.castShadow = true;
  addToonOutline(topRail, 1.05, 0x3b2616);

  const lowRail = new THREE.Mesh(railGeo, woodMat);
  lowRail.position.set(0, 0.36, 0);
  lowRail.castShadow = true;
  addToonOutline(lowRail, 1.05, 0x3b2616);

  g.add(pL, pR, topRail, lowRail);
  return g;
}

// ===== SCULPTED CEL-SHADED BOULDER =====
export function makeBoulder3D(x: number, z: number, scale: number, tintHex = 0x9aa6b5): THREE.Mesh {
  const geo = new THREE.DodecahedronGeometry(0.55, 0);
  const mesh = new THREE.Mesh(geo, makeToonMat(tintHex));
  mesh.position.set(x, 0.24 * scale, z);
  mesh.scale.set(1.2 * scale, 0.75 * scale, 1.0 * scale);
  mesh.rotation.set(hash2(Math.round(x), Math.round(z)) * 0.6, hash2(Math.round(z), Math.round(x)) * Math.PI, 0.18);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  addToonOutline(mesh, 1.06, 0x2c3242);
  return mesh;
}

// ===== FLOWERING MEADOW BUSH =====
function makeFlowerBush3D(x: number, z: number, seed: number, twilight: boolean): THREE.Group {
  const g = new THREE.Group();
  g.position.set(x, 0, z);
  const bushMat = makeToonMat(twilight ? 0x2fa88d : 0x4ca83e);
  const bushHiMat = makeToonMat(twilight ? 0x52d6b6 : 0x73cc4e);
  const geo = new THREE.IcosahedronGeometry(0.36, 1);

  const b1 = new THREE.Mesh(geo, bushMat);
  b1.position.set(0, 0.26, 0);
  b1.scale.set(1.25, 0.85, 1.15);
  b1.castShadow = true;
  b1.receiveShadow = true;
  addToonOutline(b1, 1.055, twilight ? 0x162933 : 0x25381c);

  const b2 = new THREE.Mesh(geo, bushHiMat);
  b2.position.set(0.28, 0.22, 0.14);
  b2.scale.set(0.85, 0.72, 0.85);
  b2.castShadow = true;
  addToonOutline(b2, 1.055, twilight ? 0x162933 : 0x25381c);

  g.add(b1, b2);

  // Tiny bright flower blossom puffs
  const flowerColors = twilight
    ? [0xaef9ff, 0xf2b5ff, 0xffffff]
    : [0xffffff, 0xffe266, 0xff9ec2, 0x8de2ff];
  const flGeo = new THREE.SphereGeometry(0.085, 6, 6);
  const count = 3 + Math.floor(seed * 3);
  for (let i = 0; i < count; i++) {
    const a = (i / count) * Math.PI * 2 + seed * 3;
    const hex = flowerColors[(i + Math.floor(seed * 10)) % flowerColors.length]!;
    const fl = new THREE.Mesh(flGeo, makeToonMat(hex, twilight ? { emissive: hex, emissiveIntensity: 0.45 } : {}));
    fl.position.set(Math.cos(a) * 0.28 + 0.08, 0.42 + (i % 2) * 0.08, Math.sin(a) * 0.26 + 0.04);
    g.add(fl);
  }
  return g;
}

// ===== CROSS-BLADE GRASS GEOMETRY =====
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
      ox * 1.9, 0.5, oz * 1.9,
    );
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.computeVertexNormals();
  return geo;
}

function isInPlazaOrRoad(x: number, z: number): boolean {
  if (x >= SAFE_ZONE_MIN - 1 && x <= SAFE_ZONE_MAX + 1 && z >= SAFE_ZONE_MIN - 1 && z <= SAFE_ZONE_MAX + 1) return true;
  if (Math.abs(x - TOWN_SPAWN_TX) <= 2.8 || Math.abs(z - TOWN_SPAWN_TY) <= 2.8) return true;
  return false;
}

// ===== POPULATE ZONE FOLIAGE, FENCES & BOULDERS =====
export function buildZoneFoliage(mapId: number): ZoneFoliageHandle {
  const group = new THREE.Group();
  if (mapId === MAP_ID.VOID_VAULT) {
    // Minimal mystic boulders in Void Vault corners (no meadow grass)
    const rockCoords: readonly [number, number, number][] = [
      [48, 92, 1.1], [80, 92, 1.2], [42, 62, 1.0], [86, 62, 1.15], [48, 30, 1.25], [80, 30, 1.0],
    ];
    for (const [x, z, sc] of rockCoords) group.add(makeBoulder3D(x, z, sc, 0x5c4b85));
    return { group, grassMesh: null };
  }

  const twilight = mapId === MAP_ID.NEBULA_OUTPOST;
  const grassCount = twilight ? 1400 : 1200;
  const grassGeo = buildGrassTuftGeometry();
  const grassMat = new THREE.MeshToonMaterial({
    color: twilight ? 0x5cd69a : 0x7fd648,
    side: THREE.DoubleSide,
  });
  const grassMesh = new THREE.InstancedMesh(grassGeo, grassMat, grassCount);
  const dummy = new THREE.Object3D();
  const tint = new THREE.Color();
  const spanMin = twilight ? 18 : 38;
  const spanMax = twilight ? 110 : 90;

  let placed = 0;
  for (let i = 0; i < grassCount * 2 && placed < grassCount; i++) {
    const rx = spanMin + hash2(i, mapId + 11) * (spanMax - spanMin);
    const rz = spanMin + hash2(i + 777, mapId + 29) * (spanMax - spanMin);
    if (isInPlazaOrRoad(rx, rz)) continue;
    const clump = 2 + (i % 2);
    for (let c = 0; c < clump && placed < grassCount; c++) {
      const ox = c === 0 ? 0 : (hash2(i + c * 17, 7) - 0.5) * 1.4;
      const oz = c === 0 ? 0 : (hash2(i + c * 23, 13) - 0.5) * 1.4;
      const sc = 0.78 + hash2(i + c + 91, i + 7) * 0.85;
      dummy.position.set(rx + ox, 0, rz + oz);
      dummy.rotation.set(0, hash2(i + c, i + 31) * Math.PI * 2, 0);
      dummy.scale.set(sc, sc * (0.88 + hash2(i, 19 + c) * 0.42), sc);
      dummy.updateMatrix();
      grassMesh.setMatrixAt(placed, dummy.matrix);
      const bright = hash2(i + 44 + c, mapId + 3);
      if (twilight) tint.setHex(bright > 0.65 ? 0x6ef2ca : bright > 0.3 ? 0x4cc490 : 0x399e78);
      else tint.setHex(bright > 0.66 ? 0x9ce352 : bright > 0.33 ? 0x74cc46 : 0x5cb33c);
      grassMesh.setColorAt(placed, tint);
      placed++;
    }
  }
  grassMesh.count = placed;
  grassMesh.instanceMatrix.needsUpdate = true;
  if (grassMesh.instanceColor) grassMesh.instanceColor.needsUpdate = true;
  group.add(grassMesh);

  // Lush flowering bushes framing town perimeter, paths & fields
  const bushTarget = twilight ? 96 : 82;
  let bushes = 0;
  for (let i = 0; i < 420 && bushes < bushTarget; i++) {
    const bx = spanMin + hash2(i + 123, mapId + 53) * (spanMax - spanMin);
    const bz = spanMin + hash2(i + 456, mapId + 71) * (spanMax - spanMin);
    if (isInPlazaOrRoad(bx, bz)) continue;
    group.add(makeFlowerBush3D(bx, bz, hash2(i, 99), twilight));
    bushes++;
  }

  // Sanctuary wooden fences framing Starhaven Base plaza walkways
  if (mapId === MAP_ID.STARHAVEN_BASE) {
    const fenceOffsets = [54, 56.2, 58.4, 69.6, 71.8, 74];
    for (const fx of fenceOffsets) {
      group.add(makeFenceSegment3D(fx, SAFE_ZONE_MIN - 1.2, 0));
      group.add(makeFenceSegment3D(fx, SAFE_ZONE_MAX + 1.2, 0));
    }
    for (const fz of fenceOffsets) {
      group.add(makeFenceSegment3D(SAFE_ZONE_MIN - 1.2, fz, Math.PI * 0.5));
      group.add(makeFenceSegment3D(SAFE_ZONE_MAX + 1.2, fz, Math.PI * 0.5));
    }
  }

  // Scattered cel-shaded boulders near approaches & trees
  const boulders: readonly [number, number, number][] = twilight
    ? [[24, 30, 1.3], [36, 26, 0.9], [46, 48, 1.0], [82, 46, 1.1], [20, 68, 1.25], [88, 72, 1.05], [96, 84, 1.1], [32, 92, 0.95]]
    : [[47, 52, 1.1], [81, 52, 1.0], [47, 76, 1.2], [81, 76, 1.05], [58, 47, 0.85], [70, 47, 0.9], [58, 81, 0.95], [70, 81, 0.85]];
  const rockHex = twilight ? 0x7c96b5 : 0xa3adb8;
  for (const [bx, bz, sc] of boulders) group.add(makeBoulder3D(bx, bz, sc, rockHex));

  return { group, grassMesh };
}
