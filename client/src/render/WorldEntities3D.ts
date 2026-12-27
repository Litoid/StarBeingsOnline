// made by alienGraphs | client/src/render/WorldEntities3D.ts
import { ENTITY_ANIM_STATE, ENTITY_FLAG_BITS, ENTITY_KIND, ITEM_ID } from '@rpg/shared';
import type { ClientEntity } from '../net/WorldStateStore.js';
import { HeroRig3D } from './HeroRig3D.js';
import type { IsoProjection } from './IsoProjection.js';
import { MonsterRig3D } from './MonsterRig3D.js';
import { getStoreEquipHeadgearId, getStoreEquipWeaponId, isChestOpened, type RenderStoreView } from './RenderStoreView.js';
import { THREE, damp } from './ThreeTypes.js';

interface ChestEntry { group: THREE.Group; lidPivot: THREE.Group; glow: THREE.Mesh; }
interface DropEntry { group: THREE.Group; icon: THREE.Mesh; }
interface PortalEntry { group: THREE.Group; swirl: THREE.Mesh; }

function dropRarityHex(itemId: number): number {
  if (itemId === ITEM_ID.GOLDEN_PORING_CARD || itemId === ITEM_ID.STARWOOD_STAFF || itemId === ITEM_ID.NOVA_LOOP) return 0xffcc40;
  if (itemId === ITEM_ID.VOID_HELM || itemId === ITEM_ID.ASTRAL_COAT) return 0xcc73ff;
  if (itemId >= ITEM_ID.NOVICE_KNIFE) return 0x66a3ff;
  return 0xeef2ff;
}

// ===== 3D ENTITY POOL MANAGER =====
export class WorldEntities3D {
  private readonly group = new THREE.Group();
  private readonly heroes = new Map<number, HeroRig3D>();
  private readonly mobs = new Map<number, MonsterRig3D>();
  private readonly chests = new Map<number, ChestEntry>();
  private readonly drops = new Map<number, DropEntry>();
  private readonly portals = new Map<number, PortalEntry>();
  private readonly prevPos = new Map<number, { x: number; y: number }>();
  private readonly seenIds = new Set<number>();

  private readonly targetRing: THREE.Mesh;
  private readonly graceRing: THREE.Mesh;

  constructor(scene: THREE.Scene) {
    scene.add(this.group);
    this.targetRing = new THREE.Mesh(
      new THREE.RingGeometry(0.54, 0.68, 28),
      new THREE.MeshBasicMaterial({ color: 0xff547a, transparent: true, opacity: 0.9, side: THREE.DoubleSide }),
    );
    this.targetRing.rotation.x = -Math.PI / 2;
    this.targetRing.position.y = 0.05;
    this.targetRing.visible = false;

    this.graceRing = new THREE.Mesh(
      new THREE.RingGeometry(0.62, 0.76, 28),
      new THREE.MeshBasicMaterial({ color: 0xffe066, transparent: true, opacity: 0.78, side: THREE.DoubleSide }),
    );
    this.graceRing.rotation.x = -Math.PI / 2;
    this.graceRing.position.y = 0.06;
    this.graceRing.visible = false;

    this.group.add(this.targetRing, this.graceRing);
  }

