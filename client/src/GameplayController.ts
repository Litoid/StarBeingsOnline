// made by alienGraphs | client/src/GameplayController.ts
import {
  ENTITY_KIND, ITEM_CATALOG, NPC_KIND, QUEUED_ACTION_KIND, SKILL_CAST_TICKS, SKILL_TARGET_MODE,
  TELEGRAPH_SHAPE, TICK_MS, chebyshevDistance, clampTile, getSpellById, isRangedWeaponItem,
  type QueuedPlayerAction, type SkillId, type SkillSlotId,
} from '@rpg/shared';
import type { SoundEngine } from './audio/SoundEngine.js';
import { handleCombatEventPacket } from './CombatPacketHandler.js';
import { isMobileMode } from './input/InputMode.js';
import type { ClientEntity, WorldStateStore } from './net/WorldStateStore.js';
import type { WsTransport } from './net/WsTransport.js';
import type { AssetManifest } from './render/AssetManifest.js';
import type { TileCoord } from './render/IsoProjection.js';
import type { IsometricScene, SceneTapEvent } from './render/IsometricScene.js';
import { isBlockedMapTile } from './render/TwilightMaps.js';
import type { HudController, SparkArtProvider } from './ui/HudController.js';

export { handleCombatEventPacket };

export const KAFRA_FALLBACK_ENTITY_ID = 2002;
const AUTO_ATTACK_CD_MS = 520;
const CAST_LOCK_MS = SKILL_CAST_TICKS * TICK_MS;

