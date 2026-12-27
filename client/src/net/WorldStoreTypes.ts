// made by alienGraphs | client/src/net/WorldStoreTypes.ts
import {
  MAX_INVENTORY_SLOTS,
  unpackBagItemRarity,
  unpackInventoryItemId,
  unpackInventoryQty,
  type InventoryEntry,
} from '@rpg/shared';

export const MAX_CLIENT_ENTITIES = 600;

export interface ClientEntity {
  active: boolean;
  entityId: number;
  kind: number;
  archetypeOrItemId: number;
  tx: number;
  ty: number;
  renderX: number;
  renderY: number;
  facingAndFlags: number;
  animState: number;
  hpOrQty: number;
  maxHpOrLockTicks: number;
  hitFlashUntilMs: number;
}

export interface ActiveTelegraph {
  shape: number;
  color: number;
  srcTx: number;
  srcTy: number;
  dstTx: number;
  dstTy: number;
  radius: number;
  startMs: number;
  endMs: number;
  durationMs: number;
  casterId: number;
}

export interface SocialBubbleState {
  name: string;
  text: string;
  textUntilMs: number;
  emoteId: number;
  emoteUntilMs: number;
  emoteStartedAtMs: number;
}

export interface BagSlotView {
  itemId: number;
  qty: number;
  rarity: number;
}

// ===== INVENTORY SYNC HELPER =====
export function syncBagInventoryArrays(
  entries: readonly InventoryEntry[],
  inventoryQtys: Uint16Array,
  inventoryIds: Uint16Array,
  inventorySlotQtys: Uint16Array,
  inventoryRarities: Uint8Array,
): void {
  inventoryQtys.fill(0);
  inventoryIds.fill(0);
  inventorySlotQtys.fill(0);
  inventoryRarities.fill(0);
  for (let i = 0; i < entries.length; i++) {
    const entry = entries[i];
    if (!entry) continue;
    const packed = entry.itemId > 0xffff;
    const itemId = packed ? unpackInventoryItemId(entry.itemId) : entry.itemId;
    const qty = packed && entry.qty === 0 ? unpackInventoryQty(entry.itemId) : entry.qty;
    const rarity = packed ? unpackBagItemRarity(entry.itemId) : 0;
    const slot = entry.invSlot ?? (entry as unknown as { slot?: number }).slot ?? -1;
    if (slot >= 0 && slot < MAX_INVENTORY_SLOTS) {
      inventoryIds[slot] = itemId;
      inventorySlotQtys[slot] = qty;
      inventoryRarities[slot] = rarity;
    }
    if (itemId >= 0 && itemId < inventoryQtys.length) {
      inventoryQtys[itemId] = (inventoryQtys[itemId] ?? 0) + qty;
    }
  }
}
