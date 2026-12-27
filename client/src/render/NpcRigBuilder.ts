// made by alienGraphs | client/src/render/NpcRigBuilder.ts
import { getAnimeFaceTexture } from './HeroGearAndFace.js';
import { THREE } from './ThreeTypes.js';
import { addToonOutline, makeToonMat } from './ToonMaterials.js';

// ===== SCULPTED CEL-SHADED ANIME NPC BUILDER =====
export function buildAnimeNpc3D(isHealer: boolean, body: THREE.Group, orbitals: THREE.Object3D[]): void {
  const inkHex = isHealer ? 0x1e3830 : 0x202648;
  const skinMat = makeToonMat(0xffe5cc);
  const dressMat = makeToonMat(isHealer ? 0xf2fbf7 : 0x3b5ec9);
  const accentMat = makeToonMat(isHealer ? 0x45d69e : 0xf2c852);
  const trimMat = makeToonMat(isHealer ? 0x62f2ba : 0x66e8ff, {
    emissive: isHealer ? 0x28c488 : 0x28b8e6,
    emissiveIntensity: 0.72,
  });
  const hairMat = makeToonMat(isHealer ? 0x6cdcb8 : 0x9aaeff);
  const hairHiMat = makeToonMat(isHealer ? 0xa2f2d8 : 0xc6d4ff);

  // Flared LatheGeometry dress / navigator coat
  const dressPts = [
    new THREE.Vector2(0.0, 0.08),
    new THREE.Vector2(0.42, 0.08),
    new THREE.Vector2(0.36, 0.34),
    new THREE.Vector2(0.22, 0.68),
    new THREE.Vector2(0.16, 0.84),
    new THREE.Vector2(0.21, 1.04),
    new THREE.Vector2(0.1, 1.12),
  ];
  const dress = new THREE.Mesh(new THREE.LatheGeometry(dressPts, 18), dressMat);
  dress.castShadow = true;
  dress.receiveShadow = true;
  addToonOutline(dress, 1.052, inkHex);

  const hemRing = new THREE.Mesh(new THREE.TorusGeometry(0.39, 0.032, 8, 22), accentMat);
  hemRing.rotation.x = Math.PI * 0.5;
  hemRing.position.y = 0.2;

  const capelet = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.3, 0.24, 14), accentMat);
  capelet.position.y = 1.0;
  capelet.castShadow = true;
  addToonOutline(capelet, 1.055, inkHex);

  // Tapered arms with cuffed sleeves
  for (const side of [-1, 1] as const) {
    const sleeve = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.082, 0.36, 10), dressMat);
    sleeve.position.set(side * 0.25, 0.86, 0.05);
    sleeve.rotation.z = side * 0.36;
    sleeve.rotation.x = -0.18;
    sleeve.castShadow = true;
    addToonOutline(sleeve, 1.06, inkHex);
    const hand = new THREE.Mesh(new THREE.SphereGeometry(0.055, 8, 8), skinMat);
    hand.position.set(side * 0.31, 0.69, 0.08);
    body.add(sleeve, hand);
  }

  // Sculpted anime head with curved face texture patch
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.255, 16, 14), skinMat);
  head.scale.set(1.0, 0.96, 0.96);
  head.position.y = 1.32;
  head.castShadow = true;
  addToonOutline(head, 1.055, inkHex);

  // In Three.js SphereGeometry, phi=PI/2 faces +Z directly (do NOT rotate.y by PI/2!)
  const faceGeo = new THREE.SphereGeometry(0.259, 16, 12, Math.PI * 0.24, Math.PI * 0.52, Math.PI * 0.24, Math.PI * 0.56);
  const faceMesh = new THREE.Mesh(
    faceGeo,
    makeToonMat(0xffffff, { map: getAnimeFaceTexture(isHealer ? 'aria' : 'relay') }),
  );
  faceMesh.scale.set(1.0, 0.96, 0.96);
  faceMesh.position.y = 1.32;

  const hairTop = new THREE.Mesh(new THREE.SphereGeometry(0.28, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.56), hairMat);
  hairTop.position.set(0, 1.345, -0.02);
  hairTop.castShadow = true;
  addToonOutline(hairTop, 1.045, inkHex);

  // Sweeping bangs tucked gracefully above anime eyes + twin side locks
  for (const [bx, rz] of [[-0.14, 0.34], [-0.045, 0.12], [0.045, -0.12], [0.14, -0.34]] as const) {
    const bang = new THREE.Mesh(new THREE.ConeGeometry(0.068, 0.16, 6), hairHiMat);
    bang.position.set(bx, 1.5, 0.195);
    bang.rotation.set(Math.PI - 0.38, 0, rz);
    bang.scale.set(1.05, 1.0, 0.48);
    body.add(bang);
  }
  for (const side of [-1, 1] as const) {
    const lock = new THREE.Mesh(new THREE.ConeGeometry(0.078, isHealer ? 0.44 : 0.34, 6), hairMat);
    lock.position.set(side * 0.225, isHealer ? 1.18 : 1.22, 0.06);
    lock.rotation.set(0.06, 0, side * -0.1 + Math.PI);
    addToonOutline(lock, 1.055, inkHex);
    body.add(lock);
  }

  // Flowing back hair
  const backHair = new THREE.Mesh(
    new THREE.ConeGeometry(0.23, isHealer ? 0.64 : 0.42, 8),
    hairMat,
  );
  backHair.position.set(0, isHealer ? 1.12 : 1.2, -0.18);
  backHair.rotation.x = Math.PI + 0.18;
  backHair.castShadow = true;
  addToonOutline(backHair, 1.05, inkHex);

  // Floating emblem: emerald cross for Medic Aria, golden-cyan astrolabe for Relay Warp
  const halo = new THREE.Group();
  halo.position.y = 2.02;
  if (isHealer) {
    const v = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.4, 0.11), trimMat);
    const h = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.11, 0.11), trimMat);
    halo.add(v, h);
    const hood = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.28, 0.12, 12), dressMat);
    hood.position.set(0, 1.56, -0.02);
    body.add(hood);
  } else {
    const gem = new THREE.Mesh(new THREE.OctahedronGeometry(0.18, 0), trimMat);
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.28, 0.032, 8, 22), accentMat);
    ring.rotation.x = 0.65;
    halo.add(gem, ring);
  }
  orbitals.push(halo);
  body.add(dress, hemRing, capelet, head, faceMesh, hairTop, backHair, halo);
}
