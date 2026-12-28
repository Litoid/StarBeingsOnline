// made by alienGraphs | client/src/render/SpellVfx3D.ts
import { getSpellById } from '@rpg/shared';
import type { ParticleSystem3D } from './ParticleSystem3D.js';
import type { RenderStoreView } from './RenderStoreView.js';
import {
  createSpellVfxPools,
  elemColorHex,
  stepSpellVfxPools,
  type ActiveCast3D,
  type BoltFx,
  type CastBanner3D,
  type DamagePop3D,
  type FlashLight,
  type IceShardFx,
  type ImpactDomeFx,
  type Proj3D,
  type RingFx,
  type SpellVfxPoolSet,
} from './SpellVfxPools.js';
import { THREE } from './ThreeTypes.js';
import { createHexRuneTexture } from './ToonMaterials.js';

export type { ActiveCast3D, CastBanner3D, DamagePop3D };

// ===== VOLUMETRIC 3D SPELL VFX, MAGIC RUNE TELEGRAPHS & MONOTONIC POP POOLS =====
export class SpellVfx3D {
  hoverTx = -1;
  hoverTy = -1;
  readonly pops: DamagePop3D[] = [];
  readonly banners: CastBanner3D[] = [];
  readonly casts: ActiveCast3D[] = [];

  private readonly particles: ParticleSystem3D;
  private readonly hoverDiamond: THREE.Mesh;
  private readonly moveRipple: THREE.Mesh;
  private readonly aimRuneGroup: THREE.Group;
  private readonly aimHexFloor: THREE.Mesh;
  private readonly aimOuterRing: THREE.Mesh;
  private readonly castRune: THREE.Group;
  private readonly castRibbonA: THREE.Mesh;
  private readonly castRibbonB: THREE.Mesh;
  private readonly pools: SpellVfxPoolSet;
  private readonly projectiles: Proj3D[];
  private readonly ringPool: RingFx[];
  private readonly impactPool: ImpactDomeFx[];
  private readonly boltPool: BoltFx[];
  private readonly icePool: IceShardFx[];
  private readonly flashLights: FlashLight[];
  private moveRippleAge = 99;
  private popCursor = 0;

