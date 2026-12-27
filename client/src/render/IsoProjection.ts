// made by alienGraphs | client/src/render/IsoProjection.ts
import { MAP_SIZE, TOWN_SPAWN_TX, TOWN_SPAWN_TY, clampTile } from '@rpg/shared';
import { THREE } from './ThreeTypes.js';

export interface ScreenPoint {
  x: number;
  y: number;
  depth: number;
}

export interface TileCoord {
  tx: number;
  ty: number;
}

// World-space unit vectors for dir8 (0=N, 1=NE, 2=E, 3=SE, 4=S, 5=SW, 6=W, 7=NW)
const WORLD_DIR_X: readonly number[] = [0, 0.7071, 1, 0.7071, 0, -0.7071, -1, -0.7071];
const WORLD_DIR_Y: readonly number[] = [-1, -0.7071, 0, 0.7071, 1, 0.7071, 0, -0.7071];

// ===== 3D ISOMETRIC PERSPECTIVE CAMERA PROJECTION =====
export class IsoProjection {
  readonly camera: THREE.PerspectiveCamera;
  camX = TOWN_SPAWN_TX;
  camY = TOWN_SPAWN_TY;
  yawRad = Math.PI / 4;
  zoom = 1.0;
  viewportW = 1280;
  viewportH = 720;

  private cosYaw = Math.cos(Math.PI / 4);
  private sinYaw = Math.sin(Math.PI / 4);
  private readonly baseDist = 17.5;
  private readonly pitchRad = 0.78;
  private readonly scratchVec = new THREE.Vector3();
  private readonly raycaster = new THREE.Raycaster();
  private readonly groundPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
  private readonly hitPoint = new THREE.Vector3();
  private readonly ndc = new THREE.Vector2();

  constructor() {
    this.camera = new THREE.PerspectiveCamera(34, 16 / 9, 0.5, 220);
    this.updateCamera(0, 0);
  }

  setViewport(width: number, height: number): void {
    this.viewportW = Math.max(1, width);
    this.viewportH = Math.max(1, height);
    this.camera.aspect = this.viewportW / this.viewportH;
    this.camera.updateProjectionMatrix();
    this.updateCamera(0, 0);
  }

  setYaw(rad: number): void {
    this.yawRad = rad;
    this.cosYaw = Math.cos(rad);
    this.sinYaw = Math.sin(rad);
  }

  orbitYaw(deltaRad: number): void {
    this.setYaw(this.yawRad + deltaRad);
  }

  setZoom(nextZoom: number): void {
    this.zoom = Math.max(0.55, Math.min(2.2, nextZoom));
  }

  zoomBy(factor: number): void {
    this.setZoom(this.zoom * factor);
  }

  snapTo(targetX: number, targetY: number): void {
    this.camX = targetX;
    this.camY = targetY;
    this.updateCamera(0, 0);
  }

  getTileScale(): number {
    const mobileBoost = this.viewportW <= 640 ? 0.88 : 1.0;
    return 44 * this.zoom * mobileBoost;
  }

  followTarget(targetX: number, targetY: number, dtSec: number): void {
    const t = 1 - Math.exp(-9 * Math.max(0.001, dtSec));
    this.camX += (targetX - this.camX) * t;
    this.camY += (targetY - this.camY) * t;
  }

  updateCamera(shakeX = 0, shakeY = 0): void {
    const portraitPull = this.viewportW < this.viewportH ? 1.24 : 1.0;
    const radius = (this.baseDist / this.zoom) * portraitPull;
    const horiz = Math.cos(this.pitchRad) * radius;
    const height = Math.sin(this.pitchRad) * radius;
    const tx = this.camX + shakeX * this.cosYaw;
    const tz = this.camY - shakeX * this.sinYaw;
    const ty = 0.55 + shakeY;

    this.camera.position.set(
      tx + this.sinYaw * horiz,
      height + Math.max(0, shakeY * 0.5),
      tz + this.cosYaw * horiz,
    );
    this.camera.lookAt(tx, ty, tz);
    this.camera.updateMatrixWorld();
  }

  worldToScreen(wx: number, wy: number, wz: number, out: ScreenPoint): ScreenPoint {
    this.scratchVec.set(wx, wz, wy);
    this.scratchVec.project(this.camera);
    out.x = (this.scratchVec.x * 0.5 + 0.5) * this.viewportW;
    out.y = (-this.scratchVec.y * 0.5 + 0.5) * this.viewportH;
    out.depth = this.scratchVec.z;
    return out;
  }

  screenToWorld(sx: number, sy: number): { wx: number; wy: number } {
    this.ndc.set((sx / this.viewportW) * 2 - 1, -(sy / this.viewportH) * 2 + 1);
    this.raycaster.setFromCamera(this.ndc, this.camera);
    const hit = this.raycaster.ray.intersectPlane(this.groundPlane, this.hitPoint);
    if (!hit) {
      return { wx: this.camX, wy: this.camY };
    }
    return { wx: hit.x, wy: hit.z };
  }

  // ===== CAMERA-RELATIVE DIRECTION TRANSFORMS =====
  screenDirToWorldDir(sdx: number, sdy: number): { wx: number; wy: number } {
    // Forward on XZ from camera toward target is (-sinYaw, -cosYaw); right is (cosYaw, -sinYaw)
    const wx = sdx * this.cosYaw + sdy * this.sinYaw;
    const wy = -sdx * this.sinYaw + sdy * this.cosYaw;
    const len = Math.hypot(wx, wy);
    if (len < 1e-5) return { wx: 0, wy: 0 };
    return { wx: wx / len, wy: wy / len };
  }

  worldVecToDir8(wx: number, wy: number): number {
    const angle = Math.atan2(wx, -wy);
    return ((Math.round(angle / (Math.PI / 4)) % 8) + 8) % 8;
  }

  dir8ToYawRad(dir8: number): number {
    const idx = ((Math.round(dir8) % 8) + 8) % 8;
    const dx = WORLD_DIR_X[idx] ?? 0;
    const dy = WORLD_DIR_Y[idx] ?? 1;
    return Math.atan2(dx, dy);
  }

  worldDirToScreenDir8(dir8: number): number {
    const idx = ((Math.round(dir8) % 8) + 8) % 8;
    const dx = WORLD_DIR_X[idx] ?? 0;
    const dy = WORLD_DIR_Y[idx] ?? 1;
    const rx = dx * this.cosYaw - dy * this.sinYaw;
    const ry = dx * this.sinYaw + dy * this.cosYaw;
    const angle = Math.atan2(rx, ry);
    return ((Math.round(angle / (Math.PI / 4)) % 8) + 8) % 8;
  }

  screenToTile(sx: number, sy: number): TileCoord | null {
    const world = this.screenToWorld(sx, sy);
    const tx = Math.floor(world.wx + 0.5);
    const ty = Math.floor(world.wy + 0.5);
    if (tx < 0 || ty < 0 || tx >= MAP_SIZE || ty >= MAP_SIZE) {
      return null;
    }
    return { tx, ty };
  }

  screenToClampedTile(sx: number, sy: number): TileCoord {
    const world = this.screenToWorld(sx, sy);
    return {
      tx: clampTile(Math.floor(world.wx + 0.5)),
      ty: clampTile(Math.floor(world.wy + 0.5)),
    };
  }
}
