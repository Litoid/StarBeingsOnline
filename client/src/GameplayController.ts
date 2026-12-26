// made by alienGraphs | client/src/GameplayController.ts
import {
  COMBAT_EVENT_FLAG_BITS,
  ENTITY_KIND,
  ITEM_CATALOG,
  NPC_KIND,
  QUEUED_ACTION_KIND,
  SKILL_TARGET_MODE,
  TELEGRAPH_SHAPE,
  chebyshevDistance,
  clampTile,
  getSpellById,
  isRangedWeaponItem,
  type QueuedPlayerAction,
  type S2CCombatEventPacket,
  type SkillId,
  type SkillSlotId,
} from '@rpg/shared';
import type { SoundEngine } from './audio/SoundEngine.js';
import type { WorldStateStore } from './net/WorldStateStore.js';
import type { WsTransport } from './net/WsTransport.js';
import type { AssetManifest } from './render/AssetManifest.js';
import type { IsometricScene, SceneTapEvent } from './render/IsometricScene.js';
import { isBlockedMapTile } from './render/TwilightMaps.js';
import type { HudController, SparkArtProvider } from './ui/HudController.js';

export const KAFRA_FALLBACK_ENTITY_ID = 2002;
const AUTO_ATTACK_CD_MS = 520;

export const DIR8_OFFSETS: readonly (readonly [number, number])[] = [
  [0, 1],
  [1, 1],
  [1, 0],
  [1, -1],
  [0, -1],
  [-1, -1],
  [-1, 0],
  [-1, 1],
];

export interface GameplayActionContext {
  store: WorldStateStore;
  scene: IsometricScene;
  sound: SoundEngine;
  transport: () => WsTransport | null;
  hud: () => HudController | null;
  submitPlayerAction: (action: Readonly<QueuedPlayerAction>) => void;
  recordActivity?: () => void;
  syncZoneAudio: () => void;
  qaMode?: boolean;
}

export function buildArtProvider(assets: AssetManifest): SparkArtProvider {
  return {
    getPortraitUrl: (mood) => assets.getPortraitUrl(mood),
    getSpellIconUrl: (spellId) => assets.getSpellIconUrl(spellId),
    getItemIconUrl: (itemId) => assets.getItemIconUrl(itemId),
  };
}

export function buildAllItemIcons(assets: AssetManifest): Record<number, string> {
  const icons: Record<number, string> = {};
  for (let i = 0; i < ITEM_CATALOG.length; i++) {
    const def = ITEM_CATALOG[i];
    if (!def) continue;
    const url = assets.getItemIconUrl(def.id);
    if (url.length > 0) {
      icons[def.id] = url;
    } else {
      const sprite = assets.getDropSprite(def.id);
      if (sprite instanceof HTMLCanvasElement) icons[def.id] = sprite.toDataURL();
    }
  }
  return icons;
}

export function findKafraEntityId(store: WorldStateStore): number {
  for (let i = 0; i < store.entities.length; i++) {
    const ent = store.entities[i];
    if (ent && ent.active && ent.kind === ENTITY_KIND.NPC && ent.archetypeOrItemId === NPC_KIND.KAFRA_WARP) {
      return ent.entityId;
    }
  }
  return KAFRA_FALLBACK_ENTITY_ID;
}

