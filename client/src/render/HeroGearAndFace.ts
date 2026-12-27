// made by alienGraphs | client/src/render/HeroGearAndFace.ts
import { THREE } from './ThreeTypes.js';
import { addToonOutline, makeToonMat } from './ToonMaterials.js';

export type AnimeFaceVariant = 'hero' | 'aria' | 'relay';

// ===== 256x256 CRISP RO-STYLE ANIME FACE TEXTURES =====
const faceTexCache = new Map<AnimeFaceVariant, THREE.CanvasTexture>();

export function getAnimeFaceTexture(variant: AnimeFaceVariant = 'hero'): THREE.CanvasTexture {
  const cached = faceTexCache.get(variant);
  if (cached) return cached;

  const size = 256;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d');
  if (ctx) {
    // Luminous anime skin base
    ctx.fillStyle = '#ffe5cc';
    ctx.fillRect(0, 0, size, size);

    // Subtle warm forehead & chin shading
    const skinShade = ctx.createLinearGradient(0, 0, 0, size);
    skinShade.addColorStop(0, 'rgba(232, 168, 128, 0.24)');
    skinShade.addColorStop(0.32, 'rgba(255, 229, 204, 0)');
    skinShade.addColorStop(0.84, 'rgba(255, 229, 204, 0)');
    skinShade.addColorStop(1, 'rgba(226, 158, 126, 0.22)');
    ctx.fillStyle = skinShade;
    ctx.fillRect(0, 0, size, size);

    // Soft rosy blush cheeks
    for (const bx of [62, 194]) {
      const blush = ctx.createRadialGradient(bx, 164, 3, bx, 164, 28);
      blush.addColorStop(0, 'rgba(255, 134, 150, 0.42)');
      blush.addColorStop(1, 'rgba(255, 134, 150, 0)');
      ctx.fillStyle = blush;
      ctx.beginPath(); ctx.ellipse(bx, 164, 28, 14, 0, 0, Math.PI * 2); ctx.fill();
    }

    // Eye palettes per character variant
    const irisTop = variant === 'aria' ? '#1c6b58' : variant === 'relay' ? '#1f4f9e' : '#2e1d6e';
    const irisMid = variant === 'aria' ? '#38c793' : variant === 'relay' ? '#4aa8f5' : '#6544e0';
    const irisLow = variant === 'aria' ? '#a8ffe0' : variant === 'relay' ? '#a8e8ff' : '#d2b4ff';
    const browCol = variant === 'aria' ? '#3b7d6c' : variant === 'relay' ? '#526596' : '#8a4626';

    for (const side of [-1, 1] as const) {
      const ex = 128 + side * 46;
      const ey = 138;

      // Sclera (bright white eye base with soft upper lid shadow)
      ctx.fillStyle = '#fffaf7';
      ctx.beginPath(); ctx.ellipse(ex, ey, 26, 29, 0, 0, Math.PI * 2); ctx.fill();

      // Layered anime iris
      const irisGrad = ctx.createLinearGradient(ex, ey - 22, ex, ey + 24);
      irisGrad.addColorStop(0, irisTop);
      irisGrad.addColorStop(0.55, irisMid);
      irisGrad.addColorStop(1, irisLow);
      ctx.fillStyle = irisGrad;
      ctx.beginPath(); ctx.ellipse(ex, ey + 2, 20, 24, 0, 0, Math.PI * 2); ctx.fill();

      // Deep pupil
      ctx.fillStyle = '#1b112c';
      ctx.beginPath(); ctx.ellipse(ex, ey + 2, 8.5, 11, 0, 0, Math.PI * 2); ctx.fill();

      // Lower glowing crescent highlight
      ctx.fillStyle = irisLow;
      ctx.globalAlpha = 0.72;
      ctx.beginPath(); ctx.ellipse(ex, ey + 16, 12, 5.5, 0, 0, Math.PI * 2); ctx.fill();
      ctx.globalAlpha = 1;

      // Crisp upper anime lash arc
      ctx.strokeStyle = '#241724';
      ctx.lineWidth = 7.5;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.arc(ex, ey + 8, 28, Math.PI * 1.16, Math.PI * 1.84);
      ctx.stroke();

      // Outer lash flick
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.moveTo(ex + side * 24, ey - 8);
      ctx.lineTo(ex + side * 31, ey - 14);
      ctx.stroke();

      // Dual crisp white star catchlights
      ctx.fillStyle = '#ffffff';
      ctx.beginPath(); ctx.arc(ex - 8, ey - 9, 8.5, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.arc(ex + 7, ey + 9, 4.2, 0, Math.PI * 2); ctx.fill();

      // Refined arched eyebrow
      ctx.strokeStyle = browCol;
      ctx.lineWidth = 4.2;
      ctx.beginPath();
      ctx.moveTo(ex - side * 18, ey - 37);
      ctx.quadraticCurveTo(ex, ey - 45, ex + side * 20, ey - 35);
      ctx.stroke();
    }

    // Subtle anime nose dot & specular highlight
    ctx.fillStyle = '#e0a282';
    ctx.beginPath(); ctx.arc(128, 160, 2.5, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = 'rgba(255, 255, 255, 0.55)';
    ctx.beginPath(); ctx.arc(127, 156, 2.2, 0, Math.PI * 2); ctx.fill();

    // Gentle expressive smile
    ctx.strokeStyle = '#b85c52';
    ctx.lineWidth = 4.2;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.arc(128, 174, 16, Math.PI * 0.18, Math.PI * 0.82);
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  faceTexCache.set(variant, tex);
  return tex;
}

// ===== CEL-SHADED SWAPPABLE 3D WEAPON MODELS =====
export function buildHeroWeapons(
  weaponStaff: THREE.Group,
  weaponKnife: THREE.Group,
  weaponBow: THREE.Group,
  staffOrbMat: THREE.MeshToonMaterial,
  goldMat: THREE.Material,
): void {
  const outlineHex = 0x261d36;
  // Ornate Astral Staff with curved crook + floating starlight crystal + gold halo
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.036, 1.48, 8), makeToonMat(0x8a5832));
  pole.position.y = 0.28; pole.rotation.x = 0.28; pole.castShadow = true;
  addToonOutline(pole, 1.09, outlineHex);
  const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.048, 0.14, 8), goldMat);
  collar.position.set(0, 0.82, 0.18); collar.rotation.x = 0.28;
  const crook = new THREE.Mesh(new THREE.TorusGeometry(0.16, 0.034, 8, 16, Math.PI * 1.45), goldMat);
  crook.position.set(0, 1.0, 0.24); crook.rotation.set(0.28, Math.PI * 0.5, -0.5);
  const orb = new THREE.Mesh(new THREE.OctahedronGeometry(0.115, 0), staffOrbMat);
  orb.position.set(0, 1.02, 0.25);
  addToonOutline(orb, 1.07, 0x1a4866);
  const ring = new THREE.Mesh(new THREE.TorusGeometry(0.19, 0.018, 6, 20), goldMat);
  ring.position.set(0, 1.02, 0.25); ring.rotation.x = 0.85;
  weaponStaff.add(pole, collar, crook, orb, ring);

  // Sleek Starblade dagger
  const hilt = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.028, 0.2, 8), makeToonMat(0x5c3622));
  hilt.rotation.x = 1.25; hilt.position.set(0, 0.0, 0.02);
  const guard = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.05, 0.09), goldMat);
  guard.position.set(0, 0.04, 0.1); guard.rotation.x = -0.3;
  addToonOutline(guard, 1.07, outlineHex);
  const blade = new THREE.Mesh(
    new THREE.ConeGeometry(0.08, 0.64, 4),
    makeToonMat(0xe8f4ff, { emissive: 0x70bfff, emissiveIntensity: 0.28 }),
  );
  blade.scale.set(0.45, 1.0, 1.2);
  blade.position.set(0, 0.18, 0.36); blade.rotation.x = 1.25; blade.castShadow = true;
  addToonOutline(blade, 1.07, 0x203252);
  weaponKnife.add(hilt, guard, blade);

  // Recurve Hunter Bow with glowing string
  const arc = new THREE.Mesh(new THREE.TorusGeometry(0.46, 0.032, 8, 18, Math.PI), makeToonMat(0xa67038));
  arc.rotation.z = -Math.PI * 0.5; arc.position.set(0, 0.12, 0.22); arc.castShadow = true;
  addToonOutline(arc, 1.08, outlineHex);
  const grip = new THREE.Mesh(new THREE.CylinderGeometry(0.042, 0.042, 0.16, 8), goldMat);
  grip.position.set(0, 0.12, 0.68);
  const stringGeo = new THREE.BufferGeometry().setFromPoints([
    new THREE.Vector3(0, -0.34, 0.22),
    new THREE.Vector3(0, 0.58, 0.22),
  ]);
  const bowString = new THREE.Line(stringGeo, new THREE.LineBasicMaterial({ color: 0xeaf8ff }));
  weaponBow.add(arc, grip, bowString);
}

