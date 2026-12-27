// made by alienGraphs | tests/wasd-shortcuts.test.ts
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { WasdController } from '../client/dist/input/WasdController.js';

type Listener = (ev: unknown) => void;

// ===== MINIMAL WINDOW & CLOCK MOCK =====
function installMockWindow(): {
  emit: (type: string, ev: Record<string, unknown>) => void;
  advanceMs: (ms: number) => void;
  cleanup: () => void;
} {
  const listeners = new Map<string, Listener[]>();
  let nowVal = 1000;
  const origWindow = (globalThis as { window?: unknown }).window;
  const origPerf = globalThis.performance;

  const mockWindow = {
    addEventListener(type: string, fn: Listener) {
      const list = listeners.get(type) ?? [];
      list.push(fn);
      listeners.set(type, list);
    },
    removeEventListener(type: string, fn: Listener) {
      const list = listeners.get(type);
      if (!list) return;
      const idx = list.indexOf(fn);
      if (idx >= 0) list.splice(idx, 1);
    },
    setInterval() { return 1; },
    clearInterval() {},
  };

  Object.defineProperty(globalThis, 'window', { value: mockWindow, configurable: true, writable: true });
  Object.defineProperty(globalThis, 'performance', {
    value: { now: () => nowVal },
    configurable: true,
    writable: true,
  });

  const emit = (type: string, ev: Record<string, unknown>): void => {
    const full = {
      code: '',
      key: '',
      repeat: false,
      ctrlKey: false,
      altKey: false,
      metaKey: false,
      target: { tagName: 'CANVAS' },
      preventDefault() {},
      ...ev,
    };
    const list = listeners.get(type) ?? [];
    for (const fn of list) fn(full);
  };

  return {
    emit,
    advanceMs(ms: number) { nowVal += ms; },
    cleanup() {
      if (origWindow === undefined) delete (globalThis as { window?: unknown }).window;
      else Object.defineProperty(globalThis, 'window', { value: origWindow, configurable: true, writable: true });
      Object.defineProperty(globalThis, 'performance', { value: origPerf, configurable: true, writable: true });
    },
  };
}

// ===== WASD SHORTCUTS, DEBOUNCE, SHIELD & SPRINT TESTS =====
describe('WasdController shortcuts, debounce, shield, and double-tap sprint', () => {
  it('fires K/B/C/T/L once per press and suppresses duplicates/bounce', () => {
    const env = installMockWindow();
    const counts = { bag: 0, stats: 0, skills: 0, emotes: 0, quests: 0, esc: 0 };
    const defends: boolean[] = [];

    const wasd = new WasdController({
      onMoveVector: () => {},
      onWarpDash: () => {},
      onSetDefend: (a) => defends.push(a),
      onSpellSlot: () => {},
      onUseHpPotion: () => {},
      onUseMpPotion: () => {},
      onInteract: () => {},
      onToggleBag: () => { counts.bag += 1; },
      onToggleStats: () => { counts.stats += 1; },
      onToggleSpellbook: () => { counts.skills += 1; },
      onToggleEmotes: () => { counts.emotes += 1; },
      onToggleQuests: () => { counts.quests += 1; },
      onEscape: () => { counts.esc += 1; },
    });
    wasd.attach();

    try {
      for (const code of ['KeyK', 'KeyB', 'KeyC', 'KeyT', 'KeyL']) {
        env.emit('keydown', { code });
        env.emit('keydown', { code }); // duplicate before keyup (wasDown)
        env.emit('keyup', { code });
        env.advanceMs(30);
        env.emit('keydown', { code }); // bounce < 75ms
        env.emit('keyup', { code });
        env.advanceMs(120);
      }
      assert.deepEqual(counts, { bag: 1, stats: 1, skills: 1, emotes: 1, quests: 1, esc: 0 });

      // Fallback when code is empty string
      env.emit('keydown', { code: '', key: 'k' });
      env.emit('keyup', { code: '', key: 'k' });
      assert.equal(counts.skills, 2);

      // Escape fires once per distinct press (>80ms gap)
      env.emit('keydown', { code: 'Escape', key: 'Escape' });
      env.emit('keyup', { code: 'Escape', key: 'Escape' });
      env.advanceMs(20);
      env.emit('keydown', { code: 'Escape', key: 'Escape' });
      env.emit('keyup', { code: 'Escape', key: 'Escape' });
      assert.equal(counts.esc, 1);
      env.advanceMs(100);
      env.emit('keydown', { code: 'Escape', key: 'Escape' });
      env.emit('keyup', { code: 'Escape', key: 'Escape' });
      assert.equal(counts.esc, 2);

      // ControlLeft Shield Guard down/up
      env.emit('keydown', { code: 'ControlLeft', key: 'Control', ctrlKey: true });
      env.emit('keyup', { code: 'ControlLeft', key: 'Control' });
      assert.deepEqual(defends, [true, false]);

      // Double-tap KeyD triggers running, releasing clears it
      env.emit('keydown', { code: 'KeyD', key: 'd' });
      env.emit('keyup', { code: 'KeyD', key: 'd' });
      env.advanceMs(150);
      env.emit('keydown', { code: 'KeyD', key: 'd' });
      assert.equal(wasd.isRunning(), true);
      env.emit('keyup', { code: 'KeyD', key: 'd' });
      assert.equal(wasd.isRunning(), false);
    } finally {
      wasd.detach();
      env.cleanup();
    }
  });
});