export function computeWasdTargetTile(
  store: WorldStateStore,
  wx: number,
  wy: number,
  sprinting = false,
): { tx: number; ty: number } | null {
  const selfEnt = store.getEntityById(store.selfId);
  const baseX = selfEnt ? selfEnt.renderX : store.selfTx;
  const baseY = selfEnt ? selfEnt.renderY : store.selfTy;
  const stepDist = sprinting ? 4 : 3;
  const tx = clampTile(Math.round(baseX + wx * stepDist));
  const ty = clampTile(Math.round(baseY + wy * stepDist));
  if (tx === store.selfTx && ty === store.selfTy) return null;

  const mapId = store.currentMapId;
  if (isBlockedMapTile(mapId, tx, ty)) {
    const altX = clampTile(Math.round(baseX + wx));
    const altY = clampTile(Math.round(baseY + wy));
    if ((altX !== store.selfTx || altY !== store.selfTy) && !isBlockedMapTile(mapId, altX, altY)) {
      return { tx: altX, ty: altY };
    }
    const slideX = clampTile(Math.round(baseX + wx * 2));
    if (slideX !== store.selfTx && !isBlockedMapTile(mapId, slideX, store.selfTy)) {
      return { tx: slideX, ty: store.selfTy };
    }
    const slideY = clampTile(Math.round(baseY + wy * 2));
    if (slideY !== store.selfTy && !isBlockedMapTile(mapId, store.selfTx, slideY)) {
      return { tx: store.selfTx, ty: slideY };
    }
    return null;
  }
  return { tx, ty };
}

// ===== DIRECTIONAL BASIC ATTACK (TWIN-STICK RANGED & MELEE) =====
export function performDirectionalAttack(
  ctx: GameplayActionContext,
  worldDirX: number,
  worldDirY: number,
  nowMs: number,
): void {
  const { store, scene, sound } = ctx;
  if (store.playerDead) return;
  const len = Math.hypot(worldDirX, worldDirY);
  if (len < 1e-4) return;
  const ux = worldDirX / len;
  const uy = worldDirY / len;
  store.localFacingDir8 = scene.proj.worldVecToDir8(ux, uy);

  const selfEnt = store.getEntityById(store.selfId);
  const sx = selfEnt ? selfEnt.renderX : store.selfTx;
  const sy = selfEnt ? selfEnt.renderY : store.selfTy;
  const ranged = isRangedWeaponItem(store.equipIds[0] ?? 0);
  const maxRange = ranged ? 8.0 : 2.6;

  let bestId = 0;
  let bestScore = Infinity;
  let bestX = sx + ux * (ranged ? 6.2 : 1.7);
  let bestY = sy + uy * (ranged ? 6.2 : 1.7);
  for (let i = 0; i < store.entities.length; i++) {
    const ent = store.entities[i];
    if (!ent || !ent.active || ent.kind !== ENTITY_KIND.MONSTER || ent.hpOrQty <= 0) continue;
    const dx = ent.renderX - sx;
    const dy = ent.renderY - sy;
    const d = Math.hypot(dx, dy);
    if (d > maxRange || d < 0.05) continue;
    const dot = (dx * ux + dy * uy) / d;
    if (dot < 0.65) continue;
    const score = d - dot * 1.2;
    if (score < bestScore) {
      bestScore = score;
      bestId = ent.entityId;
      bestX = ent.renderX;
      bestY = ent.renderY;
    }
  }

  if (bestId > 0) {
    store.selectedTargetId = bestId;
    ctx.transport()?.sendBasicAttack(bestId);
    if (ctx.qaMode) {
      scene.vfx.spawnDamagePop(bestX, bestY, -28, nowMs, false);
      scene.vfx.spawnSkillEffect(bestX, bestY, 14, nowMs);
    }
  }
  if (ranged) {
    sound.playLaserBolt();
    scene.vfx.spawnProjectile(sx, sy, bestX, bestY, '#6ef0ff', nowMs);
  } else {
    sound.playMeleeSlash();
    scene.vfx.spawnSkillEffect(bestX, bestY, 12, nowMs);
  }
  store.lastAttackAtMs = nowMs;
}

// ===== AIMED SPELL CASTING FLOW (HOLD-AND-DRAG + QUICK TAP) =====
export function fireSpellAt(
  ctx: GameplayActionContext,
  hotbarSlot: number,
  spellId: number,
  targetEntityId: number,
  tx: number,
  ty: number,
): void {
  const clampedSlot = Math.max(0, Math.min(3, hotbarSlot)) as SkillSlotId;
  ctx.submitPlayerAction({
    kind: QUEUED_ACTION_KIND.SKILL,
    tx: clampTile(Math.round(tx)),
    ty: clampTile(Math.round(ty)),
    slotId: clampedSlot,
    skillId: spellId as SkillId,
    targetEntityId,
  });
}

