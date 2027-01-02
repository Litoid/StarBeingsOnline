// made by alienGraphs | client/src/render/WorldEntities3D.ts
import { ENTITY_ANIM_STATE, ENTITY_FLAG_BITS, ENTITY_KIND, ITEM_ID } from '@rpg/shared';
import type { ClientEntity } from '../net/WorldStateStore.js';
import { PixelHeroSprite3D } from './EntityVisualAdapter.js';
import type { HeroVisualMode } from './GraphicsConfig.js';
import { HeroRig3D } from './HeroRig3D.js';
import type { IsoProjection } from './IsoProjection.js';
import { MonsterRig3D } from './MonsterRig3D.js';
import { getStoreEquipHeadgearId, getStoreEquipWeaponId, isChestOpened, type RenderStoreView } from './RenderStoreView.js';
import { THREE, createSoftGlowTexture, damp } from './ThreeTypes.js';
import { addToonOutline, createHexRuneTexture, makeToonMat } from './ToonMaterials.js';

interface ChestEntry { group: THREE.Group; lidPivot: THREE.Group; glow: THREE.Sprite; }
interface DropEntry { group: THREE.Group; icon: THREE.Mesh; }
interface PortalEntry { group: THREE.Group; swirl: THREE.Mesh; }

function dropRarityHex(itemId: number): number {
  if (itemId === ITEM_ID.RED_POTION) return 0xff5a7a;
  if (itemId === ITEM_ID.MANA_CELL) return 0x4cc8ff;
  if (itemId === ITEM_ID.JELLOPY) return 0x7ef2ff;
  if (itemId === ITEM_ID.GOLDEN_PORING_CARD || itemId === ITEM_ID.STARWOOD_STAFF || itemId === ITEM_ID.NOVA_LOOP) return 0xffcc40;
  if (itemId === ITEM_ID.VOID_HELM || itemId === ITEM_ID.ASTRAL_COAT) return 0xcc73ff;
  if (itemId >= ITEM_ID.NOVICE_KNIFE) return 0x66a3ff;
  return 0xffe48a;
}

// ===== 3D ENTITY POOL MANAGER (3D ANIME RIG DEFAULT, LIVE PIXEL TOGGLE) =====
export class WorldEntities3D {
  private readonly group = new THREE.Group();
  private readonly heroes3d = new Map<number, HeroRig3D>();
  private readonly heroesPixel = new Map<number, PixelHeroSprite3D>();
  private readonly mobs = new Map<number, MonsterRig3D>();
  private readonly mobPulse = new Map<number, { age: number; strength: number }>();
  private readonly chests = new Map<number, ChestEntry>();
  private readonly drops = new Map<number, DropEntry>();
  private readonly portals = new Map<number, PortalEntry>();
  private readonly prevPos = new Map<number, { x: number; y: number }>();
  private readonly seenIds = new Set<number>();
  private heroMode: HeroVisualMode = '3d';
  private groundingEnhanced = false;

  setGraphicsLevel(level: number): void {
    const next = level >= 5;
    if (this.groundingEnhanced === next) return;
    this.groundingEnhanced = next;
    for (const h of this.heroes3d.values()) h.setContactGrounding(next);
    for (const m of this.mobs.values()) m.setContactGrounding(next);
  }

  private readonly targetGroup: THREE.Group;
  private readonly targetHexMesh: THREE.Mesh;
  private readonly targetOuterRing: THREE.Mesh;

  constructor(scene: THREE.Scene) {
    scene.add(this.group);

    this.targetGroup = new THREE.Group();
    this.targetGroup.position.y = 0.05;
    this.targetGroup.visible = false;

    this.targetHexMesh = new THREE.Mesh(
      new THREE.PlaneGeometry(1.9, 1.9),
      new THREE.MeshBasicMaterial({
        map: createHexRuneTexture(),
        color: 0x6ef2ff,
        transparent: true,
        opacity: 0.92,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        side: THREE.DoubleSide,
      }),
    );
    this.targetHexMesh.rotation.x = -Math.PI / 2;

    this.targetOuterRing = new THREE.Mesh(
      new THREE.RingGeometry(0.84, 0.96, 36),
      new THREE.MeshBasicMaterial({
        color: 0xff6a54,
        transparent: true,
        opacity: 0.85,
        side: THREE.DoubleSide,
        depthWrite: false,
      }),
    );
    this.targetOuterRing.rotation.x = -Math.PI / 2;
    this.targetOuterRing.position.y = 0.01;
    this.targetGroup.add(this.targetHexMesh, this.targetOuterRing);

    this.group.add(this.targetGroup);
  }

