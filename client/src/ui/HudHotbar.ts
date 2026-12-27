// made by alienGraphs | client/src/ui/HudHotbar.ts
import {
  ENTITY_KIND,
  ITEM_ID,
  getSpellById,
  remainingCooldownTicks,
} from '@rpg/shared';
import { isMobileMode } from '../input/InputMode.js';
import type { WorldStateStore } from '../net/WorldStateStore.js';
import { createDashIcon, createFallbackItemIcon } from './HudIcons.js';
import type { SparkArtProvider } from './HudTopLeft.js';

export interface HudHotbarActions {
  onTriggerDash: () => void;
  onTriggerJump?: () => void;
  onSetDefend?: (active: boolean) => void;
  onTriggerSpellSlot: (hotbarSlot: number, spellId: number) => void;
  onSpellAimDrag?: (hotbarSlot: number, spellId: number, dx: number, dy: number) => void;
  onSpellAimRelease?: (hotbarSlot: number, spellId: number, dx: number, dy: number, wasDragged: boolean) => void;
  onSpellAimCancel?: () => void;
  onDropSpellOnHotbar: (hotbarSlot: number, spellId: number) => void;
  onUsePotion: (itemId: number) => void;
  onInteract: (targetEntityId: number) => void;
}

const POTION_CD_MS = 3000;
const DASH_CD_TICKS = 30;
const ROMAN_SLOTS: readonly string[] = ['I', 'II', 'III', 'IV'];
const DESKTOP_SLOTS: readonly string[] = ['1', '2', '3', '4'];
const SVG_NS = 'http://www.w3.org/2000/svg';

function createShieldIcon(size: number): SVGSVGElement {
  const svg = document.createElementNS(SVG_NS, 'svg');
  svg.setAttribute('width', `${size}`);
  svg.setAttribute('height', `${size}`);
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('fill', 'none');
  svg.setAttribute('stroke', 'currentColor');
  svg.setAttribute('stroke-width', '2.1');
  svg.setAttribute('stroke-linecap', 'round');
  svg.setAttribute('stroke-linejoin', 'round');
  const p = document.createElementNS(SVG_NS, 'path');
  p.setAttribute('d', 'M12 3l7 3v5c0 4.6-3 8.4-7 10-4-1.6-7-5.4-7-10V6l7-3z');
  svg.appendChild(p);
  return svg;
}

function createJumpIcon(size: number): SVGSVGElement {
  const svg = document.createElementNS(SVG_NS, 'svg');
  svg.setAttribute('width', `${size}`);
  svg.setAttribute('height', `${size}`);
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('fill', 'none');
  svg.setAttribute('stroke', 'currentColor');
  svg.setAttribute('stroke-width', '2.2');
  svg.setAttribute('stroke-linecap', 'round');
  svg.setAttribute('stroke-linejoin', 'round');
  const p = document.createElementNS(SVG_NS, 'path');
  p.setAttribute('d', 'M12 19V6M6 12l6-6 6 6M5 20h14');
  svg.appendChild(p);
  return svg;
}

// ===== DESKTOP ACTION DOCK & MOBILE THUMB HOTBAR =====
export class HudHotbar {
  readonly root: HTMLDivElement;
  private readonly store: WorldStateStore;
  private readonly actions: HudHotbarActions;
  private art: SparkArtProvider = {};

  private dashCdEl!: HTMLDivElement;
  private shieldBtn!: HTMLButtonElement;
  private shieldKeyEl!: HTMLSpanElement;
  private dashKeyEl!: HTMLSpanElement;
  private jumpKeyEl!: HTMLSpanElement;
  private hpKeyEl!: HTMLSpanElement;
  private mpKeyEl!: HTMLSpanElement;
  private cancelBtn!: HTMLButtonElement;
  private hpCdEl!: HTMLDivElement;
  private mpCdEl!: HTMLDivElement;
  private hpQtyEl!: HTMLSpanElement;
  private mpQtyEl!: HTMLSpanElement;
  private hpImgEl!: HTMLImageElement;
  private mpImgEl!: HTMLImageElement;
  private hpFallbackEl!: SVGSVGElement;
  private mpFallbackEl!: SVGSVGElement;
  private spellBtns: HTMLButtonElement[] = [];
  private spellImgs: HTMLImageElement[] = [];
  private spellCds: HTMLDivElement[] = [];
  private spellKeyEls: HTMLSpanElement[] = [];
  private lastSpellIds: number[] = [0, 0, 0, 0];
  private lastMobileFlag: boolean | null = null;
  private nearbyInteractId = 0;

