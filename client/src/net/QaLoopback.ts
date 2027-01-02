// made by alienGraphs | client/src/net/QaLoopback.ts
import {
  ENTITY_ANIM_STATE,
  ENTITY_KIND,
  ITEM_ID,
  MAP_ID,
  MONSTER_ARCHETYPE,
  NPC_KIND,
  SESSION_STATE,
} from '@rpg/shared';
import type { IsometricScene } from '../render/IsometricScene.js';
import type { HudController } from '../ui/HudController.js';
import type { WorldStateStore } from './WorldStateStore.js';

export function isQaLoopbackEnabled(): boolean {
  try {
    const params = new URLSearchParams(window.location.search);
    return params.get('qa') === '1';
  } catch {
    return false;
  }
}

// ===== LOCAL LOOPBACK SNAPSHOT FOR VISUAL QA WITHOUT WEBSOCKET =====
export function seedQaLoopbackWorld(
  store: WorldStateStore,
  scene: IsometricScene,
  hud: HudController,
): void {
  const params = typeof window !== 'undefined' ? new URLSearchParams(window.location.search) : null;
  const rawMap = params?.get('map');
  const parsedMap = rawMap !== null ? Number(rawMap) : MAP_ID.NEBULA_OUTPOST;
  const mapId = parsedMap === MAP_ID.STARHAVEN_BASE || parsedMap === MAP_ID.VOID_VAULT ? parsedMap : MAP_ID.NEBULA_OUTPOST;
  const spawnX = mapId === MAP_ID.NEBULA_OUTPOST ? 60 : 64;
  const spawnY = mapId === MAP_ID.NEBULA_OUTPOST ? 96 : 64;

  const selfId = 1001;
  store.applyWelcome(selfId, 120, spawnX, spawnY, 185, 228, 92, 112, 0);
  store.currentMapId = mapId;
  store.selfLevel = 2;
  store.selfExp = 48;
  store.selfNextExp = 120;
  store.questStage = 0;
  store.questProgress = 5;
  store.questGoal = 15;
  store.hotbarSpells[0] = 1;
  store.hotbarSpells[1] = 5;
  store.hotbarSpells[2] = 7;
  store.hotbarSpells[3] = 10;
  store.equipIds[0] = ITEM_ID.APPRENTICE_STAFF;

  store.applyFullSnapshot(120, [
    {
      entityId: selfId,
      kind: ENTITY_KIND.PLAYER,
      tx: spawnX,
      ty: spawnY,
      hpOrQty: 185,
      maxHpOrLockTicks: 228,
      archetypeOrItemId: 0,
      animState: ENTITY_ANIM_STATE.IDLE,
      facingAndFlags: 3,
    },
    {
      entityId: 2001,
      kind: ENTITY_KIND.MONSTER,
      tx: 57,
      ty: 94,
      hpOrQty: 74,
      maxHpOrLockTicks: 100,
      archetypeOrItemId: MONSTER_ARCHETYPE.CRAWLER,
      animState: ENTITY_ANIM_STATE.WALK,
      facingAndFlags: 2,
    },
    {
      entityId: 2002,
      kind: ENTITY_KIND.MONSTER,
      tx: 63,
      ty: 93,
      hpOrQty: 110,
      maxHpOrLockTicks: 110,
      archetypeOrItemId: MONSTER_ARCHETYPE.GUNNER,
      animState: ENTITY_ANIM_STATE.IDLE,
      facingAndFlags: 6,
    },
    {
      entityId: 2003,
      kind: ENTITY_KIND.MONSTER,
      tx: 58,
      ty: 99,
      hpOrQty: 45,
      maxHpOrLockTicks: 60,
      archetypeOrItemId: MONSTER_ARCHETYPE.PORING,
      animState: ENTITY_ANIM_STATE.WALK,
      facingAndFlags: 3,
    },
    {
      entityId: 2004,
      kind: ENTITY_KIND.CHEST,
      tx: 64,
      ty: 98,
      hpOrQty: 1,
      maxHpOrLockTicks: 1,
      archetypeOrItemId: 1,
      animState: ENTITY_ANIM_STATE.IDLE,
      facingAndFlags: 0,
    },
    {
      entityId: 2005,
      kind: ENTITY_KIND.GROUND_DROP,
      tx: 61,
      ty: 94,
      hpOrQty: 1,
      maxHpOrLockTicks: 1,
      archetypeOrItemId: ITEM_ID.RED_POTION,
      animState: ENTITY_ANIM_STATE.IDLE,
      facingAndFlags: 0,
    },
    {
      entityId: 2006,
      kind: ENTITY_KIND.NPC,
      tx: 65,
      ty: 95,
      hpOrQty: 100,
      maxHpOrLockTicks: 100,
      archetypeOrItemId: NPC_KIND.HEALER,
      animState: ENTITY_ANIM_STATE.IDLE,
      facingAndFlags: 3,
    },
  ]);

  store.applyInventorySync([
    { slot: 0, itemId: ITEM_ID.RED_POTION, qty: 4 },
    { slot: 1, itemId: ITEM_ID.MANA_CELL, qty: 3 },
    { slot: 2, itemId: ITEM_ID.NOVICE_KNIFE, qty: 1 },
  ]);

  hud.setPlayerName('Drifter_QA');
  hud.setSessionState(SESSION_STATE.ACTIVE);
  hud.appendLog('[QA] Local loopback world active (?qa=1)');
  scene.snapCamera(60, 96);
}
