// made by alienGraphs | client/src/ui/HudController.ts
import { getQuestStageSpec, type SessionStateCode, type SkillSlotId } from '@rpg/shared';
import type { SkillHotkeyBar } from '../input/SkillHotkeyBar.js';
import type { WorldStateStore } from '../net/WorldStateStore.js';
import type { NetTelemetry } from '../net/WsTransportTypes.js';
import type { AssetManifest } from '../render/AssetManifest.js';
import { DeathModal } from './DeathModal.js';
import { HudHotbar } from './HudHotbar.js';
import { HudMinimap } from './HudMinimap.js';
import {
  HudTopLeft,
  type PortraitMood,
  type PortraitReactionKind,
  type SparkArtProvider,
} from './HudTopLeft.js';
import { buildLogWindow, type LogRefs } from './HudWindows.js';
import { InventoryWindow } from './InventoryWindow.js';
import type { GraphicsState } from '../render/GraphicsConfig.js';
import type { GraphicsUiCallbacks } from './SettingsGraphicsPanel.js';
import { SocialAndModals } from './SocialAndModals.js';
import { SpellbookWindow } from './SpellbookWindow.js';
import { StatsWindow } from './StatsWindow.js';

export type { PortraitMood, PortraitReactionKind, SparkArtProvider };

export interface HudCallbacks {
  onTriggerSkill: (slotId: SkillSlotId) => void;
  onTestGhostIdle: () => void;
  onToggleMute: () => boolean | void;
  onRequestRespawn: () => void;
  onTriggerDash?: () => void;
  onTriggerJump?: () => void;
  onSetDefend?: (active: boolean) => void;
  onTriggerSpellSlot?: (hotbarSlot: number, spellId: number) => void;
  onSpellAimDrag?: (hotbarSlot: number, spellId: number, dx: number, dy: number) => void;
  onSpellAimRelease?: (hotbarSlot: number, spellId: number, dx: number, dy: number, wasDragged: boolean) => void;
  onSpellAimCancel?: () => void;
  onUseItem?: (invSlot: number, action: number) => void;
  onUsePotion?: (itemId: number) => void;
  onAllocStats?: (dStr: number, dAgi: number, dVit: number, dInt: number, dDex: number, dLuk: number) => void;
  onSpellbookOp?: (subOp: number, spellId: number, hotbarSlot: number) => void;
  onInteract?: (targetEntityId: number) => void;
  onWarpSelect?: (mapId: number) => void;
  onSetSavePoint?: () => void;
  onSendChatEmote?: (emoteId: number, text: string) => void;
  onSetVolume?: (vol: number) => void;
  onShowcaseChange?: (active: boolean) => void;
  graphics?: GraphicsUiCallbacks;
}

export class HudController {
  private readonly store: WorldStateStore;
  private readonly hotkeys: SkillHotkeyBar;
  private readonly callbacks: HudCallbacks;
  private readonly deathModal: DeathModal;

  private topLeft!: HudTopLeft;
  private minimap!: HudMinimap;
  private hotbar!: HudHotbar;
  private statsWin!: StatsWindow;
  private invWin!: InventoryWindow;
  private spellWin!: SpellbookWindow;
  private questWinEl!: HTMLDivElement;
  private questModalTitleEl!: HTMLDivElement;
  private questModalObjEl!: HTMLDivElement;
  private questModalFillEl!: HTMLDivElement;
  private questModalProgEl!: HTMLDivElement;
  private social!: SocialAndModals;
  private log!: LogRefs;
  private art: SparkArtProvider = {};
  private itemIcons: Record<number, string> = {};
  private muted = false;
  private lastShowcaseActive = false;
  private readonly logLines: string[] = [];
  private mounted = false;

  constructor(
    store: WorldStateStore,
    _assets: AssetManifest,
    hotkeys: SkillHotkeyBar,
    callbacks: HudCallbacks,
  ) {
    this.store = store;
    this.hotkeys = hotkeys;
    this.callbacks = callbacks;
    this.deathModal = new DeathModal(() => this.callbacks.onRequestRespawn());
  }