  constructor(store: WorldStateStore, actions: HudHotbarActions) {
    this.store = store;
    this.actions = actions;
    this.root = document.createElement('div');
    this.root.id = 'ro-skillbar';
    this.root.className = 'spark-hotbar';
    this.buildDom();
  }

  setArtProvider(art: SparkArtProvider): void {
    this.art = art;
    this.lastSpellIds = [-1, -1, -1, -1];
    this.syncPotionArt();
  }

  getNearbyInteractEntityId(): number {
    return this.nearbyInteractId;
  }

  private syncPotionArt(): void {
    const hpUrl = this.art.getItemIconUrl?.(ITEM_ID.RED_POTION);
    if (hpUrl) {
      this.hpImgEl.src = hpUrl;
      this.hpImgEl.classList.remove('ro-hidden');
      this.hpFallbackEl.style.display = 'none';
    } else {
      this.hpImgEl.classList.add('ro-hidden');
      this.hpFallbackEl.style.display = '';
    }
    const mpUrl = this.art.getItemIconUrl?.(ITEM_ID.MANA_CELL);
    if (mpUrl) {
      this.mpImgEl.src = mpUrl;
      this.mpImgEl.classList.remove('ro-hidden');
      this.mpFallbackEl.style.display = 'none';
    } else {
      this.mpImgEl.classList.add('ro-hidden');
      this.mpFallbackEl.style.display = '';
    }
  }

  private syncModeLabels(mobile: boolean): void {
    if (this.lastMobileFlag === mobile) return;
    this.lastMobileFlag = mobile;
    for (let i = 0; i < 4; i++) {
      this.spellKeyEls[i]!.textContent = mobile ? (ROMAN_SLOTS[i] ?? `${i + 1}`) : (DESKTOP_SLOTS[i] ?? `${i + 1}`);
    }
    this.shieldKeyEl.textContent = mobile ? '' : 'Ctrl';
    this.dashKeyEl.textContent = mobile ? '' : 'Shift';
    this.jumpKeyEl.textContent = mobile ? '' : 'Space';
    this.hpKeyEl.textContent = mobile ? 'H' : 'Q';
    this.mpKeyEl.textContent = mobile ? 'M' : 'E';
    this.lastSpellIds = [-1, -1, -1, -1];
  }

  update(nowMs: number): void {
    const mobile = isMobileMode();
    this.syncModeLabels(mobile);

    const dashRemain = remainingCooldownTicks(this.store.lastServerTick, this.store.warpReadyAtTick);
    this.applySweep(this.dashCdEl, dashRemain / DASH_CD_TICKS);
    this.shieldBtn.classList.toggle('spark-hb-defending', !!this.store.defendActive);
    this.cancelBtn.classList.toggle('ro-hidden', !mobile || this.store.aimSpellId <= 0);

    for (let i = 0; i < 4; i++) {
      const spellId = this.store.hotbarSpells[i] ?? 0;
      const btn = this.spellBtns[i]!;
      const img = this.spellImgs[i]!;
      if (spellId !== this.lastSpellIds[i]) {
        this.lastSpellIds[i] = spellId;
        const def = getSpellById(spellId);
        const keyTxt = mobile ? (ROMAN_SLOTS[i] ?? `${i + 1}`) : (DESKTOP_SLOTS[i] ?? `${i + 1}`);
        btn.title = def ? `${keyTxt}: ${def.name} (${def.spCost} MP)` : `Slot ${i + 1}`;
        const url = spellId > 0 ? this.art.getSpellIconUrl?.(spellId) : undefined;
        if (url) {
          img.src = url;
          img.classList.remove('ro-hidden');
        } else {
          img.classList.add('ro-hidden');
        }
      }
      btn.classList.toggle('spark-hb-aim', mobile && spellId > 0 && this.store.aimSpellId === spellId);
      const spec = getSpellById(spellId);
      const readyAt = this.store.skillReadyAtTicks[spellId] ?? this.store.skillReadyAtTicks[i] ?? 0;
      const rem = remainingCooldownTicks(this.store.lastServerTick, readyAt);
      this.applySweep(this.spellCds[i]!, spec ? rem / Math.max(1, spec.cooldownTicks) : 0);
    }

    const hpQty = this.store.getItemQty(ITEM_ID.RED_POTION);
    const mpQty = this.store.getItemQty(ITEM_ID.MANA_CELL);
    this.hpQtyEl.textContent = `${hpQty}`;
    this.mpQtyEl.textContent = `${mpQty}`;
    const potFrac = Math.max(0, (this.store.potionReadyAtMs - nowMs) / POTION_CD_MS);
    this.applySweep(this.hpCdEl, potFrac);
    this.applySweep(this.mpCdEl, potFrac);

    this.nearbyInteractId = this.findNearestInteractable();
  }

