// made by alienGraphs | client/src/render/BillboardSprites.ts
import {
  ENTITY_ANIM_STATE,
  ENTITY_FLAG_BITS,
  ENTITY_KIND,
  ITEM_ID,
  MONSTER_ARCHETYPE,
  NPC_KIND,
  getItemDef,
} from '@rpg/shared';
import type { ClientEntity } from '../net/WorldStateStore.js';
import type { AssetManifest } from './AssetManifest.js';
import {
  getChestSheet,
  getHeroActionsSheet,
  getHeroWalkBackSheet,
  getHeroWalkFrontSheet,
} from './HeroWalkSheets.js';
import type { IsoProjection, ScreenPoint } from './IsoProjection.js';
import {
  getSelfWorldPos,
  isChestOpened,
  type RenderStoreView,
} from './RenderStoreView.js';
import { resolveEightDirSpriteIndex, type BaseDir5 } from './SpriteDirections.js';

interface DrawEntry { ent: ClientEntity; sx: number; sy: number; depth: number; }

const WALK_CADENCE = [1, 0, 3, 2] as const;

function getDropRarityColor(itemId: number): string {
  if (itemId === ITEM_ID.GOLDEN_PORING_CARD || itemId === ITEM_ID.STARWOOD_STAFF || itemId === ITEM_ID.NOVA_LOOP) return '#ffcc40';
  if (itemId === ITEM_ID.VOID_HELM || itemId === ITEM_ID.ASTRAL_COAT) return '#cc73ff';
  if (itemId >= ITEM_ID.NOVICE_KNIFE) return '#6699ff';
  return '#ebebf2';
}

function isDrawableSprite(sprite: HTMLCanvasElement | HTMLImageElement | undefined): sprite is HTMLCanvasElement | HTMLImageElement {
  if (!sprite) return false;
  if (sprite instanceof HTMLImageElement) {
    return sprite.complete && sprite.naturalWidth > 0 && sprite.naturalHeight > 0;
  }
  return sprite.width > 0 && sprite.height > 0;
}

export class BillboardSprites {
  private readonly assets: AssetManifest;
  private readonly scratchPoint: ScreenPoint = { x: 0, y: 0, depth: 0 };
  private readonly drawPool: DrawEntry[] = [];
  private readonly activeList: DrawEntry[] = [];

  constructor(assets: AssetManifest) {
    this.assets = assets;
    for (let i = 0; i < 600; i++) {
      this.drawPool.push({ ent: null as unknown as ClientEntity, sx: 0, sy: 0, depth: 0 });
    }
  }

  render(ctx: CanvasRenderingContext2D, proj: IsoProjection, store: RenderStoreView, nowMs: number): void {
    const scale = proj.getTileScale();
    const selfPos = getSelfWorldPos(store);
    let count = 0;
    const entities = store.entities;

    for (let i = 0; i < entities.length; i++) {
      const ent = entities[i];
      if (!ent || !ent.active) continue;
      const pt = proj.worldToScreen(ent.renderX, ent.renderY, 0, this.scratchPoint);
      if (pt.x < -100 || pt.x > proj.viewportW + 100 || pt.y < -120 || pt.y > proj.viewportH + 100) continue;
      const slot = this.drawPool[count];
      if (!slot) break;
      slot.ent = ent;
      slot.sx = pt.x;
      slot.sy = pt.y;
      slot.depth = pt.depth;
      count += 1;
    }

    this.activeList.length = count;
    for (let i = 0; i < count; i++) this.activeList[i] = this.drawPool[i]!;
    this.activeList.sort((a, b) => a.depth - b.depth);

    const prevSmooth = ctx.imageSmoothingEnabled;
    for (let i = 0; i < count; i++) {
      const item = this.activeList[i];
      if (item) {
        ctx.save();
        ctx.globalAlpha = 1;
        this.drawEntity(ctx, proj, item.ent, item.sx, item.sy, scale, store, selfPos, nowMs);
        ctx.restore();
      }
    }
    ctx.imageSmoothingEnabled = prevSmooth;
  }