export function updateDragSpellAim(
  ctx: GameplayActionContext,
  spellId: number,
  screenDx: number,
  screenDy: number,
): void {
  const { store, scene } = ctx;
  if (store.playerDead || spellId <= 0) return;
  const spec = getSpellById(spellId);
  if (!spec) return;
  store.aimSpellId = spellId;
  if (spec.shape === TELEGRAPH_SHAPE.SELF || spec.targetMode === SKILL_TARGET_MODE.SELF) {
    store.aimTx = store.selfTx;
    store.aimTy = store.selfTy;
    return;
  }
  const w = scene.proj.screenDirToWorldDir(screenDx, screenDy);
  if (w.wx === 0 && w.wy === 0) return;
  store.localFacingDir8 = scene.proj.worldVecToDir8(w.wx, w.wy);
  const dragMag = Math.min(1, Math.max(0.18, (Math.hypot(screenDx, screenDy) - 10) / 80));
  const maxRange = spec.rangeTiles > 0 ? spec.rangeTiles : 6;
  const dist = Math.max(1.2, dragMag * maxRange);
  const selfEnt = store.getEntityById(store.selfId);
  const sx = selfEnt ? selfEnt.renderX : store.selfTx;
  const sy = selfEnt ? selfEnt.renderY : store.selfTy;
  store.aimTx = clampTile(Math.round(sx + w.wx * dist));
  store.aimTy = clampTile(Math.round(sy + w.wy * dist));
}

export function releaseDragSpellAim(
  ctx: GameplayActionContext,
  hotbarSlot: number,
  spellId: number,
  screenDx: number,
  screenDy: number,
  wasDragged: boolean,
): void {
  const { store } = ctx;
  if (store.playerDead || spellId <= 0) return;
  const spec = getSpellById(spellId);
  if (!spec) return;
  ctx.recordActivity?.();

  if (spec.shape === TELEGRAPH_SHAPE.SELF || spec.targetMode === SKILL_TARGET_MODE.SELF) {
    store.aimSpellId = 0;
    fireSpellAt(ctx, hotbarSlot, spellId, store.selfId, store.selfTx, store.selfTy);
    return;
  }

  let tx = store.selfTx;
  let ty = store.selfTy;
  let targetId = 0;

  if (wasDragged) {
    updateDragSpellAim(ctx, spellId, screenDx, screenDy);
    tx = store.aimTx;
    ty = store.aimTy;
    store.aimSpellId = 0;
    for (let i = 0; i < store.entities.length; i++) {
      const ent = store.entities[i];
      if (!ent || !ent.active || ent.kind !== ENTITY_KIND.MONSTER || ent.hpOrQty <= 0) continue;
      if (Math.hypot(ent.renderX - tx, ent.renderY - ty) <= 1.6) { targetId = ent.entityId; break; }
    }
  } else {
    store.aimSpellId = 0;
    const sel = store.selectedTargetId > 0 ? store.getEntityById(store.selectedTargetId) : undefined;
    if (sel && sel.active && sel.kind === ENTITY_KIND.MONSTER && sel.hpOrQty > 0) {
      tx = sel.tx;
      ty = sel.ty;
      targetId = sel.entityId;
    } else {
      const dirIdx = store.localFacingDir8 >= 0 ? (store.localFacingDir8 & 7) : 0;
      const [dx, dy] = DIR8_OFFSETS[dirIdx] ?? [0, 1];
      tx = clampTile(store.selfTx + dx * 3);
      ty = clampTile(store.selfTy + dy * 3);
    }
  }
  fireSpellAt(ctx, hotbarSlot, spellId, targetId, tx, ty);
}

