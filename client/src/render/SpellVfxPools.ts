// made by alienGraphs | client/src/render/SpellVfxPools.ts
import { TELEGRAPH_COLOR, TELEGRAPH_SHAPE } from '@rpg/shared';
import { THREE } from './ThreeTypes.js';
import { createHexRuneTexture } from './ToonMaterials.js';

export interface SpellIndicatorSet {
  hoverDiamond: THREE.Mesh;
  moveRipple: THREE.Mesh;
  aimRuneGroup: THREE.Group;
  aimHexFloor: THREE.Mesh;
  aimOuterRing: THREE.Mesh;
  castRune: THREE.Group;
  castRibbonA: THREE.Mesh;
  castRibbonB: THREE.Mesh;
}

export interface DamagePop3D {
  active: boolean; wx: number; wy: number; text: string; color: string;
  isCrit: boolean; isHeal: boolean; ageSec: number; durSec: number;
  arcOffset: number; dirX: number; dirY: number; hitStopHoldSec: number;
}
export interface CastBanner3D {
  active: boolean; wx: number; wy: number; label: string; color: string; ageSec: number; durSec: number;
}
export interface ActiveCast3D {
  active: boolean; entityId: number; skillId: number; ageSec: number; durSec: number;
}

export interface Proj3D {
  active: boolean; sx: number; sy: number; dx: number; dy: number;
  color: number; age: number; dur: number; mesh: THREE.Mesh;
}
export interface RingFx { active: boolean; mesh: THREE.Mesh; age: number; dur: number; maxScale: number; }
export interface ImpactDomeFx { active: boolean; mesh: THREE.Mesh; age: number; dur: number; maxScale: number; }
export interface BoltFx { active: boolean; line: THREE.Line; age: number; dur: number; }
export interface FlashLight { light: THREE.PointLight; age: number; dur: number; peak: number; }
export interface IceShardFx { active: boolean; group: THREE.Group; age: number; dur: number; }

export interface SpellVfxPoolSet {
  projectiles: Proj3D[];
  ringPool: RingFx[];
  impactPool: ImpactDomeFx[];
  boltPool: BoltFx[];
  icePool: IceShardFx[];
  flashLights: FlashLight[];
  teleGroups: THREE.Group[];
}

// ===== COLOR LOOKUPS =====
export function elemColorHex(skillId: number): number {
  if (skillId === 2) return 0x4ef59c;
  if (skillId === 1 || skillId === 3 || skillId === 4) return 0xff7b29;
  if (skillId === 5 || skillId === 6) return 0x58e2ff;
  if (skillId >= 7 && skillId <= 9) return 0xffe459;
  if (skillId >= 10 && skillId <= 12) return 0xc26eff;
  return 0x5ee8ff;
}

export function telegraphColorHex(color: number): number {
  if (color === TELEGRAPH_COLOR.FIRE) return 0xff7b29;
  if (color === TELEGRAPH_COLOR.ICE) return 0x48d2ff;
  if (color === TELEGRAPH_COLOR.LIGHTNING) return 0xffe048;
  if (color === TELEGRAPH_COLOR.VOID) return 0xb256ff;
  return 0xff364c;
}