  mount(rootEl: HTMLElement): void {
    rootEl.textContent = '';

    this.topLeft = new HudTopLeft(this.store, {
      onToggleBag: () => this.toggleInventory(),
      onToggleStats: () => this.toggleStats(),
      onToggleSpellbook: () => this.toggleSpellbook(),
      onToggleEmotes: () => this.toggleEmotes(),
      onToggleQuests: () => this.toggleQuests(),
      onToggleSettings: () => this.toggleSettings(),
    });
    this.minimap = new HudMinimap(this.store);
    this.hotbar = new HudHotbar(this.store, {
      onTriggerDash: () => this.callbacks.onTriggerDash?.(),
      onTriggerJump: () => this.callbacks.onTriggerJump?.(),
      onSetDefend: (active) => this.callbacks.onSetDefend?.(active),
      onTriggerSpellSlot: (slot, spellId) => {
        if (this.callbacks.onTriggerSpellSlot) {
          this.callbacks.onTriggerSpellSlot(slot, spellId);
        } else {
          const fallbackSlot = Math.min(2, slot) as SkillSlotId;
          this.callbacks.onTriggerSkill ? this.callbacks.onTriggerSkill(fallbackSlot) : this.hotkeys.triggerSlot(fallbackSlot);
        }
      },
      onSpellAimDrag: (slot, spellId, dx, dy) => this.callbacks.onSpellAimDrag?.(slot, spellId, dx, dy),
      onSpellAimRelease: (slot, spellId, dx, dy, wasDragged) =>
        this.callbacks.onSpellAimRelease?.(slot, spellId, dx, dy, wasDragged),
      onSpellAimCancel: () => this.callbacks.onSpellAimCancel?.(),
      onDropSpellOnHotbar: (slot, spellId) => this.callbacks.onSpellbookOp?.(1, spellId, slot),
      onUsePotion: (itemId) => {
        if (this.callbacks.onUsePotion) {
          this.callbacks.onUsePotion(itemId);
        } else {
          const slot = this.store.findBagSlotByItemId(itemId);
          if (slot >= 0) this.callbacks.onUseItem?.(slot, 0);
        }
      },
      onInteract: (entityId) => this.callbacks.onInteract?.(entityId),
    });
    this.statsWin = new StatsWindow(
      this.store,
      (dStr, dAgi, dVit, dInt, dDex, dLuk) => {
        this.callbacks.onAllocStats?.(dStr, dAgi, dVit, dInt, dDex, dLuk);
      },
      () => this.syncShowcase(),
    );
    this.invWin = new InventoryWindow(
      this.store,
      (invSlot, action) => {
        this.callbacks.onUseItem?.(invSlot, action);
      },
      () => this.syncShowcase(),
    );
    this.spellWin = new SpellbookWindow(this.store, (subOp, spellId, hotbarSlot) => {
      this.callbacks.onSpellbookOp?.(subOp, spellId, hotbarSlot);
    });
    this.buildQuestModal();
    this.social = new SocialAndModals({
      onSendChatEmote: (emoteId, text) => this.callbacks.onSendChatEmote?.(emoteId, text),
      onWarpSelect: (mapId) => this.callbacks.onWarpSelect?.(mapId),
      onSetSavePoint: () => this.callbacks.onSetSavePoint?.(),
      onSetVolume: (vol) => this.callbacks.onSetVolume?.(vol),
      onToggleMute: () => {
        const res = this.callbacks.onToggleMute();
        this.setMuted(typeof res === 'boolean' ? res : !this.muted);
        return res;
      },
      onTestGhostIdle: () => this.callbacks.onTestGhostIdle(),
      graphics: this.callbacks.graphics,
    });
    this.log = buildLogWindow();
    const monRow = this.log.root.querySelector('.ro-monitor-row');
    if (monRow) {
      const chev = document.createElement('span');
      chev.className = 'ro-log-chev';
      chev.textContent = '▾';
      monRow.appendChild(chev);
      monRow.addEventListener('click', () => this.toggleLog());
    }

    rootEl.append(
      this.topLeft.root,
      this.topLeft.navBarEl,
      this.topLeft.questMiniEl,
      this.minimap.root,
      this.hotbar.root,
      this.log.root,
      this.statsWin.root,
      this.invWin.root,
      this.spellWin.root,
      this.questWinEl,
      this.social.emoteEl,
      this.social.warpEl,
      this.social.settingsEl,
      this.social.toastEl,
    );
    this.deathModal.mount(rootEl);
    this.social.setMuted(this.muted);
    this.applyArtProvider();
    this.mounted = true;
  }