export function triggerSpellSlot(
  ctx: GameplayActionContext,
  hotbarSlot: number,
  spellId: number,
  _fromDirectTap: boolean,
): void {
  const { store } = ctx;
  if (store.playerDead || spellId <= 0) return;
  const spec = getSpellById(spellId);
  if (!spec) return;

  if (spec.shape === TELEGRAPH_SHAPE.SELF || spec.targetMode === SKILL_TARGET_MODE.SELF) {
    store.aimSpellId = 0;
    fireSpellAt(ctx, hotbarSlot, spellId, store.selfId, store.selfTx, store.selfTy);
    return;
  }
  if (store.aimSpellId === spellId) {
    store.aimSpellId = 0;
    return;
  }

  store.aimSpellId = spellId;
  const sel = store.selectedTargetId > 0 ? store.getEntityById(store.selectedTargetId) : undefined;
  if (sel && sel.active && sel.kind === ENTITY_KIND.MONSTER && sel.hpOrQty > 0) {
    store.aimTx = sel.tx;
    store.aimTy = sel.ty;
  } else {
    const dirIdx = store.localFacingDir8 >= 0 ? (store.localFacingDir8 & 7) : 0;
    const [dx, dy] = DIR8_OFFSETS[dirIdx] ?? [0, 1];
    store.aimTx = clampTile(store.selfTx + dx * 3);
    store.aimTy = clampTile(store.selfTy + dy * 3);
  }
}

// ===== CONTINUOUS AUTO-ATTACK TICK =====
export function tickAutoAttack(ctx: GameplayActionContext, nowMs: number): void {
  const { store, scene, sound } = ctx;
  if (store.playerDead || store.autoAttackTargetId === 0) return;
  if (Math.hypot(store.localMoveWx, store.localMoveWy) > 0.12) {
    store.autoAttackTargetId = 0;
    return;
  }
  const target = store.getEntityById(store.autoAttackTargetId);
  if (!target || !target.active || target.kind !== ENTITY_KIND.MONSTER || target.hpOrQty <= 0) {
    store.autoAttackTargetId = 0;
    return;
  }
  const ranged = isRangedWeaponItem(store.equipIds[0] ?? 0);
  const maxRange = ranged ? 8 : 2;
  const dist = chebyshevDistance(store.selfTx, store.selfTy, target.tx, target.ty);
  if (dist > maxRange) {
    if (nowMs >= store.autoAttackNextAtMs) {
      store.autoAttackNextAtMs = nowMs + 300;
      ctx.submitPlayerAction({
        kind: QUEUED_ACTION_KIND.MOVE, tx: target.tx, ty: target.ty,
        slotId: 0, skillId: 1, targetEntityId: 0,
      });
    }
    return;
  }
  if (nowMs < store.autoAttackNextAtMs) return;
  store.autoAttackNextAtMs = nowMs + AUTO_ATTACK_CD_MS;
  ctx.transport()?.sendBasicAttack(target.entityId);
  if (ranged) {
    sound.playLaserBolt();
    scene.vfx.spawnProjectile(store.selfTx, store.selfTy, target.renderX, target.renderY, '#6ef0ff', nowMs);
  } else {
    sound.playMeleeSlash();
  }
  store.lastAttackAtMs = nowMs;
}

