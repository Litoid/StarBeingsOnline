// made by alienGraphs | client/src/render/WorldPropsInstanced.ts
// LEVEL >= 1 batched InstancedMesh builders for pillars, lanterns, and crystals with computeBoundingSphere().
import type { PbrMaterialSet } from './PbrMaterialFactory.js';
import { THREE, createSoftGlowTexture } from './ThreeTypes.js';
import { makeToonMat } from './ToonMaterials.js';

export interface PropCoord {
  tx: number;
  ty: number;
}

// ===== BATCHED INSTANCED PILLARS (4 DRAW CALLS TOTAL) =====
export function buildInstancedPillars(
  coords: readonly PropCoord[],
  stoneHex: number,
  runeHex: number,
  height: number,
  pbr: PbrMaterialSet | null,
  useObsidian = false,
): THREE.Group {
  const g = new THREE.Group();
  if (coords.length === 0) return g;

  const stoneMat = pbr ? (useObsidian ? pbr.voidObsidian : pbr.limestone) : makeToonMat(stoneHex);
  const runeMat = pbr
    ? new THREE.MeshStandardMaterial({
        color: runeHex,
        emissive: new THREE.Color(runeHex),
        emissiveIntensity: 1.4,
        roughness: 0.25,
        metalness: 0.1,
      })
    : makeToonMat(runeHex, { emissive: runeHex, emissiveIntensity: 1.0 });

  const baseGeo = new THREE.CylinderGeometry(0.48, 0.56, 0.28, 8);
  const shaftGeo = new THREE.CylinderGeometry(0.32, 0.36, height, 8);
  const capGeo = new THREE.CylinderGeometry(0.44, 0.36, 0.24, 8);
  const runeGeo = new THREE.TorusGeometry(0.35, 0.055, 8, 16);

  const count = coords.length;
  const bases = new THREE.InstancedMesh(baseGeo, stoneMat, count);
  const shafts = new THREE.InstancedMesh(shaftGeo, stoneMat, count);
  const caps = new THREE.InstancedMesh(capGeo, stoneMat, count);
  const runes = new THREE.InstancedMesh(runeGeo, runeMat, count);

  const dummy = new THREE.Object3D();
  for (let i = 0; i < count; i++) {
    const { tx, ty } = coords[i]!;
    dummy.rotation.set(0, 0, 0);
    dummy.scale.setScalar(1);

    dummy.position.set(tx, 0.14, ty);
    dummy.updateMatrix();
    bases.setMatrixAt(i, dummy.matrix);

    dummy.position.set(tx, height * 0.5 + 0.1, ty);
    dummy.updateMatrix();
    shafts.setMatrixAt(i, dummy.matrix);

    dummy.position.set(tx, height + 0.18, ty);
    dummy.updateMatrix();
    caps.setMatrixAt(i, dummy.matrix);

    dummy.position.set(tx, height * 0.68, ty);
    dummy.rotation.set(Math.PI / 2, 0, 0);
    dummy.updateMatrix();
    runes.setMatrixAt(i, dummy.matrix);
  }

  for (const m of [bases, shafts, caps, runes]) {
    m.instanceMatrix.needsUpdate = true;
    m.castShadow = m !== runes;
    m.receiveShadow = m !== runes;
    m.frustumCulled = true;
    m.computeBoundingBox();
    m.computeBoundingSphere();
    g.add(m);
  }
  return g;
}

