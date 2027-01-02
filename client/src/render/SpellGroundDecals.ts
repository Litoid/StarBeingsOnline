// made by alienGraphs | client/src/render/SpellGroundDecals.ts
// Zero-allocation pooled spell-impact ground decals (scorch, frost, lightning, void rune, heal sanctuary).
import { THREE } from './ThreeTypes.js';

export type GroundDecalKind = 'scorch' | 'frost' | 'lightning' | 'void' | 'heal';

interface DecalSlot {
  active: boolean;
  mesh: THREE.Mesh;
  mat: THREE.MeshBasicMaterial;
  age: number;
  dur: number;
  targetScale: number;
  baseOpacity: number;
}

// ===== PROCEDURAL GROUND DECAL TEXTURE GENERATORS =====
const decalTexCache = new Map<GroundDecalKind, THREE.CanvasTexture>();

function buildDecalTexture(kind: GroundDecalKind): THREE.CanvasTexture {
  const existing = decalTexCache.get(kind);
  if (existing) return existing;

  const size = 128;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d');
  const mid = size * 0.5;

  if (ctx) {
    if (kind === 'scorch') {
      const g = ctx.createRadialGradient(mid, mid, 4, mid, mid, mid);
      g.addColorStop(0, 'rgba(255, 130, 42, 0.85)');
      g.addColorStop(0.28, 'rgba(62, 24, 14, 0.84)');
      g.addColorStop(0.68, 'rgba(28, 16, 14, 0.55)');
      g.addColorStop(1, 'rgba(20, 12, 12, 0)');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, size, size);
      ctx.strokeStyle = 'rgba(255, 168, 66, 0.72)';
      ctx.lineWidth = 2;
      for (let i = 0; i < 8; i++) {
        const a = (i * Math.PI) / 4 + 0.18;
        ctx.beginPath();
        ctx.moveTo(mid + Math.cos(a) * 8, mid + Math.sin(a) * 8);
        ctx.lineTo(mid + Math.cos(a + 0.12) * 30, mid + Math.sin(a + 0.12) * 30);
        ctx.lineTo(mid + Math.cos(a - 0.08) * 50, mid + Math.sin(a - 0.08) * 50);
        ctx.stroke();
      }
    } else if (kind === 'frost') {
      const g = ctx.createRadialGradient(mid, mid, 6, mid, mid, mid);
      g.addColorStop(0, 'rgba(220, 250, 255, 0.82)');
      g.addColorStop(0.5, 'rgba(92, 212, 255, 0.58)');
      g.addColorStop(0.84, 'rgba(54, 152, 224, 0.25)');
      g.addColorStop(1, 'rgba(40, 120, 210, 0)');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, size, size);
      ctx.strokeStyle = 'rgba(232, 252, 255, 0.9)';
      ctx.lineWidth = 2.2;
      for (let i = 0; i < 6; i++) {
        const a = (i * Math.PI) / 3;
        ctx.beginPath();
        ctx.moveTo(mid, mid);
        ctx.lineTo(mid + Math.cos(a) * 52, mid + Math.sin(a) * 52);
        ctx.stroke();
      }
      ctx.beginPath();
      ctx.arc(mid, mid, 34, 0, Math.PI * 2);
      ctx.stroke();
    } else if (kind === 'lightning') {
      const g = ctx.createRadialGradient(mid, mid, 4, mid, mid, mid);
      g.addColorStop(0, 'rgba(255, 245, 160, 0.88)');
      g.addColorStop(0.32, 'rgba(84, 120, 156, 0.56)');
      g.addColorStop(0.7, 'rgba(30, 36, 52, 0.35)');
      g.addColorStop(1, 'rgba(20, 24, 40, 0)');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, size, size);
      ctx.strokeStyle = 'rgba(255, 242, 138, 0.92)';
      ctx.lineWidth = 2;
      for (let i = 0; i < 7; i++) {
        const a = (i * Math.PI * 2) / 7;
        ctx.beginPath();
        ctx.moveTo(mid, mid);
        ctx.lineTo(mid + Math.cos(a + 0.16) * 24, mid + Math.sin(a + 0.16) * 24);
        ctx.lineTo(mid + Math.cos(a - 0.12) * 48, mid + Math.sin(a - 0.12) * 48);
        ctx.stroke();
      }
    } else if (kind === 'void') {
      const g = ctx.createRadialGradient(mid, mid, 6, mid, mid, mid);
      g.addColorStop(0, 'rgba(180, 96, 255, 0.85)');
      g.addColorStop(0.42, 'rgba(54, 22, 92, 0.78)');
      g.addColorStop(0.82, 'rgba(28, 12, 56, 0.32)');
      g.addColorStop(1, 'rgba(18, 8, 36, 0)');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, size, size);
      ctx.strokeStyle = 'rgba(216, 152, 255, 0.88)';
      ctx.lineWidth = 2.4;
      ctx.beginPath(); ctx.arc(mid, mid, 44, 0, Math.PI * 2); ctx.stroke();
      ctx.beginPath(); ctx.arc(mid, mid, 26, 0, Math.PI * 2); ctx.stroke();
    } else {
      const g = ctx.createRadialGradient(mid, mid, 6, mid, mid, mid);
      g.addColorStop(0, 'rgba(148, 255, 186, 0.76)');
      g.addColorStop(0.55, 'rgba(72, 232, 146, 0.38)');
      g.addColorStop(1, 'rgba(60, 220, 140, 0)');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, size, size);
      ctx.strokeStyle = 'rgba(196, 255, 214, 0.86)';
      ctx.lineWidth = 2.2;
      ctx.beginPath(); ctx.arc(mid, mid, 42, 0, Math.PI * 2); ctx.stroke();
    }
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  decalTexCache.set(kind, tex);
  return tex;
}