  constructor(scene: THREE.Scene, particles: ParticleSystem3D) {
    this.particles = particles;
    for (let i = 0; i < 48; i++) this.pops.push({ active: false, wx: 0, wy: 0, text: '', color: '#fff', isCrit: false, ageSec: 0, durSec: 0.9, arcOffset: 0 });
    for (let i = 0; i < 16; i++) this.banners.push({ active: false, wx: 0, wy: 0, label: '', color: '#fff', ageSec: 0, durSec: 0.95 });
    for (let i = 0; i < 20; i++) this.casts.push({ active: false, entityId: 0, skillId: 1, ageSec: 0, durSec: 0.5 });

    this.hoverDiamond = new THREE.Mesh(
      new THREE.RingGeometry(0.46, 0.54, 4),
      new THREE.MeshBasicMaterial({ color: 0x5eeeff, transparent: true, opacity: 0.72, side: THREE.DoubleSide }),
    );
    this.hoverDiamond.rotation.x = -Math.PI / 2;
    this.hoverDiamond.rotation.z = Math.PI / 4;
    this.hoverDiamond.position.y = 0.04;
    this.hoverDiamond.visible = false;

    this.moveRipple = new THREE.Mesh(
      new THREE.RingGeometry(0.32, 0.44, 24),
      new THREE.MeshBasicMaterial({ color: 0x62ff94, transparent: true, opacity: 0, side: THREE.DoubleSide }),
    );
    this.moveRipple.rotation.x = -Math.PI / 2;
    this.moveRipple.position.y = 0.05;
    this.moveRipple.visible = false;

    // Magic rune circle variation for spell area selection (matches cast circle)
    this.aimRuneGroup = new THREE.Group();
    this.aimHexFloor = new THREE.Mesh(
      new THREE.PlaneGeometry(2.2, 2.2),
      new THREE.MeshBasicMaterial({
        map: createHexRuneTexture(),
        color: 0x5ef0ff,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.88,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      }),
    );
    this.aimHexFloor.rotation.x = -Math.PI / 2;

    this.aimOuterRing = new THREE.Mesh(
      new THREE.RingGeometry(0.92, 1.04, 36),
      new THREE.MeshBasicMaterial({
        color: 0xfff0a8,
        transparent: true,
        opacity: 0.72,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        side: THREE.DoubleSide,
      }),
    );
    this.aimOuterRing.rotation.x = -Math.PI / 2;
    this.aimOuterRing.position.y = 0.01;
    this.aimRuneGroup.add(this.aimHexFloor, this.aimOuterRing);
    this.aimRuneGroup.position.y = 0.06;
    this.aimRuneGroup.visible = false;

    // RO M-style swirling golden/elemental casting vortex + floor hex sigil
    this.castRune = new THREE.Group();
    const hexFloor = new THREE.Mesh(
      new THREE.PlaneGeometry(2.35, 2.35),
      new THREE.MeshBasicMaterial({
        map: createHexRuneTexture(),
        color: 0xffd268,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.92,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      }),
    );
    hexFloor.rotation.x = -Math.PI / 2;

    this.castRibbonA = new THREE.Mesh(
      new THREE.TorusGeometry(0.95, 0.06, 8, 32),
      new THREE.MeshBasicMaterial({
        color: 0xffb84d,
        transparent: true,
        opacity: 0.78,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      }),
    );
    this.castRibbonA.position.y = 0.55;
    this.castRibbonA.rotation.x = 1.15;

    this.castRibbonB = new THREE.Mesh(
      new THREE.TorusGeometry(0.76, 0.048, 8, 28),
      new THREE.MeshBasicMaterial({
        color: 0x7ef2ff,
        transparent: true,
        opacity: 0.72,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      }),
    );
    this.castRibbonB.position.y = 0.95;
    this.castRibbonB.rotation.set(1.25, 0.6, 0);

    this.castRune.add(hexFloor, this.castRibbonA, this.castRibbonB);
    this.castRune.position.y = 0.065;
    this.castRune.visible = false;

    scene.add(this.hoverDiamond, this.moveRipple, this.aimRuneGroup, this.castRune);

    const pools = createSpellVfxPools(scene);
    this.pools = pools;
    this.projectiles = pools.projectiles;
    this.ringPool = pools.ringPool;
    this.impactPool = pools.impactPool;
    this.boltPool = pools.boltPool;
    this.icePool = pools.icePool;
    this.flashLights = pools.flashLights;
  }

  setHoverTile(tx: number, ty: number): void { this.hoverTx = tx; this.hoverTy = ty; }
  setAttackAim(_active: boolean, _wx: number, _wy: number, _isRanged: boolean): void { /* mobile no-op */ }

  spawnMoveRipple(tx: number, ty: number, _nowMs?: number): void {
    this.moveRipple.position.set(tx, 0.05, ty);
    this.moveRippleAge = 0;
  }

  spawnDustPuff(wx: number, wy: number, _dx = 0, _dy = 0, _nowMs?: number): void {
    this.particles.emitFootDust(wx, wy, false);
  }

  spawnJumpDust(wx: number, wy: number): void {
    this.particles.emitJumpDust(wx, wy);
  }

  spawnWarpBlink(srcX: number, srcY: number, dstX: number, dstY: number, _nowMs?: number): void {
    this.particles.emitDashTrail(srcX, srcY);
    this.particles.emitDashTrail(dstX, dstY);
    this.spawnRing(dstX, dstY, 0x7ef8ff, 2.0, 0.35);
    this.spawnLight(dstX, dstY, 0x7ef8ff, 4.5, 0.3);
  }

  spawnChestBurst(wx: number, wy: number, _nowMs?: number): void {
    this.particles.emitChestBurst(wx, wy);
    this.spawnRing(wx, wy, 0xffdf66, 2.6, 0.55);
    this.spawnLight(wx, wy, 0xffdf66, 5, 0.5);
    this.spawnTextPop(wx, wy, 'LOOT!', '#ffdf66');
  }

  spawnProjectile(srcX: number, srcY: number, dstX: number, dstY: number, colorStr = '#6ef0ff', _nowMs?: number): void {
    for (let i = 0; i < this.projectiles.length; i++) {
      const p = this.projectiles[i]!;
      if (!p.active) {
        p.active = true; p.sx = srcX; p.sy = srcY; p.dx = dstX; p.dy = dstY;
        p.color = new THREE.Color(colorStr).getHex();
        (p.mesh.material as THREE.MeshBasicMaterial).color.setHex(p.color);
        p.age = 0; p.dur = 0.24; p.mesh.visible = true;
        return;
      }
    }
  }

