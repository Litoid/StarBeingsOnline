// made by alienGraphs | client/src/net/EntityInterpolator.ts
import { ENTITY_ANIM_STATE, ENTITY_FLAG_BITS, ENTITY_KIND, MAP_SIZE } from '@rpg/shared';
import { isBlockedMapTile } from '../render/TwilightMaps.js';
import type { ClientEntity } from './WorldStateStore.js';

const WALK_TILES_PER_SEC = 4.6;
const RUN_TILES_PER_SEC = 7.4;
const ENTITY_GLIDE_TILES_PER_SEC = 5.4;
const DASH_GLIDE_TILES_PER_SEC = 18.0;
const SHIELD_SPEED_MULT = 0.28;
const HITSTUN_LOCK_MS = 260;
const MIN_MONSTER_SEPARATION = 0.95;

export interface InterpolationState {
  readonly entities: readonly ClientEntity[];
  readonly maxEntities: number;
  readonly selfId: number;
  readonly currentMapId: number;
  readonly playerDead: boolean;
  readonly freezeMode: boolean;
  readonly defendActive: boolean;
  readonly localSprinting: boolean;
  readonly localMoveWx: number;
  readonly localMoveWy: number;
  readonly lastHitAtMs: number;
  readonly dashStartAtMs: number;
  readonly dashDurationMs: number;
  readonly dashFromX: number;
  readonly dashFromY: number;
  readonly dashToX: number;
  readonly dashToY: number;
}

function resolveMonsterSeparation(
  state: InterpolationState,
  x: number,
  y: number,
): { x: number; y: number } {
  let outX = x;
  let outY = y;
  for (let i = 0; i < state.maxEntities; i++) {
    const m = state.entities[i];
    if (!m || !m.active || m.entityId === state.selfId) continue;
    if (m.kind !== ENTITY_KIND.MONSTER || m.hpOrQty <= 0 || m.animState === ENTITY_ANIM_STATE.DEAD) continue;
    const dx = outX - m.renderX;
    const dy = outY - m.renderY;
    const dist = Math.hypot(dx, dy);
    if (dist < MIN_MONSTER_SEPARATION) {
      const nx = dist > 1e-4 ? dx / dist : 1;
      const ny = dist > 1e-4 ? dy / dist : 0;
      outX = m.renderX + nx * MIN_MONSTER_SEPARATION;
      outY = m.renderY + ny * MIN_MONSTER_SEPARATION;
    }
  }
  return {
    x: Math.max(0, Math.min(MAP_SIZE - 1, outX)),
    y: Math.max(0, Math.min(MAP_SIZE - 1, outY)),
  };
}

// ===== SMOOTH CLIENT PREDICTION, HITSTUN LOCK, SHIELD SLOW & MONSTER SEPARATION =====
export function stepEntitiesInterpolation(state: InterpolationState, dtSec: number): void {
  const nowMs = typeof performance !== 'undefined' ? performance.now() : Date.now();
  const isDashing = state.dashStartAtMs > 0 && nowMs - state.dashStartAtMs < state.dashDurationMs;
  const isHitStunned = !state.playerDead && state.lastHitAtMs > 0 && nowMs - state.lastHitAtMs < HITSTUN_LOCK_MS;
  const glideStep = (isDashing ? DASH_GLIDE_TILES_PER_SEC : ENTITY_GLIDE_TILES_PER_SEC) * (state.defendActive ? SHIELD_SPEED_MULT : 1.0) * dtSec;
  const hasLocalMove = !state.playerDead && !state.freezeMode && !isHitStunned && (state.localMoveWx !== 0 || state.localMoveWy !== 0);
  const localBaseSpeed = (state.localSprinting && !state.defendActive) ? RUN_TILES_PER_SEC : WALK_TILES_PER_SEC;
  const localStep = localBaseSpeed * (state.defendActive ? SHIELD_SPEED_MULT : 1.0) * dtSec;
  const pullThreshold = state.localSprinting ? 2.4 : 1.45;

  for (let i = 0; i < state.maxEntities; i++) {
    const ent = state.entities[i];
    if (!ent || !ent.active) continue;

    if (ent.entityId === state.selfId && isDashing) {
      const t = Math.max(0, Math.min(1, (nowMs - state.dashStartAtMs) / state.dashDurationMs));
      const ease = 1 - (1 - t) * (1 - t);
      const sep = resolveMonsterSeparation(
        state,
        state.dashFromX + (state.dashToX - state.dashFromX) * ease,
        state.dashFromY + (state.dashToY - state.dashFromY) * ease,
      );
      ent.renderX = sep.x;
      ent.renderY = sep.y;
      continue;
    }

    if (ent.entityId === state.selfId && isHitStunned) {
      // Freeze player position during hitstun while still preventing monster overlap
      const sep = resolveMonsterSeparation(state, ent.renderX, ent.renderY);
      ent.renderX = sep.x;
      ent.renderY = sep.y;
      continue;
    }

    if (ent.entityId === state.selfId && hasLocalMove) {
      let nextX = Math.max(0, Math.min(MAP_SIZE - 1, ent.renderX + state.localMoveWx * localStep));
      let nextY = Math.max(0, Math.min(MAP_SIZE - 1, ent.renderY + state.localMoveWy * localStep));
      if (!isBlockedMapTile(state.currentMapId, nextX, nextY)) {
        ent.renderX = nextX;
        ent.renderY = nextY;
      } else if (!isBlockedMapTile(state.currentMapId, nextX, ent.renderY)) {
        ent.renderX = nextX;
      } else if (!isBlockedMapTile(state.currentMapId, ent.renderX, nextY)) {
        ent.renderY = nextY;
      }
      const sep = resolveMonsterSeparation(state, ent.renderX, ent.renderY);
      if (!isBlockedMapTile(state.currentMapId, sep.x, sep.y)) {
        ent.renderX = sep.x;
        ent.renderY = sep.y;
      }
      const dx = ent.tx - ent.renderX;
      const dy = ent.ty - ent.renderY;
      const dist = Math.hypot(dx, dy);
      if (dist > 8) {
        ent.renderX = ent.tx;
        ent.renderY = ent.ty;
      } else if (dist > pullThreshold) {
        const pull = Math.min(1, dtSec * 4.5);
        ent.renderX += dx * pull;
        ent.renderY += dy * pull;
      }
      continue;
    }

    const dx = ent.tx - ent.renderX;
    const dy = ent.ty - ent.renderY;
    const dist = Math.hypot(dx, dy);
    const otherSprint = ent.entityId !== state.selfId && (ent.facingAndFlags & ENTITY_FLAG_BITS.SPRINTING) !== 0;
    const step = ent.entityId === state.selfId
      ? glideStep
      : (otherSprint ? RUN_TILES_PER_SEC : ENTITY_GLIDE_TILES_PER_SEC) * dtSec;
    if (dist > 8 || dist <= step || dist < 1e-4) {
      ent.renderX = ent.tx;
      ent.renderY = ent.ty;
    } else {
      const inv = step / dist;
      ent.renderX += dx * inv;
      ent.renderY += dy * inv;
    }

    if (ent.entityId === state.selfId) {
      const sep = resolveMonsterSeparation(state, ent.renderX, ent.renderY);
      if (!isBlockedMapTile(state.currentMapId, sep.x, sep.y)) {
        ent.renderX = sep.x;
        ent.renderY = sep.y;
      }
    }
  }
}