// ===== ALLOCATED 3D VFX MESH & LIGHT POOLS =====
export function createSpellVfxPools(scene: THREE.Scene): SpellVfxPoolSet {
  const flashLights: FlashLight[] = [];
  for (let i = 0; i < 4; i++) {
    const light = new THREE.PointLight(0xffffff, 0, 14, 1.4);
    scene.add(light);
    flashLights.push({ light, age: 9, dur: 0.4, peak: 5.5 });
  }
  const projectiles: Proj3D[] = [];
  for (let i = 0; i < 18; i++) {
    const mesh = new THREE.Mesh(
      new THREE.SphereGeometry(0.26, 10, 10),
      new THREE.MeshBasicMaterial({ color: 0x7ef8ff }),
    );
    mesh.visible = false;
    scene.add(mesh);
    projectiles.push({ active: false, sx: 0, sy: 0, dx: 0, dy: 0, color: 0x7ef8ff, age: 0, dur: 0.25, mesh });
  }
  const ringPool: RingFx[] = [];
  for (let i = 0; i < 16; i++) {
    const mesh = new THREE.Mesh(
      new THREE.TorusGeometry(0.8, 0.1, 6, 32),
      new THREE.MeshBasicMaterial({
        color: 0xffa04a, transparent: true, opacity: 0,
        blending: THREE.AdditiveBlending, depthWrite: false,
      }),
    );
    mesh.rotation.x = Math.PI / 2;
    mesh.visible = false;
    scene.add(mesh);
    ringPool.push({ active: false, mesh, age: 0, dur: 0.55, maxScale: 3 });
  }
  const impactPool: ImpactDomeFx[] = [];
  for (let i = 0; i < 8; i++) {
    const mesh = new THREE.Mesh(
      new THREE.SphereGeometry(0.55, 14, 10),
      new THREE.MeshBasicMaterial({
        color: 0xffbb55, transparent: true, opacity: 0,
        blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide,
      }),
    );
    mesh.visible = false;
    scene.add(mesh);
    impactPool.push({ active: false, mesh, age: 0, dur: 0.42, maxScale: 2.8 });
  }
  const boltPool: BoltFx[] = [];
  for (let i = 0; i < 10; i++) {
    const line = new THREE.Line(
      new THREE.BufferGeometry().setFromPoints(Array.from({ length: 9 }, () => new THREE.Vector3())),
      new THREE.LineBasicMaterial({ color: 0xfff8c8, transparent: true, opacity: 0 }),
    );
    line.visible = false;
    scene.add(line);
    boltPool.push({ active: false, line, age: 0, dur: 0.36 });
  }
  const icePool: IceShardFx[] = [];
  for (let i = 0; i < 8; i++) {
    const grp = new THREE.Group();
    grp.visible = false;
    const mat = new THREE.MeshStandardMaterial({
      color: 0xbaf6ff, emissive: 0x42c4ff, emissiveIntensity: 0.9,
      transparent: true, opacity: 0.9,
    });
    for (let k = 0; k < 6; k++) {
      const ang = (k * Math.PI * 2) / 6;
      const cone = new THREE.Mesh(new THREE.ConeGeometry(0.2, 1.25, 5), mat);
      cone.position.set(Math.cos(ang) * 0.85, 0.52, Math.sin(ang) * 0.85);
      cone.rotation.z = -Math.cos(ang) * 0.35;
      cone.rotation.x = Math.sin(ang) * 0.35;
      grp.add(cone);
    }
    scene.add(grp);
    icePool.push({ active: false, group: grp, age: 0, dur: 0.62 });
  }
  // Glowing perimeter ring + translucent additive fill for telegraphs
  const teleGroups: THREE.Group[] = [];
  for (let i = 0; i < 12; i++) {
    const g = new THREE.Group();
    const fill = new THREE.Mesh(
      new THREE.CircleGeometry(0.92, 32),
      new THREE.MeshBasicMaterial({
        color: 0xff364c, transparent: true, opacity: 0.14,
        side: THREE.DoubleSide, blending: THREE.AdditiveBlending, depthWrite: false,
      }),
    );
    fill.rotation.x = -Math.PI / 2;
    const ring = new THREE.Mesh(
      new THREE.RingGeometry(0.9, 1.0, 36),
      new THREE.MeshBasicMaterial({
        color: 0xff364c, transparent: true, opacity: 0.88,
        side: THREE.DoubleSide, blending: THREE.AdditiveBlending, depthWrite: false,
      }),
    );
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = 0.005;
    g.add(fill, ring);
    g.position.y = 0.05;
    g.visible = false;
    scene.add(g);
    teleGroups.push(g);
  }
  return { projectiles, ringPool, impactPool, boltPool, icePool, flashLights, teleGroups };
}

