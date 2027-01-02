// made by alienGraphs | client/src/render/IsometricScene.ts
import type { ClientEntity } from '../net/WorldStateStore.js';
import type { AssetManifest } from './AssetManifest.js';
import { GraphicsConfig, shouldPreserveDrawingBuffer, type HeroVisualMode, type LightingMood } from './GraphicsConfig.js';
import { IsoProjection, type TileCoord } from './IsoProjection.js';
import { Overlay2DLayer } from './Overlay2DLayer.js';
import { ParticleSystem3D } from './ParticleSystem3D.js';
import { RenderPipeline3D, type RenderTelemetry } from './RenderPipeline3D.js';
import { getSelfWorldPos, getStoreMapId, type RenderStoreView } from './RenderStoreView.js';
import { bindSceneInputs } from './SceneInput.js';
import { SpellVfx3D } from './SpellVfx3D.js';
import { THREE } from './ThreeTypes.js';
import { WakeChannelingOverlay } from './WakeChannelingOverlay.js';
import { WorldEntities3D } from './WorldEntities3D.js';
import { WorldTerrain3D } from './WorldTerrain3D.js';

export interface SceneTapEvent {
  sx: number;
  sy: number;
  tile: TileCoord;
  entity: ClientEntity | null;
  tapCount: 1 | 2;
}

const HEAVY_SPELL_IDS = new Set([3, 8, 9, 10, 12]);
const HIT_STOP_SEC = 0.035;

// ===== THREE.JS WEBGL2 3D ISOMETRIC SCENE ORCHESTRATOR =====
export class IsometricScene {
  readonly canvas: HTMLCanvasElement;
  readonly overlayCanvas: HTMLCanvasElement;
  readonly graphics: GraphicsConfig;
  readonly proj: IsoProjection;
  readonly particles: ParticleSystem3D;
  readonly vfx: SpellVfx3D;
  readonly wakeOverlay: WakeChannelingOverlay;

  private readonly renderer: THREE.WebGLRenderer;
  private readonly pipeline: RenderPipeline3D;
  private readonly threeScene: THREE.Scene;
  private readonly terrain: WorldTerrain3D;
  private readonly entities3D: WorldEntities3D;
  private readonly overlay: Overlay2DLayer;
  private readonly overlayCtx: CanvasRenderingContext2D | null;
  private readonly store: RenderStoreView;

  private onTap: ((ev: SceneTapEvent) => void) | null = null;
  private onAimMove: ((tx: number, ty: number) => void) | null = null;
  private onAimConfirm: ((sx: number, sy: number, tile: TileCoord, entity: ClientEntity | null) => void) | null = null;
  private onCancelAim: (() => void) | null = null;
  private onFootstep: ((isRun: boolean) => void) | null = null;
  private hitTestEntity: ((sx: number, sy: number) => ClientEntity | null) | null = null;
  private onFloatDpadStart: ((pointerId: number, clientX: number, clientY: number) => void) | null = null;
  private onFloatDpadMove: ((pointerId: number, clientX: number, clientY: number) => void) | null = null;
  private onFloatDpadEnd: ((pointerId: number) => void) | null = null;

  private rafId = 0;
  private lastFrameMs = 0;
  private elapsedSec = 0;
  private running = false;
  private contextLost = false;
  private deathActive = false;
  private deathElapsedMs = 0;
  private smoothFrameMs = 16.6;
  private shakeIntensity = 0;
  private shakeDurSec = 0.18;
  private shakeRemainSec = 0;
  private hitStopRemainSec = 0;
  private loggedFrameErr = false;