// ===== CANVAS TAP: AIM CONFIRM, 1-TAP SELECT, 2-TAP INTERACT / MOVE / AUTO-ATTACK =====
export function handleCanvasTap(ctx: GameplayActionContext, ev: SceneTapEvent): void {
  const { store, scene, sound } = ctx;
  const transport = ctx.transport();
  const hud = ctx.hud();
  if (store.playerDead) return;
  ctx.recordActivity?.();

  if (store.aimSpellId > 0) {
    const spellId = store.aimSpellId;
    const spec = getSpellById(spellId);
    const tx = ev.entity ? ev.entity.tx : ev.tile.tx;
    const ty = ev.entity ? ev.entity.ty : ev.tile.ty;
    const dist = chebyshevDistance(store.selfTx, store.selfTy, tx, ty);
    if (spec && spec.rangeTiles > 0 && dist > spec.rangeTiles + 0.5) {
      store.aimTx = tx;
      store.aimTy = ty;
      sound.playBlocked();
      return;
    }
    store.aimSpellId = 0;
    let slotIdx = 0;
    for (let i = 0; i < store.hotbarSpells.length; i++) {
      if (store.hotbarSpells[i] === spellId) { slotIdx = i; break; }
    }
    const targetId = ev.entity && ev.entity.kind === ENTITY_KIND.MONSTER ? ev.entity.entityId : 0;
    fireSpellAt(ctx, slotIdx, spellId, targetId, tx, ty);
    return;
  }

  if (ev.entity) {
    const dist = chebyshevDistance(store.selfTx, store.selfTy, ev.entity.tx, ev.entity.ty);
    if (ev.entity.kind === ENTITY_KIND.GROUND_DROP) {
      ctx.submitPlayerAction({
        kind: QUEUED_ACTION_KIND.PICKUP, tx: ev.entity.tx, ty: ev.entity.ty,
        slotId: 0, skillId: 1, targetEntityId: ev.entity.entityId,
      });
      return;
    }
    if (ev.entity.kind === ENTITY_KIND.NPC) {
      store.selectedTargetId = ev.entity.entityId;
      store.selectedTx = ev.entity.tx;
      store.selectedTy = ev.entity.ty;
      if (ev.tapCount < 2) return;
      scene.vfx.spawnMoveRipple(ev.entity.tx, ev.entity.ty, performance.now());
      if (ev.entity.archetypeOrItemId === NPC_KIND.KAFRA_WARP) {
        sound.playNpcChime();
        hud?.openWarpModal();
      } else if (ev.entity.archetypeOrItemId === NPC_KIND.HEALER) {
        transport?.sendInteract(ev.entity.entityId, 0);
        sound.playNpcChime();
        hud?.showToast('Medic Aria restored HP & MP!');
      }
      return;
    }
    if (ev.entity.kind === ENTITY_KIND.PORTAL || ev.entity.kind === ENTITY_KIND.CHEST) {
      store.selectedTargetId = ev.entity.entityId;
      store.selectedTx = ev.entity.tx;
      store.selectedTy = ev.entity.ty;
      if (ev.tapCount < 2) return;
      scene.vfx.spawnMoveRipple(ev.entity.tx, ev.entity.ty, performance.now());
      if (dist <= 3) {
        transport?.sendInteract(ev.entity.entityId, 0);
      } else {
        store.autoAttackTargetId = 0;
        ctx.submitPlayerAction({
          kind: QUEUED_ACTION_KIND.MOVE, tx: ev.entity.tx, ty: ev.entity.ty,
          slotId: 0, skillId: 1, targetEntityId: 0,
        });
      }
      return;
    }
    if (ev.entity.kind === ENTITY_KIND.MONSTER) {
      store.selectedTargetId = ev.entity.entityId;
      store.selectedTx = ev.entity.tx;
      store.selectedTy = ev.entity.ty;
      if (ev.tapCount < 2) {
        if (store.autoAttackTargetId !== ev.entity.entityId) store.autoAttackTargetId = 0;
        return;
      }
      scene.vfx.spawnMoveRipple(ev.entity.tx, ev.entity.ty, performance.now());
      store.autoAttackTargetId = ev.entity.entityId;
      store.autoAttackNextAtMs = 0;
      tickAutoAttack(ctx, performance.now());
      return;
    }
  }

  if (isBlockedMapTile(store.currentMapId, ev.tile.tx, ev.tile.ty)) {
    sound.playBlocked();
    return;
  }
  store.selectedTargetId = 0;
  store.selectedTx = ev.tile.tx;
  store.selectedTy = ev.tile.ty;
  if (ev.tapCount < 2) return;
  scene.vfx.spawnMoveRipple(ev.tile.tx, ev.tile.ty, performance.now());
  store.autoAttackTargetId = 0;
  ctx.submitPlayerAction({
    kind: QUEUED_ACTION_KIND.MOVE, tx: ev.tile.tx, ty: ev.tile.ty,
    slotId: 0, skillId: 1, targetEntityId: 0,
  });
}

