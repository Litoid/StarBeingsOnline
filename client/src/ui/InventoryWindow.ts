// made by alienGraphs | client/src/ui/InventoryWindow.ts
import {
  EQUIP_SLOT_COUNT,
  ITEM_KIND,
  computeDerivedStats,
  computeItemEffectiveStats,
  getItemDef,
} from '@rpg/shared';
import type { WorldStateStore } from '../net/WorldStateStore.js';
import { createFallbackItemIcon } from './HudIcons.js';
import type { SparkArtProvider } from './HudTopLeft.js';

// Exact 8-slot RO layout (no garments, costumes, or back/wings):
// Left: Top Headgear, Middle Headgear (Face), Weapon, Shield
// Right: Armor, Shoes, Ring 1, Ring 2
const RO_EQUIP_SLOTS: readonly { key: string; label: string; serverSlot: number }[] = [
  { key: 'head-top', label: 'Head Top', serverSlot: 2 },
  { key: 'head-mid', label: 'Head Mid', serverSlot: -1 },
  { key: 'weapon', label: 'Weapon', serverSlot: 0 },
  { key: 'shield', label: 'Shield', serverSlot: -1 },
  { key: 'armor', label: 'Armor', serverSlot: 1 },
  { key: 'shoes', label: 'Shoes', serverSlot: -1 },
  { key: 'ring-1', label: 'Ring 1', serverSlot: 3 },
  { key: 'ring-2', label: 'Ring 2', serverSlot: 4 },
];

const BAG_SLOTS = 12;
const RARITY_NAMES = ['Common', 'Rare', 'Gold', 'Void'] as const;
const RARITY_COLORS = ['#d0d8ee', '#4aa8ff', '#f0be4a', '#c570ff'] as const;

// ===== 8-SLOT CHARACTER EQUIPMENT & BACKPACK WINDOW =====
export class InventoryWindow {
  readonly root: HTMLDivElement;
  private readonly store: WorldStateStore;
  private readonly onUseItem: (invSlot: number, action: number) => void;
  private readonly onClose?: () => void;
  private art: SparkArtProvider = {};

  private goldEl!: HTMLSpanElement;
  private equipSlotEls: HTMLButtonElement[] = [];
  private bagSlotEls: HTMLButtonElement[] = [];
  private weightTextEl!: HTMLSpanElement;
  private weightFillEl!: HTMLDivElement;
  private compareWrapEl!: HTMLDivElement;
  private useBtn!: HTMLButtonElement;
  private dropBtn!: HTMLButtonElement;
  private selectedBagSlot = -1;
  private lastSig = '';

  constructor(store: WorldStateStore, onUseItem: (invSlot: number, action: number) => void, onClose?: () => void) {
    this.store = store;
    this.onUseItem = onUseItem;
    this.onClose = onClose;
    this.root = document.createElement('div');
    this.root.id = 'ro-inventory-win';
    this.root.className = 'spark-win spark-win-inv ro-hidden';
    this.buildDom();
  }

  setArtProvider(art: SparkArtProvider): void { this.art = art; }

  toggle(): void {
    this.root.classList.toggle('ro-hidden');
    if (!this.root.classList.contains('ro-hidden')) {
      this.lastSig = '';
      this.update();
    }
  }

  close(): void {
    this.root.classList.add('ro-hidden');
    this.onClose?.();
  }

  private computeRenderSig(): string {
    let s = `${this.store.gold}|${this.store.selfLevel}|${this.store.baseStats.str}|${this.selectedBagSlot}|`;
    for (let i = 0; i < EQUIP_SLOT_COUNT; i++) {
      s += `${this.store.equipIds[i] ?? 0}:${this.store.equipRarities[i] ?? 0},`;
    }
    for (let i = 0; i < BAG_SLOTS; i++) {
      const b = this.store.getBagItemAt(i);
      s += `${b.itemId}:${b.qty}:${b.rarity},`;
    }
    return s;
  }