  startEntityCast(entityId: number, skillId: number, durationMs = 500, _nowMs?: number): void {
    const durSec = Math.max(0.14, durationMs / 1000);
    for (let i = 0; i < this.casts.length; i++) {
      const c = this.casts[i]!;
      if (c.active && c.entityId === entityId) { c.skillId = skillId; c.ageSec = 0; c.durSec = durSec; return; }
    }
    for (let i = 0; i < this.casts.length; i++) {
      const c = this.casts[i]!;
      if (!c.active) { c.active = true; c.entityId = entityId; c.skillId = skillId; c.ageSec = 0; c.durSec = durSec; return; }
    }
  }

  spawnCombatEffect(
    srcX: number, srcY: number, dstX: number, dstY: number,
    skillId: number, hpDelta: number, isCrit: boolean, isHeal: boolean, targetDied: boolean, _nowMs?: number,
  ): void {
    const hex = elemColorHex(skillId);
    if (Math.hypot(dstX - srcX, dstY - srcY) > 1.8 && !isHeal && !(skillId >= 7 && skillId <= 9)) {
      this.spawnProjectile(srcX, srcY, dstX, dstY, `#${hex.toString(16).padStart(6, '0')}`);
    }
    if (isHeal || skillId === 2) {
      this.particles.emitHealAura(dstX, dstY);
      this.spawnRing(dstX, dstY, 0x4ef59c, 2.2, 0.55);
      this.spawnLight(dstX, dstY, 0x4ef59c, 4.5, 0.4);
    } else if (skillId === 1 || skillId === 3 || skillId === 4) {
      this.particles.emitFireBurst(dstX, dstY, skillId === 3);
      this.spawnRing(dstX, dstY, 0xff7b29, skillId === 3 ? 3.8 : 2.6, 0.85);
      this.spawnImpactDome(dstX, dstY, 0xff9a3c, skillId === 3 ? 3.6 : 2.5, 0.72);
      this.spawnLight(dstX, dstY, 0xff7b29, skillId === 3 ? 7 : 5.5, 0.65);
    } else if (skillId === 5 || skillId === 6) {
      this.particles.emitFrostBurst(dstX, dstY);
      this.spawnIceEruption(dstX, dstY);
      this.spawnImpactDome(dstX, dstY, 0x58e2ff, 2.2, 0.65);
      this.spawnLight(dstX, dstY, 0x58e2ff, 4.8, 0.58);
    } else if (skillId >= 7 && skillId <= 9) {
      this.particles.emitLightningSparks(dstX, dstY);
      this.spawnBolt(srcX, srcY, dstX, dstY);
      this.spawnBolt(srcX, srcY, dstX, dstY);
      this.spawnImpactDome(dstX, dstY, 0xfff08a, 1.9, 0.55);
      this.spawnLight(dstX, dstY, 0xffe459, 6.8, 0.48);
    } else if (skillId >= 10 && skillId <= 12) {
      this.particles.emitVoidVortex(dstX, dstY);
      this.spawnRing(dstX, dstY, 0xbe6bff, 3.6, 0.95);
      this.spawnImpactDome(dstX, dstY, 0xa85eff, 3.1, 0.75);
      this.spawnLight(dstX, dstY, 0xa84aff, 6.4, 0.72);
    } else {
      this.particles.emitHitSparks(dstX, dstY, isCrit);
    }
    if (!isHeal && hpDelta !== 0) this.particles.emitHitSparks(dstX, dstY, isCrit);
    if (hpDelta !== 0) this.spawnDamagePop(dstX, dstY, isHeal ? Math.abs(hpDelta) : hpDelta, 0, isCrit);
    if (targetDied) this.particles.emitDeathBurst(dstX, dstY);
  }

  spawnSkillEffect(wx: number, wy: number, kind: number, _nowMs?: number): void {
    if (kind === 16) this.particles.emitFootDust(wx, wy, false);
    else this.particles.emitHitSparks(wx, wy, kind === 15);
  }