  private buildPortal(): PortalEntry {
    const group = new THREE.Group();
    const stone = makeToonMat(0xe6decb);
    const l = new THREE.Mesh(new THREE.BoxGeometry(0.32, 2.25, 0.32), stone); l.position.set(-0.82, 1.12, 0); l.castShadow = true;
    addToonOutline(l, 1.04, 0x3b342b);
    const r = new THREE.Mesh(new THREE.BoxGeometry(0.32, 2.25, 0.32), stone); r.position.set(0.82, 1.12, 0); r.castShadow = true;
    addToonOutline(r, 1.04, 0x3b342b);
    const top = new THREE.Mesh(new THREE.BoxGeometry(2.05, 0.34, 0.38), stone); top.position.set(0, 2.32, 0); top.castShadow = true;
    addToonOutline(top, 1.04, 0x3b342b);
    const base = new THREE.Mesh(
      new THREE.PlaneGeometry(2.2, 2.2),
      new THREE.MeshBasicMaterial({ map: createHexRuneTexture(), color: 0x62f0ff, side: THREE.DoubleSide, transparent: true, opacity: 0.72, blending: THREE.AdditiveBlending, depthWrite: false }),
    );
    base.rotation.x = -Math.PI / 2; base.position.y = 0.05;
    const swirl = new THREE.Mesh(
      new THREE.TorusGeometry(0.7, 0.08, 8, 28),
      new THREE.MeshBasicMaterial({ color: 0x8ef8ff, transparent: true, opacity: 0.88 }),
    );
    swirl.position.y = 1.16;
    const core = new THREE.Mesh(new THREE.CircleGeometry(0.66, 20), new THREE.MeshBasicMaterial({ color: 0x30c8ff, transparent: true, opacity: 0.42, side: THREE.DoubleSide }));
    core.position.y = 1.16;
    group.add(l, r, top, base, swirl, core);
    return { group, swirl };
  }

