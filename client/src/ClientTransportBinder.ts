// made by alienGraphs | client/src/ClientTransportBinder.ts
import type { GhostIdleController } from '@rpg/ghost';
import {
  ENTITY_KIND, SESSION_STATE, SKILL_CAST_TICKS, SKILL_RESULT_STATUS, TICK_MS, getMapSpec,
} from '@rpg/shared';
import type { SoundEngine } from './audio/SoundEngine.js';
import type { AuthSession } from './auth/FirebaseClientAuth.js';
import { handleCombatEventPacket } from './GameplayController.js';
import type { WorldStateStore } from './net/WorldStateStore.js';
import { WsTransport } from './net/WsTransport.js';
import type { IsometricScene } from './render/IsometricScene.js';
import type { HudController } from './ui/HudController.js';

const SKILL_STATUS_NAMES: readonly string[] = [
  'OK', 'Cooldown', 'Out of range', 'Blocked in Safe Zone', 'Not enough SP', 'Invalid target',
];

function sumInventoryQty(qtys: Uint16Array): number {
  let total = 0;
  for (let i = 0; i < qtys.length; i++) total += qtys[i] ?? 0;
  return total;
}

export interface TransportBinderDeps {
  wsUrl: string;
  store: WorldStateStore;
  scene: IsometricScene;
  sound: SoundEngine;
  getHud: () => HudController | null;
  getGhost: () => GhostIdleController | null;
  getSession: () => AuthSession | null;
  syncZoneAudio: () => void;
  flashMapFade: () => void;
}