  spawnTextPop(wx: number, wy: number, text: string, color: string, _nowMs?: number): void {
    const slot = this.pops[this.popCursor % this.pops.length]!;
    this.popCursor += 1;
    slot.active = true; slot.wx = wx; slot.wy = wy; slot.text = text; slot.color = color;
    slot.isCrit = false; slot.ageSec = 0; slot.durSec = 0.85; slot.arcOffset = ((this.popCursor % 5) - 2) * 8;
  }

  spawnMissedPop(wx: number, wy: number, _nowMs?: number): void { this.spawnTextPop(wx, wy, 'Miss', '#c8d2e8'); }
  spawnLuckyPop(wx: number, wy: number, _nowMs?: number): void { this.spawnTextPop(wx, wy, 'LUK!', '#7dffb2'); }

  spawnDamagePop(wx: number, wy: number, hpDelta: number, _nowMs = 0, isCrit = false): void {
    const slot = this.pops[this.popCursor % this.pops.length]!;
    this.popCursor += 1;
    const isHeal = hpDelta > 0;
    slot.active = true; slot.wx = wx; slot.wy = wy;
    slot.text = isHeal ? `+${hpDelta}` : `${Math.abs(hpDelta)}`;
    slot.color = isHeal ? '#5eff8a' : isCrit ? '#ffea66' : '#ffdf5e';
    slot.isCrit = isCrit && !isHeal;
    slot.ageSec = 0; slot.durSec = isCrit ? 1.05 : 0.85;
    slot.arcOffset = ((this.popCursor % 5) - 2) * 9;
  }

  spawnSkillBanner(wx: number, wy: number, skillId: number, _nowMs?: number): void {
    const spell = getSpellById(skillId);
    const label = spell ? `${spell.name} !!` : 'Star Bolt !!';
    const color = skillId === 2 ? '#80ffaa' : skillId <= 4 ? '#ff9f5e' : skillId >= 10 ? '#d8a6ff' : '#8ed6ff';
    for (let i = 0; i < this.banners.length; i++) {
      const b = this.banners[i]!;
      if (!b.active) { b.active = true; b.wx = wx; b.wy = wy; b.label = label; b.color = color; b.ageSec = 0; b.durSec = 0.9; return; }
    }
  }

  private spawnRing(wx: number, wy: number, hex: number, maxScale: number, dur: number): void {
    for (let i = 0; i < this.ringPool.length; i++) {
      const r = this.ringPool[i]!;
      if (!r.active) {
        r.active = true; r.age = 0; r.dur = dur; r.maxScale = maxScale;
        r.mesh.position.set(wx, 0.12, wy);
        (r.mesh.material as THREE.MeshBasicMaterial).color.setHex(hex);
        r.mesh.visible = true; return;
      }
    }
  }

  private spawnImpactDome(wx: number, wy: number, hex: number, maxScale: number, dur: number): void {
    for (let i = 0; i < this.impactPool.length; i++) {
      const d = this.impactPool[i]!;
      if (!d.active) {
        d.active = true; d.age = 0; d.dur = dur; d.maxScale = maxScale;
        d.mesh.position.set(wx, 0.5, wy);
        (d.mesh.material as THREE.MeshBasicMaterial).color.setHex(hex);
        d.mesh.visible = true; return;
      }
    }
  }

  private spawnBolt(sx: number, sy: number, dx: number, dy: number): void {
    for (let i = 0; i < this.boltPool.length; i++) {
      const b = this.boltPool[i]!;
      if (!b.active) {
        b.active = true; b.age = 0; b.dur = 0.62; b.line.visible = true;
        const pos = b.line.geometry.attributes.position as THREE.BufferAttribute;
        for (let k = 0; k < 9; k++) {
          const f = k / 8;
          const jitter = k === 0 || k === 8 ? 0 : (Math.random() - 0.5) * 0.9;
          const px = sx + (dx - sx) * f + jitter;
          const py = 0.95 + Math.sin(f * Math.PI) * 0.55 + jitter * 0.45;
          const pz = sy + (dy - sy) * f + jitter;
          pos.setXYZ(k, px, py, pz);
          if (k > 0 && k < 8) this.particles.emitTrailPoint(px, py, pz, k % 2 === 0 ? 0xfff3a8 : 0x5ef0ff, 0.65);
        }
        pos.needsUpdate = true; return;
      }
    }
  }

