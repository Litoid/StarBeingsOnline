// made by alienGraphs | client/src/render/GraphicsConfig.ts
// Deterministic SEED, LEVEL 0-9 switch (Alt+0..9), Day/Evening/Night mood, Fast mode, and 3D/Pixel hero mode.

export type LightingMood = 'day' | 'evening' | 'night';
export type HeroVisualMode = '3d' | 'pixel';

export interface GraphicsState {
  level: number;
  mood: LightingMood;
  fastMode: boolean;
  heroMode: HeroVisualMode;
  seed: number;
  frozenTimeSec: number | null;
}

export type GraphicsListener = (state: Readonly<GraphicsState>) => void;

const STORAGE_KEY = 'sbo_graphics_v1';
const DEFAULT_SEED = 1337;

// ===== DETERMINISTIC SEEDED PRNG (MULBERRY32) =====
export function createSeededRng(seed: number): () => number {
  let state = (seed >>> 0) || DEFAULT_SEED;
  return (): number => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// ===== CAPTURE & PRESERVE-BUFFER DETECTION =====
export function shouldPreserveDrawingBuffer(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    const params = new URLSearchParams(window.location.search);
    return params.get('qa') === '1' || params.get('capture') === '1';
  } catch {
    return false;
  }
}

function clampLevel(v: number): number {
  if (!Number.isFinite(v)) return 0;
  return Math.max(0, Math.min(9, Math.round(v)));
}

function parseMood(raw: string | null | undefined): LightingMood | null {
  if (raw === 'day' || raw === 'evening' || raw === 'night') return raw;
  return null;
}

function parseHeroMode(raw: string | null | undefined): HeroVisualMode | null {
  if (raw === '3d' || raw === 'pixel') return raw;
  return null;
}

// ===== CENTRAL GRAPHICS & MOOD CONTROLLER =====
export class GraphicsConfig {
  private readonly state: GraphicsState;
  private readonly listeners = new Set<GraphicsListener>();
  private readonly persistEnabled: boolean;
  private keydownHandler: ((ev: KeyboardEvent) => void) | null = null;

  constructor() {
    const params = typeof window !== 'undefined' ? new URLSearchParams(window.location.search) : null;
    const isCapture = params?.get('capture') === '1';
    this.persistEnabled = !isCapture;

    const saved = this.persistEnabled ? this.loadSaved() : null;
    const autoFast =
      typeof window !== 'undefined' &&
      window.innerWidth <= 480 &&
      typeof navigator !== 'undefined' &&
      (navigator.hardwareConcurrency ?? 4) <= 4;

    const urlLevel = params?.get('level');
    const urlMood = parseMood(params?.get('mood'));
    const urlHero = parseHeroMode(params?.get('hero'));
    const urlFast = params?.get('fast');
    const urlSeed = params?.get('seed');
    const urlFreeze = params?.get('freeze');

    const parsedFreeze = urlFreeze !== null && urlFreeze !== '' ? Number(urlFreeze) : NaN;

    this.state = {
      level: urlLevel !== null ? clampLevel(Number(urlLevel)) : (saved?.level ?? 3),
      mood: urlMood ?? saved?.mood ?? 'day',
      fastMode: urlFast !== null ? urlFast === '1' || urlFast === 'true' : (saved?.fastMode ?? autoFast),
      heroMode: urlHero ?? saved?.heroMode ?? '3d',
      seed: urlSeed !== null && Number.isFinite(Number(urlSeed)) ? (Number(urlSeed) >>> 0) : DEFAULT_SEED,
      frozenTimeSec: Number.isFinite(parsedFreeze) && parsedFreeze >= 0 ? parsedFreeze : null,
    };
  }

  getState(): Readonly<GraphicsState> {
    return this.state;
  }

  get level(): number { return this.state.level; }
  get mood(): LightingMood { return this.state.mood; }
  get fastMode(): boolean { return this.state.fastMode; }
  get heroMode(): HeroVisualMode { return this.state.heroMode; }
  get seed(): number { return this.state.seed; }
  get frozenTimeSec(): number | null { return this.state.frozenTimeSec; }

  setLevel(level: number): void {
    const next = clampLevel(level);
    if (this.state.level === next) return;
    this.state.level = next;
    this.emit();
  }

  setMood(mood: LightingMood): void {
    if (this.state.mood === mood) return;
    this.state.mood = mood;
    this.emit();
  }

  setFastMode(fastMode: boolean): void {
    if (this.state.fastMode === fastMode) return;
    this.state.fastMode = fastMode;
    this.emit();
  }

  setHeroMode(heroMode: HeroVisualMode): void {
    if (this.state.heroMode === heroMode) return;
    this.state.heroMode = heroMode;
    this.emit();
  }

  setFrozenTime(sec: number | null): void {
    this.state.frozenTimeSec = sec !== null && Number.isFinite(sec) && sec >= 0 ? sec : null;
  }

  subscribe(listener: GraphicsListener): () => void {
    this.listeners.add(listener);
    return () => { this.listeners.delete(listener); };
  }

  // Alt+0..9 switches LEVEL 0-9 live without colliding with 1-4 spell hotkeys
  attachHotkeys(): void {
    if (typeof window === 'undefined' || this.keydownHandler) return;
    this.keydownHandler = (ev: KeyboardEvent): void => {
      if (!ev.altKey || ev.ctrlKey || ev.metaKey) return;
      const target = ev.target as HTMLElement | null;
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable)) return;
      if (ev.code.startsWith('Digit') && ev.code.length === 6) {
        const digit = Number(ev.code.charAt(5));
        if (digit >= 0 && digit <= 9) {
          ev.preventDefault();
          this.setLevel(digit);
        }
      }
    };
    window.addEventListener('keydown', this.keydownHandler);
  }

  detachHotkeys(): void {
    if (typeof window !== 'undefined' && this.keydownHandler) {
      window.removeEventListener('keydown', this.keydownHandler);
      this.keydownHandler = null;
    }
  }

  private emit(): void {
    if (this.persistEnabled) this.save();
    for (const fn of this.listeners) fn(this.state);
  }

  private loadSaved(): Partial<GraphicsState> | null {
    if (typeof window === 'undefined') return null;
    try {
      const raw = window.localStorage.getItem(STORAGE_KEY);
      if (!raw) return null;
      const parsed = JSON.parse(raw) as Partial<GraphicsState>;
      return {
        level: typeof parsed.level === 'number' ? clampLevel(parsed.level) : undefined,
        mood: parseMood(parsed.mood) ?? undefined,
        fastMode: typeof parsed.fastMode === 'boolean' ? parsed.fastMode : undefined,
        heroMode: parseHeroMode(parsed.heroMode) ?? undefined,
      };
    } catch {
      return null;
    }
  }

  private save(): void {
    if (typeof window === 'undefined') return;
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify({
        level: this.state.level,
        mood: this.state.mood,
        fastMode: this.state.fastMode,
        heroMode: this.state.heroMode,
      }));
    } catch {
      /* storage unavailable */
    }
  }
}
