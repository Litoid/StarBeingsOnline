// made by alienGraphs | client/src/render/Overlay2DLayer.ts
import { ENTITY_ANIM_STATE, ENTITY_KIND, ITEM_ID, MONSTER_ARCHETYPE, NPC_KIND, getItemDef, getSpellById } from '@rpg/shared';
import { drawAnimatedEmote } from './EmoteAnimator.js';
import type { IsoProjection, ScreenPoint } from './IsoProjection.js';
import { getSelfWorldPos, isChestOpened, type RenderStoreView } from './RenderStoreView.js';
import type { SpellVfx3D } from './SpellVfx3D.js';

function rarityColor(itemId: number): string {
  if (itemId === ITEM_ID.GOLDEN_PORING_CARD || itemId === ITEM_ID.STARWOOD_STAFF || itemId === ITEM_ID.NOVA_LOOP) return '#ffcc40';
  if (itemId === ITEM_ID.VOID_HELM || itemId === ITEM_ID.ASTRAL_COAT) return '#cc73ff';
  if (itemId >= ITEM_ID.NOVICE_KNIFE) return '#78b4ff';
  return '#eef2ff';
}

function drawCritStarburst(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, alpha: number): void {
  const spikes = 12;
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.translate(x, y);
  ctx.beginPath();
  for (let i = 0; i < spikes * 2; i++) {
    const rad = (i & 1) === 0 ? r * 1.18 : r * 0.56;
    const a = (i * Math.PI) / spikes;
    if (i === 0) ctx.moveTo(Math.cos(a) * rad, Math.sin(a) * rad * 0.8);
    else ctx.lineTo(Math.cos(a) * rad, Math.sin(a) * rad * 0.8);
  }
  ctx.closePath();
  ctx.fillStyle = '#e52538'; ctx.fill();
  ctx.lineWidth = 1.8; ctx.strokeStyle = '#5e0b14'; ctx.stroke();
  ctx.fillStyle = '#ffda47';
  ctx.beginPath(); ctx.arc(0, 0, r * 0.42, 0, Math.PI * 2); ctx.fill();
  ctx.restore();
}

function drawLuckyCloud(ctx: CanvasRenderingContext2D, cx: number, cy: number): void {
  ctx.save();
  ctx.fillStyle = '#eef8ff'; ctx.strokeStyle = '#4ea8e8'; ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(cx - 11, cy + 1, 7.5, Math.PI * 0.5, Math.PI * 1.5);
  ctx.arc(cx - 3, cy - 5, 8.5, Math.PI, Math.PI * 1.9);
  ctx.arc(cx + 7, cy - 4, 8, Math.PI * 1.1, Math.PI * 2);
  ctx.arc(cx + 13, cy + 1, 7, Math.PI * 1.5, Math.PI * 0.5);
  ctx.closePath(); ctx.fill(); ctx.stroke();
  ctx.restore();
}

// ===== 2D SCREEN-SPACE OVERLAY (HP BARS, LABELS, BORDERLESS EMOTES, POPS, VIGNETTE) =====
export class Overlay2DLayer {
  private readonly canvas: HTMLCanvasElement;
  private readonly ctx: CanvasRenderingContext2D;
  private readonly pt: ScreenPoint = { x: 0, y: 0, depth: 0 };

  constructor(canvas: HTMLCanvasElement) {
    this.canvas = canvas;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Overlay Canvas2D context unavailable');
    this.ctx = ctx;
  }