  private findNearestInteractable(): number {
    let bestId = 0;
    let bestDist = 4;
    for (let i = 0; i < this.store.entities.length; i++) {
      const ent = this.store.entities[i];
      if (!ent || !ent.active) continue;
      if (ent.kind !== ENTITY_KIND.NPC && ent.kind !== ENTITY_KIND.PORTAL && ent.kind !== ENTITY_KIND.CHEST) continue;
      if (ent.kind === ENTITY_KIND.CHEST && this.store.openedChests.has(ent.entityId)) continue;
      const d = Math.hypot(ent.tx - this.store.selfTx, ent.ty - this.store.selfTy);
      if (d <= bestDist) {
        bestDist = d;
        bestId = ent.entityId;
      }
    }
    return bestId;
  }

  private applySweep(el: HTMLDivElement, frac: number): void {
    const clamped = Math.max(0, Math.min(1, frac));
    if (clamped <= 0.005) {
      el.style.display = 'none';
      return;
    }
    const deg = Math.round(clamped * 360);
    el.style.display = 'block';
    el.style.background = `conic-gradient(rgba(6, 8, 22, 0.78) ${deg}deg, transparent ${deg}deg)`;
  }

  // Mobile uses instant pointerdown tap response; Desktop uses standard click without touch-tap behavior.
  private bindActionButton(btn: HTMLButtonElement, onPress: () => void): void {
    btn.addEventListener('pointerdown', (ev) => {
      if (ev.button !== 0 && ev.pointerType === 'mouse') return;
      ev.stopPropagation();
      if (isMobileMode()) {
        ev.preventDefault();
        onPress();
      }
    });
    btn.addEventListener('click', (ev) => {
      ev.stopPropagation();
      if (!isMobileMode()) {
        onPress();
      }
    });
  }