// ===== POOLED GROUND DECAL MANAGER (ZERO HOT-LOOP ALLOCATIONS) =====
export class SpellGroundDecals {
  private readonly slots: DecalSlot[] = [];
  private cursor = 0;

  constructor(scene: THREE.Scene, poolSize = 16) {
    // Warm texture cache once at init so spawning never allocates canvases in hot loops
    buildDecalTexture('scorch');
    buildDecalTexture('frost');
    buildDecalTexture('lightning');
    buildDecalTexture('void');
    buildDecalTexture('heal');

    const geo = new THREE.PlaneGeometry(1, 1);
    geo.rotateX(-Math.PI / 2);
    for (let i = 0; i < poolSize; i++) {
      const mat = new THREE.MeshBasicMaterial({
        map: buildDecalTexture('scorch'),
        transparent: true,
        opacity: 0,
        depthWrite: false,
        polygonOffset: true,
        polygonOffsetFactor: -2,
      });
      const mesh = new THREE.Mesh(geo, mat);
      mesh.position.y = 0.032 + i * 0.0005;
      mesh.visible = false;
      mesh.renderOrder = 2;
      scene.add(mesh);
      this.slots.push({
        active: false, mesh, mat, age: 0, dur: 4.0, targetScale: 2.2, baseOpacity: 0.85,
      });
    }
  }

  spawn(wx: number, wy: number, kind: GroundDecalKind, scale = 2.4, durSec = 4.2): void {
    const slot = this.slots[this.cursor % this.slots.length]!;
    this.cursor += 1;
    slot.active = true;
    slot.age = 0;
    slot.dur = durSec;
    slot.targetScale = scale;
    slot.baseOpacity = kind === 'heal' ? 0.72 : 0.86;
    slot.mat.map = buildDecalTexture(kind);
    slot.mat.blending = kind === 'heal' || kind === 'frost' ? THREE.AdditiveBlending : THREE.NormalBlending;
    slot.mat.opacity = 0;
    slot.mat.needsUpdate = true;
    slot.mesh.position.x = wx;
    slot.mesh.position.z = wy;
    slot.mesh.rotation.y = (this.cursor * 1.17) % (Math.PI * 2);
    slot.mesh.scale.set(0.35, 1, 0.35);
    slot.mesh.visible = true;
  }

  update(dtSec: number): void {
    for (let i = 0; i < this.slots.length; i++) {
      const s = this.slots[i]!;
      if (!s.active) continue;
      s.age += dtSec;
      if (s.age >= s.dur) {
        s.active = false;
        s.mesh.visible = false;
        continue;
      }
      const popT = Math.min(1, s.age / 0.14);
      const easeOut = 1 - (1 - popT) * (1 - popT);
      const sc = s.targetScale * (0.45 + easeOut * 0.55);
      s.mesh.scale.set(sc, 1, sc);
      const fadeRatio = s.age > s.dur * 0.62 ? 1 - (s.age - s.dur * 0.62) / (s.dur * 0.38) : 1;
      s.mat.opacity = s.baseOpacity * easeOut * Math.max(0, fadeRatio);
    }
  }
}