  constructor(
    canvas: HTMLCanvasElement,
    store: RenderStoreView,
    _assets: AssetManifest,
    overlayCanvas?: HTMLCanvasElement | null,
  ) {
    this.canvas = canvas;
    this.store = store;
    this.graphics = new GraphicsConfig();
    this.graphics.attachHotkeys();

    const resolvedOverlay =
      overlayCanvas ??
      (document.getElementById('overlay-canvas') as HTMLCanvasElement | null) ??
      document.createElement('canvas');
    this.overlayCanvas = resolvedOverlay;
    this.overlay = new Overlay2DLayer(this.overlayCanvas);
    this.overlayCtx = this.overlayCanvas.getContext('2d');

    this.renderer = new THREE.WebGLRenderer({
      canvas: this.canvas,
      antialias: true,
      powerPreference: 'high-performance',
      preserveDrawingBuffer: shouldPreserveDrawingBuffer(),
    });
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.LinearToneMapping;
    this.renderer.toneMappingExposure = 1.04;

    this.pipeline = new RenderPipeline3D(this.renderer);
    this.threeScene = new THREE.Scene();
    this.proj = new IsoProjection();
    this.terrain = new WorldTerrain3D(this.threeScene, this.renderer, this.graphics.getState());
    this.entities3D = new WorldEntities3D(this.threeScene);
    this.entities3D.setHeroMode(this.graphics.heroMode);
    this.entities3D.setGraphicsLevel(this.graphics.level);
    this.particles = new ParticleSystem3D(this.threeScene);
    this.vfx = new SpellVfx3D(this.threeScene, this.particles);
    this.wakeOverlay = new WakeChannelingOverlay();

    this.graphics.subscribe((state) => {
      this.terrain.applyGraphicsState(state);
      this.entities3D.setHeroMode(state.heroMode);
      this.entities3D.setGraphicsLevel(state.level);
      this.resize();
    });

    this.canvas.addEventListener('webglcontextlost', (ev) => {
      ev.preventDefault();
      this.contextLost = true;
    });
    this.canvas.addEventListener('webglcontextrestored', () => {
      this.contextLost = false;
      this.resize();
    });

    this.resize();
    bindSceneInputs(this.canvas, this.proj, this.vfx, {
      onResize: () => this.resize(),
      hitTestEntity: (sx, sy) => (this.hitTestEntity ? this.hitTestEntity(sx, sy) : null),
      isAimingSpell: () => (this.store.aimSpellId ?? 0) > 0,
      onTap: (sx, sy, tile, entity, tapCount) => {
        if (this.onTap) this.onTap({ sx, sy, tile, entity, tapCount });
      },
      onAimMove: (tx, ty) => {
        if (this.onAimMove) this.onAimMove(tx, ty);
      },
      onAimConfirm: (sx, sy, tile, entity) => {
        if (this.onAimConfirm) this.onAimConfirm(sx, sy, tile, entity);
      },
      onCancelAim: () => {
        if (this.onCancelAim) this.onCancelAim();
      },
      onFloatDpadStart: (pid, cx, cy) => this.onFloatDpadStart?.(pid, cx, cy),
      onFloatDpadMove: (pid, cx, cy) => this.onFloatDpadMove?.(pid, cx, cy),
      onFloatDpadEnd: (pid) => this.onFloatDpadEnd?.(pid),
    });

    if (typeof window !== 'undefined') {
      (window as unknown as { __sboScene?: unknown }).__sboScene = {
        getTelemetry: () => ({ ...this.getRenderTelemetry(), ...this.getFpsStats() }),
        setLevel: (lvl: number) => this.graphics.setLevel(lvl),
        setMood: (m: LightingMood) => this.graphics.setMood(m),
        setHeroMode: (h: HeroVisualMode) => this.graphics.setHeroMode(h),
        setFastMode: (f: boolean) => this.graphics.setFastMode(f),
        setFrozenTime: (sec: number | null) => this.graphics.setFrozenTime(sec),
        snapCamera: (tx: number, ty: number) => this.proj.snapTo(tx, ty),
        demoCombatEffects: () => {
          const p = getSelfWorldPos(this.store);
          this.spawnCombatEffect(p.x, p.y, p.x + 2.2, p.y - 1.2, 3, -184, true, false, false);
          this.spawnCombatEffect(p.x, p.y, p.x - 2.1, p.y - 1.1, 5, -92, false, false, false);
          this.spawnCombatEffect(p.x, p.y, p.x, p.y + 0.6, 2, 120, false, true, false);
        },
      };
    }
  }

