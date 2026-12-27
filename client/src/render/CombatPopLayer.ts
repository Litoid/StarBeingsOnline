// made by alienGraphs | client/src/render/CombatPopLayer.ts
import { getSpellById } from '@rpg/shared';
import { drawCritStarburst } from './CombatEffects.js';
import type { IsoProjection, ScreenPoint } from './IsoProjection.js';
import type { RenderStoreView } from './RenderStoreView.js';

export interface DamagePop {
  active: boolean;
  wx: number;
  wy: number;
  text: string;
  color: string;
  isCrit: boolean;
  startedAtMs: number;
  durationMs: number;
  arcOffset: number;
}

export interface CastBanner {
  active: boolean;
  wx: number;
  wy: number;
  label: string;
  color: string;
  startedAtMs: number;
  durationMs: number;
}

export interface ActiveCast {
  active: boolean;
  entityId: number;
  skillId: number;
  startedAtMs: number;
  durationMs: number;
}

function drawLuckyCloud(ctx: CanvasRenderingContext2D, cx: number, cy: number): void {
  ctx.save();
  ctx.fillStyle = '#eef8ff';
  ctx.strokeStyle = '#4ea8e8';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(cx - 12, cy + 1, 8, Math.PI * 0.5, Math.PI * 1.5);
  ctx.arc(cx - 4, cy - 6, 9, Math.PI, Math.PI * 1.9);
  ctx.arc(cx + 7, cy - 5, 8.5, Math.PI * 1.1, Math.PI * 2);
  ctx.arc(cx + 14, cy + 1, 7.5, Math.PI * 1.5, Math.PI * 0.5);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.restore();
}

export function renderCastBars(
  ctx: CanvasRenderingContext2D,
  proj: IsoProjection,
  store: RenderStoreView,
  casts: readonly ActiveCast[],
  pt: ScreenPoint,
  nowMs: number,
): void {
  const scale = proj.getTileScale();
  const barW = 58;
  const barH = 6;
  ctx.save();
  ctx.font = 'bold 10px system-ui, sans-serif';
  ctx.textAlign = 'center';
  for (let i = 0; i < casts.length; i++) {
    const c = casts[i];
    if (!c || !c.active) continue;
    const age = nowMs - c.startedAtMs;
    if (age >= c.durationMs) {
      c.active = false;
      continue;
    }
    const ent = store.getEntityById(c.entityId);
    if (!ent) continue;
    const t = Math.max(0, Math.min(1, age / c.durationMs));
    const p = proj.worldToScreen(ent.renderX, ent.renderY, 0, pt);
    const bx = Math.round(p.x - barW * 0.5);
    const by = Math.round(p.y - scale * 1.54);
    const spell = getSpellById(c.skillId);
    const label = spell ? spell.name : 'Casting...';

    ctx.fillStyle = '#0e1424';
    ctx.fillRect(bx - 1, by - 1, barW + 2, barH + 2);
    ctx.fillStyle = '#243048';
    ctx.fillRect(bx, by, barW, barH);
    ctx.fillStyle = '#5ee8ff';
    ctx.fillRect(bx, by, Math.round(barW * t), barH);

    ctx.strokeStyle = '#0b1020';
    ctx.lineWidth = 2.6;
    ctx.strokeText(label, p.x, by - 4);
    ctx.fillStyle = '#d4f8ff';
    ctx.fillText(label, p.x, by - 4);
  }
  ctx.restore();
}

export function renderCastBanners(
  ctx: CanvasRenderingContext2D,
  proj: IsoProjection,
  banners: readonly CastBanner[],
  pt: ScreenPoint,
  nowMs: number,
): void {
  const scale = proj.getTileScale();
  ctx.save();
  ctx.font = 'bold 12px system-ui, sans-serif';
  ctx.textAlign = 'center';
  for (let i = 0; i < banners.length; i++) {
    const b = banners[i];
    if (!b || !b.active) continue;
    const age = nowMs - b.startedAtMs;
    if (age >= b.durationMs) {
      b.active = false;
      continue;
    }
    const t = age / b.durationMs;
    const p = proj.worldToScreen(b.wx, b.wy, 1.65, pt);
    ctx.globalAlpha = 1 - Math.max(0, (t - 0.6) / 0.4);
    const y = p.y - scale * 0.15 - t * 12;
    ctx.strokeStyle = '#101628';
    ctx.lineWidth = 3;
    ctx.strokeText(b.label, p.x, y);
    ctx.fillStyle = b.color;
    ctx.fillText(b.label, p.x, y);
  }
  ctx.restore();
}

export function renderDamagePops(
  ctx: CanvasRenderingContext2D,
  proj: IsoProjection,
  pops: readonly DamagePop[],
  pt: ScreenPoint,
  nowMs: number,
): void {
  ctx.save();
  ctx.textAlign = 'center';
  for (let i = 0; i < pops.length; i++) {
    const pop = pops[i];
    if (!pop || !pop.active) continue;
    const age = nowMs - pop.startedAtMs;
    if (age >= pop.durationMs) {
      pop.active = false;
      continue;
    }
    const t = age / pop.durationMs;
    const p = proj.worldToScreen(pop.wx, pop.wy, 1.15, pt);
    const arc = Math.sin(t * Math.PI) * (pop.isCrit ? 34 : 26);
    const x = p.x + pop.arcOffset * t;
    const y = p.y - arc;
    const alpha = 1 - Math.max(0, (t - 0.55) / 0.45);
    ctx.globalAlpha = alpha;

    if (pop.text === 'LUK!') {
      drawLuckyCloud(ctx, x, y - 4);
      ctx.font = '900 11px system-ui, sans-serif';
      ctx.strokeStyle = '#14447a';
      ctx.lineWidth = 2.6;
      ctx.strokeText('LUK', x, y + 1);
      ctx.fillStyle = '#ffe55c';
      ctx.fillText('LUK', x, y + 1);
    } else if (pop.isCrit) {
      drawCritStarburst(ctx, x, y - 5, 22, alpha * 0.92);
      ctx.font = 'bold 17px system-ui, sans-serif';
      ctx.strokeStyle = '#4f0c12';
      ctx.lineWidth = 4;
      ctx.strokeText(pop.text, x, y);
      ctx.fillStyle = '#fff3a0';
      ctx.fillText(pop.text, x, y);
      ctx.font = 'bold 9px system-ui, sans-serif';
      ctx.strokeText('CRIT!', x, y - 15);
      ctx.fillStyle = '#ff6b6b';
      ctx.fillText('CRIT!', x, y - 15);
    } else {
      ctx.font = 'bold 14px system-ui, sans-serif';
      ctx.strokeStyle = '#121526';
      ctx.lineWidth = 3;
      ctx.strokeText(pop.text, x, y);
      ctx.fillStyle = pop.color;
      ctx.fillText(pop.text, x, y);
    }
  }
  ctx.restore();
}