// ===== WEBSOCKET TRANSPORT EVENT BINDING =====
export function createBoundTransport(deps: TransportBinderDeps): WsTransport {
  const { store, scene, sound } = deps;
  let hasInventorySnapshot = false;
  let prevInventoryQty = 0;

  const transport: WsTransport = new WsTransport({
    url: deps.wsUrl,
    getIdToken: async () => {
      const sess = deps.getSession();
      return sess ? sess.refreshToken() : '';
    },
    handlers: {
      onWelcome: (pkt) => {
        store.applyWelcome(pkt.selfId, pkt.tick, pkt.tx, pkt.ty, pkt.hp, pkt.maxHp, pkt.sp, pkt.maxSp, pkt.graceTicks);
        scene.snapCamera(pkt.tx, pkt.ty);
        deps.syncZoneAudio();
        const ghost = deps.getGhost();
        ghost?.onTransportAuthenticated(pkt.tick);
        deps.getHud()?.setSessionState(ghost?.getState() ?? SESSION_STATE.ACTIVE);
        deps.getHud()?.appendLog(`Connected at (${pkt.tx}, ${pkt.ty}) tick=${pkt.tick}`);
        const name = deps.getSession()?.displayName;
        if (name) transport.sendChatEmote(0, name);
      },
      onSnapshotFull: (pkt) => {
        store.applyFullSnapshot(pkt.tick, pkt.entities);
        deps.syncZoneAudio();
        const ghost = deps.getGhost();
        ghost?.onFullSnapshotReceived(pkt.tick);
        deps.getHud()?.setSessionState(ghost?.getState() ?? SESSION_STATE.ACTIVE);
      },
      onSnapshotDelta: (pkt) => {
        let spawnedDrop = false;
        for (let i = 0; i < pkt.upserts.length; i++) {
          const rec = pkt.upserts[i];
          if (rec && rec.kind === ENTITY_KIND.GROUND_DROP && !store.hasEntity(rec.entityId)) spawnedDrop = true;
        }
        store.applyDeltaSnapshot(pkt.tick, pkt.upserts, pkt.removes);
        deps.syncZoneAudio();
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
          scene.vfx.spawnTextPop(selfEnt ? selfEnt.renderX : store.selfTx, selfEnt ? selfEnt.renderY : store.selfTy, `-${absorbed} MP`, '#62d4ff');
        }
        if (pkt.level > prevLevel) {
          sound.playLevelUp();
          deps.getHud()?.showPortraitReaction('⭐', 'levelup', 1800);
          deps.getHud()?.appendLog(`Level Up! Reached Lv.${pkt.level}`);
        }
      },
      onProgressionSync: (pkt) => {
        const prevLevel = store.selfLevel;
        store.applyProgressionSync(pkt);
        if (pkt.level > prevLevel) {
          sound.playLevelUp();
          deps.getHud()?.showPortraitReaction('⭐', 'levelup', 1800);
          deps.getHud()?.showToast(`Level Up! Reached Lv.${pkt.level}`, 3000);
        }
      },
      onMapChange: (pkt) => {
        deps.flashMapFade();
        store.applyMapChange(pkt);
        scene.snapCamera(pkt.tx, pkt.ty);
        deps.syncZoneAudio();
        const spec = getMapSpec(pkt.mapId);
        deps.getHud()?.showToast(`Entered ${spec.name}`, 2600);
        deps.getHud()?.appendLog(`Entered ${spec.name}`);
      },
      onTelegraph: (pkt) => store.addTelegraph(pkt, performance.now()),
      onChatEmote: (pkt) => {
        // World emote plays ONLY as borderless animated icon above character's head (no top-left portrait popup!)
        store.applyChatEmote(pkt, performance.now());
        if (pkt.emoteId > 0 && pkt.entityId === store.selfId) sound.playEmotePop();
        if (pkt.text && pkt.text.length > 0) deps.getHud()?.appendLog(`[Chat] ${pkt.text}`);
      },
      onChestOpen: (pkt) => {
        store.markChestOpened(pkt.chestEntityId);
        sound.playChestOpen();
        scene.spawnChestBurst(store.selfTx, store.selfTy);
        deps.getHud()?.showPortraitReaction('🎁', 'loot', 1500);
        deps.getHud()?.showToast('Chest Opened!', 2200);
      },
      onSkillResult: (pkt) => {
        store.setSkillReadyAt(pkt.slotId, pkt.readyAtTick);
        if (pkt.status === SKILL_RESULT_STATUS.OK) {
          if (pkt.casterId === store.selfId) store.lastCastAtMs = performance.now();
          const caster = store.getEntityById(pkt.casterId);
          scene.startEntityCast(pkt.casterId, pkt.skillId, SKILL_CAST_TICKS * TICK_MS);
          scene.vfx.spawnSkillBanner(caster ? caster.renderX : pkt.tx, caster ? caster.renderY : pkt.ty, pkt.skillId);
          sound.playCastStart(pkt.skillId);
        } else if (pkt.casterId === store.selfId) {
          sound.playBlocked();
          deps.getHud()?.appendLog(`Skill blocked: ${SKILL_STATUS_NAMES[pkt.status] ?? `Error ${pkt.status}`}`);
        }
      },
      onCombatEvent: (pkt) => handleCombatEventPacket(pkt, store, scene, sound, deps.getHud(), deps.syncZoneAudio),
      onInventorySync: (pkt) => {
        store.applyInventorySync(pkt.entries);
        const nextTotal = sumInventoryQty(store.inventoryQtys);
        if (hasInventorySnapshot && nextTotal > prevInventoryQty) {
          sound.playPickup();
          deps.getHud()?.showPortraitReaction('🎁', 'loot', 1200);
        }
        hasInventorySnapshot = true;
        prevInventoryQty = nextTotal;
      },
      onGhostParkDeferred: (pkt) => {
        deps.getGhost()?.onParkDeferred(pkt.tick, pkt.retryAfterTicks);
        deps.getHud()?.appendLog(`Ghost-Idle deferred (${pkt.retryAfterTicks} ticks)`);
      },
      onGhostParkAck: (pkt) => {
        deps.getGhost()?.onParkAck(pkt.savedTick, pkt.savedTx, pkt.savedTy);
        deps.getHud()?.setSessionState(deps.getGhost()?.getState() ?? SESSION_STATE.GHOST_IDLE);
        deps.getHud()?.appendLog(`Ghost-Idle parked at (${pkt.savedTx}, ${pkt.savedTy})`);
      },
      onClose: (code) => {
        deps.getGhost()?.onTransportClosed(code);
        deps.getHud()?.setSessionState(deps.getGhost()?.getState() ?? SESSION_STATE.OFFLINE);
        deps.getHud()?.appendLog(`Connection closed (${code})`);
      },
      onStatusLog: (msg) => deps.getHud()?.appendLog(msg),
    },
  });

  return transport;
}
