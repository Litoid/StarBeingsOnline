// made by alienGraphs | client/src/render/SceneInput.ts
import { isMobileMode } from '../input/InputMode.js';
import type { ClientEntity } from '../net/WorldStateStore.js';
import type { IsoProjection, TileCoord } from './IsoProjection.js';
import type { SpellVfx3D } from './SpellVfx3D.js';

export interface SceneInputCallbacks {
  onResize: () => void;
  onTap: (sx: number, sy: number, tile: TileCoord, entity: ClientEntity | null, tapCount: 1 | 2) => void;
  hitTestEntity: (sx: number, sy: number) => ClientEntity | null;
  isAimingSpell?: () => boolean;
  onAimMove?: (tx: number, ty: number) => void;
  onAimConfirm?: (sx: number, sy: number, tile: TileCoord, entity: ClientEntity | null) => void;
  onCancelAim?: () => void;
  onFloatDpadStart?: (pointerId: number, clientX: number, clientY: number) => void;
  onFloatDpadMove?: (pointerId: number, clientX: number, clientY: number) => void;
  onFloatDpadEnd?: (pointerId: number) => void;
}

const DOUBLE_TAP_WINDOW_MS = 320;
const DOUBLE_TAP_MAX_DIST_PX = 32;
const HOLD_MOVE_INTERVAL_MS = 140;