  update(): void {
    if (this.root.classList.contains('ro-hidden')) return;
    const sig = this.computeRenderSig();
    if (sig === this.lastSig) return;
    this.lastSig = sig;
    this.goldEl.textContent = `${this.store.gold} G`;

    for (let i = 0; i < RO_EQUIP_SLOTS.length; i++) {
      const slotMeta = RO_EQUIP_SLOTS[i]!;
      const slotBtn = this.equipSlotEls[i]!;
      const srv = slotMeta.serverSlot;
      const itemId = srv >= 0 ? (this.store.equipIds[srv] ?? 0) : 0;
      const rarity = srv >= 0 ? (this.store.equipRarities[srv] ?? 0) : 0;
      slotBtn.textContent = '';
      slotBtn.className = 'spark-equip-slot';
      if (itemId > 0) {
        slotBtn.classList.add(`spark-rarity-${rarity}`);
        const badge = document.createElement('span');
        badge.className = 'spark-e-badge';
        badge.textContent = 'E';
        slotBtn.append(badge, this.renderIcon(itemId, 32));
        const def = getItemDef(itemId);
        slotBtn.title = def ? `${def.name} (tap to unequip)` : 'Equipped';
      } else {
        slotBtn.textContent = slotMeta.label;
        slotBtn.title = `${slotMeta.label} (empty)`;
      }
    }

    let totalWeight = 0;
    for (let i = 0; i < BAG_SLOTS; i++) {
      const btn = this.bagSlotEls[i]!;
      const bag = this.store.getBagItemAt(i);
      btn.textContent = '';
      btn.className = 'spark-bag-slot';
      if (i === this.selectedBagSlot) btn.classList.add('spark-sel');
      if (bag.itemId > 0 && bag.qty > 0) {
        btn.classList.add(`spark-rarity-${bag.rarity}`);
        const def = getItemDef(bag.itemId);
        if (def) totalWeight += def.weight * bag.qty;
        btn.appendChild(this.renderIcon(bag.itemId, 32));
        if (bag.qty > 1) {
          const qtyEl = document.createElement('span');
          qtyEl.className = 'spark-bag-qty';
          qtyEl.textContent = `${bag.qty}`;
          btn.appendChild(qtyEl);
        }
        btn.title = def ? `${def.name} (${RARITY_NAMES[bag.rarity] ?? 'Common'})` : 'Item';
      }
    }

    const derived = computeDerivedStats(
      this.store.selfLevel,
      this.store.baseStats,
      Array.from(this.store.equipIds),
      Array.from(this.store.equipRarities),
    );
    this.weightTextEl.textContent = `Weight ${totalWeight} / ${derived.carryWeight}`;
    const wPct = Math.min(100, (totalWeight / Math.max(1, derived.carryWeight)) * 100);
    this.weightFillEl.style.width = `${wPct}%`;

    this.renderCompareCards();
  }

  private renderCompareCards(): void {
    this.compareWrapEl.textContent = '';
    const bag = this.selectedBagSlot >= 0 ? this.store.getBagItemAt(this.selectedBagSlot) : { itemId: 0, qty: 0, rarity: 0 };
    const def = bag.itemId > 0 && bag.qty > 0 ? getItemDef(bag.itemId) : undefined;
    this.useBtn.disabled = !def;
    this.dropBtn.disabled = !def;
    if (!def) {
      const card = document.createElement('div');
      card.className = 'spark-tip-card';
      card.style.gridColumn = '1 / -1';
      card.textContent = 'Select a bag item to inspect stats or equip.';
      this.compareWrapEl.appendChild(card);
      return;
    }
    const isGear = def.equipSlot >= 0;
    this.useBtn.textContent = isGear ? 'Equip' : (def.kind === ITEM_KIND.POTION_HP || def.kind === ITEM_KIND.POTION_MP ? 'Use' : 'Inspect');
    const eqId = isGear ? (this.store.equipIds[def.equipSlot] ?? 0) : 0;
    const eqRarity = isGear ? (this.store.equipRarities[def.equipSlot] ?? 0) : 0;
    this.compareWrapEl.appendChild(this.buildCard(bag.itemId, bag.rarity, false, eqId, eqRarity));
    if (isGear && eqId > 0) {
      this.compareWrapEl.appendChild(this.buildCard(eqId, eqRarity, true, bag.itemId, bag.rarity));
    }
  }

  private buildCard(itemId: number, rarity: number, isEquipped: boolean, otherId: number, otherRarity: number): HTMLDivElement {
    const card = document.createElement('div');
    card.className = 'spark-tip-card';
    const def = getItemDef(itemId)!;
    const stats = computeItemEffectiveStats(itemId, rarity);
    const other = otherId > 0 ? computeItemEffectiveStats(otherId, otherRarity) : null;

    const title = document.createElement('div');
    title.className = 'spark-tip-title';
    title.style.color = RARITY_COLORS[rarity] ?? '#eef2ff';
    title.textContent = `${isEquipped ? '[E] ' : ''}${def.name}`;
    card.appendChild(title);

    const sub = document.createElement('div');
    sub.style.color = '#9fb0e0';
    sub.textContent = `${RARITY_NAMES[rarity] ?? 'Common'} · ${def.affixLabel}`;
    card.appendChild(sub);

    if (stats.atk > 0 || stats.matk > 0) {
      const line = document.createElement('div');
      line.textContent = `Atk ${stats.atk} · M.Atk ${stats.matk}`;
      card.appendChild(line);
    }
    if (stats.def > 0 || stats.mdef > 0 || stats.hp > 0) {
      const line = document.createElement('div');
      line.textContent = `Def ${stats.def} · M.Def ${stats.mdef} · HP +${stats.hp}`;
      card.appendChild(line);
    }

    if (!isEquipped && other) {
      const delta = (stats.offenseScore + stats.defenseScore) - (other.offenseScore + other.defenseScore);
      const badge = document.createElement('div');
      badge.className = delta >= 0 ? 'spark-up' : 'spark-down';
      badge.textContent = delta > 0 ? `▲ Upgrade (+${delta})` : delta < 0 ? `▼ Downgrade (${delta})` : '— Equal';
      card.appendChild(badge);
    }
    return card;
  }