// ===== PER-FRAME POOL UPDATE HELPER =====
export function stepSpellVfxPools(
  pools: SpellVfxPoolSet,
  dtSec: number,
  emitTrail: (x: number, y: number, z: number, hex: number, size: number) => void,
  telegraphs: readonly { dstTx: number; dstTy: number; shape: number; radius: number; color: number }[],
): void {
  for (let i = 0; i < pools.projectiles.length; i++) {
    const p = pools.projectiles[i]!;
    if (!p.active) continue;
    p.age += dtSec;
    if (p.age >= p.dur) { p.active = false; p.mesh.visible = false; continue; }
    const t = p.age / p.dur;
    const px = p.sx + (p.dx - p.sx) * t;
    const py = 0.85 + Math.sin(t * Math.PI) * 0.45;
    const pz = p.sy + (p.dy - p.sy) * t;
    p.mesh.position.set(px, py, pz);
    emitTrail(px, py, pz, p.color, 0.36);
  }
  for (let i = 0; i < pools.ringPool.length; i++) {
    const r = pools.ringPool[i]!;
    if (!r.active) continue;
    r.age += dtSec;
    if (r.age >= r.dur) { r.active = false; r.mesh.visible = false; continue; }
    const t = r.age / r.dur;
    r.mesh.scale.setScalar(0.25 + t * r.maxScale);
    (r.mesh.material as THREE.MeshBasicMaterial).opacity = Math.max(0, (1 - t) * 0.9);
  }
  for (let i = 0; i < pools.impactPool.length; i++) {
    const d = pools.impactPool[i]!;
    if (!d.active) continue;
    d.age += dtSec;
    if (d.age >= d.dur) { d.active = false; d.mesh.visible = false; continue; }
    const t = d.age / d.dur;
    d.mesh.scale.setScalar(0.35 + t * d.maxScale);
    (d.mesh.material as THREE.MeshBasicMaterial).opacity = Math.max(0, (1 - t) * 0.62);
  }
  for (let i = 0; i < pools.boltPool.length; i++) {
    const b = pools.boltPool[i]!;
    if (!b.active) continue;
    b.age += dtSec;
    if (b.age >= b.dur) { b.active = false; b.line.visible = false; continue; }
    (b.line.material as THREE.LineBasicMaterial).opacity = Math.max(0, 1 - b.age / b.dur);
  }
  for (let i = 0; i < pools.icePool.length; i++) {
    const ic = pools.icePool[i]!;
    if (!ic.active) continue;
    ic.age += dtSec;
    if (ic.age >= ic.dur) { ic.active = false; ic.group.visible = false; continue; }
    const t = ic.age / ic.dur;
    ic.group.scale.y = t < 0.25 ? t / 0.25 : 1 - (t - 0.25) / 0.75 * 0.4;
  }
  for (let i = 0; i < pools.flashLights.length; i++) {
    const fl = pools.flashLights[i]!;
    if (fl.age < fl.dur) { fl.age += dtSec; fl.light.intensity = fl.peak * Math.max(0, 1 - fl.age / fl.dur); }
    else fl.light.intensity = 0;
  }
  for (let i = 0; i < pools.teleGroups.length; i++) {
    const g = pools.teleGroups[i]!;
    const tg = telegraphs[i];
    if (!tg) { g.visible = false; continue; }
    g.visible = true; g.position.set(tg.dstTx, 0.05, tg.dstTy);
    const rad = tg.shape === TELEGRAPH_SHAPE.SELF ? 1.5 : Math.max(0.8, tg.radius);
    g.scale.set(rad, rad, 1);
    const hex = telegraphColorHex(tg.color);
    const fill = g.children[0] as THREE.Mesh | undefined;
    const ring = g.children[1] as THREE.Mesh | undefined;
    if (fill) (fill.material as THREE.MeshBasicMaterial).color.setHex(hex);
    if (ring) (ring.material as THREE.MeshBasicMaterial).color.setHex(hex);
  }
}

