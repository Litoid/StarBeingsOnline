// made by alienGraphs | client/src/input/WasdController.ts

// ===== CALLBACK CONTRACT =====
export interface WasdCallbacks {
  onMoveVector: (dx: number, dy: number, sprinting: boolean) => void;
  onWarpDash: () => void;
  onJump?: () => void;
  onSetDefend?: (active: boolean) => void;
  onSpellSlot: (slotIndex: number) => void;
  onUseHpPotion: () => void;
  onUseMpPotion: () => void;
  onInteract: () => void;
  onToggleBag: () => void;
  onToggleStats: () => void;
  onToggleSpellbook: () => void;
  onToggleEmotes?: () => void;
  onToggleQuests?: () => void;
  onEscape: () => void;
}

const MOVE_KEYS = new Set([
  'KeyW', 'KeyA', 'KeyS', 'KeyD',
  'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight',
]);
const CTRL_BLOCKED_KEYS = new Set([
  'KeyW', 'KeyA', 'KeyS', 'KeyD', 'KeyQ', 'KeyE', 'KeyF', 'KeyR',
  'KeyB', 'KeyC', 'KeyK', 'KeyL', 'KeyT', 'KeyV',
  'Digit1', 'Digit2', 'Digit3', 'Digit4', 'Digit5',
]);
const DOUBLE_TAP_RUN_MS = 280;
const TOGGLE_DEBOUNCE_MS = 75;

function resolveKeyCode(ev: KeyboardEvent): string {
  if (ev.code && ev.code.length > 0) return ev.code;
  const k = ev.key;
  if (!k) return '';
  if (k.length === 1) {
    if (k === ' ') return 'Space';
    const up = k.toUpperCase();
    if (up >= 'A' && up <= 'Z') return `Key${up}`;
    if (k >= '0' && k <= '9') return `Digit${k}`;
  }
  if (k === 'Control') return 'ControlLeft';
  if (k === 'Shift') return 'ShiftLeft';
  return k;
}

// ===== WASD, DOUBLE-TAP RUN, CTRL/V SHIELD (WITH CHROME SHORTCUT GUARD) =====
export class WasdController {
  private readonly callbacks: WasdCallbacks;
  private readonly pressed = new Set<string>();
  private readonly lastTapMs = new Map<string, number>();
  private readonly lastToggleMs = new Map<string, number>();
  private joyDx = 0;
  private joyDy = 0;
  private kbRunning = false;
  private guarding = false;
  private moveTimer = 0;
  private boundDown: ((ev: KeyboardEvent) => void) | null = null;
  private boundUp: ((ev: KeyboardEvent) => void) | null = null;
  private boundBlur: (() => void) | null = null;

  constructor(callbacks: WasdCallbacks) {
    this.callbacks = callbacks;
  }

  setJoystickVector(dx: number, dy: number): void {
    this.joyDx = Math.max(-1, Math.min(1, dx));
    this.joyDy = Math.max(-1, Math.min(1, dy));
  }

  isRunning(): boolean {
    return this.kbRunning;
  }

  private hasAnyMoveKey(): boolean {
    for (const k of MOVE_KEYS) {
      if (this.pressed.has(k)) return true;
    }
    return false;
  }

  private canToggle(code: string): boolean {
    const now = performance.now();
    const prev = this.lastToggleMs.get(code) ?? -9999;
    if (now - prev < TOGGLE_DEBOUNCE_MS) return false;
    this.lastToggleMs.set(code, now);
    return true;
  }

  getMoveVector(): { dx: number; dy: number } {
    let dx = this.joyDx;
    let dy = this.joyDy;
    if (this.pressed.has('KeyA') || this.pressed.has('ArrowLeft')) dx -= 1;
    if (this.pressed.has('KeyD') || this.pressed.has('ArrowRight')) dx += 1;
    if (this.pressed.has('KeyW') || this.pressed.has('ArrowUp')) dy -= 1;
    if (this.pressed.has('KeyS') || this.pressed.has('ArrowDown')) dy += 1;
    const len = Math.hypot(dx, dy);
    if (len > 1) {
      dx /= len;
      dy /= len;
    }
    return { dx, dy };
  }

