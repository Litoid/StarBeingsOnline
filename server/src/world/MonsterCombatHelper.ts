// made by alienGraphs | server/src/world/MonsterCombatHelper.ts
import {
  COMBAT_EVENT_FLAG_BITS,
  ENTITY_ANIM_STATE,
  MAP_ID,
  MONSTER_ARCHETYPE,
  clampTile,
  isSafeTileOnMap,
  isTickReached,
} from '@rpg/shared';
import type { MonsterPool } from './MonsterPool.js';
import type { PlayerPool } from './PlayerPool.js';

export type MonsterAttackEventCb = (
  srcEntityId: number,
  dstEntityId: number,
  hpDelta: number,
  newHp: number,
  flags: number,
) => void;

// ===== MONSTER HIT RESOLUTION (RO MATH + GUARD + KNOCKBACK) =====
export function applyMonsterHitToPlayer(
  monsters: MonsterPool,
  idx: number,
  slot: number,
  players: PlayerPool,
  rawDmg: number,
  currentTick: number,
  rollRand: () => number,
  onAttackEvent: MonsterAttackEventCb,
): void {
  const graceUntil = players.wakeGraceUntilTick[slot] ?? 0;
  if (graceUntil > 0 && !isTickReached(currentTick, graceUntil)) {
    return;
  }
  const prevHp = players.hp[slot] ?? 0;
  const monsterId = monsters.entityId[idx] ?? 0;
  const playerId = players.entityId[slot] ?? 0;
  const derived = players.prog.getDerivedStats(slot);
  const arch = monsters.archetype[idx] ?? MONSTER_ARCHETYPE.PORING;
  const isGuarding = (players.defending[slot] ?? 0) === 1;

  // 1. Critical hit (6%): ignores DEF/VIT, Flee, and Lucky Dodge
  const isCrit = (rollRand() % 100) < 6;
  if (!isCrit) {
    // 2. Player LUK Lucky Dodge (0 dmg, LUK cloud)
    const luckyChance = Math.max(3, Math.min(45, derived.luckyDodgePct));
    if ((rollRand() % 100) < luckyChance) {
      onAttackEvent(
        monsterId,
        playerId,
        0,
        prevHp,
        COMBAT_EVENT_FLAG_BITS.COMBAT_TAGGED | COMBAT_EVENT_FLAG_BITS.LUCKY_DODGE,
      );
      return;
    }
    // 3. Player AGI Flee (MISS)
    const mHit = arch === MONSTER_ARCHETYPE.VOID_WEAVER ? 42 : arch === MONSTER_ARCHETYPE.GUNNER ? 28 : 16;
    const fleeChance = Math.max(4, Math.min(72, derived.evasion - mHit + 10));
    if ((rollRand() % 100) < fleeChance) {
      onAttackEvent(
        monsterId,
        playerId,
        0,
        prevHp,
        COMBAT_EVENT_FLAG_BITS.COMBAT_TAGGED | COMBAT_EVENT_FLAG_BITS.MISS,
      );
      return;
    }
  }

  // 4. Min-Max RO damage roll minus VIT/DEF (Crit ignores DEF/VIT)
  let finalDmg: number;
  if (isCrit) {
    finalDmg = Math.max(2, Math.round(rawDmg * 1.45));
  } else {
    const minDmg = Math.max(2, Math.round(rawDmg * 0.78));
    const maxDmg = Math.max(minDmg + 2, Math.round(rawDmg * 1.22));
    const rolled = minDmg + (rollRand() % (maxDmg - minDmg + 1));
    const vitDef = Math.floor((players.prog.vit[slot] ?? 1) * 0.8 + derived.def * 0.45);
    finalDmg = Math.max(1, rolled - vitDef);
  }

  // 5. Real Shield Guard: 50% mitigation + up to 45% of remaining damage routed to MP + knockback resistance
  if (isGuarding) {
    finalDmg = Math.max(1, Math.round(finalDmg * 0.5));
    const curSp = players.sp[slot] ?? 0;
    if (curSp > 0) {
      const mpShare = Math.max(1, Math.round(finalDmg * 0.45));
      const mpAbsorbed = Math.min(curSp, mpShare);
      players.sp[slot] = curSp - mpAbsorbed;
      finalDmg = Math.max(0, finalDmg - mpAbsorbed);
    }
  }

  let nextHp = prevHp - finalDmg;
  let flags: number = COMBAT_EVENT_FLAG_BITS.COMBAT_TAGGED;
  if (isCrit) flags |= COMBAT_EVENT_FLAG_BITS.CRITICAL_HIT;
  players.lastCombatTick[slot] = currentTick >>> 0;

  if (nextHp <= 0) {
    nextHp = 0;
    players.dead[slot] = 1;
    players.defending[slot] = 0;
    players.deathTick[slot] = currentTick >>> 0;
    players.castCompleteTick[slot] = 0;
    players.animState[slot] = ENTITY_ANIM_STATE.DEAD;
    flags |= COMBAT_EVENT_FLAG_BITS.PLAYER_DIED;
    monsters.clearAggroForPlayer(slot);
  } else {
    // 6. Real Knockback + HIT animState when unguarded
    players.animState[slot] = ENTITY_ANIM_STATE.HIT;
    players.animUntilTick[slot] = (currentTick + 4) >>> 0;
    if (!isGuarding && finalDmg > 0) {
      const mx = monsters.tx[idx] ?? 0;
      const my = monsters.ty[idx] ?? 0;
      const px = players.tx[slot] ?? 0;
      const py = players.ty[slot] ?? 0;
      const kx = px > mx ? 1 : px < mx ? -1 : 0;
      const ky = py > my ? 1 : py < my ? -1 : 0;
      if (kx !== 0 || ky !== 0) {
        const mMap = monsters.mapId[idx] ?? MAP_ID.NEBULA_OUTPOST;
        const nx = clampTile(px + kx);
        const ny = clampTile(py + ky);
        if (!isSafeTileOnMap(mMap, nx, ny)) {
          players.tx[slot] = nx;
          players.ty[slot] = ny;
          players.targetTx[slot] = nx;
          players.targetTy[slot] = ny;
        }
      }
    }
  }

  players.hp[slot] = nextHp;
  players.dirtyMask[slot] = 1;
  onAttackEvent(monsterId, playerId, -finalDmg, nextHp, flags);
}