  private buildDom(): void {
    const mobile = isMobileMode();

    // Upper utility row on mobile / Right divider group on desktop
    const quickRow = document.createElement('div');
    quickRow.className = 'spark-quick-row';

    const hpBtn = this.makeCircle('btn-potion-hp', 'spark-hb-slot spark-hb-quick spark-hb-hp', 'Q: Health Tonic');
    this.hpImgEl = document.createElement('img');
    this.hpImgEl.alt = 'Health Tonic';
    this.hpImgEl.className = 'ro-hidden';
    this.hpFallbackEl = createFallbackItemIcon(ITEM_ID.RED_POTION, 20);
    this.hpQtyEl = document.createElement('span');
    this.hpQtyEl.className = 'spark-hb-qty';
    this.hpQtyEl.textContent = '0';
    this.hpCdEl = this.makeCd();
    this.hpKeyEl = this.makeKey(mobile ? 'H' : 'Q');
    hpBtn.append(this.hpImgEl, this.hpFallbackEl, this.hpQtyEl, this.hpCdEl, this.hpKeyEl);
    this.bindActionButton(hpBtn, () => this.actions.onUsePotion(ITEM_ID.RED_POTION));
    quickRow.appendChild(hpBtn);

    const mpBtn = this.makeCircle('btn-potion-mp', 'spark-hb-slot spark-hb-quick spark-hb-mp', 'E: Mana Cell');
    this.mpImgEl = document.createElement('img');
    this.mpImgEl.alt = 'Mana Cell';
    this.mpImgEl.className = 'ro-hidden';
    this.mpFallbackEl = createFallbackItemIcon(ITEM_ID.MANA_CELL, 20);
    this.mpQtyEl = document.createElement('span');
    this.mpQtyEl.className = 'spark-hb-qty';
    this.mpQtyEl.textContent = '0';
    this.mpCdEl = this.makeCd();
    this.mpKeyEl = this.makeKey(mobile ? 'M' : 'E');
    mpBtn.append(this.mpImgEl, this.mpFallbackEl, this.mpQtyEl, this.mpCdEl, this.mpKeyEl);
    this.bindActionButton(mpBtn, () => this.actions.onUsePotion(ITEM_ID.MANA_CELL));
    quickRow.appendChild(mpBtn);

    const dashBtn = this.makeCircle('btn-warp-dash', 'spark-hb-slot spark-hb-quick spark-hb-dash', 'Shift: Dash');
    dashBtn.appendChild(createDashIcon(18));
    this.dashCdEl = this.makeCd();
    this.dashKeyEl = this.makeKey(mobile ? '' : 'Shift');
    dashBtn.append(this.dashCdEl, this.dashKeyEl);
    this.bindActionButton(dashBtn, () => this.actions.onTriggerDash());
    quickRow.appendChild(dashBtn);

    const jumpBtn = this.makeCircle('btn-jump', 'spark-hb-slot spark-hb-quick spark-hb-jump', 'Space: Jump');
    this.jumpKeyEl = this.makeKey(mobile ? '' : 'Space');
    jumpBtn.append(createJumpIcon(18), this.jumpKeyEl);
    this.bindActionButton(jumpBtn, () => this.actions.onTriggerJump?.());
    quickRow.appendChild(jumpBtn);

    this.shieldBtn = this.makeCircle('btn-shield-defend', 'spark-hb-slot spark-hb-quick spark-hb-shield', 'Ctrl: Shield Guard (Hold)');
    this.shieldKeyEl = this.makeKey(mobile ? '' : 'Ctrl');
    this.shieldBtn.append(createShieldIcon(18), this.shieldKeyEl);
    const startGuard = (ev: PointerEvent): void => {
      if (ev.button !== 0 && ev.pointerType === 'mouse') return;
      ev.stopPropagation();
      ev.preventDefault();
      this.shieldBtn.setPointerCapture(ev.pointerId);
      this.actions.onSetDefend?.(true);
    };
    const endGuard = (ev: PointerEvent): void => {
      ev.stopPropagation();
      this.actions.onSetDefend?.(false);
    };
    this.shieldBtn.addEventListener('pointerdown', startGuard);
    this.shieldBtn.addEventListener('pointerup', endGuard);
    this.shieldBtn.addEventListener('pointercancel', endGuard);
    this.shieldBtn.addEventListener('click', (ev) => ev.stopPropagation());
    quickRow.appendChild(this.shieldBtn);

    // Lower primary skill row on mobile / Left group on desktop
    const skillRow = document.createElement('div');
    skillRow.className = 'spark-skill-row';

    this.cancelBtn = this.makeCircle('btn-cancel-cast', 'spark-hb-slot spark-hb-cancel ro-hidden', 'Cancel Spell Cast');
    this.cancelBtn.textContent = '✕';
    this.bindActionButton(this.cancelBtn, () => this.actions.onSpellAimCancel?.());
    skillRow.appendChild(this.cancelBtn);

    for (let i = 0; i < 4; i++) {
      const btn = this.makeCircle(`btn-skill-slot-${i + 1}`, 'spark-hb-slot spark-hb-skill', `Slot ${i + 1}`);
      const img = document.createElement('img');
      img.alt = `Spell ${i + 1}`;
      img.className = 'ro-hidden';
      const cd = this.makeCd();
      const keyEl = this.makeKey(mobile ? (ROMAN_SLOTS[i] ?? `${i + 1}`) : (DESKTOP_SLOTS[i] ?? `${i + 1}`));
      btn.append(img, cd, keyEl);
      this.bindActionButton(btn, () => {
        const spellId = this.store.hotbarSpells[i] ?? 0;
        if (spellId > 0) this.actions.onTriggerSpellSlot(i, spellId);
      });
      btn.addEventListener('dragover', (ev) => ev.preventDefault());
      btn.addEventListener('drop', (ev) => {
        ev.preventDefault();
        const raw = ev.dataTransfer?.getData('text/plain') ?? '';
        const spellId = Number(raw);
        if (spellId >= 1 && spellId <= 12) this.actions.onDropSpellOnHotbar(i, spellId);
      });
      this.spellBtns.push(btn);
      this.spellImgs.push(img);
      this.spellCds.push(cd);
      this.spellKeyEls.push(keyEl);
      skillRow.appendChild(btn);
    }

    this.root.append(quickRow, skillRow);
    this.lastMobileFlag = mobile;
  }

  private makeCircle(id: string, cls: string, title: string): HTMLButtonElement {
    const btn = document.createElement('button');
    btn.id = id;
    btn.type = 'button';
    btn.className = cls;
    btn.title = title;
    btn.setAttribute('aria-label', title);
    return btn;
  }

  private makeCd(): HTMLDivElement {
    const div = document.createElement('div');
    div.className = 'spark-hb-cd';
    return div;
  }

  private makeKey(label: string): HTMLSpanElement {
    const span = document.createElement('span');
    span.className = 'spark-hb-key';
    span.textContent = label;
    return span;
  }
}