// ===== BATCHED INSTANCED LANTERNS (4 DRAW CALLS + HALOS + OPTIONAL LIGHTS) =====
export function buildInstancedLanterns(
  coords: readonly PropCoord[],
  colorHex: number,
  withLights: boolean,
  lanternLights: THREE.PointLight[],
  pbr: PbrMaterialSet | null,
): THREE.Group {
  const g = new THREE.Group();
  if (coords.length === 0) return g;

  const stoneMat = pbr ? pbr.stone : makeToonMat(0x8893a6);
  const ironMat = pbr
    ? new THREE.MeshStandardMaterial({ color: 0x45536b, roughness: 0.42, metalness: 0.72 })
    : makeToonMat(0x52617d);
  const crystalMat = new THREE.MeshBasicMaterial({ color: 0xfff1b8 });

  const count = coords.length;
  const bases = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.18, 0.25, 0.26, 8), stoneMat, count);
  const posts = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.065, 0.095, 2.0, 8), ironMat, count);
  const crystals = new THREE.InstancedMesh(new THREE.BoxGeometry(0.26, 0.34, 0.26), crystalMat, count);
  const caps = new THREE.InstancedMesh(new THREE.ConeGeometry(0.28, 0.24, 4), ironMat, count);

  const haloMat = new THREE.SpriteMaterial({
    map: createSoftGlowTexture(),
    color: 0xffd27a,
    transparent: true,
    opacity: 0.56,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });

  const dummy = new THREE.Object3D();
  for (let i = 0; i < count; i++) {
    const { tx, ty } = coords[i]!;
    dummy.scale.setScalar(1);
    dummy.rotation.set(0, 0, 0);

    dummy.position.set(tx, 0.13, ty);
    dummy.updateMatrix();
    bases.setMatrixAt(i, dummy.matrix);

    dummy.position.set(tx, 1.12, ty);
    dummy.updateMatrix();
    posts.setMatrixAt(i, dummy.matrix);

    dummy.position.set(tx, 2.26, ty);
    dummy.updateMatrix();
    crystals.setMatrixAt(i, dummy.matrix);

    dummy.position.set(tx, 2.52, ty);
    dummy.rotation.set(0, Math.PI / 4, 0);
    dummy.updateMatrix();
    caps.setMatrixAt(i, dummy.matrix);

    const halo = new THREE.Sprite(haloMat);
    halo.scale.set(1.55, 1.55, 1);
    halo.position.set(tx, 2.26, ty);
    g.add(halo);

    if (withLights) {
      const pt = new THREE.PointLight(colorHex, 1.15, 9, 1.6);
      pt.position.set(tx, 2.3, ty);
      lanternLights.push(pt);
      g.add(pt);
    }
  }

  for (const m of [bases, posts, crystals, caps]) {
    m.instanceMatrix.needsUpdate = true;
    m.castShadow = m !== crystals;
    m.receiveShadow = m !== crystals;
    m.frustumCulled = true;
    m.computeBoundingBox();
    m.computeBoundingSphere();
    g.add(m);
  }
  return g;
}

// ===== BATCHED INSTANCED NEBULA CRYSTALS (1 DRAW CALL TOTAL) =====
export function buildInstancedCrystals(
  coords: readonly PropCoord[],
  pbr: PbrMaterialSet | null,
): THREE.InstancedMesh {
  const geo = new THREE.OctahedronGeometry(0.55, 0);
  const mat = pbr
    ? pbr.nebulaCrystal
    : makeToonMat(0x7af5ff, { emissive: 0x2acbe6, emissiveIntensity: 0.72 });
  const mesh = new THREE.InstancedMesh(geo, mat, Math.max(1, coords.length * 2));
  const dummy = new THREE.Object3D();
  let idx = 0;
  for (let i = 0; i < coords.length; i++) {
    const { tx, ty } = coords[i]!;
    dummy.position.set(tx, 0.88, ty);
    dummy.rotation.set(0, i * 0.7, 0);
    dummy.scale.set(0.68, 2.05, 0.68);
    dummy.updateMatrix();
    mesh.setMatrixAt(idx++, dummy.matrix);

    dummy.position.set(tx + 0.38, 0.46, ty + 0.2);
    dummy.rotation.set(0, i * 0.7, -0.35);
    dummy.scale.set(0.38, 0.98, 0.38);
    dummy.updateMatrix();
    mesh.setMatrixAt(idx++, dummy.matrix);
  }
  mesh.count = idx;
  mesh.instanceMatrix.needsUpdate = true;
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  mesh.frustumCulled = true;
  mesh.computeBoundingBox();
  mesh.computeBoundingSphere();
  return mesh;
}

