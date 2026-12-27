// made by alienGraphs | client/src/CombatPacketHandler.ts
import { COMBAT_EVENT_FLAG_BITS, ENTITY_KIND, type S2CCombatEventPacket } from '@rpg/shared';
import type { SoundEngine } from './audio/SoundEngine.js';
import type { WorldStateStore } from './net/WorldStateStore.js';
import type { IsometricScene } from './render/IsometricScene.js';
import type { HudController } from './ui/HudController.js';

// ===== AUTHORITATIVE S2C COMBAT EVENT DISPATCHER =====
export function handleCombatEventPacket(
  pkt: S2CCombatEventPacket,
  store: WorldStateStore,
  scene: IsometricScene,
  sound: SoundEngine,
  hud: HudController | null,
  syncZoneAudio: () => void,
): void {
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

  store.applyCombatEvent(pkt.dstId, pkt.hpDelta, pkt.newHp, performance.now(), pkt.flags);
  const dstAfter = store.getEntityById(pkt.dstId);
  const dstX = dstAfter ? dstAfter.renderX : dstBefore ? dstBefore.renderX : store.selfTx;
  const dstY = dstAfter ? dstAfter.renderY : dstBefore ? dstBefore.renderY : store.selfTy;
  const srcX = srcEnt ? srcEnt.renderX : dstX;
  const srcY = srcEnt ? srcEnt.renderY : dstY;

  if (isMiss) scene.vfx.spawnMissedPop(dstX, dstY);
  else if (isLucky) scene.vfx.spawnLuckyPop(dstX, dstY);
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
