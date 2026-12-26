// made by alienGraphs | client/src/render/ArticulatedHero.ts
import { ENTITY_ANIM_STATE, ITEM_ID } from '@rpg/shared';
import type { BaseDir5 } from './SpriteDirections.js';

export interface HeroRigParams {
  sx: number;
  sy: number;
  scale: number;
  baseDir5: BaseDir5;
  mirrorX: boolean;
  animState: number;
  walking: boolean;
  sprinting: boolean;
  attacking: boolean;
  atkProg: number;
  casting: boolean;
  isDead: boolean;
  isFlashing: boolean;
  weaponId: number;
  headgearId: number;
  entityId: number;
  nowMs: number;
}

// ===== MULTI-PART ARTICULATED 2.5D CHIBI MAGICIAN RIG =====
export function drawArticulatedHero(ctx: CanvasRenderingContext2D, p: HeroRigParams): void {
  const s = p.scale;
  const dir = p.mirrorX ? -1 : 1;
  const isBack = p.baseDir5 === 4 || p.baseDir5 === 3;
  const isSide = p.baseDir5 === 2;

  ctx.save();
  ctx.translate(Math.round(p.sx), Math.round(p.sy + 2));
  if (p.isFlashing) {
    ctx.filter = 'brightness(2.15) saturate(0.2)';
  }

  if (p.isDead) {
    drawCollapsedHero(ctx, s);
    ctx.restore();
    return;
  }

  // Independent stride cycle for legs, arms, coat, and hair (zero cardboard tilt!)
  const strideFreq = p.sprinting ? 0.022 : 0.0155;
  const phase = p.nowMs * strideFreq + p.entityId * 1.1;
  const walkSin = p.walking ? Math.sin(phase) : 0;
  const walkCos = p.walking ? Math.cos(phase) : 0;
  const strideAmp = p.sprinting ? s * 0.22 : s * 0.15;
  const breath = Math.sin(p.nowMs * 0.0032 + p.entityId) * s * 0.022;
  const bodyBob = p.walking ? -Math.abs(walkSin) * (p.sprinting ? s * 0.09 : s * 0.055) : breath;

  const atkSwing = p.attacking ? Math.sin(Math.min(1, p.atkProg) * Math.PI) : 0;
  const castPulse = p.casting ? 0.5 + 0.5 * Math.sin(p.nowMs * 0.014) : 0;

  // Flip horizontally via scale so all limb offsets work cleanly in local space
  ctx.scale(dir, 1);

  const hipY = -s * 0.34 + bodyBob;
  const torsoTopY = -s * 0.84 + bodyBob;
  const headY = -s * 1.12 + bodyBob;

  // 1. BACK FLOWING RED HAIR LAYER (behind torso & arms)
  const hairSway = p.walking ? -walkSin * s * 0.07 : Math.sin(p.nowMs * 0.0028) * s * 0.025;
  ctx.fillStyle = '#8c2818';
  ctx.beginPath();
  ctx.moveTo(-s * 0.3, headY + s * 0.05);
  ctx.quadraticCurveTo(-s * 0.38 + hairSway, torsoTopY + s * 0.28, -s * 0.24 + hairSway, hipY + s * 0.06);
  ctx.lineTo(s * 0.24 + hairSway, hipY + s * 0.06);
  ctx.quadraticCurveTo(s * 0.36 + hairSway, torsoTopY + s * 0.28, s * 0.3, headY + s * 0.05);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = '#141326';
  ctx.lineWidth = Math.max(1.2, s * 0.045);
  ctx.stroke();

  // 2. ARTICULATED LEGS & BOOTS (alternating stride!)
  const leftLegX = (isSide ? -s * 0.04 : -s * 0.13) + walkSin * strideAmp;
  const rightLegX = (isSide ? s * 0.04 : s * 0.13) - walkSin * strideAmp;
  const leftLift = p.walking ? Math.max(0, walkCos) * (p.sprinting ? s * 0.14 : s * 0.09) : 0;
  const rightLift = p.walking ? Math.max(0, -walkCos) * (p.sprinting ? s * 0.14 : s * 0.09) : 0;

  drawLeg(ctx, leftLegX, hipY, -leftLift, s);
  drawLeg(ctx, rightLegX, hipY, -rightLift, s);

  // 3. BACK ARM (left arm, counter-swings opposite left leg)
  const backArmAngle = p.casting
    ? -1.25 - castPulse * 0.2
    : p.attacking
      ? -0.35 * atkSwing
      : -walkSin * (p.sprinting ? 0.65 : 0.42);
  drawArm(ctx, -s * 0.21, torsoTopY + s * 0.12, backArmAngle, s, false);

  // 4. INDIGO MAGICIAN COAT TORSO + FLOWING HEM
  const hemSway = p.walking ? -walkSin * s * 0.06 : 0;
  ctx.fillStyle = '#26235c';
  ctx.strokeStyle = '#111326';
  ctx.lineWidth = Math.max(1.2, s * 0.045);
  ctx.beginPath();
  ctx.moveTo(-s * 0.2, torsoTopY);
  ctx.lineTo(s * 0.2, torsoTopY);
  ctx.lineTo(s * 0.28 + hemSway, hipY + s * 0.14);
  ctx.quadraticCurveTo(hemSway, hipY + s * 0.2, -s * 0.28 + hemSway, hipY + s * 0.14);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Coat cyan trim & high collar
  ctx.fillStyle = '#5ee8ff';
  ctx.fillRect(-s * 0.18, torsoTopY, s * 0.36, s * 0.09);
  if (!isBack) {
    ctx.fillRect(-s * 0.03, torsoTopY + s * 0.06, s * 0.06, s * 0.48);
  }
  // Belt + gold buckle
  ctx.fillStyle = '#5a3520';
  ctx.fillRect(-s * 0.22, hipY - s * 0.06, s * 0.44, s * 0.08);
  if (!isBack) {
    ctx.fillStyle = '#f5cb52';
    ctx.fillRect(-s * 0.055, hipY - s * 0.07, s * 0.11, s * 0.1);
  }

  // 5. CHIBI HEAD, FACE & LAYERED RED HAIR
  drawChibiHead(ctx, 0, headY, s, p.baseDir5, isBack, isSide, hairSway);

  // 6. EQUIPPED HEADGEAR
  drawHeadgear(ctx, 0, headY, s, p.headgearId);

  // 7. FRONT ARM + EQUIPPED WEAPON (right arm, counter-swings / swings weapon / raises on cast)
  const frontArmAngle = p.casting
    ? -1.45 - castPulse * 0.25
    : p.attacking
      ? -1.15 + atkSwing * 1.95
      : walkSin * (p.sprinting ? 0.68 : 0.45);
  const handPos = drawArm(ctx, s * 0.21, torsoTopY + s * 0.12, frontArmAngle, s, true);
  drawHeldWeapon(ctx, handPos.x, handPos.y, frontArmAngle, s, p.weaponId, p.casting, p.nowMs);

  ctx.restore();
}