  resize(width: number, height: number): void {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.canvas.width = Math.max(1, Math.floor(width * dpr));
    this.canvas.height = Math.max(1, Math.floor(height * dpr));
    this.canvas.style.width = `${width}px`;
    this.canvas.style.height = `${height}px`;
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  render(proj: IsoProjection, store: RenderStoreView, vfx: SpellVfx3D, deathActive: boolean, nowSec: number): void {
    const ctx = this.ctx;
    const w = proj.viewportW;
    const h = proj.viewportH;
    ctx.clearRect(0, 0, w, h);

    const realNowMs = performance.now();
    const selfPos = getSelfWorldPos(store);
    const entities = store.entities;

    for (let i = 0; i < entities.length; i++) {
      const ent = entities[i];
      if (!ent || !ent.active) continue;
      const isSelf = ent.entityId === store.selfId;
      const isDead = ent.animState === ENTITY_ANIM_STATE.DEAD ||
        (ent.hpOrQty <= 0 && ent.kind !== ENTITY_KIND.GROUND_DROP && ent.kind !== ENTITY_KIND.NPC && ent.kind !== ENTITY_KIND.PORTAL && ent.kind !== ENTITY_KIND.CHEST);

      if (ent.kind === ENTITY_KIND.PLAYER) {
        const jumpZ = isSelf && !isDead ? store.getSelfJumpZ(realNowMs) : 0;
        const foot = proj.worldToScreen(ent.renderX, ent.renderY, 0, this.pt);
        if (foot.depth > 1 || foot.x < -80 || foot.x > w + 80 || foot.y < -80 || foot.y > h + 80) continue;
        if (!isDead && (isSelf || ent.hpOrQty < ent.maxHpOrLockTicks)) {
          this.drawHpBar(ctx, foot.x, foot.y + 10, 44, ent.hpOrQty, ent.maxHpOrLockTicks, '#3ed660');
        }
        const head = proj.worldToScreen(ent.renderX, ent.renderY, 1.88 + jumpZ, this.pt);
        const bubble = store.socialBubbles?.get(ent.entityId);
        if (bubble) {
          let topY = head.y - 6;
          if (bubble.name) {
            this.drawPill(ctx, head.x, topY, bubble.name, '#dce8ff', 'rgba(10, 14, 28, 0.78)');
            topY -= 17;
          }
          if (bubble.text && (!bubble.textUntilMs || bubble.textUntilMs > realNowMs)) {
            const alpha = bubble.textUntilMs ? Math.min(1, (bubble.textUntilMs - realNowMs) / 600) : 1;
            ctx.save(); ctx.globalAlpha = alpha;
            this.drawPill(ctx, head.x, topY, bubble.text, '#101424', 'rgba(242, 248, 255, 0.94)');
            ctx.restore();
            topY -= 22;
          }
          if (bubble.emoteId && (!bubble.emoteUntilMs || bubble.emoteUntilMs > realNowMs)) {
            const startMs = bubble.emoteStartedAtMs ?? ((bubble.emoteUntilMs ?? realNowMs) - 2800);
            const ageSec = Math.max(0, (realNowMs - startMs) / 1000);
            drawAnimatedEmote(ctx, bubble.emoteId, head.x, topY - 18, ageSec, 2.8);
          }
        }
      } else if (ent.kind === ENTITY_KIND.MONSTER && !isDead) {
        const isBoss = ent.archetypeOrItemId === MONSTER_ARCHETYPE.VOID_WEAVER;
        if (ent.hpOrQty < ent.maxHpOrLockTicks || ent.entityId === store.selectedTargetId || isBoss) {
          const foot = proj.worldToScreen(ent.renderX, ent.renderY, 0, this.pt);
          if (foot.depth <= 1 && foot.x >= -80 && foot.x <= w + 80) {
            this.drawHpBar(ctx, foot.x, foot.y + 8, isBoss ? 72 : 40, ent.hpOrQty, ent.maxHpOrLockTicks, isBoss ? '#c048ff' : '#ff5e8c');
            if (isBoss) {
              const top = proj.worldToScreen(ent.renderX, ent.renderY, 3.3, this.pt);
              this.drawPill(ctx, top.x, top.y, 'VOID WEAVER', '#f0c4ff', 'rgba(28, 12, 52, 0.88)');
            }
          }
        }
      } else if (ent.kind === ENTITY_KIND.NPC) {
        const top = proj.worldToScreen(ent.renderX, ent.renderY, 2.35, this.pt);
        if (top.depth <= 1 && top.x >= -80 && top.x <= w + 80) {
          const healer = ent.archetypeOrItemId === NPC_KIND.HEALER;
          this.drawPill(ctx, top.x, top.y, healer ? 'Medic Aria' : 'Relay Warp', healer ? '#b6ffe0' : '#b8f2ff', 'rgba(10, 20, 34, 0.85)');
        }
      } else if (ent.kind === ENTITY_KIND.PORTAL) {
        const top = proj.worldToScreen(ent.renderX, ent.renderY, 2.65, this.pt);
        if (top.depth <= 1 && top.x >= -80 && top.x <= w + 80) {
          const lbl = ent.archetypeOrItemId === 0 ? 'Starhaven Base' : ent.archetypeOrItemId === 2 ? 'Void Vault' : 'Nebula Outpost';
          this.drawPill(ctx, top.x, top.y, lbl, '#9cf8ff', 'rgba(8, 16, 30, 0.88)');
        }
      } else if (ent.kind === ENTITY_KIND.CHEST) {
        const opened = isChestOpened(store, ent.archetypeOrItemId || ent.entityId) || ent.hpOrQty <= 0;
        if (!opened && Math.hypot(ent.renderX - selfPos.x, ent.renderY - selfPos.y) <= 3.0) {
          const top = proj.worldToScreen(ent.renderX, ent.renderY, 1.35, this.pt);
          if (top.depth <= 1) this.drawChestPrompt(ctx, top.x, top.y, nowSec);
        }
      } else if (ent.kind === ENTITY_KIND.GROUND_DROP) {
        const top = proj.worldToScreen(ent.renderX, ent.renderY, 0.95, this.pt);
        if (top.depth <= 1 && top.x >= -60 && top.x <= w + 60) {
          const def = getItemDef(ent.archetypeOrItemId);
          this.drawPill(ctx, top.x, top.y, def ? def.name : 'Loot', rarityColor(ent.archetypeOrItemId), 'rgba(8, 12, 22, 0.82)');
        }
      }
    }

    // Cast progress bars
    ctx.font = 'bold 10px system-ui, sans-serif';
    ctx.textAlign = 'center';
    for (let i = 0; i < vfx.casts.length; i++) {
      const c = vfx.casts[i]!;
      if (!c.active) continue;
      const ent = store.getEntityById(c.entityId);
      if (!ent) continue;
      const p = proj.worldToScreen(ent.renderX, ent.renderY, 2.25, this.pt);
      const t = Math.max(0, Math.min(1, c.ageSec / c.durSec));
      ctx.fillStyle = '#0e1424'; ctx.fillRect(p.x - 29, p.y - 1, 58, 8);
      ctx.fillStyle = '#243048'; ctx.fillRect(p.x - 28, p.y, 56, 6);
      ctx.fillStyle = '#5ee8ff'; ctx.fillRect(p.x - 28, p.y, Math.round(56 * t), 6);
      const spell = getSpellById(c.skillId);
      if (spell) {
        ctx.strokeStyle = '#0b1020'; ctx.lineWidth = 2.6;
        ctx.strokeText(spell.name, p.x, p.y - 4);
        ctx.fillStyle = '#d4f8ff'; ctx.fillText(spell.name, p.x, p.y - 4);
      }
    }

    // Skill callout banners (sleek RO M dark pill with element-tinted border)
    ctx.font = 'bold 12px system-ui, sans-serif';
    ctx.textAlign = 'center';
    for (let i = 0; i < vfx.banners.length; i++) {
      const b = vfx.banners[i]!;
      if (!b.active) continue;
      const t = b.ageSec / b.durSec;
      const p = proj.worldToScreen(b.wx, b.wy, 2.45, this.pt);
      const by = p.y - t * 14;
      const tw = ctx.measureText(b.label).width + 16;
      const bx = p.x - tw * 0.5;
      ctx.save();
      ctx.globalAlpha = 1 - Math.max(0, (t - 0.6) / 0.4);
      ctx.fillStyle = 'rgba(12, 16, 32, 0.82)';
      ctx.strokeStyle = b.color;
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.roundRect(bx, by - 14, tw, 19, 9);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#ffffff';
      ctx.fillText(b.label, p.x, by - 1);
      ctx.restore();
    }

    // Floating damage / crit / heal / miss / lucky numbers (directional arc + hit-stop punch scale)
    for (let i = 0; i < vfx.pops.length; i++) {
      const pop = vfx.pops[i]!;
      if (!pop.active) continue;
      const t = Math.min(1, pop.ageSec / pop.durSec);
      const p = proj.worldToScreen(pop.wx, pop.wy, 1.55, this.pt);
      const easeOut = 1 - (1 - t) * (1 - t);
      const x = p.x + pop.arcOffset * easeOut;
      const y = pop.isHeal
        ? p.y - easeOut * 34
        : p.y - Math.sin(t * Math.PI) * (pop.isCrit ? 42 : 30) - easeOut * 6;
      const punch = pop.ageSec < pop.hitStopHoldSec + 0.1
        ? 1 + Math.max(0, 1 - pop.ageSec / Math.max(0.06, pop.hitStopHoldSec + 0.1)) * (pop.isCrit ? 0.36 : 0.18)
        : 1;
      const alpha = 1 - Math.max(0, (t - 0.58) / 0.42);
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.translate(x, y);
      ctx.scale(punch, punch);
      ctx.textAlign = 'center';
      if (pop.text === 'LUK!') {
        drawLuckyCloud(ctx, 0, -4);
        ctx.font = '900 11px system-ui, sans-serif';
        ctx.strokeStyle = '#14447a'; ctx.lineWidth = 3;
        ctx.strokeText('LUK', 0, 1);
        ctx.fillStyle = '#ffe55c'; ctx.fillText('LUK', 0, 1);
      } else if (pop.isCrit) {
        drawCritStarburst(ctx, 0, -5, 22, alpha * 0.94);
        ctx.font = '900 19px system-ui, sans-serif';
        ctx.strokeStyle = '#3b0b12'; ctx.lineWidth = 5;
        ctx.strokeText(pop.text, 0, 0);
        ctx.fillStyle = '#fff9c4'; ctx.fillText(pop.text, 0, 0);
        ctx.font = '900 10px system-ui, sans-serif';
        ctx.strokeText('CRIT!', 0, -16);
        ctx.fillStyle = '#ff8070'; ctx.fillText('CRIT!', 0, -16);
      } else if (pop.isHeal) {
        ctx.font = '900 16px system-ui, sans-serif';
        ctx.strokeStyle = '#0d3b24'; ctx.lineWidth = 4.2;
        ctx.strokeText(pop.text, 0, 0);
        ctx.fillStyle = '#8cffb4';
        ctx.fillText(pop.text, 0, 0);
      } else {
        ctx.font = '900 16px system-ui, sans-serif';
        ctx.strokeStyle = '#161b2c'; ctx.lineWidth = 4.2;
        ctx.strokeText(pop.text, 0, 0);
        ctx.fillStyle = pop.color.startsWith('#5e') ? '#b6ffca' : '#ffffff';
        ctx.fillText(pop.text, 0, 0);
      }
      ctx.restore();
    }

    this.renderVignettes(ctx, w, h, store, deathActive, nowSec, realNowMs);
  }

  private drawChestPrompt(ctx: CanvasRenderingContext2D, cx: number, cy: number, nowSec: number): void {
    const bob = Math.sin(nowSec * 5) * 3;
    ctx.save();
    ctx.strokeStyle = 'rgba(255, 224, 102, 0.9)';
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.arc(cx, cy + bob, 11 + (nowSec % 0.8) * 6, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = '#ffe57a';
    ctx.font = 'bold 10px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('✦', cx, cy + 4 + bob);
    ctx.restore();
  }

  private drawPill(ctx: CanvasRenderingContext2D, cx: number, y: number, text: string, color: string, bg: string): void {
    ctx.save();
    ctx.font = 'bold 10px system-ui, sans-serif';
    const pw = ctx.measureText(text).width + 10;
    ctx.fillStyle = bg; ctx.fillRect(Math.round(cx - pw * 0.5), Math.round(y - 12), Math.round(pw), 14);
    ctx.fillStyle = color; ctx.textAlign = 'center'; ctx.fillText(text, Math.round(cx), Math.round(y - 2));
    ctx.restore();
  }

  private drawHpBar(ctx: CanvasRenderingContext2D, cx: number, y: number, w: number, hp: number, maxHp: number, color: string): void {
    const ratio = Math.max(0, Math.min(1, hp / Math.max(1, maxHp)));
    const x = Math.round(cx - w * 0.5);
    ctx.fillStyle = '#0e1220'; ctx.fillRect(x - 1, y - 1, w + 2, 6);
    ctx.fillStyle = '#2d364d'; ctx.fillRect(x, y, w, 4);
    ctx.fillStyle = color; ctx.fillRect(x, y, Math.round(w * ratio), 4);
  }

  private renderVignettes(
    ctx: CanvasRenderingContext2D, w: number, h: number,
    store: RenderStoreView, deathActive: boolean, nowSec: number, realNowMs: number,
  ): void {
    const cx = w * 0.5;
    const cy = h * 0.5;
    const outerR = Math.hypot(cx, cy);
    const hp = store.selfHp ?? store.selfMaxHp ?? 100;
    const maxHp = Math.max(1, store.selfMaxHp ?? 100);
    const hpRatio = Math.max(0, Math.min(1, hp / maxHp));
    if (!deathActive && hpRatio < 0.5) {
      const sev = (0.5 - hpRatio) / 0.5;
      const pulse = 0.5 + 0.5 * Math.sin(nowSec * (5.5 + sev * 8));
      const grad = ctx.createRadialGradient(cx, cy, outerR * Math.max(0.2, 0.56 - sev * 0.3), cx, cy, outerR);
      grad.addColorStop(0, 'rgba(0,0,0,0)');
      grad.addColorStop(0.65, `rgba(168,12,24,${(sev * (0.3 + pulse * 0.2)).toFixed(3)})`);
      grad.addColorStop(1, `rgba(18,2,6,${Math.min(0.72, sev * 0.65).toFixed(3)})`);
      ctx.fillStyle = grad; ctx.fillRect(0, 0, w, h);
    }
    const hitAge = store.lastHitAtMs ? realNowMs - store.lastHitAtMs : 9999;
    if (hitAge >= 0 && hitAge < 320) {
      const t = 1 - hitAge / 320;
      const grad = ctx.createRadialGradient(cx, cy, outerR * 0.4, cx, cy, outerR);
      grad.addColorStop(0, 'rgba(255,24,38,0)');
      grad.addColorStop(1, `rgba(255,24,38,${(0.56 * t * t).toFixed(3)})`);
      ctx.fillStyle = grad; ctx.fillRect(0, 0, w, h);
    }
  }
}
