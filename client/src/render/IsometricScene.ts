// made by alienGraphs | client/src/render/IsometricScene.ts
import type { ClientEntity } from '../net/WorldStateStore.js';
import type { AssetManifest } from './AssetManifest.js';
import { IsoProjection, type TileCoord } from './IsoProjection.js';
import { Overlay2DLayer } from './Overlay2DLayer.js';
import { ParticleSystem3D } from './ParticleSystem3D.js';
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

// ===== THREE.JS WEBGL2 3D ISOMETRIC SCENE ORCHESTRATOR =====
export class IsometricScene {
  readonly canvas: HTMLCanvasElement;
  readonly overlayCanvas: HTMLCanvasElement;
  readonly proj: IsoProjection;
  readonly particles: ParticleSystem3D;
  readonly vfx: SpellVfx3D;
  readonly wakeOverlay: WakeChannelingOverlay;

  private readonly renderer: THREE.WebGLRenderer;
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
  private loggedFrameErr = false;

  constructor(
    canvas: HTMLCanvasElement,
    store: RenderStoreView,
    _assets: AssetManifest,
    overlayCanvas?: HTMLCanvasElement | null,
  ) {
    this.canvas = canvas;
    this.store = store;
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
      preserveDrawingBuffer: true,
    });
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.LinearToneMapping;
    this.renderer.toneMappingExposure = 1.04;

    this.threeScene = new THREE.Scene();
    this.proj = new IsoProjection();
    this.terrain = new WorldTerrain3D(this.threeScene);
    this.entities3D = new WorldEntities3D(this.threeScene);
    this.particles = new ParticleSystem3D(this.threeScene);
    this.vfx = new SpellVfx3D(this.threeScene, this.particles);
    this.wakeOverlay = new WakeChannelingOverlay();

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

  snapCamera(tx: number, ty: number): void {
    this.proj.snapTo(tx, ty);
  }

  triggerShake(intensity = 5, durationMs = 180): void {
    const durSec = Math.max(0.08, durationMs / 1000);
    this.shakeIntensity = Math.max(this.shakeIntensity, Math.min(0.45, intensity * 0.045));
    this.shakeDurSec = Math.max(this.shakeDurSec, durSec);
    this.shakeRemainSec = Math.max(this.shakeRemainSec, durSec);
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
    if (isCrit) this.triggerShake(6, 180);
    this.vfx.spawnCombatEffect(srcX, srcY, dstX, dstY, skillId, hpDelta, isCrit, isHeal, targetDied);
  }

  getFpsStats(): { fps: number; frameMs: number } {
    const ms = Math.max(1, this.smoothFrameMs);
    return { fps: Math.min(120, Math.round(1000 / ms)), frameMs: Math.round(ms * 10) / 10 };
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

      const timeScale = this.deathActive && this.deathElapsedMs < 1200 ? 0.25 : 1;
      if (this.deathActive) this.deathElapsedMs += rawDtMs;
      const dtSec = (rawDtMs / 1000) * timeScale;
      this.elapsedSec += dtSec;

      if (!this.contextLost) {
        try {
          this.renderFrame(dtSec);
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
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.renderer.setPixelRatio(dpr);
    this.renderer.setSize(width, height, false);
    this.canvas.style.width = `${width}px`;
    this.canvas.style.height = `${height}px`;
    this.overlay.resize(width, height);
    this.proj.setViewport(width, height);
  }

  private renderFrame(dtSec: number): void {
    this.store.stepInterpolation(dtSec);
    const mapId = getStoreMapId(this.store);
    const selfPos = getSelfWorldPos(this.store);
    this.proj.followTarget(selfPos.x, selfPos.y, dtSec);

    let sx = 0;
    let sy = 0;
    if (this.shakeRemainSec > 0) {
      this.shakeRemainSec = Math.max(0, this.shakeRemainSec - dtSec);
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

    this.renderer.render(this.threeScene, this.proj.camera);
    this.overlay.render(this.proj, this.store, this.vfx, this.deathActive, this.elapsedSec);
    if (this.overlayCtx) {
      this.wakeOverlay.render(this.overlayCtx, this.proj, selfPos.x, selfPos.y, this.elapsedSec * 1000);
    }
  }
}