  private renderIcon(itemId: number, size: number): HTMLElement {
    const url = this.art.getItemIconUrl?.(itemId);
    if (url) {
      const img = document.createElement('img');
      img.src = url;
      img.alt = getItemDef(itemId)?.name ?? 'Item';
      return img;
    }
    const wrap = document.createElement('div');
    wrap.appendChild(createFallbackItemIcon(itemId, size));
    return wrap;
  }

  private buildDom(): void {
    const hdr = document.createElement('div');
    hdr.className = 'spark-win-hdr';
    const title = document.createElement('span');
    title.textContent = 'Character & Bag';
    const meta = document.createElement('div');
    meta.className = 'spark-hdr-meta';
    this.goldEl = document.createElement('span');
    this.goldEl.textContent = '0 G';
    const closeBtn = document.createElement('button');
    closeBtn.type = 'button';
    closeBtn.className = 'spark-close-btn';
    closeBtn.textContent = '×';
    closeBtn.addEventListener('click', () => this.close());
    meta.append(this.goldEl, closeBtn);
    hdr.append(title, meta);

    const body = document.createElement('div');
    body.className = 'spark-win-body';

    const equipRow = document.createElement('div');
    equipRow.className = 'spark-equip-row ro-equip-8grid';
    for (let i = 0; i < RO_EQUIP_SLOTS.length; i++) {
      const slotMeta = RO_EQUIP_SLOTS[i]!;
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'spark-equip-slot';
      btn.addEventListener('click', () => {
        if (slotMeta.serverSlot >= 0 && (this.store.equipIds[slotMeta.serverSlot] ?? 0) > 0) {
          this.onUseItem(slotMeta.serverSlot, 1);
        }
      });
      this.equipSlotEls.push(btn);
      equipRow.appendChild(btn);
    }

    const bagGrid = document.createElement('div');
    bagGrid.className = 'spark-bag-grid';
    for (let i = 0; i < BAG_SLOTS; i++) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'spark-bag-slot';
      btn.addEventListener('click', () => {
        this.selectedBagSlot = i;
        this.update();
      });
      btn.addEventListener('dblclick', () => {
        const bag = this.store.getBagItemAt(i);
        if (bag.itemId > 0 && bag.qty > 0) this.onUseItem(i, 0);
      });
      this.bagSlotEls.push(btn);
      bagGrid.appendChild(btn);
    }

    const wRow = document.createElement('div');
    wRow.className = 'spark-weight-row';
    this.weightTextEl = document.createElement('span');
    this.weightTextEl.textContent = 'Weight 0 / 58';
    wRow.appendChild(this.weightTextEl);
    const wTrack = document.createElement('div');
    wTrack.className = 'spark-weight-track';
    this.weightFillEl = document.createElement('div');
    this.weightFillEl.className = 'spark-weight-fill';
    this.weightFillEl.style.width = '0%';
    wTrack.appendChild(this.weightFillEl);

    this.compareWrapEl = document.createElement('div');
    this.compareWrapEl.className = 'spark-compare-wrap';

    const actRow = document.createElement('div');
    actRow.className = 'spark-inv-actions';
    this.useBtn = document.createElement('button');
    this.useBtn.type = 'button';
    this.useBtn.className = 'ro-btn ro-btn-primary';
    this.useBtn.textContent = 'Use / Equip';
    this.useBtn.addEventListener('click', () => {
      if (this.selectedBagSlot >= 0) this.onUseItem(this.selectedBagSlot, 0);
    });
    this.dropBtn = document.createElement('button');
    this.dropBtn.type = 'button';
    this.dropBtn.className = 'ro-btn';
    this.dropBtn.textContent = 'Drop';
    this.dropBtn.addEventListener('click', () => {
      if (this.selectedBagSlot >= 0) this.onUseItem(this.selectedBagSlot, 2);
    });
    actRow.append(this.useBtn, this.dropBtn);

    body.append(equipRow, bagGrid, wRow, wTrack, this.compareWrapEl, actRow);
    this.root.append(hdr, body);
  }
}
