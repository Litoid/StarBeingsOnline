// made by alienGraphs | server/src/world/PlayerVitalsRegen.ts
import {
  BASE_PLAYER_MAX_HP,
  BASE_PLAYER_MAX_SP,
  FIELD_SP_REGEN_PER_SEC,
  MAP_ID,
  SAFE_ZONE_HP_REGEN_PER_SEC,
  SAFE_ZONE_SP_REGEN_PER_SEC,
  SESSION_STATE,
  isSafeTileOnMap,
} from '@rpg/shared';
import type { PlayerPool } from './PlayerPool.js';

// ===== PERIODIC VITALS REGENERATION =====
export function stepPlayerVitalsRegen(
  players: PlayerPool,
  currentTick: number,
  onVitalsChanged: (slot: number) => void,
): void {
  if ((currentTick % 10) !== 0) {
    return;
  }
  for (let i = 0; i < players.capacity; i++) {
    if (
      (players.active[i] ?? 0) === 0 ||
      (players.state[i] ?? 0) !== SESSION_STATE.ACTIVE ||
      (players.dead[i] ?? 0) === 1
    ) {
      continue;
    }
    const inSafe = isSafeTileOnMap(
      players.prog.mapId[i] ?? MAP_ID.NEBULA_OUTPOST,
      players.tx[i] ?? 0,
      players.ty[i] ?? 0,
    );
    let changed = false;
    if (inSafe) {
      const curHp = players.hp[i] ?? 0;
      const capHp = players.maxHp[i] ?? BASE_PLAYER_MAX_HP;
      if (curHp < capHp) {
        players.hp[i] = Math.min(capHp, curHp + SAFE_ZONE_HP_REGEN_PER_SEC);
        changed = true;
      }
    }
    const curSp = players.sp[i] ?? 0;
    const capSp = players.maxSp[i] ?? BASE_PLAYER_MAX_SP;
    const spGain = inSafe ? SAFE_ZONE_SP_REGEN_PER_SEC : FIELD_SP_REGEN_PER_SEC;
    if (curSp < capSp) {
      players.sp[i] = Math.min(capSp, curSp + spGain);
      changed = true;
    }
    if (changed) {
      players.dirtyMask[i] = 1;
      onVitalsChanged(i);
    }
  }
}
