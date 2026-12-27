// made by alienGraphs | client/src/main.ts
import { GhostIdleController } from '@rpg/ghost';
import {
  EMOTE_ID,
  ENTITY_KIND,
  ITEM_ID,
  MAP_ID,
  QUEUED_ACTION_KIND,
  SESSION_STATE,
  SKILL_CAST_TICKS,
  SKILL_RESULT_STATUS,
  TICK_MS,
  clampTile,
  getMapSpec,
  isInSafeZone,
  isRangedWeaponItem,
  type IGhostClientHost,
  type QueuedPlayerAction,
  type SkillSlotId,
} from '@rpg/shared';
import { SoundEngine } from './audio/SoundEngine.js';
import { promptLogin, type AuthSession } from './auth/FirebaseClientAuth.js';
import {
  DIR8_OFFSETS,
  buildAllItemIcons,
  buildArtProvider,
  computeWasdTargetTile,
  confirmAimedSpell,
  findKafraEntityId,
  handleCanvasTap,
  handleCombatEventPacket,
  performDirectionalAttack,
  tickAutoAttack,
  triggerSpellSlot,
  type GameplayActionContext,
} from './GameplayController.js';
import { AttackJoystick } from './input/AttackJoystick.js';
import { GridPicker } from './input/GridPicker.js';
import { SkillHotkeyBar } from './input/SkillHotkeyBar.js';
import { VirtualJoystick } from './input/VirtualJoystick.js';
import { WasdController } from './input/WasdController.js';
import { isQaLoopbackEnabled, seedQaLoopbackWorld } from './net/QaLoopback.js';
import { WorldStateStore } from './net/WorldStateStore.js';
import { WsTransport } from './net/WsTransport.js';
import { AssetManifest } from './render/AssetManifest.js';
import { IsometricScene } from './render/IsometricScene.js';
import { isBlockedMapTile } from './render/TwilightMaps.js';
import { HudController } from './ui/HudController.js';

const SKILL_STATUS_NAMES: readonly string[] = [
  'OK', 'Cooldown', 'Out of range', 'Blocked in Safe Zone', 'Not enough SP', 'Invalid target',
];
const EMOTE_TO_EMOJI: Readonly<Record<number, string>> = {
  [EMOTE_ID.WAVE]: '👋', [EMOTE_ID.HEART]: '❤', [EMOTE_ID.SWEAT]: '💧',
  [EMOTE_ID.EXCLAMATION]: '!', [EMOTE_ID.STAR]: '★', [EMOTE_ID.GG]: 'GG',
};
const STICK_ATTACK_CD_MS = 420;

function buildWsUrl(): string {
  const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
  return `${proto}${String.fromCharCode(47, 47)}${window.location.host}/ws`;
}

function sumInventoryQty(qtys: Uint16Array): number {
  let total = 0;
  for (let i = 0; i < qtys.length; i++) total += qtys[i] ?? 0;
  return total;
}

function requestAutoFullscreen(): void {
  const doc = document as Document & { webkitFullscreenElement?: Element };
  if (document.fullscreenElement || doc.webkitFullscreenElement) return;
  const root = document.documentElement as HTMLElement & { webkitRequestFullscreen?: () => Promise<void> };
  if (root.requestFullscreen) {
    void root.requestFullscreen().catch(() => {});
  } else if (root.webkitRequestFullscreen) {
    try { void root.webkitRequestFullscreen(); } catch { /* ignore */ }
  }
}

