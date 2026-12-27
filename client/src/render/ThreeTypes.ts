// made by alienGraphs | client/src/render/ThreeTypes.ts
import * as THREE from 'three';

export { THREE };

// ===== ANGLE & INTERPOLATION HELPERS =====
export function shortestAngleDelta(currentRad: number, targetRad: number): number {
  let diff = (targetRad - currentRad) % (Math.PI * 2);
  if (diff > Math.PI) diff -= Math.PI * 2;
  if (diff < -Math.PI) diff += Math.PI * 2;
  return diff;
}

export function shortestAngleLerp(currentRad: number, targetRad: number, alpha: number): number {
  return currentRad + shortestAngleDelta(currentRad, targetRad) * Math.max(0, Math.min(1, alpha));
}

export function damp(current: number, target: number, lambda: number, dtSec: number): number {
  return current + (target - current) * (1 - Math.exp(-lambda * dtSec));
}

// ===== PROCEDURAL SHARED TEXTURES =====
let cachedGlowTex: THREE.CanvasTexture | null = null;
let cachedShadowTex: THREE.CanvasTexture | null = null;
let cachedToonTex: THREE.DataTexture | null = null;

export function createSoftGlowTexture(): THREE.CanvasTexture {
  if (cachedGlowTex) return cachedGlowTex;
  const size = 64;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d');
  if (ctx) {
    const grad = ctx.createRadialGradient(size / 2, size / 2, 1, size / 2, size / 2, size / 2);
    grad.addColorStop(0, 'rgba(255, 255, 255, 1)');
    grad.addColorStop(0.28, 'rgba(255, 255, 255, 0.85)');
    grad.addColorStop(0.62, 'rgba(255, 255, 255, 0.25)');
    grad.addColorStop(1, 'rgba(255, 255, 255, 0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, size, size);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.needsUpdate = true;
  cachedGlowTex = tex;
  return tex;
}

export function createContactShadowTexture(): THREE.CanvasTexture {
  if (cachedShadowTex) return cachedShadowTex;
  const size = 64;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d');
  if (ctx) {
    const grad = ctx.createRadialGradient(size / 2, size / 2, 2, size / 2, size / 2, size / 2);
    grad.addColorStop(0, 'rgba(4, 6, 16, 0.62)');
    grad.addColorStop(0.55, 'rgba(4, 6, 16, 0.28)');
    grad.addColorStop(1, 'rgba(4, 6, 16, 0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, size, size);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.needsUpdate = true;
  cachedShadowTex = tex;
  return tex;
}

export function createToonGradientMap(): THREE.DataTexture {
  if (cachedToonTex) return cachedToonTex;
  const data = new Uint8Array([
    82, 82, 82, 255,
    158, 158, 158, 255,
    220, 220, 220, 255,
    255, 255, 255, 255,
  ]);
  const tex = new THREE.DataTexture(data, 4, 1, THREE.RGBAFormat);
  tex.minFilter = THREE.NearestFilter;
  tex.magFilter = THREE.NearestFilter;
  tex.generateMipmaps = false;
  tex.needsUpdate = true;
  cachedToonTex = tex;
  return tex;
}

// ===== SAFE MATERIAL EMISSIVE FLASH =====
export function flashMaterialGroup(root: THREE.Object3D, hex: number, intensity: number): void {
  root.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (!mesh.isMesh) return;
    const mat = mesh.material as THREE.MeshStandardMaterial;
    if (mat && mat.emissive && mat.userData?.noFlash !== true) {
      if (mat.userData.baseEmissiveHex === undefined) {
        mat.userData.baseEmissiveHex = mat.emissive.getHex();
        mat.userData.baseEmissiveInt = mat.emissiveIntensity;
      }
      if (intensity > 0) {
        mat.emissive.setHex(hex);
        mat.emissiveIntensity = Math.max(mat.userData.baseEmissiveInt as number, intensity);
      } else {
        mat.emissive.setHex(mat.userData.baseEmissiveHex as number);
        mat.emissiveIntensity = mat.userData.baseEmissiveInt as number;
      }
    }
  });
}
