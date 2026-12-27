// made by alienGraphs | client/src/render/EmoteAnimator.ts
import { EMOTE_ID } from '@rpg/shared';

// ===== BORDERLESS ANIMATED WORLD EMOTES (FLOATING ABOVE HEAD) =====
function drawHeartPath(ctx: CanvasRenderingContext2D, r: number): void {
  ctx.beginPath();
  ctx.moveTo(0, r * 0.88);
  ctx.bezierCurveTo(-r * 1.15, r * 0.15, -r * 1.05, -r * 0.82, -r * 0.45, -r * 0.72);
  ctx.bezierCurveTo(-r * 0.15, -r * 0.66, 0, -r * 0.35, 0, -r * 0.25);
  ctx.bezierCurveTo(0, -r * 0.35, r * 0.15, -r * 0.66, r * 0.45, -r * 0.72);
  ctx.bezierCurveTo(r * 1.05, -r * 0.82, r * 1.15, r * 0.15, 0, r * 0.88);
  ctx.closePath();
}

function drawStarPath(ctx: CanvasRenderingContext2D, outerR: number, innerR: number): void {
  ctx.beginPath();
  for (let i = 0; i < 10; i++) {
    const rad = (i & 1) === 0 ? outerR : innerR;
    const ang = (i * Math.PI) / 5 - Math.PI * 0.5;
    const x = Math.cos(ang) * rad;
    const y = Math.sin(ang) * rad;
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.closePath();
}

function drawWaveEmote(ctx: CanvasRenderingContext2D, t: number): void {
  const swing = Math.sin(t * 14) * 0.42;
  ctx.save();
  ctx.rotate(swing);
  ctx.shadowColor = 'rgba(255, 214, 102, 0.78)';
  ctx.shadowBlur = 12;
  // Palm + fingers silhouette (no circular border)
  ctx.fillStyle = '#ffe0a8';
  ctx.strokeStyle = '#6e451e';
  ctx.lineWidth = 1.6;
  ctx.lineJoin = 'round';
  ctx.beginPath();
  ctx.roundRect(-8, -4, 16, 15, 6);
  ctx.fill();
  ctx.stroke();
  const fingers = [-6.5, -2.5, 1.5, 5.5];
  for (let i = 0; i < fingers.length; i++) {
    ctx.beginPath();
    ctx.roundRect(fingers[i]! - 1.8, -14 + (i === 3 ? 3 : 0), 3.6, 12, 2);
    ctx.fill();
    ctx.stroke();
  }
  ctx.beginPath();
  ctx.roundRect(-13, 0, 7, 4, 2);
  ctx.fill();
  ctx.stroke();
  ctx.restore();

  // Motion arcs flanking waving hand
  ctx.save();
  ctx.strokeStyle = `rgba(255, 240, 156, ${0.55 + 0.45 * Math.abs(Math.sin(t * 14))})`;
  ctx.lineWidth = 2;
  ctx.lineCap = 'round';
  ctx.beginPath(); ctx.arc(14, -10, 6, -0.8, 0.5); ctx.stroke();
  ctx.beginPath(); ctx.arc(-14, -10, 6, Math.PI - 0.5, Math.PI + 0.8); ctx.stroke();
  ctx.restore();
}

function drawHeartEmote(ctx: CanvasRenderingContext2D, t: number): void {
  const pulse = 1 + Math.sin(t * 10) * 0.14;
  ctx.save();
  ctx.scale(pulse, pulse);
  ctx.shadowColor = 'rgba(255, 72, 130, 0.85)';
  ctx.shadowBlur = 14;
  const grad = ctx.createRadialGradient(-4, -5, 1, 0, 0, 16);
  grad.addColorStop(0, '#ffd4e2');
  grad.addColorStop(0.45, '#ff4d82');
  grad.addColorStop(1, '#b81748');
  ctx.fillStyle = grad;
  drawHeartPath(ctx, 13.5);
  ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.68)';
  ctx.beginPath();
  ctx.ellipse(-4.8, -5.5, 3, 1.8, -0.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  // 2 floating mini hearts rising upward
  for (let i = 0; i < 2; i++) {
    const f = ((t * 0.95 + i * 0.5) % 1);
    const mx = (i === 0 ? -15 : 15) + Math.sin(t * 6 + i * 2) * 3;
    const my = -4 - f * 20;
    ctx.save();
    ctx.globalAlpha = (1 - f) * 0.9;
    ctx.translate(mx, my);
    ctx.fillStyle = i === 0 ? '#ff7ea6' : '#ffb8ce';
    drawHeartPath(ctx, 4.5);
    ctx.fill();
    ctx.restore();
  }
}

function drawSweatEmote(ctx: CanvasRenderingContext2D, t: number): void {
  const slide = (t * 0.9) % 1;
  const dy = slide * 8 - 4;
  const squash = 1 + Math.sin(t * 9) * 0.08;
  ctx.save();
  ctx.translate(0, dy);
  ctx.scale(1 / squash, squash);
  ctx.shadowColor = 'rgba(72, 200, 255, 0.8)';
  ctx.shadowBlur = 12;
  const grad = ctx.createLinearGradient(-5, -14, 5, 14);
  grad.addColorStop(0, '#d8f6ff');
  grad.addColorStop(0.55, '#42b8ff');
  grad.addColorStop(1, '#125fb8');
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.moveTo(0, -15);
  ctx.quadraticCurveTo(13, 2, 0, 14);
  ctx.quadraticCurveTo(-13, 2, 0, -15);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.85)';
  ctx.beginPath();
  ctx.ellipse(-3, 2, 2.2, 4.5, -0.25, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function drawAlertEmote(ctx: CanvasRenderingContext2D, t: number): void {
  const bounce = Math.abs(Math.sin(t * 11)) * -6;
  ctx.save();
  ctx.translate(0, bounce);
  ctx.shadowColor = 'rgba(255, 86, 64, 0.9)';
  ctx.shadowBlur = 14;
  ctx.fillStyle = '#ff4f42';
  ctx.strokeStyle = '#fff0a0';
  ctx.lineWidth = 1.8;
  ctx.beginPath();
  ctx.moveTo(-5, -16);
  ctx.lineTo(5, -16);
  ctx.lineTo(2.6, 4);
  ctx.lineTo(-2.6, 4);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(0, 11, 4.2, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.restore();

  // Radiating alert rays
  ctx.save();
  ctx.strokeStyle = `rgba(255, 224, 102, ${0.5 + 0.5 * Math.sin(t * 18)})`;
  ctx.lineWidth = 2;
  ctx.lineCap = 'round';
  const angles = [-2.4, -0.75, -1.57];
  for (let i = 0; i < angles.length; i++) {
    const a = angles[i]!;
    ctx.beginPath();
    ctx.moveTo(Math.cos(a) * 14, Math.sin(a) * 14 - 4);
    ctx.lineTo(Math.cos(a) * 21, Math.sin(a) * 21 - 4);
    ctx.stroke();
  }
  ctx.restore();
}

function drawStarEmote(ctx: CanvasRenderingContext2D, t: number): void {
  ctx.save();
  ctx.rotate(Math.sin(t * 4) * 0.25);
  ctx.shadowColor = 'rgba(255, 224, 88, 0.95)';
  ctx.shadowBlur = 14;
  const grad = ctx.createRadialGradient(-2, -3, 1, 0, 0, 16);
  grad.addColorStop(0, '#ffffe0');
  grad.addColorStop(0.55, '#ffd43b');
  grad.addColorStop(1, '#e68a00');
  ctx.fillStyle = grad;
  drawStarPath(ctx, 15, 6.5);
  ctx.fill();
  ctx.restore();

  // Twinkling mini sparkles
  for (let i = 0; i < 3; i++) {
    const tw = Math.max(0, Math.sin(t * 9 + i * 2.1));
    if (tw < 0.15) continue;
    const ang = t * 1.4 + (i * Math.PI * 2) / 3;
    ctx.save();
    ctx.translate(Math.cos(ang) * 18, Math.sin(ang) * 14);
    ctx.fillStyle = `rgba(255, 250, 200, ${tw})`;
    drawStarPath(ctx, 4.5 * tw, 1.4 * tw);
    ctx.fill();
    ctx.restore();
  }
}

function drawGgEmote(ctx: CanvasRenderingContext2D, t: number): void {
  const wave = Math.sin(t * 8) * 3;
  ctx.save();
  ctx.font = '900 18px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.shadowColor = 'rgba(72, 240, 255, 0.95)';
  ctx.shadowBlur = 14;
  ctx.lineWidth = 3.5;
  ctx.strokeStyle = '#0c1c36';
  ctx.strokeText('G', -8, wave);
  ctx.fillStyle = '#7dffcf';
  ctx.fillText('G', -8, wave);
  ctx.strokeText('G', 9, -wave);
  ctx.fillStyle = '#ffe57a';
  ctx.fillText('G', 9, -wave);
  ctx.restore();
}

export function drawAnimatedEmote(
  ctx: CanvasRenderingContext2D,
  emoteId: number,
  cx: number,
  cy: number,
  ageSec: number,
  durationSec = 2.8,
): void {
  if (ageSec < 0 || ageSec >= durationSec) return;
  const popIn = ageSec < 0.18
    ? 0.35 + (ageSec / 0.18) * 0.85
    : ageSec < 0.28
      ? 1.2 - ((ageSec - 0.18) / 0.1) * 0.2
      : 1.0;
  const fadeOut = ageSec > durationSec - 0.45 ? Math.max(0, (durationSec - ageSec) / 0.45) : 1;
  const floatY = -Math.min(1, ageSec / durationSec) * 14 - Math.sin(ageSec * 3.5) * 3;

  ctx.save();
  ctx.globalAlpha = fadeOut;
  ctx.translate(cx, cy + floatY);
  ctx.scale(popIn, popIn);
  if (emoteId === EMOTE_ID.HEART) drawHeartEmote(ctx, ageSec);
  else if (emoteId === EMOTE_ID.SWEAT) drawSweatEmote(ctx, ageSec);
  else if (emoteId === EMOTE_ID.EXCLAMATION) drawAlertEmote(ctx, ageSec);
  else if (emoteId === EMOTE_ID.STAR) drawStarEmote(ctx, ageSec);
  else if (emoteId === EMOTE_ID.GG) drawGgEmote(ctx, ageSec);
  else drawWaveEmote(ctx, ageSec);
  ctx.restore();
}