// ===== BOOTSTRAP =====
async function bootstrap(): Promise<void> {
  const canvas = document.getElementById('game-canvas') as HTMLCanvasElement | null;
  const hudLayer = document.getElementById('hud-layer');
  if (!canvas || !hudLayer) throw new Error('Missing game mount elements');

  const qaMode = isQaLoopbackEnabled();
  const assets = new AssetManifest();
  await assets.load();

  const sound = new SoundEngine();
  let wantsFullscreen = !qaMode;
  const onUserGesture = (): void => {
    sound.unlock();
    if (wantsFullscreen) {
      wantsFullscreen = false;
      requestAutoFullscreen();
    }
  };
  document.addEventListener('pointerdown', onUserGesture, { passive: true });
  document.addEventListener('touchend', onUserGesture, { passive: true });
  document.addEventListener('keydown', onUserGesture, { passive: true });

  const store = new WorldStateStore();
  const scene = new IsometricScene(canvas, store, assets);
  const picker = new GridPicker(scene.proj, store);
  scene.setEntityHitTester((sx, sy) => picker.pickEntity(sx, sy));
  scene.setAimMoveHandler((tx, ty) => { store.aimTx = tx; store.aimTy = ty; });
  scene.setCancelAimHandler(() => { store.aimSpellId = 0; });

  const fadeOverlay = document.createElement('div');
  fadeOverlay.id = 'map-fade-overlay';
  fadeOverlay.style.cssText =
    'position:fixed;inset:0;background:#04060e;opacity:0;pointer-events:none;transition:opacity 240ms ease;z-index:85;';
  document.body.appendChild(fadeOverlay);
  let fadeTimer = 0;
  const flashMapFade = (): void => {
    window.clearTimeout(fadeTimer);
    fadeOverlay.style.transition = 'opacity 90ms ease';
    fadeOverlay.style.opacity = '1';
    fadeTimer = window.setTimeout(() => {
      fadeOverlay.style.transition = 'opacity 320ms ease';
      fadeOverlay.style.opacity = '0';
    }, 220);
  };

  let lastInSafeZone = store.currentMapId === MAP_ID.STARHAVEN_BASE || isInSafeZone(store.selfTx, store.selfTy);
  sound.setZone(lastInSafeZone);
  const syncZoneAudio = (): void => {
    const inSafe = store.currentMapId === MAP_ID.STARHAVEN_BASE || isInSafeZone(store.selfTx, store.selfTy);
    if (inSafe !== lastInSafeZone) { lastInSafeZone = inSafe; sound.setZone(inSafe); }
  };

  let activeSession: AuthSession | null = null;
  let transport: WsTransport | null = null;
  let ghostController: GhostIdleController | null = null;
  let hud: HudController | null = null;
  let hasInventorySnapshot = false;
  let prevInventoryQty = 0;

  const recordActivity = (): void => {
    if (!ghostController) return;
    ghostController.recordActivity();
    if (!qaMode) hud?.setSessionState(ghostController.getState());
  };

  const dispatchAction = (action: Readonly<QueuedPlayerAction>): void => {
    if (store.playerDead) return;
    if (qaMode) {
      if (action.kind === QUEUED_ACTION_KIND.MOVE) {
        store.selfTx = action.tx;
        store.selfTy = action.ty;
        const selfEnt = store.getEntityById(store.selfId);
        if (selfEnt) { selfEnt.tx = action.tx; selfEnt.ty = action.ty; }
      } else if (action.kind === QUEUED_ACTION_KIND.SKILL) {
        const now = performance.now();
        store.lastCastAtMs = now;
        scene.startEntityCast(store.selfId, action.skillId, 420);
        scene.spawnCombatEffect(store.selfTx, store.selfTy, action.tx, action.ty, action.skillId, -42, false, action.skillId === 2, false);
        sound.playCastStart(action.skillId);
      }
      return;
    }
    if (!transport) return;
    if (action.kind === QUEUED_ACTION_KIND.MOVE) {
      transport.sendMove(action.tx, action.ty);
      sound.playStep();
    } else if (action.kind === QUEUED_ACTION_KIND.SKILL) {
      transport.sendUseSkill(action.slotId, action.skillId, action.targetEntityId, action.tx, action.ty);
    } else if (action.kind === QUEUED_ACTION_KIND.PICKUP) {
      transport.sendPickup(action.targetEntityId);
    }
  };

  const submitPlayerAction = (action: Readonly<QueuedPlayerAction>): void => {
    if (store.playerDead) return;
    if (qaMode || !ghostController) { dispatchAction(action); return; }
    const consumed = ghostController.onPlayerActionInput(action);
    hud?.setSessionState(ghostController.getState());
    if (!consumed) dispatchAction(action);
  };

  const actionCtx: GameplayActionContext = {
    store, scene, sound,
    transport: () => transport,
    hud: () => hud,
    submitPlayerAction,
    recordActivity,
    syncZoneAudio,
    qaMode,
  };

  const usePotionByItemId = (itemId: number): void => {
    if (store.playerDead) return;
    recordActivity();
    const slot = store.findBagSlotByItemId(itemId);
    if (slot < 0) {
      hud?.showToast(itemId === ITEM_ID.RED_POTION ? 'No Red Potions!' : 'No Mana Cells!', 1400);
      return;
    }
    transport?.sendUseItem(slot, 0);
    sound.playHeal();
  };

  const triggerJump = (): void => {
    if (store.playerDead) return;
    const nowMs = performance.now();
    if (store.jumpStartAtMs > 0 && nowMs - store.jumpStartAtMs < store.jumpDurationMs) return;
    recordActivity();
    store.jumpStartAtMs = nowMs;
    const selfEnt = store.getEntityById(store.selfId);
    scene.vfx.spawnDustPuff(selfEnt ? selfEnt.renderX : store.selfTx, selfEnt ? selfEnt.renderY : store.selfTy, 0, 0, nowMs);
    sound.playStep();
  };

  // Smooth physical dash burst along facing direction (ease-out glide + dust puffs)
  const triggerDash = (): void => {
    if (store.playerDead) return;
    const nowMs = performance.now();
    if (store.dashStartAtMs > 0 && nowMs - store.dashStartAtMs < store.dashDurationMs + 140) return;
    recordActivity();
    const selfEnt = store.getEntityById(store.selfId);
    const fromX = selfEnt ? selfEnt.renderX : store.selfTx;
    const fromY = selfEnt ? selfEnt.renderY : store.selfTy;
    const baseTx = Math.round(fromX);
    const baseTy = Math.round(fromY);
    const dirIdx = store.localFacingDir8 >= 0 ? (store.localFacingDir8 & 7) : 4;
    const [dx, dy] = DIR8_OFFSETS[dirIdx] ?? [0, 1];
    let tx = baseTx;
    let ty = baseTy;
    for (let step = 1; step <= 4; step++) {
      const nx = clampTile(baseTx + dx * step);
      const ny = clampTile(baseTy + dy * step);
      if (isBlockedMapTile(store.currentMapId, nx, ny)) break;
      tx = nx;
      ty = ny;
    }
    if (tx === baseTx && ty === baseTy) {
      sound.playBlocked();
      return;
    }
    store.lastDashAtMs = nowMs;
    store.dashStartAtMs = nowMs;
    store.dashFromX = fromX;
    store.dashFromY = fromY;
    store.dashToX = tx;
    store.dashToY = ty;
    store.selfTx = tx;
    store.selfTy = ty;
    if (selfEnt) {
      selfEnt.tx = tx;
      selfEnt.ty = ty;
    }
    scene.vfx.spawnDustPuff(fromX, fromY, -dx, -dy, nowMs);
    scene.vfx.spawnDustPuff((fromX + tx) * 0.5, (fromY + ty) * 0.5, -dx, -dy, nowMs + 70);
    if (!qaMode) transport?.sendWarpDash(tx, ty);
    sound.playWarpDash();
  };

  // Server-synced Shield Guard toggle (reduces damage & absorbs 45% into MP)
  const setDefend = (active: boolean): void => {
    if (store.playerDead) {
      if (store.defendActive) {
        store.defendActive = false;
        transport?.sendInteract(0, 0);
      }
      return;
    }
    if (store.defendActive === active) return;
    store.defendActive = active;
    if (active) recordActivity();
    transport?.sendInteract(0, active ? 1 : 0);
  };

  const hotkeys = new SkillHotkeyBar({
    onUseSkill: (slotId: SkillSlotId, skillId) => triggerSpellSlot(actionCtx, slotId, skillId, false),
    onToggleInventory: () => hud?.toggleInventory(),
    onToggleMinimap: () => hud?.toggleMinimap(),
  });

  hud = new HudController(store, assets, hotkeys, {
    onTriggerSkill: (slotId) => triggerSpellSlot(actionCtx, slotId, store.hotbarSpells[slotId] ?? 1, true),
    onTriggerDash: triggerDash,
    onTriggerJump: triggerJump,
    onSetDefend: setDefend,
    onTriggerSpellSlot: (hotbarSlot, spellId) => triggerSpellSlot(actionCtx, hotbarSlot, spellId, true),
    onSpellAimCancel: () => { store.aimSpellId = 0; },
    onUseItem: (invSlot, action) => {
      recordActivity();
      transport?.sendUseItem(invSlot, action);
      const view = store.getBagItemAt(invSlot);
      if (view.itemId === ITEM_ID.RED_POTION || view.itemId === ITEM_ID.MANA_CELL) sound.playHeal();
      else sound.playEquipClink();
    },
    onUsePotion: usePotionByItemId,
    onAllocStats: (dStr, dAgi, dVit, dInt, dDex, dLuk) => { recordActivity(); transport?.sendAllocStats(dStr, dAgi, dVit, dInt, dDex, dLuk); },
    onSpellbookOp: (subOp, spellId, hotbarSlot) => { recordActivity(); transport?.sendSpellbookOp(subOp, spellId, hotbarSlot); },
    onInteract: (entityId) => {
      recordActivity();
      const ent = store.getEntityById(entityId);
      if (ent && ent.kind === ENTITY_KIND.NPC && ent.archetypeOrItemId === 2) {
        sound.playNpcChime();
        hud?.openWarpModal();
      } else {
        transport?.sendInteract(entityId, 0);
        if (ent && ent.kind === ENTITY_KIND.NPC) { sound.playNpcChime(); hud?.showToast('Medic Aria restored HP & MP!'); }
      }
    },
    onWarpSelect: (mapId) => { recordActivity(); transport?.sendInteract(findKafraEntityId(store), mapId); sound.playWarpDash(); },
    onSetSavePoint: () => { recordActivity(); transport?.sendInteract(findKafraEntityId(store), 3); sound.playNpcChime(); hud?.showToast('Save point updated!'); },
    onSendChatEmote: (emoteId, text) => { recordActivity(); transport?.sendChatEmote(emoteId, text); },
    onSetVolume: (vol) => sound.setVolume(vol),
    onTestGhostIdle: () => { if (ghostController?.triggerGhostIdleNow()) hud?.appendLog('Requesting Ghost-Idle park...'); },
    onToggleMute: () => { const muted = sound.toggleMute(); hud?.setMuted(muted); return muted; },
    onRequestRespawn: () => { recordActivity(); transport?.sendRespawn(); },
  });
  hud.setArtProvider(buildArtProvider(assets));
  hud.setItemIcons(buildAllItemIcons(assets));
  hud.setMuted(sound.isMuted());
  hud.mount(hudLayer);
  document.getElementById('boot-fallback')?.remove();

  // Spacebar desktop jump shortcut
  window.addEventListener('keydown', (ev) => {
    if (ev.code === 'Space' && document.activeElement?.tagName !== 'INPUT') {
      ev.preventDefault();
      triggerJump();
    }
  });

  let joySprinting = false;
  const wasd = new WasdController({
    onMoveVector: (dx, dy) => {
      if (store.playerDead) return;
      recordActivity();
      store.autoAttackTargetId = 0;
      const worldDir = scene.proj.screenDirToWorldDir(dx, dy);
      if (worldDir.wx === 0 && worldDir.wy === 0) return;
      const target = computeWasdTargetTile(store, worldDir.wx, worldDir.wy, joySprinting);
      if (!target) return;
      submitPlayerAction({ kind: QUEUED_ACTION_KIND.MOVE, tx: target.tx, ty: target.ty, slotId: 0, skillId: 1, targetEntityId: 0 });
    },
    onWarpDash: triggerDash,
    onSpellSlot: (slotIdx) => triggerSpellSlot(actionCtx, slotIdx, store.hotbarSpells[slotIdx] ?? 0, false),
    onUseHpPotion: () => usePotionByItemId(ITEM_ID.RED_POTION),
    onUseMpPotion: () => usePotionByItemId(ITEM_ID.MANA_CELL),
    onInteract: () => {
      recordActivity();
      const targetId = hud?.getNearbyInteractEntityId() ?? 0;
      if (targetId <= 0) return;
      const ent = store.getEntityById(targetId);
      if (ent && ent.kind === ENTITY_KIND.NPC && ent.archetypeOrItemId === 2) { sound.playNpcChime(); hud?.openWarpModal(); }
      else transport?.sendInteract(targetId, 0);
    },
    onToggleBag: () => hud?.toggleInventory(),
    onToggleStats: () => hud?.toggleStats(),
    onToggleSpellbook: () => hud?.toggleSpellbook(),
    onEscape: () => { if (store.aimSpellId > 0) { store.aimSpellId = 0; return; } hud?.handleEscapeKey(); },
  });
  wasd.attach();

  const joystick = new VirtualJoystick((dx, dy) => wasd.setJoystickVector(dx, dy), {
    onSprintChange: (sprinting) => { joySprinting = sprinting; },
    onDrift: (dx, dy) => {
      const w = scene.proj.screenDirToWorldDir(dx, dy);
      scene.vfx.spawnDustPuff(store.selfTx, store.selfTy, w.wx, w.wy, performance.now());
      sound.playStep();
    },
  });
  joystick.mount(hudLayer);

  let nextStickAttackMs = 0;
  const attackStick = new AttackJoystick({
    onAimChange: (dx, dy, active) => {
      if (!active || store.playerDead) { scene.vfx.setAttackAim(false, 0, 0, true); return; }
      const w = scene.proj.screenDirToWorldDir(dx, dy);
      scene.vfx.setAttackAim(true, w.wx, w.wy, isRangedWeaponItem(store.equipIds[0] ?? 0));
    },
    onQuickTap: () => {
      if (store.playerDead) return;
      recordActivity();
      const dirIdx = store.localFacingDir8 >= 0 ? (store.localFacingDir8 & 7) : 4;
      const [dx, dy] = DIR8_OFFSETS[dirIdx] ?? [0, 1];
      performDirectionalAttack(actionCtx, dx, dy, performance.now());
    },
  });
  attackStick.mount(hudLayer);

  const ghostHost: IGhostClientHost = {
    nowMs: () => performance.now(),
    getLastServerTick: () => store.lastServerTick,
    sendGhostParkPacket: (lastSeenTick) => transport?.sendGhostPark(lastSeenTick),
    setWorldFreeze: (frozen) => store.setFreezeMode(frozen),
    setChannelingOverlayVisible: (visible) => scene.wakeOverlay.setVisible(visible),
    openWakeWebSocket: () => transport?.connect(true),
    entityExistsInFreshSnapshot: (entityId) => store.hasEntity(entityId),
    dispatchLiveAction: (action) => dispatchAction(action),
  };
  ghostController = new GhostIdleController(ghostHost);

  transport = new WsTransport({
    url: buildWsUrl(),
    getIdToken: async () => (activeSession ? activeSession.refreshToken() : ''),
    handlers: {
      onWelcome: (pkt) => {
        store.applyWelcome(pkt.selfId, pkt.tick, pkt.tx, pkt.ty, pkt.hp, pkt.maxHp, pkt.sp, pkt.maxSp, pkt.graceTicks);
        syncZoneAudio();
        if (!qaMode) { wantsFullscreen = true; requestAutoFullscreen(); }
        ghostController?.onTransportAuthenticated(pkt.tick);
        hud?.setSessionState(ghostController?.getState() ?? SESSION_STATE.ACTIVE);
        hud?.appendLog(`Connected at (${pkt.tx}, ${pkt.ty}) tick=${pkt.tick}`);
        if (activeSession?.displayName) transport?.sendChatEmote(0, activeSession.displayName);
      },
      onSnapshotFull: (pkt) => {
        store.applyFullSnapshot(pkt.tick, pkt.entities);
        syncZoneAudio();
        ghostController?.onFullSnapshotReceived(pkt.tick);
        hud?.setSessionState(ghostController?.getState() ?? SESSION_STATE.ACTIVE);
      },
      onSnapshotDelta: (pkt) => {
        let spawnedDrop = false;
        for (let i = 0; i < pkt.upserts.length; i++) {
          const rec = pkt.upserts[i];
          if (rec && rec.kind === ENTITY_KIND.GROUND_DROP && !store.hasEntity(rec.entityId)) spawnedDrop = true;
        }
        store.applyDeltaSnapshot(pkt.tick, pkt.upserts, pkt.removes);
        syncZoneAudio();
        if (spawnedDrop) sound.playDropSpawn();
      },
      onVitalsSync: (pkt) => {
        const prevLevel = store.selfLevel;
        const prevSp = store.selfSp;
        const prevHp = store.selfHp;
        store.applyVitalsSync(pkt);
        if (store.defendActive && pkt.sp < prevSp && pkt.hp <= prevHp) {
          const absorbed = prevSp - pkt.sp;
          const selfEnt = store.getEntityById(store.selfId);
          scene.vfx.spawnTextPop(
            selfEnt ? selfEnt.renderX : store.selfTx,
            selfEnt ? selfEnt.renderY : store.selfTy,
            `-${absorbed} MP`,
            '#62d4ff',
            performance.now(),
          );
        }
        if (pkt.level > prevLevel) { sound.playLevelUp(); hud?.showPortraitReaction('⭐', 'levelup', 1800); hud?.appendLog(`Level Up! Reached Lv.${pkt.level}`); }
      },
      onProgressionSync: (pkt) => {
        const prevLevel = store.selfLevel;
        store.applyProgressionSync(pkt);
        if (pkt.level > prevLevel) { sound.playLevelUp(); hud?.showPortraitReaction('⭐', 'levelup', 1800); hud?.showToast(`Level Up! Reached Lv.${pkt.level}`, 3000); }
      },
      onMapChange: (pkt) => {
        flashMapFade();
        store.applyMapChange(pkt);
        syncZoneAudio();
        const spec = getMapSpec(pkt.mapId);
        hud?.showToast(`Entered ${spec.name}`, 2600);
        hud?.appendLog(`Entered ${spec.name}`);
      },
      onTelegraph: (pkt) => store.addTelegraph(pkt, performance.now()),
      onChatEmote: (pkt) => {
        store.applyChatEmote(pkt, performance.now());
        if (pkt.entityId === store.selfId && pkt.emoteId > 0) {
          const sym = EMOTE_TO_EMOJI[pkt.emoteId];
          if (sym) hud?.showPortraitReaction(sym, 'emote', 1400);
        }
        if (pkt.text && pkt.text.length > 0) hud?.appendLog(`[Chat] ${pkt.text}`);
      },
      onChestOpen: (pkt) => {
        store.markChestOpened(pkt.chestEntityId);
        sound.playChestOpen();
        scene.spawnChestBurst(store.selfTx, store.selfTy);
        hud?.showPortraitReaction('🎁', 'loot', 1500);
        hud?.showToast('Chest Opened!', 2200);
      },
      onSkillResult: (pkt) => {
        store.setSkillReadyAt(pkt.slotId, pkt.readyAtTick);
        if (pkt.status === SKILL_RESULT_STATUS.OK) {
          if (pkt.casterId === store.selfId) store.lastCastAtMs = performance.now();
          const caster = store.getEntityById(pkt.casterId);
          scene.startEntityCast(pkt.casterId, pkt.skillId, SKILL_CAST_TICKS * TICK_MS);
          scene.vfx.spawnSkillBanner(caster ? caster.renderX : pkt.tx, caster ? caster.renderY : pkt.ty, pkt.skillId, performance.now());
          sound.playCastStart(pkt.skillId);
        } else if (pkt.casterId === store.selfId) {
          sound.playBlocked();
          hud?.appendLog(`Skill blocked: ${SKILL_STATUS_NAMES[pkt.status] ?? `Error ${pkt.status}`}`);
        }
      },
      onCombatEvent: (pkt) => handleCombatEventPacket(pkt, store, scene, sound, hud, syncZoneAudio),
      onInventorySync: (pkt) => {
        store.applyInventorySync(pkt.entries);
        const nextTotal = sumInventoryQty(store.inventoryQtys);
        if (hasInventorySnapshot && nextTotal > prevInventoryQty) { sound.playPickup(); hud?.showPortraitReaction('🎁', 'loot', 1200); }
        hasInventorySnapshot = true;
        prevInventoryQty = nextTotal;
      },
      onGhostParkDeferred: (pkt) => { ghostController?.onParkDeferred(pkt.tick, pkt.retryAfterTicks); hud?.appendLog(`Ghost-Idle deferred (${pkt.retryAfterTicks} ticks)`); },
      onGhostParkAck: (pkt) => { ghostController?.onParkAck(pkt.savedTick, pkt.savedTx, pkt.savedTy); hud?.setSessionState(ghostController?.getState() ?? SESSION_STATE.GHOST_IDLE); hud?.appendLog(`Ghost-Idle parked at (${pkt.savedTx}, ${pkt.savedTy})`); },
      onClose: (code) => { ghostController?.onTransportClosed(code); hud?.setSessionState(ghostController?.getState() ?? SESSION_STATE.OFFLINE); hud?.appendLog(`Connection closed (${code})`); },
      onStatusLog: (msg) => hud?.appendLog(msg),
    },
  });

  const resumeConnection = (): void => {
    if (!qaMode && !document.hidden) {
      wantsFullscreen = true;
      if (activeSession) transport?.ensureConnected();
    }
  };
  document.addEventListener('visibilitychange', resumeConnection);
  window.addEventListener('focus', resumeConnection);
  window.addEventListener('pageshow', resumeConnection);
  window.addEventListener('online', resumeConnection);

  scene.setTapHandler((ev) => handleCanvasTap(actionCtx, ev));
  scene.setAimConfirmHandler((_sx, _sy, tile, entity) => confirmAimedSpell(actionCtx, tile, entity));
  scene.start();

  let lastHudMs = performance.now();
  let lastMonitorMs = performance.now();
  let lastDustMs = 0;
  const uiLoop = (nowMs: number): void => {
    const moveVec = wasd.getMoveVector();
    const moveMag = Math.hypot(moveVec.dx, moveVec.dy);
    if (!store.playerDead && moveMag > 0.12) {
      const worldDir = scene.proj.screenDirToWorldDir(moveVec.dx, moveVec.dy);
      const sprintMult = joySprinting ? (joystick.isDrifting(nowMs) ? 0.65 : 1.45) : 1;
      const scale = Math.min(1, moveMag) * sprintMult;
      const dir8 = scene.proj.worldVecToDir8(worldDir.wx, worldDir.wy);
      store.setLocalMoveInput(worldDir.wx * scale, worldDir.wy * scale, dir8);
      const dustInterval = joySprinting ? 150 : 260;
      if (nowMs - lastDustMs >= dustInterval) {
        lastDustMs = nowMs;
        const selfEnt = store.getEntityById(store.selfId);
        scene.vfx.spawnDustPuff(selfEnt ? selfEnt.renderX : store.selfTx, selfEnt ? selfEnt.renderY : store.selfTy, -worldDir.wx, -worldDir.wy, nowMs);
      }
    } else {
      store.setLocalMoveInput(0, 0, store.localFacingDir8);
    }

    const atkVec = attackStick.getVector();
    if (!store.playerDead && atkVec.active) {
      const w = scene.proj.screenDirToWorldDir(atkVec.dx, atkVec.dy);
      scene.vfx.setAttackAim(true, w.wx, w.wy, isRangedWeaponItem(store.equipIds[0] ?? 0));
      if (nowMs >= nextStickAttackMs) {
        nextStickAttackMs = nowMs + STICK_ATTACK_CD_MS;
        performDirectionalAttack(actionCtx, w.wx, w.wy, nowMs);
      }
    }

    tickAutoAttack(actionCtx, nowMs);
    if (!qaMode) ghostController?.tickFrame(nowMs);
    scene.setDeathMode(store.playerDead, store.playerDead ? Math.max(0, nowMs - store.deathAtMs) : 0);
    if (nowMs - lastHudMs >= 80) { lastHudMs = nowMs; hud?.update(); }
    if (nowMs - lastMonitorMs >= 250) {
      lastMonitorMs = nowMs;
      const fps = scene.getFpsStats();
      hud?.updateMonitor(fps.fps, fps.frameMs, transport!.getNetTelemetry(!qaMode && ghostController?.getState() === SESSION_STATE.GHOST_IDLE));
    }
    requestAnimationFrame(uiLoop);
  };
  requestAnimationFrame(uiLoop);

  if (qaMode) {
    seedQaLoopbackWorld(store, scene, hud);
    return;
  }
  activeSession = await promptLogin(hudLayer);
  requestAutoFullscreen();
  hud.setPlayerName(activeSession.displayName);
  hud.appendLog(`Signed in as ${activeSession.displayName}`);
  transport.connect(false);
}

void bootstrap();