  private buildQuestModal(): void {
    this.questWinEl = document.createElement('div');
    this.questWinEl.id = 'ro-quests-win';
    this.questWinEl.className = 'spark-win spark-win-quests ro-hidden';
    const hdr = document.createElement('div');
    hdr.className = 'spark-win-hdr';
    const title = document.createElement('span');
    title.textContent = 'Quests (T)';
    const closeBtn = document.createElement('button');
    closeBtn.type = 'button';
    closeBtn.className = 'spark-close-btn';
    closeBtn.textContent = '×';
    closeBtn.addEventListener('click', () => this.questWinEl.classList.add('ro-hidden'));
    hdr.append(title, closeBtn);

    const body = document.createElement('div');
    body.className = 'spark-win-body spark-quest-modal-body';
    this.questModalTitleEl = document.createElement('div');
    this.questModalTitleEl.className = 'spark-quest-modal-title';
    this.questModalObjEl = document.createElement('div');
    this.questModalObjEl.className = 'spark-quest-modal-obj';
    const track = document.createElement('div');
    track.className = 'spark-weight-track';
    this.questModalFillEl = document.createElement('div');
    this.questModalFillEl.className = 'spark-weight-fill';
    this.questModalFillEl.style.width = '0%';
    track.appendChild(this.questModalFillEl);
    this.questModalProgEl = document.createElement('div');
    this.questModalProgEl.className = 'spark-quest-prog';
    body.append(this.questModalTitleEl, this.questModalObjEl, track, this.questModalProgEl);
    this.questWinEl.append(hdr, body);
  }

  private syncShowcase(): void {
    const invOpen = !!this.invWin && !this.invWin.root.classList.contains('ro-hidden');
    const statsOpen = !!this.statsWin && !this.statsWin.root.classList.contains('ro-hidden');
    const active = invOpen || statsOpen;
    if (typeof document !== 'undefined' && document.body) {
      document.body.classList.toggle('showcase-open', active);
    }
    if (active !== this.lastShowcaseActive) {
      this.lastShowcaseActive = active;
      this.callbacks.onShowcaseChange?.(active);
    }
  }

  handleEscapeKey(): void {
    if (!this.mounted) return;
    (document.activeElement as HTMLElement | null)?.blur?.();
    let closedAny = false;
    for (const win of [this.statsWin.root, this.invWin.root, this.spellWin.root, this.questWinEl]) {
      if (!win.classList.contains('ro-hidden')) {
        win.classList.add('ro-hidden');
        closedAny = true;
      }
    }
    if (this.social.closeAll()) closedAny = true;
    this.syncShowcase();
    if (!closedAny) this.toggleSettings();
  }

  setArtProvider(art: SparkArtProvider): void {
    this.art = art;
    this.applyArtProvider();
  }

  setPlayerName(name: string): void { this.topLeft?.setPlayerName(name); }
  showPortraitReaction(emoji: string, kind: PortraitReactionKind = 'emote', durationMs = 1350): void {
    this.topLeft?.showReaction(emoji, kind, durationMs);
  }
  setItemIcons(icons: Record<number, string>): void {
    this.itemIcons = { ...icons };
    this.applyArtProvider();
  }
  setMuted(muted: boolean): void {
    this.muted = muted;
    this.social?.setMuted(muted);
  }
  syncGraphics(state: Readonly<GraphicsState>): void { this.social?.syncGraphics(state); }
  setSessionState(state: SessionStateCode): void { this.topLeft?.setSessionState(state); }

  private closeOtherCenterModals(except: HTMLElement | undefined): void {
    const wins = [
      this.invWin?.root,
      this.statsWin?.root,
      this.spellWin?.root,
      this.questWinEl,
      this.social?.settingsEl,
      this.social?.warpEl,
    ];
    for (let i = 0; i < wins.length; i++) {
      const el = wins[i];
      if (el && el !== except) el.classList.add('ro-hidden');
    }
  }