  setTapHandler(cb: (ev: SceneTapEvent) => void): void { this.onTap = cb; }
  setAimMoveHandler(cb: (tx: number, ty: number) => void): void { this.onAimMove = cb; }
  setAimConfirmHandler(cb: (sx: number, sy: number, tile: TileCoord, entity: ClientEntity | null) => void): void { this.onAimConfirm = cb; }
  setCancelAimHandler(cb: () => void): void { this.onCancelAim = cb; }
  setFootstepHandler(cb: (isRun: boolean) => void): void { this.onFootstep = cb; }
  setEntityHitTester(cb: (sx: number, sy: number) => ClientEntity | null): void { this.hitTestEntity = cb; }
  setFloatingDpadHandler(
    onStart: (pointerId: number, clientX: number, clientY: number) => void,
    onMove: (pointerId: number, clientX: number, clientY: number) => void,
    onEnd: (pointerId: number) => void,
  ): void {
    this.onFloatDpadStart = onStart;
    this.onFloatDpadMove = onMove;
    this.onFloatDpadEnd = onEnd;
  }
  setShowcaseMode(enabled: boolean): void { this.proj.setShowcaseMode(enabled); }
  rotateCamera(deltaRad: number): void { this.proj.orbitYaw(deltaRad); }
  snapCamera(tx: number, ty: number): void { this.proj.snapTo(tx, ty); }

  triggerShake(intensity = 5, durationMs = 180): void {
    const durSec = Math.max(0.08, durationMs / 1000);
    this.shakeIntensity = Math.max(this.shakeIntensity, Math.min(0.45, intensity * 0.045));
    this.shakeDurSec = Math.max(this.shakeDurSec, durSec);
    this.shakeRemainSec = Math.max(this.shakeRemainSec, durSec);
  }

  triggerHitStop(durationSec = HIT_STOP_SEC): void {
    this.hitStopRemainSec = Math.max(this.hitStopRemainSec, Math.min(0.06, durationSec));
  }

  spawnChestBurst(tx: number, ty: number): void {
    this.vfx.spawnChestBurst(tx, ty);
    this.triggerShake(3.5, 140);
  }

  setDeathMode(dead: boolean, elapsedMs: number): void {
    this.deathActive = dead;
    this.deathElapsedMs = Math.max(0, elapsedMs);
    this.canvas.style.filter = dead ? 'grayscale(1) contrast(1.06) brightness(0.82)' : 'none';
  }

  startEntityCast(entityId: number, skillId: number, durationMs = 500): void {
    this.vfx.startEntityCast(entityId, skillId, durationMs);
  }

  spawnCombatEffect(
    srcX: number, srcY: number, dstX: number, dstY: number,
    skillId: number, hpDelta: number, isCrit: boolean, isHeal: boolean, targetDied: boolean,
  ): void {
    if (!isHeal && (isCrit || HEAVY_SPELL_IDS.has(skillId))) {
      this.triggerHitStop(HIT_STOP_SEC);
      this.triggerShake(isCrit ? 6 : 4.2, isCrit ? 180 : 140);
    }
    if (!isHeal && hpDelta !== 0) {
      this.entities3D.triggerImpactPulse(dstX, dstY, isCrit ? 0.24 : 0.14);
    }
    this.vfx.spawnCombatEffect(srcX, srcY, dstX, dstY, skillId, hpDelta, isCrit, isHeal, targetDied);
  }

  getFpsStats(): { fps: number; frameMs: number } {
    const ms = Math.max(1, this.smoothFrameMs);
    return { fps: Math.min(120, Math.round(1000 / ms)), frameMs: Math.round(ms * 10) / 10 };
  }

  getRenderTelemetry(): RenderTelemetry {
    return this.pipeline.getTelemetry(this.graphics.getState());
  }