  private buildChest(): ChestEntry {
    const group = new THREE.Group();
    const wood = makeToonMat(0x9a5d32);
    const gold = makeToonMat(0xf5cc54, { emissive: 0xa67a16, emissiveIntensity: 0.25 });
    const box = new THREE.Mesh(new THREE.BoxGeometry(0.88, 0.44, 0.58), wood); box.position.y = 0.22; box.castShadow = true;
    addToonOutline(box, 1.05, 0x382012);
    const trim = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.08, 0.62), gold); trim.position.y = 0.42;
    const lidPivot = new THREE.Group(); lidPivot.position.set(0, 0.44, -0.29);
    const lid = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.22, 0.6), wood); lid.position.set(0, 0.11, 0.29); lid.castShadow = true;
    addToonOutline(lid, 1.05, 0x382012);
    const lock = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.2, 0.09), gold); lock.position.set(0, 0.02, 0.59);
    lidPivot.add(lid, lock);
    const glow = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: createSoftGlowTexture(),
        color: 0xffe878,
        transparent: true,
        opacity: 0.62,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      }),
    );
    glow.position.y = 0.72;
    glow.scale.set(1.25, 1.25, 1);
    group.add(box, trim, lidPivot, glow);
    return { group, lidPivot, glow };
  }

  private buildDrop(itemId: number): DropEntry {
    const hex = dropRarityHex(itemId);
    const group = new THREE.Group();
    const icon = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.22, 0),
      makeToonMat(hex, { emissive: hex, emissiveIntensity: 0.55 }),
    );
    icon.position.y = 0.42; icon.castShadow = true;
    addToonOutline(icon, 1.06, 0x262038);
    const isRare = itemId >= ITEM_ID.GOLDEN_PORING_CARD;
    const beam = new THREE.Mesh(
      new THREE.CylinderGeometry(0.05, 0.2, isRare ? 2.8 : 1.15, 10, 1, true),
      new THREE.MeshBasicMaterial({ color: hex, transparent: true, opacity: isRare ? 0.34 : 0.22, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, depthWrite: false }),
    );
    beam.position.y = isRare ? 1.4 : 0.58;
    const halo = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: createSoftGlowTexture(),
        color: hex,
        transparent: true,
        opacity: 0.52,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      }),
    );
    halo.position.y = 0.42;
    halo.scale.set(0.88, 0.88, 1);
    group.add(icon, beam, halo);
    return { group, icon };
  }

  update(
    store: RenderStoreView,
    proj: IsoProjection,
    dtSec: number,
    nowSec: number,
    onFootstep?: (wx: number, wy: number, isRun: boolean) => void,
  ): void {
    this.seenIds.clear();
    this.targetGroup.visible = false;
    const realNowMs = performance.now();
    const entities = store.entities;

    for (let i = 0; i < entities.length; i++) {
      const ent = entities[i];
      if (!ent || !ent.active) continue;
      const id = ent.entityId;
      this.seenIds.add(id);

      const prev = this.prevPos.get(id);
      const frameDx = prev ? ent.renderX - prev.x : 0;
      const frameDy = prev ? ent.renderY - prev.y : 0;
      const speed = prev ? Math.hypot(frameDx, frameDy) / Math.max(0.008, dtSec) : 0;
      this.prevPos.set(id, { x: ent.renderX, y: ent.renderY });

      const isSelf = id === store.selfId;
      const isDead = ent.animState === ENTITY_ANIM_STATE.DEAD ||
        (ent.hpOrQty <= 0 && ent.kind !== ENTITY_KIND.GROUND_DROP && ent.kind !== ENTITY_KIND.NPC && ent.kind !== ENTITY_KIND.PORTAL && ent.kind !== ENTITY_KIND.CHEST);
      const isTarget = !isSelf && id === store.selectedTargetId && !isDead;

      if (isTarget) {
        this.targetGroup.visible = true;
        this.targetGroup.position.set(ent.renderX, 0.055, ent.renderY);
        const pulse = 1 + Math.sin(nowSec * 7) * 0.06;
        this.targetGroup.scale.set(pulse, 1, pulse);
        this.targetHexMesh.rotation.z = nowSec * 1.15;
        (this.targetOuterRing.material as THREE.MeshBasicMaterial).color.setHex(ent.kind === ENTITY_KIND.MONSTER ? 0xff6a54 : 0x62f0ff);
      }

      if (ent.kind === ENTITY_KIND.PLAYER) {
        this.updateHero(ent, store, proj, isSelf, isDead, speed, frameDx, frameDy, realNowMs, dtSec, nowSec, onFootstep);
      } else if (ent.kind === ENTITY_KIND.MONSTER || ent.kind === ENTITY_KIND.NPC) {
        this.updateMob(ent, proj, isDead, speed, realNowMs, dtSec, nowSec);
      } else if (ent.kind === ENTITY_KIND.PORTAL) {
        let p = this.portals.get(id);
        if (!p) { p = this.buildPortal(); this.portals.set(id, p); this.group.add(p.group); }
        p.group.position.set(ent.renderX, 0, ent.renderY);
        p.swirl.rotation.z = nowSec * 1.4;
      } else if (ent.kind === ENTITY_KIND.CHEST) {
        let ch = this.chests.get(id);
        if (!ch) { ch = this.buildChest(); this.chests.set(id, ch); this.group.add(ch.group); }
        ch.group.position.set(ent.renderX, 0, ent.renderY);
        const opened = isChestOpened(store, ent.archetypeOrItemId || id) || ent.hpOrQty <= 0;
        ch.lidPivot.rotation.x = damp(ch.lidPivot.rotation.x, opened ? -1.4 : 0, 10, dtSec);
        ch.glow.visible = !opened;
        if (!opened) ch.glow.scale.setScalar(0.85 + Math.sin(nowSec * 5) * 0.16);
      } else if (ent.kind === ENTITY_KIND.GROUND_DROP) {
        let dr = this.drops.get(id);
        if (!dr) { dr = this.buildDrop(ent.archetypeOrItemId); this.drops.set(id, dr); this.group.add(dr.group); }
        dr.group.position.set(ent.renderX, 0, ent.renderY);
        dr.icon.rotation.y = nowSec * 2.2;
        dr.icon.position.y = 0.42 + Math.sin(nowSec * 4 + id) * 0.1;
      }
    }

    this.pruneMap(this.heroes3d, (h) => h.root);
    this.pruneMap(this.heroesPixel, (h) => h.root, (h) => h.dispose());
    this.pruneMap(this.mobs, (m) => m.root);
    this.pruneMap(this.portals, (p) => p.group);
    this.pruneMap(this.chests, (c) => c.group);
    this.pruneMap(this.drops, (d) => d.group);
    for (const key of this.prevPos.keys()) {
      if (!this.seenIds.has(key)) this.prevPos.delete(key);
    }
  }

  setHeroMode(mode: HeroVisualMode): void {
    if (this.heroMode === mode) return;
    this.heroMode = mode;
    if (mode === '3d') {
      for (const h of this.heroesPixel.values()) { this.group.remove(h.root); h.dispose(); }
      this.heroesPixel.clear();
    } else {
      for (const h of this.heroes3d.values()) this.group.remove(h.root);
      this.heroes3d.clear();
    }
  }

  triggerImpactPulse(wx: number, wy: number, strength = 0.2): void {
    let bestId = 0;
    let bestDist = 2.2;
    for (const [id, rig] of this.mobs) {
      const d = Math.hypot(rig.root.position.x - wx, rig.root.position.z - wy);
      if (d < bestDist) { bestDist = d; bestId = id; }
    }
    if (bestId > 0) this.mobPulse.set(bestId, { age: 0, strength });
  }

  private updateHero(
    ent: ClientEntity, store: RenderStoreView, proj: IsoProjection, isSelf: boolean,
    isDead: boolean, speed: number, frameDx: number, frameDy: number,
    realNowMs: number, dtSec: number, nowSec: number,
    onFootstep?: (wx: number, wy: number, isRun: boolean) => void,
  ): void {
    const localSpeed = isSelf ? Math.hypot(store.localMoveWx, store.localMoveWy) * (store.localSprinting ? 7.4 : 4.6) : 0;
    // Rotate sprite on BOTH WASD/joystick AND double-tap/click-to-move
    let dir8 = isSelf && store.localFacingDir8 >= 0 ? store.localFacingDir8 : (ent.facingAndFlags & ENTITY_FLAG_BITS.DIR_MASK);
    if (isSelf && localSpeed < 0.05 && speed > 0.18 && Math.hypot(frameDx, frameDy) > 0.002) {
      dir8 = proj.worldVecToDir8(frameDx, frameDy);
      (store as { localFacingDir8: number }).localFacingDir8 = dir8;
    }

    const moveSpeed = isSelf ? Math.max(localSpeed, speed) : speed;
    const dashing = isSelf && store.dashStartAtMs > 0 && realNowMs - store.dashStartAtMs < store.dashDurationMs;
    const sprinting = isSelf ? !!store.localSprinting : (ent.facingAndFlags & ENTITY_FLAG_BITS.SPRINTING) !== 0;
    const defending = isSelf ? !!store.defendActive : (ent.facingAndFlags & ENTITY_FLAG_BITS.DEFENDING) !== 0;
    const atkAge = isSelf && store.lastAttackAtMs > 0 ? realNowMs - store.lastAttackAtMs : 9999;
    const attackProg = !isDead && (atkAge < 280 ? atkAge / 280 : ent.animState === ENTITY_ANIM_STATE.ATTACK ? 0.5 : -1);
    const casting = !isDead && (ent.animState === ENTITY_ANIM_STATE.CAST || (isSelf && realNowMs < store.castLockUntilMs));
    const hurt = !isDead && (ent.animState === ENTITY_ANIM_STATE.HIT || ent.hitFlashUntilMs > realNowMs);
    const jumpZ = isSelf && !isDead ? store.getSelfJumpZ(realNowMs) : 0;

    if (this.heroMode === 'pixel') {
      let spr = this.heroesPixel.get(ent.entityId);
      if (!spr) { spr = new PixelHeroSprite3D(isSelf); this.heroesPixel.set(ent.entityId, spr); this.group.add(spr.root); }
      const screenDir8 = proj.worldDirToScreenDir8(dir8);
      spr.update(
        { wx: ent.renderX, wy: ent.renderY, jumpZ, screenDir8, moveSpeed, sprinting, dashing, defending, attackProg, casting, hurt, dead: isDead },
        dtSec,
      );
      return;
    }

    let rig = this.heroes3d.get(ent.entityId);
    if (!rig) {
      rig = new HeroRig3D(isSelf);
      rig.setContactGrounding(this.groundingEnhanced);
      this.heroes3d.set(ent.entityId, rig);
      this.group.add(rig.root);
    }
    const targetYawRad = isSelf && proj.isShowcaseActive() && moveSpeed < 0.1
      ? proj.yawRad + 0.18
      : proj.dir8ToYawRad(dir8);

    rig.update(
      {
        wx: ent.renderX, wy: ent.renderY, jumpZ, targetYawRad, moveSpeed, sprinting, dashing, defending, attackProg, casting, hurt, dead: isDead,
        weaponId: isSelf ? getStoreEquipWeaponId(store) : 0,
        headgearId: isSelf ? getStoreEquipHeadgearId(store) : 0,
      },
      dtSec, nowSec, onFootstep,
    );
  }

  private updateMob(
    ent: ClientEntity, proj: IsoProjection, isDead: boolean, speed: number,
    realNowMs: number, dtSec: number, nowSec: number,
  ): void {
    let rig = this.mobs.get(ent.entityId);
    if (!rig) {
      rig = new MonsterRig3D(ent.archetypeOrItemId, ent.kind === ENTITY_KIND.NPC, ent.entityId);
      rig.setContactGrounding(this.groundingEnhanced);
      this.mobs.set(ent.entityId, rig);
      this.group.add(rig.root);
    }
    const dir8 = ent.kind === ENTITY_KIND.NPC ? 3 : (ent.facingAndFlags & ENTITY_FLAG_BITS.DIR_MASK);
    rig.update(
      {
        wx: ent.renderX, wy: ent.renderY,
        targetYawRad: proj.dir8ToYawRad(dir8),
        animState: ent.animState,
        moving: speed > 0.2,
        hurt: !isDead && (ent.animState === ENTITY_ANIM_STATE.HIT || ent.hitFlashUntilMs > realNowMs),
        dead: isDead,
      },
      dtSec, nowSec,
    );
    const pulse = this.mobPulse.get(ent.entityId);
    if (pulse) {
      pulse.age += dtSec;
      const dur = 0.16;
      if (pulse.age >= dur) {
        rig.root.scale.set(1, 1, 1);
        this.mobPulse.delete(ent.entityId);
      } else {
        const s = Math.sin((pulse.age / dur) * Math.PI) * pulse.strength;
        rig.root.scale.set(1 + s, Math.max(0.75, 1 - s * 0.6), 1 + s);
      }
    }
  }

  private pruneMap<T>(map: Map<number, T>, getObj: (v: T) => THREE.Object3D, onDispose?: (v: T) => void): void {
    for (const [id, entry] of map) {
      if (!this.seenIds.has(id)) {
        this.group.remove(getObj(entry));
        onDispose?.(entry);
        map.delete(id);
      }
    }
  }
}