  toggleInventory(): void {
    const opening = this.invWin?.root.classList.contains('ro-hidden');
    if (opening) this.closeOtherCenterModals(this.invWin?.root);
    this.invWin?.toggle();
    this.syncShowcase();
  }
  toggleStats(): void {
    const opening = this.statsWin?.root.classList.contains('ro-hidden');
    if (opening) this.closeOtherCenterModals(this.statsWin?.root);
    this.statsWin?.toggle();
    this.syncShowcase();
  }
  toggleSpellbook(): void {
    const opening = this.spellWin?.root.classList.contains('ro-hidden');
    if (opening) this.closeOtherCenterModals(this.spellWin?.root);
    this.spellWin?.toggle();
    this.syncShowcase();
  }
  toggleQuests(): void {
    const opening = this.questWinEl?.classList.contains('ro-hidden');
    if (opening) this.closeOtherCenterModals(this.questWinEl);
    this.questWinEl?.classList.toggle('ro-hidden');
    this.syncShowcase();
  }
  toggleEmotes(): void { this.social?.toggleEmotes(); }
  toggleSettings(): void {
    const opening = this.social?.settingsEl.classList.contains('ro-hidden');
    if (opening) this.closeOtherCenterModals(this.social?.settingsEl);
    this.social?.toggleSettings();
    this.syncShowcase();
  }
  toggleMinimap(): void { this.minimap?.toggleCollapse(); }
  toggleLog(): void {
    if (!this.log) return;
    const isPortrait = window.innerWidth < 600;
    if (isPortrait) {
      this.log.root.classList.toggle('is-expanded');
    } else {
      this.log.bodyEl.classList.toggle('ro-hidden');
    }
  }
  openWarpModal(): void {
    this.closeOtherCenterModals(this.social?.warpEl);
    this.social?.openWarpModal();
    this.syncShowcase();
  }
  showToast(message: string, durationMs = 2400): void { this.social?.showToast(message, durationMs); }
  getNearbyInteractEntityId(): number { return this.hotbar?.getNearbyInteractEntityId() ?? 0; }

  updateMonitor(fps: number, frameMs: number, telemetry: NetTelemetry): void {
    if (!this.log) return;
    const safeFps = Math.max(0, Math.round(fps));
    const safeFrameMs = Math.max(0, Math.round(frameMs));
    this.log.monitorDotEl.className = `ro-mon-dot ro-mon-${telemetry.stability.toLowerCase()}`;
    if (telemetry.stability === 'IDLE') {
      this.log.monitorTextEl.className = 'ro-mon-text ro-mon-text-idle';
      this.log.monitorTextEl.textContent = `${safeFps}fps ${safeFrameMs}ms | 0p/s 0B/s · IDLE`;
      return;
    }
    this.log.monitorTextEl.className = 'ro-mon-text';
    const pingLabel = telemetry.pingMs > 0 ? `${Math.round(telemetry.pingMs)}ms` : '--ms';
    this.log.monitorTextEl.textContent = `${safeFps}fps ${safeFrameMs}ms | ${pingLabel} | ${telemetry.packetsPerSec}p/s ${telemetry.bytesPerSec}B/s`;
  }

  appendLog(message: string): void {
    this.logLines.push(message);
    if (this.logLines.length > 40) this.logLines.shift();
    if (!this.log) return;
    const line = document.createElement('div');
    line.className = 'ro-log-line';
    line.textContent = message;
    this.log.bodyEl.appendChild(line);
    while (this.log.bodyEl.childNodes.length > 40) {
      this.log.bodyEl.firstChild?.remove();
    }
    this.log.bodyEl.scrollTop = this.log.bodyEl.scrollHeight;
  }

  update(): void {
    if (!this.mounted) return;
    const nowMs = typeof performance !== 'undefined' ? performance.now() : Date.now();
    this.topLeft.update(nowMs);
    this.minimap.update();
    this.hotbar.update(nowMs);
    this.statsWin.update();
    this.invWin.update();
    this.spellWin.update();
    this.syncShowcase();
    const qSpec = getQuestStageSpec(this.store.questStage);
    const goal = this.store.questGoal > 0 ? this.store.questGoal : qSpec.goal;
    const prog = Math.min(this.store.questProgress, goal);
    this.questModalTitleEl.textContent = qSpec.title;
    this.questModalObjEl.textContent = qSpec.objective;
    this.questModalFillEl.style.width = `${Math.max(0, Math.min(100, (prog / Math.max(1, goal)) * 100))}%`;
    this.questModalProgEl.textContent = `Progress: ${prog} / ${goal}`;
    this.deathModal.sync(this.store.playerDead, this.store.deathAtMs);
  }

  private applyArtProvider(): void {
    const merged: SparkArtProvider = {
      getPortraitUrl: this.art.getPortraitUrl,
      getSpellIconUrl: this.art.getSpellIconUrl,
      getItemIconUrl: (itemId) => this.art.getItemIconUrl?.(itemId) ?? this.itemIcons[itemId] ?? '',
    };
    this.topLeft?.setArtProvider(merged);
    this.hotbar?.setArtProvider(merged);
    this.invWin?.setArtProvider(merged);
    this.spellWin?.setArtProvider(merged);
  }
}