// ===== COMBAT EVENT HANDLER =====
export function handleCombatEventPacket(
  pkt: S2CCombatEventPacket,
  store: WorldStateStore,
  scene: IsometricScene,
  sound: SoundEngine,
  hud: HudController | null,
  syncZoneAudio: () => void,
): void {
  const nowMs = performance.now();
  const isCrit = (pkt.flags & COMBAT_EVENT_FLAG_BITS.CRITICAL_HIT) !== 0;
  const isMiss = (pkt.flags & COMBAT_EVENT_FLAG_BITS.MISS) !== 0;
  const isLucky = (pkt.flags & COMBAT_EVENT_FLAG_BITS.LUCKY_DODGE) !== 0;
  const isLevelUp = (pkt.flags & COMBAT_EVENT_FLAG_BITS.LEVEL_UP) !== 0;
  const isPlayerDied = (pkt.flags & COMBAT_EVENT_FLAG_BITS.PLAYER_DIED) !== 0;
  const isRespawned = (pkt.flags & COMBAT_EVENT_FLAG_BITS.RESPAWNED_TOWN) !== 0;
  const isHeal = pkt.hpDelta > 0 && !isRespawned;
  const srcEnt = store.getEntityById(pkt.srcId);
  const dstBefore = store.getEntityById(pkt.dstId);
  const targetDied = !isRespawned && pkt.newHp === 0 && !!dstBefore && dstBefore.kind === ENTITY_KIND.MONSTER;

  store.applyCombatEvent(pkt.dstId, pkt.hpDelta, pkt.newHp, nowMs, pkt.flags);
  const dstAfter = store.getEntityById(pkt.dstId);
  const dstX = dstAfter ? dstAfter.renderX : dstBefore ? dstBefore.renderX : store.selfTx;
  const dstY = dstAfter ? dstAfter.renderY : dstBefore ? dstBefore.renderY : store.selfTy;
  const srcX = srcEnt ? srcEnt.renderX : dstX;
  const srcY = srcEnt ? srcEnt.renderY : dstY;

  if (isMiss) scene.vfx.spawnMissedPop(dstX, dstY, nowMs);
  else if (isLucky) scene.vfx.spawnLuckyPop(dstX, dstY, nowMs);
  else scene.spawnCombatEffect(srcX, srcY, dstX, dstY, pkt.skillId, pkt.hpDelta, isCrit, isHeal, targetDied);

  if (isCrit && pkt.srcId === store.selfId) hud?.showPortraitReaction('💥', 'crit', 1100);
  else if (pkt.dstId === store.selfId && pkt.hpDelta < 0) {
    scene.triggerShake(isCrit ? 7.5 : 5, isCrit ? 220 : 160);
    hud?.showPortraitReaction('!', 'hurt', 850);
  }
  if (isLevelUp && pkt.dstId === store.selfId) {
    sound.playLevelUp();
    hud?.showPortraitReaction('⭐', 'levelup', 1800);
    hud?.showToast('Level Up! +5 Stat Pts, +1 Skill Pt', 3200);
  }
  if (isRespawned && pkt.dstId === store.selfId) {
    sound.playRespawn();
    syncZoneAudio();
    hud?.appendLog('Respawned at Starhaven Base.');
  } else if (isPlayerDied && pkt.dstId === store.selfId) {
    sound.playPlayerDeath();
    hud?.showPortraitReaction('💀', 'hurt', 2000);
    hud?.appendLog('You have been defeated...');
  } else if (isHeal) sound.playHeal();
  else if (targetDied) sound.playMonsterDie();
  else if (pkt.dstId === store.selfId) sound.playMonsterHit(isCrit);
  else if (pkt.srcId === store.selfId && !isMiss && !isLucky) sound.playSkillHit(pkt.skillId, isCrit);

  if (!isPlayerDied && !isRespawned && (pkt.dstId === store.selfId || pkt.srcId === store.selfId)) {
    const msg = isMiss ? 'Miss' : isLucky ? 'Lucky Dodge!' : `${isCrit ? 'CRIT! ' : ''}${isHeal ? 'healed' : 'dealt'} ${Math.abs(pkt.hpDelta)} HP`;
    hud?.appendLog(msg);
  }
}