// ===== CEL-SHADED SWAPPABLE 3D HEADGEAR MODELS =====
export function buildHeroHeadgear(
  hatComet: THREE.Group,
  hatVoid: THREE.Group,
  hatCirclet: THREE.Group,
  goldMat: THREE.Material,
  trimMat: THREE.Material,
): void {
  const outlineHex = 0x241936;
  // Classic RO Comet Witch Hat (wide brim, tapered curved tip, gold ribbon + star clasp)
  const brim = new THREE.Mesh(new THREE.CylinderGeometry(0.46, 0.5, 0.045, 20), makeToonMat(0x3a42a8));
  brim.position.y = 0.42; brim.castShadow = true;
  addToonOutline(brim, 1.05, outlineHex);
  const hatBand = new THREE.Mesh(new THREE.CylinderGeometry(0.31, 0.32, 0.09, 18), goldMat);
  hatBand.position.y = 0.47;
  const conePts = [
    new THREE.Vector2(0.0, 1.08), new THREE.Vector2(0.08, 0.96), new THREE.Vector2(0.18, 0.74),
    new THREE.Vector2(0.28, 0.56), new THREE.Vector2(0.32, 0.44),
  ];
  const cone = new THREE.Mesh(new THREE.LatheGeometry(conePts, 16), makeToonMat(0x4652bf));
  cone.rotation.x = -0.22; cone.position.z = -0.04; cone.castShadow = true;
  addToonOutline(cone, 1.05, outlineHex);
  const star = new THREE.Mesh(new THREE.OctahedronGeometry(0.075, 0), goldMat);
  star.position.set(0.12, 0.52, 0.28);
  hatComet.add(brim, hatBand, cone, star);

  // Void Helm
  const helm = new THREE.Mesh(new THREE.SphereGeometry(0.32, 16, 12), makeToonMat(0x42356b));
  helm.position.y = 0.26; helm.castShadow = true;
  addToonOutline(helm, 1.055, 0x1e1633);
  const visor = new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.09, 0.14), trimMat);
  visor.position.set(0, 0.24, 0.25);
  const crest = new THREE.Mesh(new THREE.ConeGeometry(0.08, 0.26, 6), goldMat);
  crest.position.set(0, 0.6, 0.06); crest.rotation.x = -0.25;
  hatVoid.add(helm, visor, crest);

  // Rune Circlet
  const band = new THREE.Mesh(new THREE.TorusGeometry(0.29, 0.032, 8, 22), goldMat);
  band.rotation.x = Math.PI * 0.5; band.position.y = 0.4;
  const gem = new THREE.Mesh(new THREE.OctahedronGeometry(0.072, 0), trimMat);
  gem.position.set(0, 0.42, 0.29);
  hatCirclet.add(band, gem);
}
