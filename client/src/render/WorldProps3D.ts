// made by alienGraphs | client/src/render/WorldProps3D.ts
import {
  MAP_ID,
  MAP_SIZE,
  SAFE_ZONE_MAX,
  SAFE_ZONE_MIN,
  TOWN_SPAWN_TX,
  TOWN_SPAWN_TY,
  VOID_WEAVER_SANCTUM_TX,
  VOID_WEAVER_SANCTUM_TY,
} from '@rpg/shared';
import { THREE, createSoftGlowTexture } from './ThreeTypes.js';
import { isVaultWallTile } from './TwilightMaps.js';

// ===== PROCEDURAL ZONE GROUND TEXTURE =====
export function buildZoneGroundTexture(mapId: number): THREE.CanvasTexture {
  const pxPerTile = 8;
  const size = MAP_SIZE * pxPerTile;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d');
  if (!ctx) return new THREE.CanvasTexture(c);

  for (let ty = 0; ty < MAP_SIZE; ty++) {
    for (let tx = 0; tx < MAP_SIZE; tx++) {
      const alt = ((tx + ty) & 1) === 0;
      const hash = ((tx * 73856093) ^ (ty * 19349663)) >>> 0;
      const isCross = Math.abs(tx - TOWN_SPAWN_TX) <= 1 || Math.abs(ty - TOWN_SPAWN_TY) <= 1;
      const inPlaza = tx >= SAFE_ZONE_MIN && tx <= SAFE_ZONE_MAX && ty >= SAFE_ZONE_MIN && ty <= SAFE_ZONE_MAX;
      let col = '#1b2c36';
      if (mapId === MAP_ID.STARHAVEN_BASE) {
        if (isCross) col = alt ? '#4a556e' : '#404b63';
        else if (inPlaza) col = alt ? '#3a4660' : '#323d54';
        else col = alt ? '#233b42' : '#1d3238';
      } else if (mapId === MAP_ID.VOID_VAULT) {
        if (isVaultWallTile(tx, ty)) col = alt ? '#2a2d42' : '#232638';
        else if (Math.hypot(tx - VOID_WEAVER_SANCTUM_TX, ty - VOID_WEAVER_SANCTUM_TY) <= 12) col = alt ? '#2b1e47' : '#221738';
        else col = alt ? '#222638' : '#1c2030';
      } else {
        if (inPlaza) col = alt ? '#3b4760' : '#333e56';
        else if (isCross) col = alt ? '#3e4c5e' : '#354152';
        else if (tx < 44 && ty < 44) col = alt ? '#1d3c4d' : '#173240';
        else if (tx > 84 && ty > 78) col = alt ? '#2e2245' : '#261b3a';
        else if (tx > 86 && ty < 76) col = alt ? '#283242' : '#222a38';
        else col = alt ? '#1b353e' : '#162d36';
      }
      ctx.fillStyle = col;
      ctx.fillRect(tx * pxPerTile, ty * pxPerTile, pxPerTile, pxPerTile);

      if (inPlaza || isCross) {
        ctx.fillStyle = 'rgba(255,255,255,0.045)';
        ctx.fillRect(tx * pxPerTile, ty * pxPerTile, pxPerTile, 1);
        ctx.fillStyle = 'rgba(0,0,0,0.12)';
        ctx.fillRect(tx * pxPerTile, ty * pxPerTile + pxPerTile - 1, pxPerTile, 1);
      } else if ((hash & 15) === 3) {
        ctx.fillStyle = mapId === MAP_ID.VOID_VAULT ? 'rgba(180,108,255,0.32)' : 'rgba(92,235,245,0.28)';
        ctx.fillRect(tx * pxPerTile + 3, ty * pxPerTile + 3, 2, 2);
      } else if ((hash & 31) === 19) {
        ctx.fillStyle = 'rgba(232,110,214,0.32)';
        ctx.fillRect(tx * pxPerTile + 2, ty * pxPerTile + 4, 2, 2);
      }
    }
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  return tex;
}

// ===== 3D ENVIRONMENT PROP BUILDERS =====
export function makeHut3D(tx: number, ty: number): THREE.Group {
  const g = new THREE.Group();
  g.position.set(tx, 0, ty);
  const body = new THREE.Mesh(
    new THREE.BoxGeometry(2.4, 1.8, 2.2),
    new THREE.MeshStandardMaterial({ color: 0x363e58, roughness: 0.8 }),
  );
  body.position.y = 0.9; body.castShadow = true; body.receiveShadow = true;
  const roof = new THREE.Mesh(
    new THREE.ConeGeometry(2.15, 1.45, 4),
    new THREE.MeshStandardMaterial({ color: 0x263259, roughness: 0.7 }),
  );
  roof.position.y = 2.48; roof.rotation.y = Math.PI / 4; roof.castShadow = true;
  const win = new THREE.Mesh(
    new THREE.BoxGeometry(0.55, 0.55, 0.1),
    new THREE.MeshStandardMaterial({ color: 0xffe4ad, emissive: 0xffa64d, emissiveIntensity: 1.4 }),
  );
  win.position.set(0.45, 0.95, 1.12);
  const door = new THREE.Mesh(
    new THREE.BoxGeometry(0.62, 1.0, 0.1),
    new THREE.MeshStandardMaterial({ color: 0x5c3c28, roughness: 0.9 }),
  );
  door.position.set(-0.45, 0.5, 1.12);
  g.add(body, roof, win, door);
  return g;
}

export function makeLantern3D(
  tx: number, ty: number, color: number, withLight: boolean, lanternLights: THREE.PointLight[],
): THREE.Group {
  const g = new THREE.Group();
  g.position.set(tx, 0, ty);
  const base = new THREE.Mesh(
    new THREE.CylinderGeometry(0.18, 0.24, 0.22, 8),
    new THREE.MeshStandardMaterial({ color: 0x2b3348, roughness: 0.78 }),
  );
  base.position.y = 0.11; base.castShadow = true; base.receiveShadow = true;
  const post = new THREE.Mesh(
    new THREE.CylinderGeometry(0.065, 0.1, 2.0, 8),
    new THREE.MeshStandardMaterial({ color: 0x4e5d80, roughness: 0.45, metalness: 0.4 }),
  );
  post.position.y = 1.12; post.castShadow = true;
  const crystal = new THREE.Mesh(
    new THREE.BoxGeometry(0.24, 0.34, 0.24),
    new THREE.MeshBasicMaterial({ color: 0xfff0b3 }),
  );
  crystal.position.y = 2.26;
  const cap = new THREE.Mesh(
    new THREE.ConeGeometry(0.26, 0.24, 4),
    new THREE.MeshStandardMaterial({ color: 0x2d3854, roughness: 0.5, metalness: 0.35 }),
  );
  cap.position.y = 2.52; cap.rotation.y = Math.PI / 4;
  const halo = new THREE.Sprite(
    new THREE.SpriteMaterial({
      map: createSoftGlowTexture(),
      color: 0xffc86b,
      transparent: true,
      opacity: 0.72,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    }),
  );
  halo.scale.set(1.75, 1.75, 1);
  halo.position.y = 2.26;
  g.add(base, post, crystal, cap, halo);
  if (withLight) {
    const pt = new THREE.PointLight(color, 1.9, 10, 1.6);
    pt.position.y = 2.3;
    lanternLights.push(pt);
    g.add(pt);
  }
  return g;
}

export function makeTree3D(tx: number, ty: number, foliageHex: number): THREE.Group {
  const g = new THREE.Group();
  g.position.set(tx, 0, ty);
  const trunk = new THREE.Mesh(
    new THREE.CylinderGeometry(0.16, 0.24, 1.2, 8),
    new THREE.MeshStandardMaterial({ color: 0x4b382d, roughness: 0.95 }),
  );
  trunk.position.y = 0.6; trunk.castShadow = true;
  const c1 = new THREE.Mesh(
    new THREE.ConeGeometry(1.1, 1.6, 7),
    new THREE.MeshStandardMaterial({ color: foliageHex, roughness: 0.78 }),
  );
  c1.position.y = 1.85; c1.castShadow = true;
  const c2 = new THREE.Mesh(
    new THREE.ConeGeometry(0.78, 1.3, 7),
    new THREE.MeshStandardMaterial({ color: 0x30929e, roughness: 0.72 }),
  );
  c2.position.y = 2.75; c2.castShadow = true;
  g.add(trunk, c1, c2);
  return g;
}

export function makePillar3D(tx: number, ty: number, stoneHex: number, runeHex: number, h: number): THREE.Group {
  const g = new THREE.Group();
  g.position.set(tx, 0, ty);
  const shaft = new THREE.Mesh(
    new THREE.BoxGeometry(0.68, h, 0.68),
    new THREE.MeshStandardMaterial({ color: stoneHex, roughness: 0.78 }),
  );
  shaft.position.y = h * 0.5; shaft.castShadow = true; shaft.receiveShadow = true;
  const rune = new THREE.Mesh(
    new THREE.BoxGeometry(0.18, h * 0.55, 0.74),
    new THREE.MeshStandardMaterial({ color: runeHex, emissive: runeHex, emissiveIntensity: 0.9 }),
  );
  rune.position.y = h * 0.55;
  g.add(shaft, rune);
  return g;
}

export function makeCrystal3D(tx: number, ty: number): THREE.Group {
  const g = new THREE.Group();
  g.position.set(tx, 0, ty);
  const mat = new THREE.MeshStandardMaterial({ color: 0x72f4ff, emissive: 0x1ea8c4, emissiveIntensity: 0.75, roughness: 0.2 });
  const main = new THREE.Mesh(new THREE.OctahedronGeometry(0.55, 0), mat);
  main.scale.set(0.7, 2.0, 0.7); main.position.y = 0.85; main.castShadow = true;
  const side = new THREE.Mesh(new THREE.OctahedronGeometry(0.36, 0), mat);
  side.scale.set(0.6, 1.5, 0.6); side.position.set(0.38, 0.45, 0.2); side.rotation.z = -0.35;
  g.add(main, side);
  return g;
}

export function makePipe3D(tx: number, ty: number): THREE.Group {
  const g = new THREE.Group();
  g.position.set(tx, 0, ty);
  const pipe = new THREE.Mesh(
    new THREE.CylinderGeometry(0.42, 0.46, 1.9, 12),
    new THREE.MeshStandardMaterial({ color: 0x4b556b, metalness: 0.65, roughness: 0.4 }),
  );
  pipe.position.y = 0.95; pipe.castShadow = true;
  const ring = new THREE.Mesh(
    new THREE.TorusGeometry(0.46, 0.06, 8, 16),
    new THREE.MeshStandardMaterial({ color: 0xffa64d, emissive: 0xff7b29, emissiveIntensity: 0.9 }),
  );
  ring.rotation.x = Math.PI / 2; ring.position.y = 1.45;
  g.add(pipe, ring);
  return g;
}

export function makeMushroom3D(tx: number, ty: number): THREE.Group {
  const g = new THREE.Group();
  g.position.set(tx, 0, ty);
  const stem = new THREE.Mesh(
    new THREE.CylinderGeometry(0.16, 0.24, 0.8, 10),
    new THREE.MeshStandardMaterial({ color: 0xbfa8d1, roughness: 0.85 }),
  );
  stem.position.y = 0.4; stem.castShadow = true;
  const cap = new THREE.Mesh(
    new THREE.SphereGeometry(0.66, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.55),
    new THREE.MeshStandardMaterial({ color: 0xe664d8, emissive: 0x9b2ea0, emissiveIntensity: 0.7 }),
  );
  cap.position.y = 0.72; cap.castShadow = true;
  g.add(stem, cap);
  return g;
}