function drawLeg(ctx: CanvasRenderingContext2D, x: number, hipY: number, footOffsetY: number, s: number): void {
  const footY = footOffsetY;
  // Upper leg / legging
  ctx.strokeStyle = '#181830';
  ctx.lineWidth = Math.max(3, s * 0.15);
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(x * 0.55, hipY);
  ctx.lineTo(x, footY - s * 0.07);
  ctx.stroke();

  // Boot
  ctx.fillStyle = '#4a2e25';
  ctx.strokeStyle = '#111220';
  ctx.lineWidth = Math.max(1.1, s * 0.04);
  ctx.beginPath();
  ctx.ellipse(x + s * 0.03, footY - s * 0.04, s * 0.12, s * 0.075, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
}

function drawArm(
  ctx: CanvasRenderingContext2D,
  shX: number,
  shY: number,
  angle: number,
  s: number,
  isFront: boolean,
): { x: number; y: number } {
  const len = s * 0.34;
  const hx = shX + Math.sin(angle) * len;
  const hy = shY + Math.cos(angle) * len;

  // Coat sleeve
  ctx.strokeStyle = '#141528';
  ctx.lineWidth = Math.max(3.6, s * 0.18);
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(shX, shY);
  ctx.lineTo(hx, hy);
  ctx.stroke();

  ctx.strokeStyle = isFront ? '#322e78' : '#242158';
  ctx.lineWidth = Math.max(2.2, s * 0.11);
  ctx.beginPath();
  ctx.moveTo(shX, shY);
  ctx.lineTo(hx, hy);
  ctx.stroke();

  // Hand
  ctx.fillStyle = '#ffe0c4';
  ctx.strokeStyle = '#141528';
  ctx.lineWidth = Math.max(1, s * 0.035);
  ctx.beginPath();
  ctx.arc(hx, hy, s * 0.075, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  return { x: hx, y: hy };
}

function drawChibiHead(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  s: number,
  baseDir5: BaseDir5,
  isBack: boolean,
  isSide: boolean,
  hairSway: number,
): void {
  const hr = s * 0.31;

  // Head base
  ctx.fillStyle = isBack ? '#d44c24' : '#ffe2c7';
  ctx.strokeStyle = '#141326';
  ctx.lineWidth = Math.max(1.2, s * 0.045);
  ctx.beginPath();
  ctx.arc(cx, cy, hr, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // Expressive anime eyes (when facing front/side)
  if (!isBack) {
    const eyeY = cy + s * 0.03;
    const eyeShift = isSide ? s * 0.11 : baseDir5 === 1 ? s * 0.05 : 0;
    const drawEye = (ex: number): void => {
      ctx.fillStyle = '#2d1c59';
      ctx.beginPath();
      ctx.ellipse(ex, eyeY, s * 0.052, s * 0.072, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#6c42c4';
      ctx.beginPath();
      ctx.arc(ex, eyeY + s * 0.015, s * 0.032, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(ex - s * 0.016, eyeY - s * 0.025, s * 0.02, 0, Math.PI * 2);
      ctx.fill();
    };
    if (isSide) {
      drawEye(cx + eyeShift);
    } else {
      drawEye(cx - s * 0.1 + eyeShift);
      drawEye(cx + s * 0.1 + eyeShift);
    }
  }

  // Top & bangs vibrant red hair
  ctx.fillStyle = '#e05326';
  ctx.beginPath();
  ctx.arc(cx, cy - s * 0.05, hr * 1.08, Math.PI * 0.92, Math.PI * 2.08);
  ctx.quadraticCurveTo(cx + hr * 0.7, cy + s * 0.02, cx + hr * 0.32, cy - s * 0.02);
  ctx.quadraticCurveTo(cx, cy + s * 0.06, cx - hr * 0.34, cy - s * 0.02);
  ctx.quadraticCurveTo(cx - hr * 0.75, cy + s * 0.04, cx - hr * 1.02, cy + s * 0.06);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Side locks framing face
  ctx.fillStyle = '#d44720';
  ctx.beginPath();
  ctx.ellipse(cx - hr * 0.88 + hairSway * 0.3, cy + s * 0.14, s * 0.09, s * 0.2, 0.12, 0, Math.PI * 2);
  ctx.ellipse(cx + hr * 0.88 + hairSway * 0.3, cy + s * 0.14, s * 0.09, s * 0.2, -0.12, 0, Math.PI * 2);
  ctx.fill();

  // Warm hair highlight arc
  ctx.strokeStyle = '#ff9d57';
  ctx.lineWidth = Math.max(1.5, s * 0.055);
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.arc(cx, cy - s * 0.06, hr * 0.72, Math.PI * 1.18, Math.PI * 1.78);
  ctx.stroke();
}

function drawHeadgear(ctx: CanvasRenderingContext2D, cx: number, headY: number, s: number, headgearId: number): void {
  if (headgearId === ITEM_ID.COMET_HAT) {
    ctx.fillStyle = '#251e5a';
    ctx.beginPath();
    ctx.ellipse(cx, headY - s * 0.22, s * 0.44, s * 0.11, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(cx - s * 0.26, headY - s * 0.22);
    ctx.lineTo(cx + s * 0.06, headY - s * 0.74);
    ctx.lineTo(cx + s * 0.26, headY - s * 0.22);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#ffdf66';
    ctx.beginPath();
    ctx.arc(cx, headY - s * 0.38, s * 0.075, 0, Math.PI * 2);
    ctx.fill();
  } else if (headgearId === ITEM_ID.VOID_HELM) {
    ctx.fillStyle = '#1b1636';
    ctx.beginPath();
    ctx.arc(cx, headY - s * 0.12, s * 0.32, Math.PI, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#5ee8ff';
    ctx.fillRect(cx - s * 0.2, headY - s * 0.16, s * 0.4, s * 0.075);
  } else if (headgearId === ITEM_ID.RUNE_CIRCLET) {
    ctx.strokeStyle = '#f5ca4c';
    ctx.lineWidth = Math.max(1.6, s * 0.055);
    ctx.beginPath();
    ctx.ellipse(cx, headY - s * 0.2, s * 0.28, s * 0.08, 0, 0, Math.PI * 2);
    ctx.stroke();
  }
}

function drawHeldWeapon(
  ctx: CanvasRenderingContext2D,
  hx: number,
  hy: number,
  armAngle: number,
  s: number,
  weaponId: number,
  casting: boolean,
  nowMs: number,
): void {
  ctx.save();
  ctx.translate(hx, hy);
  ctx.rotate(-armAngle * 0.65);

  const glow = 0.72 + 0.28 * Math.sin(nowMs * 0.01);
  if (weaponId === ITEM_ID.NOVICE_KNIFE) {
    // Crisp curved dagger / blade
    ctx.strokeStyle = '#e8f4ff';
    ctx.lineWidth = Math.max(2.2, s * 0.075);
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(0, s * 0.04);
    ctx.lineTo(s * 0.28, -s * 0.22);
    ctx.stroke();
    ctx.strokeStyle = '#6ef0ff';
    ctx.lineWidth = 1.2;
    ctx.stroke();
  } else if (weaponId === ITEM_ID.HUNTER_BOW) {
    ctx.strokeStyle = '#b88248';
    ctx.lineWidth = Math.max(2, s * 0.065);
    ctx.beginPath();
    ctx.arc(s * 0.05, 0, s * 0.34, -1.25, 1.25);
    ctx.stroke();
    ctx.strokeStyle = '#70f0ff';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(s * 0.16, -s * 0.32);
    ctx.lineTo(s * 0.16, s * 0.32);
    ctx.stroke();
  } else {
    // Default Magician Staff / Starwood Staff
    const isStarwood = weaponId === ITEM_ID.STARWOOD_STAFF;
    ctx.strokeStyle = '#8d5b34';
    ctx.lineWidth = Math.max(2.2, s * 0.07);
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(-s * 0.04, s * 0.38);
    ctx.lineTo(s * 0.08, -s * 0.56);
    ctx.stroke();

    const orbX = s * 0.08;
    const orbY = -s * 0.62;
    const orbR = s * (casting ? 0.24 : 0.18);
    ctx.fillStyle = isStarwood
      ? `rgba(94, 245, 255, ${0.48 * glow})`
      : `rgba(130, 225, 255, ${0.42 * glow})`;
    ctx.beginPath();
    ctx.arc(orbX, orbY, orbR, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = isStarwood ? '#b4fcff' : '#e6f7ff';
    ctx.beginPath();
    ctx.arc(orbX, orbY, orbR * 0.48, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

function drawCollapsedHero(ctx: CanvasRenderingContext2D, s: number): void {
  ctx.fillStyle = '#252158';
  ctx.beginPath();
  ctx.ellipse(0, -s * 0.1, s * 0.45, s * 0.18, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#d95026';
  ctx.beginPath();
  ctx.arc(-s * 0.34, -s * 0.14, s * 0.22, 0, Math.PI * 2);
  ctx.fill();
}

export { ENTITY_ANIM_STATE };