  private drawAnchoredSprite(
    ctx: CanvasRenderingContext2D,
    sprite: HTMLCanvasElement | HTMLImageElement,
    cx: number,
    footY: number,
    w: number,
    h: number,
    mirrorX: boolean,
    scaleX = 1,
    scaleY = 1,
    skewX = 0,
    srcX = 0,
    srcY = 0,
    srcW = 0,
    srcH = 0,
    flashWhite = false,
  ): void {
    const rw = Math.max(1, Math.round(w));
    const rh = Math.max(1, Math.round(h));
    const rx = Math.round(cx);
    const ry = Math.round(footY);
    ctx.save();
    ctx.imageSmoothingEnabled = sprite instanceof HTMLImageElement;
    if (flashWhite) {
      ctx.filter = 'brightness(2.2) saturate(0.25)';
    }
    ctx.translate(rx, ry);
    if (skewX !== 0) ctx.transform(1, 0, skewX, 1, 0, 0);
    ctx.scale((mirrorX ? -1 : 1) * scaleX, scaleY);
    if (srcW > 0 && srcH > 0) {
      ctx.drawImage(sprite, srcX, srcY, srcW, srcH, Math.round(-rw * 0.5), -rh, rw, rh);
    } else {
      ctx.drawImage(sprite, Math.round(-rw * 0.5), -rh, rw, rh);
    }
    ctx.restore();
  }