// Aligned with IsoProjection.worldVecToDir8 (0=N, 1=NE, 2=E, 3=SE, 4=S, 5=SW, 6=W, 7=NW)
export const DIR8_OFFSETS: readonly (readonly [number, number])[] = [
  [0, -1], [1, -1], [1, 0], [1, 1], [0, 1], [-1, 1], [-1, 0], [-1, -1],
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
    if (url.length > 0) icons[def.id] = url;
    else {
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

// Single-step free movement target — eliminates 3-4 tile grid-glide on stop.
export function computeWasdTargetTile(
  store: WorldStateStore, wx: number, wy: number, sprinting = false,
): { tx: number; ty: number } | null {
  const selfEnt = store.getEntityById(store.selfId);
  const baseX = selfEnt ? selfEnt.renderX : store.selfTx;
  const baseY = selfEnt ? selfEnt.renderY : store.selfTy;
  const stepDist = sprinting ? 1.55 : 1.05;
  const tx = clampTile(Math.round(baseX + wx * stepDist));
  const ty = clampTile(Math.round(baseY + wy * stepDist));
  if (tx === store.selfTx && ty === store.selfTy) return null;

  const mapId = store.currentMapId;
  if (isBlockedMapTile(mapId, tx, ty)) {
    const slideX = clampTile(Math.round(baseX + wx));
    if (slideX !== store.selfTx && !isBlockedMapTile(mapId, slideX, store.selfTy)) return { tx: slideX, ty: store.selfTy };
    const slideY = clampTile(Math.round(baseY + wy));
    if (slideY !== store.selfTy && !isBlockedMapTile(mapId, store.selfTx, slideY)) return { tx: store.selfTx, ty: slideY };
    return null;
  }
  return { tx, ty };
}

export function performDirectionalAttack(
  ctx: GameplayActionContext, worldDirX: number, worldDirY: number, nowMs: number,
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
    if (score < bestScore) { bestScore = score; bestId = ent.entityId; bestX = ent.renderX; bestY = ent.renderY; }
  }

  if (bestId > 0) {
    ctx.transport()?.sendBasicAttack(bestId);
    if (ctx.qaMode) {
      scene.vfx.spawnDamagePop(bestX, bestY, -28, nowMs, false);
      scene.vfx.spawnSkillEffect(bestX, bestY, 14);
    }
  }
  if (ranged) {
    sound.playLaserBolt();
    scene.vfx.spawnProjectile(sx, sy, bestX, bestY, '#6ef0ff');
  } else {
    sound.playMeleeSlash();
    scene.vfx.spawnSkillEffect(bestX, bestY, 12);
  }
  store.lastAttackAtMs = nowMs;
}

export function fireSpellAt(
  ctx: GameplayActionContext, hotbarSlot: number, spellId: number,
  targetEntityId: number, tx: number, ty: number,
): void {
  const nowMs = performance.now();
  if (nowMs < ctx.store.castLockUntilMs) return;
  ctx.store.castLockUntilMs = nowMs + CAST_LOCK_MS;
  const clampedSlot = Math.max(0, Math.min(3, hotbarSlot)) as SkillSlotId;
  ctx.submitPlayerAction({
    kind: QUEUED_ACTION_KIND.SKILL,
    tx: clampTile(Math.round(tx)), ty: clampTile(Math.round(ty)),
    slotId: clampedSlot, skillId: spellId as SkillId, targetEntityId,
  });
}

function clampSpellPoint(
  store: WorldStateStore, scene: IsometricScene, maxRange: number, tx: number, ty: number, isSelf: boolean,
): { tx: number; ty: number } {
  const selfEnt = store.getEntityById(store.selfId);
  const sx = selfEnt ? selfEnt.renderX : store.selfTx;
  const sy = selfEnt ? selfEnt.renderY : store.selfTy;
  const dx = tx - sx;
  const dy = ty - sy;
  const dist = Math.hypot(dx, dy);
  if (dist > 0.05) {
    store.localFacingDir8 = scene.proj.worldVecToDir8(dx / dist, dy / dist);
    if (dist > maxRange) return { tx: clampTile(Math.round(sx + (dx / dist) * maxRange)), ty: clampTile(Math.round(sy + (dy / dist) * maxRange)) };
    if (dist < 1.5 && !isSelf) return { tx: clampTile(Math.round(sx + (dx / dist) * 2.0)), ty: clampTile(Math.round(sy + (dy / dist) * 2.0)) };
    return { tx: clampTile(Math.round(tx)), ty: clampTile(Math.round(ty)) };
  }
  const dirIdx = store.localFacingDir8 >= 0 ? (store.localFacingDir8 & 7) : 4;
  const [ox, oy] = DIR8_OFFSETS[dirIdx] ?? [0, 1];
  return { tx: clampTile(store.selfTx + ox * 3), ty: clampTile(store.selfTy + oy * 3) };
}

export function triggerSpellSlot(
  ctx: GameplayActionContext, hotbarSlot: number, spellId: number, _fromDirectTap: boolean,
): void {
  const { store, scene } = ctx;
  if (store.playerDead || spellId <= 0 || performance.now() < store.castLockUntilMs) return;
  const spec = getSpellById(spellId);
  if (!spec) return;

  if (spec.shape === TELEGRAPH_SHAPE.SELF || spec.targetMode === SKILL_TARGET_MODE.SELF) {
    store.aimSpellId = 0;
    fireSpellAt(ctx, hotbarSlot, spellId, store.selfId, store.selfTx, store.selfTy);
    return;
  }

  if (!isMobileMode()) {
    store.aimSpellId = 0;
    let rawTx = store.aimTx;
    let rawTy = store.aimTy;
    if (rawTx < 0 || rawTy < 0) {
      const target = store.selectedTargetId > 0 ? store.getEntityById(store.selectedTargetId) : undefined;
      if (target) { rawTx = target.tx; rawTy = target.ty; }
      else {
        const dirIdx = store.localFacingDir8 >= 0 ? (store.localFacingDir8 & 7) : 4;
        const [dx, dy] = DIR8_OFFSETS[dirIdx] ?? [0, 1];
        const dist = Math.max(2, Math.min(4, spec.rangeTiles > 0 ? spec.rangeTiles : 4));
        rawTx = store.selfTx + dx * dist; rawTy = store.selfTy + dy * dist;
      }
    }
    const maxRange = spec.rangeTiles > 0 ? spec.rangeTiles : 7;
    const pt = clampSpellPoint(store, scene, maxRange, rawTx, rawTy, false);
    ctx.recordActivity?.();
    fireSpellAt(ctx, hotbarSlot, spellId, 0, pt.tx, pt.ty);
    return;
  }

  if (store.aimSpellId === spellId) { store.aimSpellId = 0; return; }
  store.aimSpellId = spellId;
  const dirIdx = store.localFacingDir8 >= 0 ? (store.localFacingDir8 & 7) : 4;
  const [dx, dy] = DIR8_OFFSETS[dirIdx] ?? [0, 1];
  const castDist = Math.max(2, Math.min(4, spec.rangeTiles > 0 ? spec.rangeTiles : 4));
  store.aimTx = clampTile(store.selfTx + dx * castDist);
  store.aimTy = clampTile(store.selfTy + dy * castDist);
}

export function confirmAimedSpell(
  ctx: GameplayActionContext, tile: TileCoord, _entity: ClientEntity | null,
): void {
  const { store, scene } = ctx;
  if (store.playerDead || store.aimSpellId <= 0) return;
  const spellId = store.aimSpellId;
  store.aimSpellId = 0;
  if (performance.now() < store.castLockUntilMs) return;

  const spec = getSpellById(spellId);
  const maxRange = spec && spec.rangeTiles > 0 ? spec.rangeTiles : 7;
  const pt = clampSpellPoint(store, scene, maxRange, tile.tx, tile.ty, spec?.shape === TELEGRAPH_SHAPE.SELF);
  let slotIdx = 0;
  for (let i = 0; i < store.hotbarSpells.length; i++) {
    if (store.hotbarSpells[i] === spellId) { slotIdx = i; break; }
  }
  ctx.recordActivity?.();
  fireSpellAt(ctx, slotIdx, spellId, 0, pt.tx, pt.ty);
}

export function tickAutoAttack(ctx: GameplayActionContext, nowMs: number): void {
  const { store, scene, sound } = ctx;
  if (store.playerDead || store.autoAttackTargetId === 0) return;
  if (Math.hypot(store.localMoveWx, store.localMoveWy) > 0.12) { store.autoAttackTargetId = 0; return; }
  const target = store.getEntityById(store.autoAttackTargetId);
  if (!target || !target.active || target.kind !== ENTITY_KIND.MONSTER || target.hpOrQty <= 0) {
    store.autoAttackTargetId = 0; return;
  }
  const dx = target.renderX - store.selfTx;
  const dy = target.renderY - store.selfTy;
  const euclid = Math.hypot(dx, dy);
  if (euclid > 0.05) store.localFacingDir8 = scene.proj.worldVecToDir8(dx / euclid, dy / euclid);

  const ranged = isRangedWeaponItem(store.equipIds[0] ?? 0);
  const maxRange = ranged ? 8 : 2;
  const dist = chebyshevDistance(store.selfTx, store.selfTy, target.tx, target.ty);
  if (dist > maxRange) {
    if (nowMs >= store.autoAttackNextAtMs) {
      store.autoAttackNextAtMs = nowMs + 300;
      // Stop 1 tile beside the enemy instead of standing on top of it
      const ux = euclid > 0.05 ? dx / euclid : 0;
      const uy = euclid > 0.05 ? dy / euclid : 0;
      const stopTx = clampTile(Math.round(target.tx - ux));
      const stopTy = clampTile(Math.round(target.ty - uy));
      ctx.submitPlayerAction({ kind: QUEUED_ACTION_KIND.MOVE, tx: stopTx, ty: stopTy, slotId: 0, skillId: 1, targetEntityId: 0 });
    }
    return;
  }
  if (nowMs < store.autoAttackNextAtMs) return;
  store.autoAttackNextAtMs = nowMs + AUTO_ATTACK_CD_MS;
  ctx.transport()?.sendBasicAttack(target.entityId);
  if (ranged) { sound.playLaserBolt(); scene.vfx.spawnProjectile(store.selfTx, store.selfTy, target.renderX, target.renderY, '#6ef0ff'); }
  else sound.playMeleeSlash();
  store.lastAttackAtMs = nowMs;
}

function faceTowardPoint(store: WorldStateStore, scene: IsometricScene, tx: number, ty: number): void {
  const selfEnt = store.getEntityById(store.selfId);
  const sx = selfEnt ? selfEnt.renderX : store.selfTx;
  const sy = selfEnt ? selfEnt.renderY : store.selfTy;
  const dx = tx - sx;
  const dy = ty - sy;
  const len = Math.hypot(dx, dy);
  if (len > 0.05) {
    store.localFacingDir8 = scene.proj.worldVecToDir8(dx / len, dy / len);
  }
}

export function handleCanvasTap(ctx: GameplayActionContext, ev: SceneTapEvent): void {
  const { store, scene, sound } = ctx;
  const transport = ctx.transport();
  const hud = ctx.hud();
  if (store.playerDead) return;
  ctx.recordActivity?.();

  if (store.aimSpellId > 0) { confirmAimedSpell(ctx, ev.tile, ev.entity); return; }

  if (ev.entity) {
    const dist = chebyshevDistance(store.selfTx, store.selfTy, ev.entity.tx, ev.entity.ty);
    if (ev.entity.kind === ENTITY_KIND.GROUND_DROP) {
      faceTowardPoint(store, scene, ev.entity.tx, ev.entity.ty);
      ctx.submitPlayerAction({ kind: QUEUED_ACTION_KIND.PICKUP, tx: ev.entity.tx, ty: ev.entity.ty, slotId: 0, skillId: 1, targetEntityId: ev.entity.entityId });
      return;
    }
    if (ev.entity.kind === ENTITY_KIND.NPC) {
      store.selectedTargetId = ev.entity.entityId; store.selectedTx = ev.entity.tx; store.selectedTy = ev.entity.ty;
      if (ev.tapCount < 2) return;
      faceTowardPoint(store, scene, ev.entity.tx, ev.entity.ty);
      scene.vfx.spawnMoveRipple(ev.entity.tx, ev.entity.ty);
      if (ev.entity.archetypeOrItemId === NPC_KIND.KAFRA_WARP) { sound.playNpcChime(); hud?.openWarpModal(); }
      else if (ev.entity.archetypeOrItemId === NPC_KIND.HEALER) {
        transport?.sendInteract(ev.entity.entityId, 0);
        sound.playNpcChime();
        hud?.showToast('Medic Aria restored HP & MP!');
      }
      return;
    }
    if (ev.entity.kind === ENTITY_KIND.PORTAL || ev.entity.kind === ENTITY_KIND.CHEST) {
      store.selectedTargetId = ev.entity.entityId; store.selectedTx = ev.entity.tx; store.selectedTy = ev.entity.ty;
      if (ev.tapCount < 2) return;
      faceTowardPoint(store, scene, ev.entity.tx, ev.entity.ty);
      scene.vfx.spawnMoveRipple(ev.entity.tx, ev.entity.ty);
      if (dist <= 3) transport?.sendInteract(ev.entity.entityId, 0);
      else {
        store.autoAttackTargetId = 0;
        ctx.submitPlayerAction({ kind: QUEUED_ACTION_KIND.MOVE, tx: ev.entity.tx, ty: ev.entity.ty, slotId: 0, skillId: 1, targetEntityId: 0 });
      }
      return;
    }
    if (ev.entity.kind === ENTITY_KIND.MONSTER) {
      store.selectedTargetId = ev.entity.entityId; store.selectedTx = ev.entity.tx; store.selectedTy = ev.entity.ty;
      if (ev.tapCount < 2) { if (store.autoAttackTargetId !== ev.entity.entityId) store.autoAttackTargetId = 0; return; }
      faceTowardPoint(store, scene, ev.entity.tx, ev.entity.ty);
      scene.vfx.spawnMoveRipple(ev.entity.tx, ev.entity.ty);
      store.autoAttackTargetId = ev.entity.entityId; store.autoAttackNextAtMs = 0;
      tickAutoAttack(ctx, performance.now());
      return;
    }
  }

  if (isBlockedMapTile(store.currentMapId, ev.tile.tx, ev.tile.ty)) { sound.playBlocked(); return; }
  store.selectedTargetId = 0; store.selectedTx = ev.tile.tx; store.selectedTy = ev.tile.ty;
  if (ev.tapCount < 2) return;
  faceTowardPoint(store, scene, ev.tile.tx, ev.tile.ty);
  scene.vfx.spawnMoveRipple(ev.tile.tx, ev.tile.ty);
  store.autoAttackTargetId = 0;
  ctx.submitPlayerAction({ kind: QUEUED_ACTION_KIND.MOVE, tx: ev.tile.tx, ty: ev.tile.ty, slotId: 0, skillId: 1, targetEntityId: 0 });
}