  private spawnIceEruption(wx: number, wy: number): void {
    for (let i = 0; i < this.icePool.length; i++) {
      const ic = this.icePool[i]!;
      if (!ic.active) { ic.active = true; ic.age = 0; ic.dur = 0.95; ic.group.position.set(wx, 0, wy); ic.group.visible = true; return; }
    }
  }

  private spawnLight(wx: number, wy: number, hex: number, peak: number, dur: number): void {
    for (let i = 0; i < this.flashLights.length; i++) {
      const fl = this.flashLights[i]!;
      if (fl.age >= fl.dur) {
        fl.light.color.setHex(hex); fl.light.position.set(wx, 1.8, wy);
        fl.age = 0; fl.dur = dur; fl.peak = peak; return;
      }
    }
  }

  update(dtSec: number, nowSec: number, store: RenderStoreView): void {
    this.hoverDiamond.visible = this.hoverTx >= 0 && this.hoverTy >= 0;
    if (this.hoverDiamond.visible) this.hoverDiamond.position.set(this.hoverTx, 0.04, this.hoverTy);

    if (this.moveRippleAge < 0.5) {
      this.moveRippleAge += dtSec;
      const t = Math.min(1, this.moveRippleAge / 0.5);
      const s = 0.4 + t * 1.45;
      this.moveRipple.visible = true;
      this.moveRipple.scale.set(s, s, 1);
      (this.moveRipple.material as THREE.MeshBasicMaterial).opacity = Math.max(0, 1 - t);
    } else {
      this.moveRipple.visible = false;
    }

    const aimId = store.aimSpellId ?? 0;
    if (aimId > 0) {
      const spDef = getSpellById(aimId);
      const rad = spDef ? Math.max(1, spDef.aoeRadiusTiles) : 1.5;
      const pulse = rad * (1 + Math.sin(nowSec * 5.2) * 0.05);
      this.aimRuneGroup.visible = true;
      this.aimRuneGroup.position.set(store.aimTx ?? store.selfTx, 0.06, store.aimTy ?? store.selfTy);
      this.aimRuneGroup.scale.set(pulse, 1, pulse);
      this.aimHexFloor.rotation.z = nowSec * 1.4;
      this.aimOuterRing.rotation.z = -nowSec * 1.1;
      (this.aimHexFloor.material as THREE.MeshBasicMaterial).color.setHex(elemColorHex(aimId));
    } else {
      this.aimRuneGroup.visible = false;
    }

    let selfCasting = false;
    for (let i = 0; i < this.casts.length; i++) {
      const c = this.casts[i]!;
      if (!c.active) continue;
      c.ageSec += dtSec;
      if (c.ageSec >= c.durSec) { c.active = false; continue; }
      if (c.entityId === store.selfId) selfCasting = true;
    }
    this.castRune.visible = selfCasting;
    if (selfCasting) {
      const selfEnt = store.getEntityById(store.selfId);
      this.castRune.position.set(selfEnt ? selfEnt.renderX : store.selfTx, 0.065, selfEnt ? selfEnt.renderY : store.selfTy);
      this.castRune.rotation.y = nowSec * 2.4;
      this.castRibbonA.position.y = 0.55 + Math.sin(nowSec * 5.2) * 0.25;
      this.castRibbonA.rotation.z = nowSec * 3.8;
      this.castRibbonB.position.y = 0.92 + Math.cos(nowSec * 4.6) * 0.28;
      this.castRibbonB.rotation.z = -nowSec * 4.4;
    }

    for (let i = 0; i < this.pops.length; i++) {
      const pop = this.pops[i]!;
      if (pop.active) { pop.ageSec += dtSec; if (pop.ageSec >= pop.durSec) pop.active = false; }
    }
    for (let i = 0; i < this.banners.length; i++) {
      const b = this.banners[i]!;
      if (b.active) { b.ageSec += dtSec; if (b.ageSec >= b.durSec) b.active = false; }
    }
    stepSpellVfxPools(
      this.pools,
      dtSec,
      (x, y, z, hex, size) => this.particles.emitTrailPoint(x, y, z, hex, size),
      store.telegraphs ?? [],
    );
  }
}