  attach(): void {
    if (this.boundDown) return;

    this.boundDown = (ev: KeyboardEvent): void => {
      const code = resolveKeyCode(ev);
      if (!code) return;
      const target = ev.target as HTMLElement | null;
      const inInput = !!target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA');
      if (inInput) {
        if (code === 'Escape' && this.canToggle(code)) this.callbacks.onEscape();
        return;
      }

      // Block browser shortcuts (Ctrl+D bookmark, Ctrl+S save, Ctrl+A select all, etc.) when game has focus
      if (ev.ctrlKey && CTRL_BLOCKED_KEYS.has(code)) {
        ev.preventDefault();
      }

      const wasDown = this.pressed.has(code);
      this.pressed.add(code);

      if (ev.repeat || wasDown) return;

      if (MOVE_KEYS.has(code)) {
        const now = performance.now();
        const prev = this.lastTapMs.get(code) ?? 0;
        if (now - prev <= DOUBLE_TAP_RUN_MS && !this.guarding) {
          this.kbRunning = true;
          this.lastTapMs.set(code, 0);
        } else {
          this.lastTapMs.set(code, now);
        }
        return;
      }

      // Hold Control or V = Shield Guard
      if (code === 'ControlLeft' || code === 'ControlRight' || code === 'KeyV') {
        ev.preventDefault();
        if (!this.guarding) {
          this.guarding = true;
          this.kbRunning = false;
          this.callbacks.onSetDefend?.(true);
        }
        return;
      }

      if (code === 'ShiftLeft' || code === 'ShiftRight') {
        ev.preventDefault();
        this.callbacks.onWarpDash();
        return;
      }
      if (code === 'Space') {
        ev.preventDefault();
        this.callbacks.onJump?.();
        return;
      }
      if (code === 'Escape') {
        ev.preventDefault();
        if (this.canToggle(code)) this.callbacks.onEscape();
        return;
      }

      if (ev.ctrlKey || ev.altKey || ev.metaKey) return;

      if (code === 'Digit1') {
        this.callbacks.onSpellSlot(0);
      } else if (code === 'Digit2') {
        this.callbacks.onSpellSlot(1);
      } else if (code === 'Digit3') {
        this.callbacks.onSpellSlot(2);
      } else if (code === 'Digit4') {
        this.callbacks.onSpellSlot(3);
      } else if (code === 'Digit5') {
        this.callbacks.onSpellSlot(4);
      } else if (code === 'KeyQ') {
        this.callbacks.onUseHpPotion();
      } else if (code === 'KeyE') {
        this.callbacks.onUseMpPotion();
      } else if (code === 'KeyF') {
        this.callbacks.onInteract();
      } else if (code === 'Tab' || code === 'KeyB' || code === 'KeyI') {
        ev.preventDefault();
        if (this.canToggle('Bag')) this.callbacks.onToggleBag();
      } else if (code === 'KeyC') {
        if (this.canToggle(code)) this.callbacks.onToggleStats();
      } else if (code === 'KeyK') {
        if (this.canToggle(code)) this.callbacks.onToggleSpellbook();
      } else if (code === 'KeyL') {
        if (this.canToggle(code)) this.callbacks.onToggleEmotes?.();
      } else if (code === 'KeyT') {
        if (this.canToggle(code)) this.callbacks.onToggleQuests?.();
      }
    };

    this.boundUp = (ev: KeyboardEvent): void => {
      const code = resolveKeyCode(ev);
      this.pressed.delete(code);
      if (MOVE_KEYS.has(code) && !this.hasAnyMoveKey()) {
        this.kbRunning = false;
      }
      if ((code === 'ControlLeft' || code === 'ControlRight' || code === 'KeyV') && this.guarding) {
        if (!this.pressed.has('ControlLeft') && !this.pressed.has('ControlRight') && !this.pressed.has('KeyV')) {
          this.guarding = false;
          this.callbacks.onSetDefend?.(false);
        }
      }
    };

    this.boundBlur = (): void => {
      this.pressed.clear();
      this.kbRunning = false;
      this.joyDx = 0;
      this.joyDy = 0;
      if (this.guarding) {
        this.guarding = false;
        this.callbacks.onSetDefend?.(false);
      }
    };

    window.addEventListener('keydown', this.boundDown, { capture: true });
    window.addEventListener('keyup', this.boundUp, { capture: true });
    window.addEventListener('blur', this.boundBlur);

    this.moveTimer = window.setInterval(() => {
      const vec = this.getMoveVector();
      if (Math.hypot(vec.dx, vec.dy) > 0.15) {
        this.callbacks.onMoveVector(vec.dx, vec.dy, this.kbRunning && !this.guarding);
      }
    }, 100);
  }

  detach(): void {
    if (this.boundDown) { window.removeEventListener('keydown', this.boundDown, { capture: true }); this.boundDown = null; }
    if (this.boundUp) { window.removeEventListener('keyup', this.boundUp, { capture: true }); this.boundUp = null; }
    if (this.boundBlur) { window.removeEventListener('blur', this.boundBlur); this.boundBlur = null; }
    if (this.moveTimer !== 0) { window.clearInterval(this.moveTimer); this.moveTimer = 0; }
    this.pressed.clear();
    this.lastToggleMs.clear();
    this.kbRunning = false;
    this.guarding = false;
  }
}