  private drawEntity(
    ctx: CanvasRenderingContext2D,
    proj: IsoProjection,
    ent: ClientEntity,
    sx: number,
    sy: number,
    scale: number,
    store: RenderStoreView,
    selfPos: { x: number; y: number },
    nowMs: number,
  ): void {
    const realNowMs = performance.now();
    const isSelf = ent.entityId === store.selfId;
    const isTarget = ent.entityId === store.selectedTargetId;
    const worldDir8 = ent.facingAndFlags & ENTITY_FLAG_BITS.DIR_MASK;
    const screenDir8 = proj.worldDirToScreenDir8(worldDir8);
    const { baseDir5, mirrorX } = resolveEightDirSpriteIndex(screenDir8);
    const isDead =
      ent.animState === ENTITY_ANIM_STATE.DEAD ||
      (ent.hpOrQty <= 0 &&
        ent.kind !== ENTITY_KIND.GROUND_DROP &&
        ent.kind !== ENTITY_KIND.NPC &&
        ent.kind !== ENTITY_KIND.PORTAL &&
        ent.kind !== ENTITY_KIND.CHEST);
    const wakeGrace =
      !isDead &&
      ((ent.facingAndFlags & ENTITY_FLAG_BITS.WAKE_GRACE) !== 0 ||
        (isSelf && store.lastServerTick < store.graceUntilTick));

    if (isTarget && !isDead) {
      const pulse = 0.5 + 0.5 * Math.sin(nowMs * 0.012);
      ctx.save();
      ctx.strokeStyle = ent.kind === ENTITY_KIND.MONSTER
        ? `rgba(255, 78, 114, ${0.65 + pulse * 0.35})`
        : `rgba(94, 232, 255, ${0.65 + pulse * 0.35})`;
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.ellipse(sx, sy + 2, scale * (0.44 + pulse * 0.05), scale * (0.24 + pulse * 0.03), 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    if (wakeGrace) {
      const pulse = 0.5 + 0.5 * Math.sin(nowMs * 0.01);
      ctx.save();
      ctx.strokeStyle = `rgba(255, 224, 102, ${0.45 + pulse * 0.45})`;
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.ellipse(sx, sy + 1, scale * 0.5, scale * 0.28, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    const isFlashing = ent.hitFlashUntilMs > realNowMs && !isDead;
    const recoilX = isFlashing ? Math.sin(realNowMs * 0.09) * 3.4 : 0;

    if (ent.kind === ENTITY_KIND.PLAYER) {
      this.drawPlayer(ctx, ent, sx, sy, scale, store, baseDir5, screenDir8, isSelf, isDead, isFlashing, recoilX, nowMs, realNowMs);
    } else if (ent.kind === ENTITY_KIND.MONSTER) {
      this.drawMonster(ctx, ent, sx, sy, scale, baseDir5, mirrorX, isDead, isFlashing, isTarget, recoilX, nowMs);
    } else if (ent.kind === ENTITY_KIND.NPC) {
      this.drawNpc(ctx, ent, sx, sy, scale, nowMs);
    } else if (ent.kind === ENTITY_KIND.PORTAL) {
      this.drawPortal(ctx, ent, sx, sy, scale, nowMs);
    } else if (ent.kind === ENTITY_KIND.CHEST) {
      const near = Math.hypot(ent.renderX - selfPos.x, ent.renderY - selfPos.y) <= 2.8;
      this.drawChest(ctx, sx, sy, scale, isChestOpened(store, ent.archetypeOrItemId || ent.entityId), near, nowMs);
    } else if (ent.kind === ENTITY_KIND.GROUND_DROP) {
      this.drawGroundDrop(ctx, ent, sx, sy, scale, nowMs);
    }
  }

  private drawPlayer(
    ctx: CanvasRenderingContext2D, ent: ClientEntity, sx: number, sy: number, scale: number,
    store: RenderStoreView, baseDir5: BaseDir5, screenDir8: number,
    isSelf: boolean, isDead: boolean, isFlashing: boolean, recoilX: number, nowMs: number, realNowMs: number,
  ): void {
    // Hero sheets natively face left; mirror horizontally when moving/facing right (NE, E, SE)
    const heroMirrorX = screenDir8 >= 1 && screenDir8 <= 3;
    const facingSign = heroMirrorX ? 1 : -1;

    const localSpeed = isSelf ? Math.hypot(store.localMoveWx, store.localMoveWy) : 0;
    const localWalking = isSelf && localSpeed > 0.08;
    const sprinting = isSelf && localSpeed > 1.15;
    const isDashing = isSelf && store.dashStartAtMs > 0 && realNowMs - store.dashStartAtMs < store.dashDurationMs;
    const jumpZ = isSelf && !isDead ? store.getSelfJumpZ(realNowMs) : 0;
    const defending = isSelf && !!store.defendActive && !isDead;
    const walking = !isDead && (ent.animState === ENTITY_ANIM_STATE.WALK || localWalking || isDashing);
    const atkAge = isSelf && store.lastAttackAtMs > 0 ? realNowMs - store.lastAttackAtMs : 9999;
    const attacking = !isDead && (ent.animState === ENTITY_ANIM_STATE.ATTACK || atkAge < 260);
    const atkProg = attacking ? Math.min(1, atkAge / 240) : 0;
    const hurtActive = !isDead && (ent.animState === ENTITY_ANIM_STATE.HIT || isFlashing);

    // Grounded contact shadow (stays on ground and shrinks gently while jumping)
    const jumpShadowMul = Math.max(0.58, 1 - jumpZ * 0.24);
    const shadowScale = (sprinting || isDashing ? 0.42 : 0.36) * jumpShadowMul;
    ctx.fillStyle = isDead ? 'rgba(8, 10, 20, 0.25)' : 'rgba(8, 10, 20, 0.56)';
    ctx.beginPath();
    ctx.ellipse(sx, sy + 2, scale * shadowScale, scale * 0.16 * jumpShadowMul, 0, 0, Math.PI * 2);
    ctx.fill();

    const walkSheet = baseDir5 >= 3 ? getHeroWalkBackSheet() : getHeroWalkFrontSheet();
    const actionSheet = getHeroActionsSheet();
    const breathWave = Math.sin(nowMs * 0.003 + ent.entityId);
    const jumpLiftPx = jumpZ * scale * 0.92;
    const scaleY = isDead ? 0.65 : jumpZ > 0.1 ? 1.04 : hurtActive ? 0.94 : walking ? 1 : 1 + breathWave * 0.014;
    const scaleX = isDead ? 1.15 : jumpZ > 0.1 ? 0.96 : hurtActive ? 1.06 : 1 - (scaleY - 1) * 0.55;
    const walkLean = walking && !isDashing ? facingSign * -0.035 : 0;
    const dashSkew = isDashing ? facingSign * -0.14 : hurtActive ? facingSign * 0.1 : walkLean;
    const lungeX = attacking ? Math.sin(atkProg * Math.PI) * scale * 0.22 * facingSign : 0;
    const hurtKnockX = hurtActive ? -facingSign * 4.5 : 0;
    const drawX = sx + recoilX + lungeX + hurtKnockX;
    const drawY = sy + 5 - jumpLiftPx;
    const w = scale * 1.56;
    const h = scale * 1.56;

    if (isDead) ctx.globalAlpha = 0.5;
    if ((hurtActive || attacking) && isDrawableSprite(actionSheet)) {
      const cellW = Math.floor(actionSheet.naturalWidth / 2);
      const cellH = actionSheet.naturalHeight;
      const cellIdx = hurtActive ? 1 : 0;
      this.drawAnchoredSprite(
        ctx, actionSheet, drawX, drawY, w, h, heroMirrorX,
        scaleX, scaleY, dashSkew, cellIdx * cellW, 0, cellW, cellH, isFlashing,
      );
    } else if (isDrawableSprite(walkSheet)) {
      const cells = 4;
      const cellW = Math.floor(walkSheet.naturalWidth / cells);
      const cellH = walkSheet.naturalHeight;
      const animRate = isDashing ? 0.014 : sprinting ? 0.010 : 0.0074;
      const cellIdx = jumpZ > 0.08
        ? 0
        : walking
          ? WALK_CADENCE[Math.floor((nowMs * animRate + ent.entityId) % 4)]!
          : 1;
      this.drawAnchoredSprite(
        ctx, walkSheet, drawX, drawY, w, h, heroMirrorX,
        scaleX, scaleY, dashSkew, cellIdx * cellW, 0, cellW, cellH, isFlashing,
      );
    } else {
      const sheet = this.assets.getPlayerSheet();
      if (isDrawableSprite(sheet)) {
        const pw = scale * 1.48;
        const ph = scale * 1.72;
        const footTrim = this.assets.getFootTrimRatio('player_novice', 0, 1);
        this.drawAnchoredSprite(
          ctx, sheet, drawX, sy + 4 + footTrim * ph - jumpLiftPx, pw, ph, heroMirrorX,
          scaleX, scaleY, dashSkew, 0, 0, 0, 0, isFlashing,
        );
      }
    }
    ctx.globalAlpha = 1;

    if (defending) {
      const pulse = 0.5 + 0.5 * Math.sin(nowMs * 0.014);
      ctx.save();
      ctx.fillStyle = `rgba(90, 220, 255, ${0.14 + pulse * 0.08})`;
      ctx.strokeStyle = `rgba(128, 240, 255, ${0.72 + pulse * 0.25})`;
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.arc(sx, sy - scale * 0.62 - jumpLiftPx, scale * 0.68, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }

    if (attacking && atkProg < 0.95) {
      const slashAlpha = 1 - atkProg;
      const startA = facingSign > 0 ? -1.1 + atkProg * 0.6 : Math.PI - 0.5 - atkProg * 0.6;
      const endA = facingSign > 0 ? 0.65 + atkProg * 0.5 : Math.PI + 1.2 - atkProg * 0.5;
      ctx.save();
      ctx.strokeStyle = `rgba(110, 245, 255, ${0.82 * slashAlpha})`;
      ctx.lineWidth = 3.8 * (1 - atkProg * 0.5);
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.arc(drawX, sy - scale * 0.65 - jumpLiftPx, scale * 0.56, Math.min(startA, endA), Math.max(startA, endA));
      ctx.stroke();
      ctx.restore();
    }

    if (!isDead && (isSelf || ent.hpOrQty < ent.maxHpOrLockTicks)) {
      this.drawHpBar(ctx, sx, sy + 10, scale * 0.96, ent.hpOrQty, ent.maxHpOrLockTicks, '#3ed660');
    }

    const bubble = store.socialBubbles?.get(ent.entityId);
    if (bubble) {
      let topY = sy - scale * 1.68 - jumpLiftPx;
      if (bubble.name) {
        this.drawPillLabel(ctx, sx, topY, bubble.name, '#dce8ff', 'rgba(10, 14, 28, 0.78)');
        topY -= 16;
      }
      if (bubble.text && (!bubble.textUntilMs || bubble.textUntilMs > nowMs)) {
        const alpha = bubble.textUntilMs ? Math.min(1, (bubble.textUntilMs - nowMs) / 700) : 1;
        ctx.save(); ctx.globalAlpha = alpha;
        this.drawPillLabel(ctx, sx, topY, bubble.text, '#101424', 'rgba(242, 248, 255, 0.94)');
        ctx.restore();
        topY -= 20;
      }
      if (bubble.emoteId && (!bubble.emoteUntilMs || bubble.emoteUntilMs > nowMs)) {
        const em = this.assets.getEmoteCanvas(bubble.emoteId);
        if (isDrawableSprite(em)) ctx.drawImage(em, Math.round(sx - 13), Math.round(topY - 22), 26, 26);
      }
    }
  }

  private drawMonster(
    ctx: CanvasRenderingContext2D, ent: ClientEntity, sx: number, sy: number, scale: number,
    baseDir5: BaseDir5, mirrorX: boolean, isDead: boolean, isFlashing: boolean,
    isTarget: boolean, recoilX: number, nowMs: number,
  ): void {
    const arch = ent.archetypeOrItemId;
    const isBoss = arch === MONSTER_ARCHETYPE.VOID_WEAVER;
    const isSlime = arch === MONSTER_ARCHETYPE.PORING || arch === MONSTER_ARCHETYPE.DROPS || arch === MONSTER_ARCHETYPE.POPORING;
    const isCrawler = arch === MONSTER_ARCHETYPE.CRAWLER;
    const sizeMul = isBoss ? 1.85 : isCrawler ? 1.28 : arch === MONSTER_ARCHETYPE.GUNNER ? 1.32 : 1.12;
    ctx.fillStyle = isDead ? 'rgba(8, 10, 20, 0.2)' : 'rgba(8, 10, 20, 0.5)';
    ctx.beginPath(); ctx.ellipse(sx, sy + 2, scale * 0.36 * sizeMul, scale * 0.16 * sizeMul, 0, 0, Math.PI * 2); ctx.fill();

    const phase = nowMs * 0.0055 + ent.entityId * 1.3;
    const walkPhase = nowMs * 0.015 + ent.entityId * 1.7;
    const strideBounce = Math.abs(Math.sin(walkPhase));
    const walking = ent.animState === ENTITY_ANIM_STATE.WALK && !isDead;

    const walkLift = isDead
      ? 0
      : isBoss
        ? Math.sin(phase * 0.7) * scale * 0.07
        : walking
          ? (isSlime ? strideBounce * scale * 0.16 : strideBounce * 2.2)
          : 0;
    const breathWave = Math.sin(nowMs * 0.0032 + ent.entityId);
    const scaleY = isDead ? 0.55 : walking ? 1 - strideBounce * (isSlime ? 0.1 : 0.03) : 1 + breathWave * 0.02;
    const scaleX = isDead ? 1.15 : 1 - (scaleY - 1) * 0.6;
    const frame = walking ? Math.floor((nowMs * 0.008 + ent.entityId) % 4) : 0;
    const visualState = isDead ? ENTITY_ANIM_STATE.DEAD : isFlashing ? ENTITY_ANIM_STATE.HIT : ent.animState;
    const candidate = this.assets.getMonsterSprite(arch, frame, baseDir5, visualState);
    const sprite = isDrawableSprite(candidate)
      ? candidate
      : this.assets.procedural.getMonsterFrame(arch, baseDir5, visualState, frame % 2);
    const isHiRes = sprite instanceof HTMLImageElement;
    const sheetCells = isHiRes && sprite.naturalWidth >= sprite.naturalHeight * 2.5
      ? Math.max(1, Math.round(sprite.naturalWidth / Math.max(1, sprite.naturalHeight)))
      : 1;
    const cellIdx = sheetCells > 1 ? (walking ? frame % sheetCells : 0) : 0;
    const cellW = sheetCells > 1 ? Math.floor(sprite.naturalWidth / sheetCells) : 0;
    const cellH = sheetCells > 1 ? sprite.naturalHeight : 0;
    const w = scale * (isHiRes ? 1.05 : 0.92) * sizeMul;
    const h = scale * (isHiRes ? 1.05 : 0.88) * sizeMul;
    const footTrim = isHiRes ? this.assets.getFootTrimRatio(this.assets.getMonsterManifestKey(arch), cellIdx, sheetCells) : 0;
    if (isDead && isHiRes) ctx.globalAlpha = 0.45;
    this.drawAnchoredSprite(
      ctx, sprite, sx + recoilX, sy + 4 + footTrim * h - walkLift, w, h, mirrorX, scaleX, scaleY, 0,
      cellIdx * cellW, 0, cellW, cellH, isFlashing,
    );
    ctx.globalAlpha = 1;

    if (!isDead && (ent.hpOrQty < ent.maxHpOrLockTicks || isTarget || isBoss)) {
      this.drawHpBar(ctx, sx, sy + 9, scale * (isBoss ? 1.5 : 0.88), ent.hpOrQty, ent.maxHpOrLockTicks, isBoss ? '#c048ff' : '#ff5e8c');
      if (isBoss) this.drawPillLabel(ctx, sx, sy - h * (1 - footTrim) - 8, 'VOID WEAVER', '#f0c4ff', 'rgba(28, 12, 52, 0.88)');
    }
  }

  private drawNpc(ctx: CanvasRenderingContext2D, ent: ClientEntity, sx: number, sy: number, scale: number, nowMs: number): void {
    const isHealer = ent.archetypeOrItemId === NPC_KIND.HEALER;
    const npcImg = this.assets.getNpcSprite(ent.archetypeOrItemId);
    const breathWave = Math.sin(nowMs * 0.0028 + ent.entityId);

    ctx.fillStyle = 'rgba(8, 10, 20, 0.48)';
    ctx.beginPath(); ctx.ellipse(sx, sy + 2, scale * 0.38, scale * 0.17, 0, 0, Math.PI * 2); ctx.fill();

    if (isDrawableSprite(npcImg)) {
      const w = scale * 1.38;
      const h = scale * 1.72;
      const footTrim = this.assets.getFootTrimRatio(isHealer ? 'npc_healer' : 'npc_kafra', 0, 1);
      this.drawAnchoredSprite(ctx, npcImg, sx, sy + 4 + footTrim * h, w, h, false, 1 - breathWave * 0.006, 1 + breathWave * 0.016);
      const label = isHealer ? 'Medic Aria' : 'Relay Warp';
      const color = isHealer ? '#b6ffe0' : '#b8f2ff';
      const bg = isHealer ? 'rgba(10, 24, 30, 0.86)' : 'rgba(12, 18, 36, 0.86)';
      this.drawPillLabel(ctx, sx, sy - h * (1 - footTrim) - 4, label, color, bg);
      return;
    }

    const bob = Math.sin(nowMs * 0.004 + ent.entityId) * 2;
    ctx.fillStyle = isHealer ? '#e6f7ff' : '#2f3570';
    ctx.fillRect(sx - scale * 0.24, sy - scale * 0.86, scale * 0.48, scale * 0.86);
    ctx.fillStyle = isHealer ? '#4cf0b8' : '#5ee8ff';
    ctx.fillRect(sx - scale * 0.24, sy - scale * 0.86, scale * 0.48, 5);
    ctx.fillStyle = '#ffe0c4';
    ctx.beginPath(); ctx.arc(sx, sy - scale * 1.0, scale * 0.18, 0, Math.PI * 2); ctx.fill();
    if (isHealer) {
      ctx.fillStyle = '#4ef098';
      ctx.fillRect(sx - 2, sy - scale * 1.38 + bob, 4, 10);
      ctx.fillRect(sx - 5, sy - scale * 1.38 + 3 + bob, 10, 4);
      this.drawPillLabel(ctx, sx, sy - scale * 1.56, 'Medic Aria', '#b6ffe0', 'rgba(10, 24, 30, 0.84)');
    } else {
      ctx.fillStyle = '#62e8ff';
      ctx.beginPath();
      ctx.moveTo(sx, sy - scale * 1.42 + bob); ctx.lineTo(sx + 6, sy - scale * 1.3 + bob);
      ctx.lineTo(sx, sy - scale * 1.18 + bob); ctx.lineTo(sx - 6, sy - scale * 1.3 + bob);
      ctx.closePath(); ctx.fill();
      this.drawPillLabel(ctx, sx, sy - scale * 1.56, 'Relay Warp', '#b8f2ff', 'rgba(12, 18, 36, 0.84)');
    }
  }

  private drawPortal(ctx: CanvasRenderingContext2D, ent: ClientEntity, sx: number, sy: number, scale: number, nowMs: number): void {
    const pulse = 0.6 + 0.4 * Math.sin(nowMs * 0.005);
    ctx.save();
    ctx.strokeStyle = `rgba(79, 230, 240, ${pulse})`; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.ellipse(sx, sy + 2, scale * 1.15, scale * 0.62, 0, 0, Math.PI * 2); ctx.stroke();
    ctx.fillStyle = '#2d3448';
    ctx.fillRect(sx - scale * 0.56, sy - scale * 1.25, scale * 0.2, scale * 1.25);
    ctx.fillRect(sx + scale * 0.36, sy - scale * 1.25, scale * 0.2, scale * 1.25);
    ctx.fillRect(sx - scale * 0.62, sy - scale * 1.35, scale * 1.24, scale * 0.2);
    ctx.fillStyle = `rgba(94, 240, 255, ${0.28 * pulse})`;
    ctx.beginPath(); ctx.ellipse(sx, sy - scale * 0.62, scale * 0.4, scale * 0.55, 0, 0, Math.PI * 2); ctx.fill();
    const label = ent.archetypeOrItemId === 0 ? 'Starhaven Base' : ent.archetypeOrItemId === 2 ? 'Void Vault' : 'Nebula Outpost';
    this.drawPillLabel(ctx, sx, sy - scale * 1.62, label, '#9cf8ff', 'rgba(8, 16, 30, 0.88)');
    ctx.restore();
  }

  private drawChest(
    ctx: CanvasRenderingContext2D,
    sx: number,
    sy: number,
    scale: number,
    opened: boolean,
    near: boolean,
    nowMs: number,
  ): void {
    // Contact shadow
    ctx.fillStyle = 'rgba(8, 10, 20, 0.5)';
    ctx.beginPath();
    ctx.ellipse(sx, sy + 3, scale * 0.46, scale * 0.2, 0, 0, Math.PI * 2);
    ctx.fill();

    const chestSheet = getChestSheet();
    const size = scale * 1.08;
    if (isDrawableSprite(chestSheet)) {
      const cellW = Math.floor(chestSheet.naturalWidth / 2);
      const cellH = chestSheet.naturalHeight;
      const cellIdx = opened ? 1 : 0;
      this.drawAnchoredSprite(
        ctx, chestSheet, sx, sy + 6, size, size, false, 1, 1, 0,
        cellIdx * cellW, 0, cellW, cellH, false,
      );
    } else {
      const w = scale * 0.72;
      const h = scale * 0.46;
      ctx.fillStyle = '#4a301e'; ctx.fillRect(sx - w * 0.5, sy - h, w, h);
      ctx.strokeStyle = opened ? '#6a5b4a' : '#ffd254'; ctx.lineWidth = 2;
      ctx.strokeRect(sx - w * 0.5, sy - h, w, h);
      if (!opened) {
        ctx.fillStyle = '#ffd254'; ctx.fillRect(sx - 3, sy - h * 0.55, 6, 6);
      }
    }

    // Pure animated double-tap hand icon when near an unopened chest (no text)
    if (!opened && near) {
      this.drawDoubleTapHandIcon(ctx, sx, sy - size * 0.96, nowMs);
    }
  }

  private drawDoubleTapHandIcon(ctx: CanvasRenderingContext2D, cx: number, cy: number, nowMs: number): void {
    const cycle = (nowMs % 1450) / 1450; // 0..0.24 tap1, 0.28..0.52 tap2, 0.52..1.0 idle
    const tap1 = cycle < 0.22 ? Math.sin((cycle / 0.22) * Math.PI) : 0;
    const tap2 = cycle >= 0.28 && cycle < 0.50 ? Math.sin(((cycle - 0.28) / 0.22) * Math.PI) : 0;
    const press = Math.max(tap1, tap2);
    const pressY = press * 4.5;

    ctx.save();
    // Dual ripple rings on tap 1 and tap 2
    if (cycle < 0.36) {
      const rt = cycle / 0.36;
      ctx.strokeStyle = `rgba(110, 245, 255, ${(1 - rt) * 0.9})`;
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.arc(cx - 2, cy + 2, 4 + rt * 11, 0, Math.PI * 2);
      ctx.stroke();
    }
    if (cycle >= 0.28 && cycle < 0.68) {
      const rt = (cycle - 0.28) / 0.40;
      ctx.strokeStyle = `rgba(255, 224, 102, ${(1 - rt) * 0.95})`;
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.arc(cx - 2, cy + 2, 4 + rt * 13, 0, Math.PI * 2);
      ctx.stroke();
    }

    // Soft circular badge behind icon for contrast
    ctx.fillStyle = 'rgba(10, 16, 32, 0.72)';
    ctx.beginPath();
    ctx.arc(cx, cy, 13, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = press > 0.2 ? 'rgba(255, 224, 102, 0.9)' : 'rgba(110, 240, 255, 0.72)';
    ctx.lineWidth = 1.5;
    ctx.stroke();

    // Stylized pointing hand tapping downward
    ctx.translate(cx, cy + pressY - 2);
    ctx.fillStyle = '#fff5e0';
    ctx.strokeStyle = '#182238';
    ctx.lineWidth = 1.4;
    ctx.lineJoin = 'round';
    ctx.beginPath();
    // Index finger pointing up-left toward ripple center
    ctx.moveTo(-2, -6);
    ctx.lineTo(-2, 1);
    ctx.lineTo(1, 0);
    ctx.lineTo(3, 1);
    ctx.lineTo(5, 2);
    ctx.lineTo(6, 7);
    ctx.quadraticCurveTo(5, 10, 1, 10);
    ctx.lineTo(-3, 10);
    ctx.quadraticCurveTo(-6, 9, -6, 5);
    ctx.lineTo(-6, 2);
    ctx.lineTo(-4, 2);
    ctx.lineTo(-4, -6);
    ctx.quadraticCurveTo(-3, -7.5, -2, -6);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }

  private drawGroundDrop(ctx: CanvasRenderingContext2D, ent: ClientEntity, sx: number, sy: number, scale: number, nowMs: number): void {
    const bob = Math.sin(nowMs * 0.006 + ent.entityId) * 2.4;
    const sprite = this.assets.getDropSprite(ent.archetypeOrItemId);
    const size = scale * 0.56;
    if (isDrawableSprite(sprite)) {
      ctx.drawImage(sprite, Math.round(sx - size * 0.5), Math.round(sy - size + 3 + bob), Math.round(size), Math.round(size));
    }
    const itemDef = getItemDef(ent.archetypeOrItemId);
    this.drawPillLabel(ctx, sx, sy - size - 6 + bob, itemDef ? itemDef.name : 'Loot', getDropRarityColor(ent.archetypeOrItemId), 'rgba(8, 12, 22, 0.82)');
  }

  private drawPillLabel(ctx: CanvasRenderingContext2D, cx: number, y: number, text: string, color: string, bg: string): void {
    ctx.save();
    ctx.font = 'bold 10px system-ui, sans-serif';
    const pw = ctx.measureText(text).width + 10;
    ctx.fillStyle = bg; ctx.fillRect(Math.round(cx - pw * 0.5), Math.round(y - 12), Math.round(pw), 14);
    ctx.fillStyle = color; ctx.textAlign = 'center'; ctx.fillText(text, Math.round(cx), Math.round(y - 2));
    ctx.restore();
  }

  private drawHpBar(ctx: CanvasRenderingContext2D, cx: number, y: number, width: number, hp: number, maxHp: number, fillColor: string): void {
    const ratio = Math.max(0, Math.min(1, hp / Math.max(1, maxHp)));
    const w = Math.max(28, Math.round(width));
    const x = Math.round(cx - w * 0.5);
    ctx.fillStyle = '#0e1220'; ctx.fillRect(x - 1, y - 1, w + 2, 6);
    ctx.fillStyle = '#2d364d'; ctx.fillRect(x, y, w, 4);
    ctx.fillStyle = fillColor; ctx.fillRect(x, y, Math.round(w * ratio), 4);
  }
}