// ===== SCENE INPUT (DESKTOP DIRECT-CLICK + HOLD-MOVE / MOBILE FLOATING D-PAD + PINCH) =====
export function bindSceneInputs(
  canvas: HTMLCanvasElement,
  proj: IsoProjection,
  vfx: SpellVfx3D,
  callbacks: SceneInputCallbacks,
): void {
  let rightDragging = false;
  let rightMoved = false;
  let lastDragX = 0;
  const activePointers = new Map<number, { x: number; y: number }>();
  let pointerDownPos: { x: number; y: number } | null = null;
  let pointerDownClient = { x: 0, y: 0 };
  let pointerMoved = false;
  let aimHolding = false;
  let leftHoldMoveActive = false;
  let holdMoveLastMs = 0;
  let holdCursor = { sx: 0, sy: 0 };
  let lastPinchDist = 0;
  let lastTwoFingerX = 0;
  let lastTapAtMs = 0;
  let lastTapX = 0;
  let lastTapY = 0;
  let floatDpadPointerId: number | null = null;
  let floatDpadActive = false;

  const endFloatDpad = (): void => {
    if (floatDpadPointerId !== null) {
      const pid = floatDpadPointerId;
      floatDpadPointerId = null;
      floatDpadActive = false;
      callbacks.onFloatDpadEnd?.(pid);
    }
  };

  window.addEventListener('resize', () => callbacks.onResize());
  canvas.addEventListener('contextmenu', (ev) => ev.preventDefault());

  canvas.addEventListener('wheel', (ev) => {
    ev.preventDefault();
    proj.zoomBy(ev.deltaY > 0 ? 0.92 : 1.09);
  }, { passive: false });

  // Diablo-style continuous hold-to-move interval for desktop left mouse button
  window.setInterval(() => {
    if (!leftHoldMoveActive || isMobileMode() || callbacks.isAimingSpell?.()) return;
    const now = performance.now();
    if (now - holdMoveLastMs < HOLD_MOVE_INTERVAL_MS) return;
    holdMoveLastMs = now;
    const tile = proj.screenToClampedTile(holdCursor.sx, holdCursor.sy);
    callbacks.onTap(holdCursor.sx, holdCursor.sy, tile, null, 2);
  }, 60);

  canvas.addEventListener('pointerdown', (ev) => {
    const rect = canvas.getBoundingClientRect();
    const sx = ev.clientX - rect.left;
    const sy = ev.clientY - rect.top;
    if (ev.button === 2) {
      rightDragging = true;
      rightMoved = false;
      lastDragX = sx;
      return;
    }
    canvas.setPointerCapture(ev.pointerId);
    activePointers.set(ev.pointerId, { x: sx, y: sy });
    holdCursor = { sx, sy };

    if (activePointers.size === 1) {
      pointerDownPos = { x: sx, y: sy };
      pointerDownClient = { x: ev.clientX, y: ev.clientY };
      pointerMoved = false;
      const isMouseDesktop = ev.pointerType === 'mouse' && !isMobileMode();
      if (callbacks.isAimingSpell?.()) {
        aimHolding = true;
        const tile = proj.screenToClampedTile(sx, sy);
        vfx.setHoverTile(tile.tx, tile.ty);
        callbacks.onAimMove?.(tile.tx, tile.ty);
      } else if (isMouseDesktop) {
        const entity = callbacks.hitTestEntity(sx, sy);
        if (!entity) {
          leftHoldMoveActive = true;
          holdMoveLastMs = performance.now();
          const tile = proj.screenToClampedTile(sx, sy);
          callbacks.onTap(sx, sy, tile, null, 2);
        }
      } else if (isMobileMode() && sx < rect.width * 0.48 && callbacks.onFloatDpadStart) {
        // Spawn floating left D-pad immediately on open ground; delay if tapping an entity so quick taps still work
        floatDpadPointerId = ev.pointerId;
        const entity = callbacks.hitTestEntity(sx, sy);
        if (!entity) {
          floatDpadActive = true;
          callbacks.onFloatDpadStart(ev.pointerId, ev.clientX, ev.clientY);
        } else {
          floatDpadActive = false;
        }
      }
    } else if (activePointers.size === 2) {
      endFloatDpad();
      aimHolding = false;
      leftHoldMoveActive = false;
      pointerMoved = true;
      const pts = Array.from(activePointers.values());
      lastPinchDist = Math.hypot(pts[1]!.x - pts[0]!.x, pts[1]!.y - pts[0]!.y);
      lastTwoFingerX = (pts[0]!.x + pts[1]!.x) * 0.5;
    }
  });

  canvas.addEventListener('pointermove', (ev) => {
    const rect = canvas.getBoundingClientRect();
    const sx = ev.clientX - rect.left;
    const sy = ev.clientY - rect.top;
    holdCursor = { sx, sy };

    if (rightDragging) {
      const dx = sx - lastDragX;
      if (Math.abs(dx) > 2) rightMoved = true;
      proj.orbitYaw(dx * -0.008);
      lastDragX = sx;
      return;
    }

    if (activePointers.has(ev.pointerId)) {
      activePointers.set(ev.pointerId, { x: sx, y: sy });
      if (activePointers.size === 2) {
        const pts = Array.from(activePointers.values());
        const dist = Math.hypot(pts[1]!.x - pts[0]!.x, pts[1]!.y - pts[0]!.y);
        const midX = (pts[0]!.x + pts[1]!.x) * 0.5;
        if (lastPinchDist > 8) proj.zoomBy(dist / lastPinchDist);
        proj.orbitYaw((midX - lastTwoFingerX) * -0.008);
        lastPinchDist = dist;
        lastTwoFingerX = midX;
        return;
      }
      if (aimHolding) {
        const tile = proj.screenToClampedTile(sx, sy);
        vfx.setHoverTile(tile.tx, tile.ty);
        callbacks.onAimMove?.(tile.tx, tile.ty);
        return;
      }
      if (ev.pointerId === floatDpadPointerId) {
        const movedDist = pointerDownPos ? Math.hypot(sx - pointerDownPos.x, sy - pointerDownPos.y) : 0;
        if (!floatDpadActive && movedDist > 8) {
          floatDpadActive = true;
          callbacks.onFloatDpadStart?.(ev.pointerId, pointerDownClient.x, pointerDownClient.y);
        }
        if (movedDist > 8) pointerMoved = true;
        if (floatDpadActive) {
          callbacks.onFloatDpadMove?.(ev.pointerId, ev.clientX, ev.clientY);
          return;
        }
      }
      if (pointerDownPos && Math.hypot(sx - pointerDownPos.x, sy - pointerDownPos.y) > 8) {
        pointerMoved = true;
      }
    }

    const hovered = proj.screenToTile(sx, sy);
    if (hovered) {
      vfx.setHoverTile(hovered.tx, hovered.ty);
      callbacks.onAimMove?.(hovered.tx, hovered.ty);
    } else {
      vfx.setHoverTile(-1, -1);
    }
  });

  const endPointer = (ev: PointerEvent): void => {
    if (ev.button === 2) {
      if (!rightMoved) callbacks.onCancelAim?.();
      rightDragging = false;
      return;
    }
    leftHoldMoveActive = false;
    if (ev.pointerId === floatDpadPointerId) endFloatDpad();
    const rect = canvas.getBoundingClientRect();
    const sx = ev.clientX - rect.left;
    const sy = ev.clientY - rect.top;
    const wasAimHold = aimHolding && activePointers.size === 1;
    const wasSingleTap = activePointers.size === 1 && !pointerMoved;
    activePointers.delete(ev.pointerId);

    if (wasAimHold) {
      aimHolding = false;
      pointerDownPos = null;
      pointerMoved = false;
      if (ev.type === 'pointerup') {
        const under = document.elementFromPoint(ev.clientX, ev.clientY);
        if (under && under.closest('#btn-cancel-cast')) {
          callbacks.onCancelAim?.();
          return;
        }
        const tile = proj.screenToClampedTile(sx, sy);
        const entity = callbacks.hitTestEntity(sx, sy);
        callbacks.onAimConfirm?.(sx, sy, tile, entity);
      }
      return;
    }

    if (wasSingleTap) {
      const tile = proj.screenToClampedTile(sx, sy);
      const entity = callbacks.hitTestEntity(sx, sy);
      const isMouseDesktop = ev.pointerType === 'mouse' && !isMobileMode();
      if (isMouseDesktop) {
        if (entity) callbacks.onTap(sx, sy, tile, entity, 2);
        return;
      }
      const now = performance.now();
      const isDouble =
        now - lastTapAtMs <= DOUBLE_TAP_WINDOW_MS &&
        Math.hypot(sx - lastTapX, sy - lastTapY) <= DOUBLE_TAP_MAX_DIST_PX;
      lastTapAtMs = isDouble ? 0 : now;
      lastTapX = sx;
      lastTapY = sy;
      callbacks.onTap(sx, sy, tile, entity, isDouble ? 2 : 1);
    }
    if (activePointers.size === 0) {
      endFloatDpad();
      aimHolding = false;
      pointerDownPos = null;
      pointerMoved = false;
      lastPinchDist = 0;
    }
  };

  canvas.addEventListener('pointerup', endPointer);
  canvas.addEventListener('pointercancel', endPointer);
}
