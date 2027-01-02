// made by alienGraphs | client/src/ui/SettingsGraphicsPanel.ts
// Compact collapsible Graphics & Mood drawer mounted inside the Settings modal.
import type { GraphicsState, HeroVisualMode, LightingMood } from '../render/GraphicsConfig.js';

export interface GraphicsUiCallbacks {
  getGraphicsState?: () => Readonly<GraphicsState>;
  onSetGraphicsLevel?: (level: number) => void;
  onSetGraphicsMood?: (mood: LightingMood) => void;
  onSetGraphicsFast?: (fast: boolean) => void;
  onSetHeroMode?: (mode: HeroVisualMode) => void;
}

export interface GraphicsPanelHandle {
  root: HTMLDetailsElement;
  sync: (state: Readonly<GraphicsState>) => void;
}

const MOODS: readonly { id: LightingMood; label: string }[] = [
  { id: 'day', label: '☀ Day' },
  { id: 'evening', label: '🌇 Eve' },
  { id: 'night', label: '🌙 Night' },
];

// ===== COLLAPSIBLE GRAPHICS & MOOD DRAWER =====
export function buildSettingsGraphicsPanel(cb: GraphicsUiCallbacks): GraphicsPanelHandle {
  const details = document.createElement('details');
  details.id = 'ro-graphics-drawer';
  details.className = 'spark-gfx-drawer';

  const summary = document.createElement('summary');
  summary.className = 'spark-gfx-summary';
  const summaryTitle = document.createElement('span');
  summaryTitle.textContent = '✨ Graphics & Mood';
  const summaryBadge = document.createElement('span');
  summaryBadge.className = 'spark-gfx-badge';
  summaryBadge.textContent = 'L0 · 3D';
  summary.append(summaryTitle, summaryBadge);

  const inner = document.createElement('div');
  inner.className = 'spark-gfx-body';

  // LEVEL 0-9 Stepper + Quick Grid
  const lvlRow = document.createElement('div');
  lvlRow.className = 'spark-gfx-row';
  const lvlLabel = document.createElement('span');
  lvlLabel.className = 'spark-gfx-lbl';
  lvlLabel.textContent = 'Realism (Alt+0..9)';
  const lvlStep = document.createElement('div');
  lvlStep.className = 'spark-gfx-pills';
  const btnMinus = document.createElement('button');
  btnMinus.type = 'button';
  btnMinus.className = 'ro-btn spark-gfx-pill';
  btnMinus.textContent = '−';
  const lvlVal = document.createElement('span');
  lvlVal.id = 'gfx-level-val';
  lvlVal.className = 'spark-gfx-val';
  lvlVal.textContent = 'L0';
  const btnPlus = document.createElement('button');
  btnPlus.type = 'button';
  btnPlus.className = 'ro-btn spark-gfx-pill';
  btnPlus.textContent = '+';
  lvlStep.append(btnMinus, lvlVal, btnPlus);
  lvlRow.append(lvlLabel, lvlStep);

  let currentLevel = 0;
  let currentFast = false;
  btnMinus.addEventListener('click', () => cb.onSetGraphicsLevel?.(Math.max(0, currentLevel - 1)));
  btnPlus.addEventListener('click', () => cb.onSetGraphicsLevel?.(Math.min(9, currentLevel + 1)));

  // Lighting Mood Pills
  const moodRow = document.createElement('div');
  moodRow.className = 'spark-gfx-row';
  const moodLabel = document.createElement('span');
  moodLabel.className = 'spark-gfx-lbl';
  moodLabel.textContent = 'Mood';
  const moodPills = document.createElement('div');
  moodPills.className = 'spark-gfx-pills';
  const moodBtns = new Map<LightingMood, HTMLButtonElement>();
  for (const m of MOODS) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.id = `btn-mood-${m.id}`;
    btn.className = 'ro-btn spark-gfx-pill';
    btn.textContent = m.label;
    btn.addEventListener('click', () => cb.onSetGraphicsMood?.(m.id));
    moodBtns.set(m.id, btn);
    moodPills.appendChild(btn);
  }
  moodRow.append(moodLabel, moodPills);

  // Hero Visual Mode (3D default vs Pixel)
  const heroRow = document.createElement('div');
  heroRow.className = 'spark-gfx-row';
  const heroLabel = document.createElement('span');
  heroLabel.className = 'spark-gfx-lbl';
  heroLabel.textContent = 'Hero';
  const heroPills = document.createElement('div');
  heroPills.className = 'spark-gfx-pills';
  const btnHero3d = document.createElement('button');
  btnHero3d.type = 'button';
  btnHero3d.id = 'btn-hero-3d';
  btnHero3d.className = 'ro-btn spark-gfx-pill';
  btnHero3d.textContent = '3D Rig';
  btnHero3d.addEventListener('click', () => cb.onSetHeroMode?.('3d'));
  const btnHeroPx = document.createElement('button');
  btnHeroPx.type = 'button';
  btnHeroPx.id = 'btn-hero-pixel';
  btnHeroPx.className = 'ro-btn spark-gfx-pill';
  btnHeroPx.textContent = 'Pixel';
  btnHeroPx.addEventListener('click', () => cb.onSetHeroMode?.('pixel'));
  heroPills.append(btnHero3d, btnHeroPx);
  heroRow.append(heroLabel, heroPills);

  // Fast Quality Toggle
  const fastRow = document.createElement('div');
  fastRow.className = 'spark-gfx-row';
  const fastLabel = document.createElement('span');
  fastLabel.className = 'spark-gfx-lbl';
  fastLabel.textContent = 'Quality';
  const fastBtn = document.createElement('button');
  fastBtn.type = 'button';
  fastBtn.id = 'btn-gfx-fast';
  fastBtn.className = 'ro-btn spark-gfx-pill';
  fastBtn.textContent = '✨ Standard';
  fastBtn.addEventListener('click', () => cb.onSetGraphicsFast?.(!currentFast));
  fastRow.append(fastLabel, fastBtn);

  inner.append(lvlRow, moodRow, heroRow, fastRow);
  details.append(summary, inner);

  const sync = (state: Readonly<GraphicsState>): void => {
    currentLevel = state.level;
    currentFast = state.fastMode;
    lvlVal.textContent = `L${state.level}`;
    summaryBadge.textContent = `L${state.level} · ${state.heroMode === '3d' ? '3D' : 'PX'}${state.fastMode ? ' · Fast' : ''}`;
    for (const [id, btn] of moodBtns) {
      btn.classList.toggle('is-active', state.mood === id);
    }
    btnHero3d.classList.toggle('is-active', state.heroMode === '3d');
    btnHeroPx.classList.toggle('is-active', state.heroMode === 'pixel');
    fastBtn.classList.toggle('is-active', state.fastMode);
    fastBtn.textContent = state.fastMode ? '⚡ Fast Mode' : '✨ Standard';
  };

  const initial = cb.getGraphicsState?.();
  if (initial) sync(initial);

  return { root: details, sync };
}
