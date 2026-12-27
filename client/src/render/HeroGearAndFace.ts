// made by alienGraphs | client/src/render/HeroGearAndFace.ts
import { THREE } from './ThreeTypes.js';

// ===== PROCEDURAL ANIME FACE TEXTURE =====
let cachedFaceTex: THREE.CanvasTexture | null = null;
export function getAnimeFaceTexture(): THREE.CanvasTexture {
  if (cachedFaceTex) return cachedFaceTex;
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const ctx = c.getContext('2d');
  if (ctx) {
    ctx.fillStyle = '#ffe2c9';
    ctx.fillRect(0, 0, 128, 128);
    // Soft blush cheeks
    ctx.fillStyle = 'rgba(255, 130, 148, 0.34)';
    ctx.beginPath(); ctx.ellipse(38, 82, 11, 6, 0, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.ellipse(90, 82, 11, 6, 0, 0, Math.PI * 2); ctx.fill();
    // Violet anime eyes facing +Z center
    for (const ex of [44, 84]) {
      ctx.fillStyle = '#241438';
      ctx.beginPath(); ctx.ellipse(ex, 64, 11, 14, 0, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#6c3dd6';
      ctx.beginPath(); ctx.ellipse(ex, 66, 9, 11, 0, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#d3a8ff';
      ctx.beginPath(); ctx.ellipse(ex, 71, 6, 4.5, 0, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.beginPath(); ctx.arc(ex - 4, 59, 4, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.arc(ex + 3, 68, 2, 0, Math.PI * 2); ctx.fill();
    }
    // Gentle smile
    ctx.strokeStyle = '#b55e55';
    ctx.lineWidth = 3;
    ctx.lineCap = 'round';
    ctx.beginPath(); ctx.arc(64, 86, 8, 0.25, Math.PI - 0.25); ctx.stroke();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  cachedFaceTex = tex;
  return tex;
}

// ===== SWAPPABLE 3D WEAPON MODELS =====
export function buildHeroWeapons(
  weaponStaff: THREE.Group,
  weaponKnife: THREE.Group,
  weaponBow: THREE.Group,
  staffOrbMat: THREE.MeshStandardMaterial,
  goldMat: THREE.Material,
): void {
  const pole = new THREE.Mesh(
    new THREE.CylinderGeometry(0.03, 0.035, 1.38, 8),
    new THREE.MeshStandardMaterial({ color: 0x8f5e36 }),
  );
  pole.position.y = 0.25;
  pole.rotation.x = 0.35;
  pole.castShadow = true;
  const orb = new THREE.Mesh(new THREE.OctahedronGeometry(0.14, 0), staffOrbMat);
  orb.position.set(0, 0.92, 0.24);
  weaponStaff.add(pole, orb);

  const blade = new THREE.Mesh(
    new THREE.BoxGeometry(0.06, 0.58, 0.12),
    new THREE.MeshStandardMaterial({ color: 0xe6f2ff, metalness: 0.8, roughness: 0.2 }),
  );
  blade.position.set(0, 0.25, 0.28);
  blade.rotation.x = 1.2;
  blade.castShadow = true;
  const guard = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.05, 0.08), goldMat);
  guard.position.set(0, 0.02, 0.08);
  weaponKnife.add(blade, guard);

  const arc = new THREE.Mesh(
    new THREE.TorusGeometry(0.45, 0.03, 6, 16, Math.PI),
    new THREE.MeshStandardMaterial({ color: 0xa8743c }),
  );
  arc.rotation.z = -Math.PI * 0.5;
  arc.position.set(0, 0.12, 0.25);
  weaponBow.add(arc);
}

// ===== SWAPPABLE 3D HEADGEAR MODELS =====
export function buildHeroHeadgear(
  hatComet: THREE.Group,
  hatVoid: THREE.Group,
  hatCirclet: THREE.Group,
  goldMat: THREE.Material,
  trimMat: THREE.Material,
): void {
  const brim = new THREE.Mesh(
    new THREE.CylinderGeometry(0.46, 0.48, 0.05, 16),
    new THREE.MeshStandardMaterial({ color: 0x26215c }),
  );
  brim.position.y = 0.44;
  const cone = new THREE.Mesh(
    new THREE.ConeGeometry(0.32, 0.62, 12),
    new THREE.MeshStandardMaterial({ color: 0x352e82 }),
  );
  cone.position.y = 0.72;
  cone.rotation.x = -0.18;
  const star = new THREE.Mesh(new THREE.SphereGeometry(0.06, 8, 8), goldMat);
  star.position.set(0, 0.58, 0.26);
  hatComet.add(brim, cone, star);

  const helm = new THREE.Mesh(
    new THREE.SphereGeometry(0.32, 12, 10),
    new THREE.MeshStandardMaterial({ color: 0x252040, metalness: 0.6, roughness: 0.3 }),
  );
  helm.position.y = 0.28;
  const visor = new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.08, 0.12), trimMat);
  visor.position.set(0, 0.26, 0.25);
  hatVoid.add(helm, visor);

  const band = new THREE.Mesh(new THREE.TorusGeometry(0.29, 0.03, 6, 18), goldMat);
  band.rotation.x = Math.PI * 0.5;
  band.position.y = 0.42;
  const gem = new THREE.Mesh(new THREE.OctahedronGeometry(0.07, 0), trimMat);
  gem.position.set(0, 0.44, 0.29);
  hatCirclet.add(band, gem);
}