// ===== BATCHED INSTANCED OUTPOST PIPES (2 DRAW CALLS TOTAL) =====
export function buildInstancedPipes(coords: readonly PropCoord[], pbr: PbrMaterialSet | null): THREE.Group {
  const g = new THREE.Group();
  if (coords.length === 0) return g;
  const pipeMat = pbr ? pbr.stone : makeToonMat(0x6e809c);
  const ringMat = pbr
    ? new THREE.MeshStandardMaterial({ color: 0xffb35c, emissive: 0xff8c2e, emissiveIntensity: 1.1, roughness: 0.35 })
    : makeToonMat(0xffb35c, { emissive: 0xff8c2e, emissiveIntensity: 0.9 });
  const pipes = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.42, 0.46, 1.9, 12), pipeMat, coords.length);
  const rings = new THREE.InstancedMesh(new THREE.TorusGeometry(0.46, 0.065, 8, 16), ringMat, coords.length);
  const dummy = new THREE.Object3D();
  for (let i = 0; i < coords.length; i++) {
    const { tx, ty } = coords[i]!;
    dummy.scale.setScalar(1);
    dummy.position.set(tx, 0.95, ty);
    dummy.rotation.set(0, 0, 0);
    dummy.updateMatrix();
    pipes.setMatrixAt(i, dummy.matrix);

    dummy.position.set(tx, 1.45, ty);
    dummy.rotation.set(Math.PI / 2, 0, 0);
    dummy.updateMatrix();
    rings.setMatrixAt(i, dummy.matrix);
  }
  for (const m of [pipes, rings]) {
    m.instanceMatrix.needsUpdate = true;
    m.castShadow = m === pipes;
    m.receiveShadow = m === pipes;
    m.frustumCulled = true;
    m.computeBoundingBox();
    m.computeBoundingSphere();
    g.add(m);
  }
  return g;
}

// ===== BATCHED INSTANCED OUTPOST MUSHROOMS (2 DRAW CALLS TOTAL) =====
export function buildInstancedMushrooms(coords: readonly PropCoord[], pbr: PbrMaterialSet | null): THREE.Group {
  const g = new THREE.Group();
  if (coords.length === 0) return g;
  const stemMat = pbr ? pbr.plaster : makeToonMat(0xf0e0f5);
  const capMat = pbr
    ? new THREE.MeshStandardMaterial({ color: 0xf078e2, emissive: 0xb63cb0, emissiveIntensity: 0.6, roughness: 0.45 })
    : makeToonMat(0xf078e2, { emissive: 0xb63cb0, emissiveIntensity: 0.55 });
  const stems = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.16, 0.24, 0.8, 10), stemMat, coords.length);
  const caps = new THREE.InstancedMesh(
    new THREE.SphereGeometry(0.68, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.56),
    capMat,
    coords.length,
  );
  const dummy = new THREE.Object3D();
  for (let i = 0; i < coords.length; i++) {
    const { tx, ty } = coords[i]!;
    dummy.scale.setScalar(1);
    dummy.rotation.set(0, 0, 0);
    dummy.position.set(tx, 0.4, ty);
    dummy.updateMatrix();
    stems.setMatrixAt(i, dummy.matrix);

    dummy.position.set(tx, 0.72, ty);
    dummy.updateMatrix();
    caps.setMatrixAt(i, dummy.matrix);
  }
  for (const m of [stems, caps]) {
    m.instanceMatrix.needsUpdate = true;
    m.castShadow = true;
    m.receiveShadow = true;
    m.frustumCulled = true;
    m.computeBoundingBox();
    m.computeBoundingSphere();
    g.add(m);
  }
  return g;
}