// ===== MAGIC RUNE & TILE INDICATOR BUILDER =====
export function createSpellIndicators(scene: THREE.Scene): SpellIndicatorSet {
  const hoverDiamond = new THREE.Mesh(
    new THREE.RingGeometry(0.46, 0.54, 4),
    new THREE.MeshBasicMaterial({ color: 0x5eeeff, transparent: true, opacity: 0.72, side: THREE.DoubleSide }),
  );
  hoverDiamond.rotation.x = -Math.PI / 2;
  hoverDiamond.rotation.z = Math.PI / 4;
  hoverDiamond.position.y = 0.04;
  hoverDiamond.visible = false;

  const moveRipple = new THREE.Mesh(
    new THREE.RingGeometry(0.32, 0.44, 24),
    new THREE.MeshBasicMaterial({ color: 0x62ff94, transparent: true, opacity: 0, side: THREE.DoubleSide }),
  );
  moveRipple.rotation.x = -Math.PI / 2;
  moveRipple.position.y = 0.05;
  moveRipple.visible = false;

  const aimRuneGroup = new THREE.Group();
  const aimHexFloor = new THREE.Mesh(
    new THREE.PlaneGeometry(2.2, 2.2),
    new THREE.MeshBasicMaterial({
      map: createHexRuneTexture(), color: 0x5ef0ff, side: THREE.DoubleSide,
      transparent: true, opacity: 0.88, blending: THREE.AdditiveBlending, depthWrite: false,
    }),
  );
  aimHexFloor.rotation.x = -Math.PI / 2;
  const aimOuterRing = new THREE.Mesh(
    new THREE.RingGeometry(0.92, 1.04, 36),
    new THREE.MeshBasicMaterial({
      color: 0xfff0a8, transparent: true, opacity: 0.72,
      blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide,
    }),
  );
  aimOuterRing.rotation.x = -Math.PI / 2;
  aimOuterRing.position.y = 0.01;
  aimRuneGroup.add(aimHexFloor, aimOuterRing);
  aimRuneGroup.position.y = 0.06;
  aimRuneGroup.visible = false;

  const castRune = new THREE.Group();
  const hexFloor = new THREE.Mesh(
    new THREE.PlaneGeometry(2.35, 2.35),
    new THREE.MeshBasicMaterial({
      map: createHexRuneTexture(), color: 0xffd268, side: THREE.DoubleSide,
      transparent: true, opacity: 0.92, blending: THREE.AdditiveBlending, depthWrite: false,
    }),
  );
  hexFloor.rotation.x = -Math.PI / 2;
  const castRibbonA = new THREE.Mesh(
    new THREE.TorusGeometry(0.95, 0.06, 8, 32),
    new THREE.MeshBasicMaterial({
      color: 0xffb84d, transparent: true, opacity: 0.78,
      blending: THREE.AdditiveBlending, depthWrite: false,
    }),
  );
  castRibbonA.position.y = 0.55;
  castRibbonA.rotation.x = 1.15;
  const castRibbonB = new THREE.Mesh(
    new THREE.TorusGeometry(0.76, 0.048, 8, 28),
    new THREE.MeshBasicMaterial({
      color: 0x7ef2ff, transparent: true, opacity: 0.72,
      blending: THREE.AdditiveBlending, depthWrite: false,
    }),
  );
  castRibbonB.position.y = 0.95;
  castRibbonB.rotation.set(1.25, 0.6, 0);
  castRune.add(hexFloor, castRibbonA, castRibbonB);
  castRune.position.y = 0.065;
  castRune.visible = false;

  scene.add(hoverDiamond, moveRipple, aimRuneGroup, castRune);
  return { hoverDiamond, moveRipple, aimRuneGroup, aimHexFloor, aimOuterRing, castRune, castRibbonA, castRibbonB };
}