  start(): void {
    if (this.running) return;
    this.running = true;
    this.lastFrameMs = performance.now();
    const loop = (nowMs: number): void => {
      if (!this.running) return;
      const rawDtMs = Math.min(100, Math.max(1, nowMs - this.lastFrameMs));
      this.lastFrameMs = nowMs;
      this.smoothFrameMs = this.smoothFrameMs * 0.9 + rawDtMs * 0.1;

      const rawDtSec = rawDtMs / 1000;
      const frozen = this.graphics.frozenTimeSec;
      let dtSec = 0;
      if (frozen !== null) {
        this.elapsedSec = frozen;
        dtSec = 0;
      } else if (this.hitStopRemainSec > 0) {
        this.hitStopRemainSec = Math.max(0, this.hitStopRemainSec - rawDtSec);
        dtSec = 0;
      } else {
        const timeScale = this.deathActive && this.deathElapsedMs < 1200 ? 0.25 : 1;
        if (this.deathActive) this.deathElapsedMs += rawDtMs;
        dtSec = rawDtSec * timeScale;
        this.elapsedSec += dtSec;
      }

      if (!this.contextLost) {
        try {
          this.renderFrame(dtSec, rawDtSec);
        } catch (err) {
          if (!this.loggedFrameErr) {
            this.loggedFrameErr = true;
            console.error('[IsometricScene] Frame error:', err);
          }
        }
      }
      this.rafId = requestAnimationFrame(loop);
    };
    this.rafId = requestAnimationFrame(loop);
  }

  stop(): void {
    this.running = false;
    if (this.rafId !== 0) {
      cancelAnimationFrame(this.rafId);
      this.rafId = 0;
    }
  }

  resize(): void {
    const parent = this.canvas.parentElement;
    const width = Math.max(1, parent ? parent.clientWidth : window.innerWidth);
    const height = Math.max(1, parent ? parent.clientHeight : window.innerHeight);
    const maxDpr = this.graphics.fastMode ? 1 : 2;
    const dpr = Math.min(window.devicePixelRatio || 1, maxDpr);
    this.renderer.setPixelRatio(dpr);
    this.renderer.setSize(width, height, false);
    this.pipeline.setSize(width, height, dpr, this.graphics.fastMode);
    this.canvas.style.width = `${width}px`;
    this.canvas.style.height = `${height}px`;
    this.overlay.resize(width, height);
    this.proj.setViewport(width, height);
  }

  private renderFrame(dtSec: number, rawDtSec: number): void {
    this.store.stepInterpolation(dtSec);
    const mapId = getStoreMapId(this.store);
    const selfPos = getSelfWorldPos(this.store);
    this.proj.followTarget(selfPos.x, selfPos.y, dtSec);

    let sx = 0;
    let sy = 0;
    if (this.shakeRemainSec > 0) {
      this.shakeRemainSec = Math.max(0, this.shakeRemainSec - rawDtSec);
      const ratio = this.shakeRemainSec / Math.max(0.05, this.shakeDurSec);
      const amt = this.shakeIntensity * ratio;
      sx = (Math.random() - 0.5) * amt * 2;
      sy = (Math.random() - 0.5) * amt * 1.4;
      if (this.shakeRemainSec === 0) this.shakeIntensity = 0;
    }
    this.proj.updateCamera(sx, sy);

    this.terrain.setZone(mapId);
    this.terrain.update(this.elapsedSec, selfPos.x, selfPos.y);

    this.entities3D.update(this.store, this.proj, dtSec, this.elapsedSec, (fx, fy, isRun) => {
      this.particles.emitFootDust(fx, fy, isRun);
      this.onFootstep?.(isRun);
    });
    this.vfx.update(dtSec, this.elapsedSec, this.store);
    this.particles.update(dtSec, selfPos.x, selfPos.y, mapId, this.proj.viewportH);

    this.pipeline.render(this.threeScene, this.proj.camera, this.graphics.getState());
    this.overlay.render(this.proj, this.store, this.vfx, this.deathActive, this.elapsedSec);
    if (this.overlayCtx) {
      this.wakeOverlay.render(this.overlayCtx, this.proj, selfPos.x, selfPos.y, this.elapsedSec * 1000);
    }
  }
}
