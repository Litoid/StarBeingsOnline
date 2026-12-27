// made by alienGraphs | server/src/world/CombatDamageMath.ts
import { ITEM_ID, ITEM_RARITY, MONSTER_ARCHETYPE } from '@rpg/shared';

// ===== MONSTER STATS & LOOT TABLES =====
export interface MonsterCombatStats {
  readonly vitDef: number;
  readonly flee: number;
  readonly luckyPct: number;
}

export const GEAR_DROPS: readonly number[] = [
  ITEM_ID.NOVICE_KNIFE,
  ITEM_ID.APPRENTICE_STAFF,
  ITEM_ID.STARWOOD_STAFF,
  ITEM_ID.HUNTER_BOW,
  ITEM_ID.COTTON_SHIRT,
  ITEM_ID.ASTRAL_COAT,
  ITEM_ID.RUNE_CIRCLET,
  ITEM_ID.COMET_HAT,
  ITEM_ID.STAR_RING,
];

export function getMonsterCombatStats(arch: number): MonsterCombatStats {
  if (arch === MONSTER_ARCHETYPE.VOID_WEAVER) return { vitDef: 10, flee: 26, luckyPct: 5 };
  if (arch === MONSTER_ARCHETYPE.HIVE_POD) return { vitDef: 8, flee: 6, luckyPct: 1 };
  if (arch === MONSTER_ARCHETYPE.GUNNER) return { vitDef: 4, flee: 22, luckyPct: 4 };
  if (arch === MONSTER_ARCHETYPE.CRAWLER) return { vitDef: 5, flee: 18, luckyPct: 3 };
  return { vitDef: 2, flee: 12, luckyPct: 2 };
}

// ===== DAMAGE & DROP ROLL HELPERS =====
export function rollMonsterDamage(
  isCrit: boolean,
  baseDamage: number,
  vitDef: number,
  nextRand: () => number,
): number {
  if (isCrit) {
    return Math.max(2, Math.round(baseDamage * 1.45));
  }
  const minDmg = Math.max(1, Math.round(baseDamage * 0.78));
  const maxDmg = Math.max(minDmg + 2, Math.round(baseDamage * 1.22));
  const rolled = minDmg + (nextRand() % (maxDmg - minDmg + 1));
  return Math.max(1, rolled - vitDef);
}

export function rollMonsterDrop(
  arch: number,
  nextRand: () => number,
): { itemId: number; rarity: number } {
  const roll = nextRand() % 100;
  if (arch === MONSTER_ARCHETYPE.VOID_WEAVER || roll < 18) {
    const itemId = GEAR_DROPS[nextRand() % GEAR_DROPS.length] ?? ITEM_ID.NOVICE_KNIFE;
    const rarity =
      arch === MONSTER_ARCHETYPE.VOID_WEAVER
        ? ITEM_RARITY.PURPLE
        : roll < 4
          ? ITEM_RARITY.GOLD
          : ITEM_RARITY.BLUE;
    return { itemId, rarity };
  }
  if (roll < 38) {
    return {
      itemId: roll < 28 ? ITEM_ID.RED_POTION : ITEM_ID.MANA_CELL,
      rarity: ITEM_RARITY.WHITE,
    };
  }
  return { itemId: ITEM_ID.JELLOPY, rarity: ITEM_RARITY.WHITE };
}