  private buildPortal(): PortalEntry {
    const group = new THREE.Group();
    const stone = new THREE.MeshStandardMaterial({ color: 0x3b445e, roughness: 0.75 });
    const l = new THREE.Mesh(new THREE.BoxGeometry(0.28, 2.2, 0.28), stone); l.position.set(-0.78, 1.1, 0); l.castShadow = true;
    const r = new THREE.Mesh(new THREE.BoxGeometry(0.28, 2.2, 0.28), stone); r.position.set(0.78, 1.1, 0); r.castShadow = true;
    const top = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.3, 0.34), stone); top.position.set(0, 2.28, 0); top.castShadow = true;
    const base = new THREE.Mesh(new THREE.RingGeometry(1.0, 1.25, 28), new THREE.MeshBasicMaterial({ color: 0x58e8ff, side: THREE.DoubleSide, transparent: true, opacity: 0.75 }));
    base.rotation.x = -Math.PI / 2; base.position.y = 0.05;
    const swirl = new THREE.Mesh(
      new THREE.TorusGeometry(0.68, 0.08, 8, 28),
      new THREE.MeshBasicMaterial({ color: 0x7ef8ff, transparent: true, opacity: 0.85 }),
    );
    swirl.position.y = 1.15;
    const core = new THREE.Mesh(new THREE.CircleGeometry(0.66, 20), new THREE.MeshBasicMaterial({ color: 0x30c8ff, transparent: true, opacity: 0.38, side: THREE.DoubleSide }));
    core.position.y = 1.15;
    group.add(l, r, top, base, swirl, core);
    return { group, swirl };
  }

  private buildChest(): ChestEntry {
    const group = new THREE.Group();
    const wood = new THREE.MeshStandardMaterial({ color: 0x5c361d, roughness: 0.78 });
    const gold = new THREE.MeshStandardMaterial({ color: 0xf5cc54, metalness: 0.65, roughness: 0.28 });
    const box = new THREE.Mesh(new THREE.BoxGeometry(0.86, 0.44, 0.56), wood); box.position.y = 0.22; box.castShadow = true;
    const trim = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.08, 0.6), gold); trim.position.y = 0.42;
    const lidPivot = new THREE.Group(); lidPivot.position.set(0, 0.44, -0.28);
    const lid = new THREE.Mesh(new THREE.BoxGeometry(0.88, 0.2, 0.58), wood); lid.position.set(0, 0.1, 0.28); lid.castShadow = true;
    const lock = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.18, 0.08), gold); lock.position.set(0, 0.02, 0.58);
    lidPivot.add(lid, lock);
    const glow = new THREE.Mesh(new THREE.SphereGeometry(0.28, 10, 10), new THREE.MeshBasicMaterial({ color: 0xffe478, transparent: true, opacity: 0.42 }));
    glow.position.y = 0.52;
    group.add(box, trim, lidPivot, glow);
    return { group, lidPivot, glow };
  }

  private buildDrop(itemId: number): DropEntry {
    const hex = dropRarityHex(itemId);
    const group = new THREE.Group();
    const icon = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.22, 0),
      new THREE.MeshStandardMaterial({ color: hex, emissive: hex, emissiveIntensity: 0.9, roughness: 0.18 }),
    );
    icon.position.y = 0.42; icon.castShadow = true;
    const isRare = itemId >= ITEM_ID.GOLDEN_PORING_CARD;
    const beam = new THREE.Mesh(
      new THREE.CylinderGeometry(0.06, 0.22, isRare ? 3.2 : 1.5, 10, 1, true),
      new THREE.MeshBasicMaterial({ color: hex, transparent: true, opacity: isRare ? 0.34 : 0.16, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, depthWrite: false }),
    );
    beam.position.y = isRare ? 1.6 : 0.75;
    group.add(icon, beam);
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
    this.targetRing.visible = false;
    this.graceRing.visible = false;
    const realNowMs = performance.now();
    const entities = store.entities;

    for (let i = 0; i < entities.length; i++) {
      const ent = entities[i];
      if (!ent || !ent.active) continue;
      const id = ent.entityId;
      this.seenIds.add(id);

      const prev = this.prevPos.get(id);
      const speed = prev ? Math.hypot(ent.renderX - prev.x, ent.renderY - prev.y) / Math.max(0.008, dtSec) : 0;
      this.prevPos.set(id, { x: ent.renderX, y: ent.renderY });

      const isSelf = id === store.selfId;
      const isDead = ent.animState === ENTITY_ANIM_STATE.DEAD ||
        (ent.hpOrQty <= 0 && ent.kind !== ENTITY_KIND.GROUND_DROP && ent.kind !== ENTITY_KIND.NPC && ent.kind !== ENTITY_KIND.PORTAL && ent.kind !== ENTITY_KIND.CHEST);
      const isTarget = id === store.selectedTargetId && !isDead;
      const wakeGrace = !isDead && (((ent.facingAndFlags & ENTITY_FLAG_BITS.WAKE_GRACE) !== 0) || (isSelf && store.lastServerTick < store.graceUntilTick));

      if (isTarget) {
        this.targetRing.visible = true;
        this.targetRing.position.set(ent.renderX, 0.05, ent.renderY);
        const pulse = 1 + Math.sin(nowSec * 9) * 0.08;
        this.targetRing.scale.set(pulse, pulse, 1);
        (this.targetRing.material as THREE.MeshBasicMaterial).color.setHex(ent.kind === ENTITY_KIND.MONSTER ? 0xff4e72 : 0x62e8ff);
      }
      if (wakeGrace && isSelf) {
        this.graceRing.visible = true;
        this.graceRing.position.set(ent.renderX, 0.06, ent.renderY);
      }

      if (ent.kind === ENTITY_KIND.PLAYER) {
        this.updateHero(ent, store, proj, isSelf, isDead, speed, realNowMs, dtSec, nowSec, onFootstep);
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

    this.pruneMap(this.heroes, (h) => h.root);
    this.pruneMap(this.mobs, (m) => m.root);
    this.pruneMap(this.portals, (p) => p.group);
    this.pruneMap(this.chests, (c) => c.group);
    this.pruneMap(this.drops, (d) => d.group);
    for (const key of this.prevPos.keys()) {
      if (!this.seenIds.has(key)) this.prevPos.delete(key);
    }
  }

  private updateHero(
    ent: ClientEntity, store: RenderStoreView, proj: IsoProjection, isSelf: boolean,
    isDead: boolean, speed: number, realNowMs: number, dtSec: number, nowSec: number,
    onFootstep?: (wx: number, wy: number, isRun: boolean) => void,
  ): void {
    let rig = this.heroes.get(ent.entityId);
    if (!rig) { rig = new HeroRig3D(isSelf); this.heroes.set(ent.entityId, rig); this.group.add(rig.root); }

    const dir8 = isSelf && store.localFacingDir8 >= 0 ? store.localFacingDir8 : (ent.facingAndFlags & ENTITY_FLAG_BITS.DIR_MASK);
    const localSpeed = isSelf ? Math.hypot(store.localMoveWx, store.localMoveWy) * (store.localSprinting ? 7.4 : 4.6) : 0;
    const moveSpeed = isSelf ? Math.max(localSpeed, speed) : speed;
    const dashing = isSelf && store.dashStartAtMs > 0 && realNowMs - store.dashStartAtMs < store.dashDurationMs;
    const sprinting = isSelf ? !!store.localSprinting : (ent.facingAndFlags & ENTITY_FLAG_BITS.SPRINTING) !== 0;
    const defending = isSelf ? !!store.defendActive : (ent.facingAndFlags & ENTITY_FLAG_BITS.DEFENDING) !== 0;
    const atkAge = isSelf && store.lastAttackAtMs > 0 ? realNowMs - store.lastAttackAtMs : 9999;
    const attackProg = !isDead && (atkAge < 280 ? atkAge / 280 : ent.animState === ENTITY_ANIM_STATE.ATTACK ? 0.5 : -1);
    const casting = !isDead && (ent.animState === ENTITY_ANIM_STATE.CAST || (isSelf && realNowMs < store.castLockUntilMs));

    rig.update(
      {
        wx: ent.renderX,
        wy: ent.renderY,
        jumpZ: isSelf && !isDead ? store.getSelfJumpZ(realNowMs) : 0,
        targetYawRad: proj.dir8ToYawRad(dir8),
        moveSpeed,
        sprinting,
        dashing,
        defending,
        attackProg,
        casting,
        hurt: !isDead && (ent.animState === ENTITY_ANIM_STATE.HIT || ent.hitFlashUntilMs > realNowMs),
        dead: isDead,
        weaponId: isSelf ? getStoreEquipWeaponId(store) : 0,
        headgearId: isSelf ? getStoreEquipHeadgearId(store) : 0,
      },
      dtSec,
      nowSec,
      onFootstep,
    );
  }

  private updateMob(
    ent: ClientEntity, proj: IsoProjection, isDead: boolean, speed: number,
    realNowMs: number, dtSec: number, nowSec: number,
  ): void {
    let rig = this.mobs.get(ent.entityId);
    if (!rig) {
      rig = new MonsterRig3D(ent.archetypeOrItemId, ent.kind === ENTITY_KIND.NPC, ent.entityId);
      this.mobs.set(ent.entityId, rig);
      this.group.add(rig.root);
    }
    const dir8 = ent.kind === ENTITY_KIND.NPC ? 3 : (ent.facingAndFlags & ENTITY_FLAG_BITS.DIR_MASK);
    rig.update(
      {
        wx: ent.renderX,
        wy: ent.renderY,
        targetYawRad: proj.dir8ToYawRad(dir8),
        animState: ent.animState,
        moving: speed > 0.2,
        hurt: !isDead && (ent.animState === ENTITY_ANIM_STATE.HIT || ent.hitFlashUntilMs > realNowMs),
        dead: isDead,
      },
      dtSec,
      nowSec,
    );
  }

  private pruneMap<T>(map: Map<number, T>, getObj: (v: T) => THREE.Object3D): void {
    for (const [id, entry] of map) {
      if (!this.seenIds.has(id)) {
        this.group.remove(getObj(entry));
        map.delete(id);
      }
    }
  }
}
