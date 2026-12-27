// made by alienGraphs | client/src/render/WorldTerrain3D.ts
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
import { THREE } from './ThreeTypes.js';
import { isVaultWallTile } from './TwilightMaps.js';
import {
  buildZoneGroundTexture,
  makeCrystal3D,
  makeHut3D,
  makeLantern3D,
  makeMushroom3D,
  makePillar3D,
  makePipe3D,
  makeTree3D,
} from './WorldProps3D.js';

interface PropPos { tx: number; ty: number; }
const TOWN_HUTS: readonly PropPos[] = [{ tx: 54, ty: 54 }, { tx: 74, ty: 54 }, { tx: 54, ty: 72 }, { tx: 74, ty: 72 }];
const TOWN_LANTERNS: readonly PropPos[] = [
  { tx: 60, ty: 58 }, { tx: 68, ty: 58 }, { tx: 60, ty: 70 }, { tx: 68, ty: 70 },
  { tx: 58, ty: 64 }, { tx: 70, ty: 64 }, { tx: 61, ty: 51 }, { tx: 67, ty: 51 },
];
const TOWN_TREES: readonly PropPos[] = [
  { tx: 49, ty: 50 }, { tx: 79, ty: 50 }, { tx: 49, ty: 78 }, { tx: 79, ty: 78 },
  { tx: 48, ty: 62 }, { tx: 80, ty: 62 }, { tx: 56, ty: 49 }, { tx: 72, ty: 49 },
];
const GATE_PILLARS: readonly PropPos[] = [
  { tx: 64, ty: SAFE_ZONE_MIN }, { tx: 64, ty: SAFE_ZONE_MAX }, { tx: SAFE_ZONE_MIN, ty: 64 }, { tx: SAFE_ZONE_MAX, ty: 64 },
  { tx: SAFE_ZONE_MIN, ty: SAFE_ZONE_MIN }, { tx: SAFE_ZONE_MAX, ty: SAFE_ZONE_MIN },
  { tx: SAFE_ZONE_MIN, ty: SAFE_ZONE_MAX }, { tx: SAFE_ZONE_MAX, ty: SAFE_ZONE_MAX },
];
const OUTPOST_CRYSTALS: readonly PropPos[] = [
  { tx: 22, ty: 24 }, { tx: 28, ty: 22 }, { tx: 34, ty: 28 }, { tx: 20, ty: 32 }, { tx: 30, ty: 36 }, { tx: 26, ty: 28 },
];
const OUTPOST_RUINS: readonly PropPos[] = [
  { tx: 54, ty: 28 }, { tx: 74, ty: 28 }, { tx: 52, ty: 36 }, { tx: 76, ty: 36 }, { tx: 58, ty: 22 }, { tx: 70, ty: 22 },
];
const OUTPOST_FOREST: readonly PropPos[] = [
  { tx: 18, ty: 56 }, { tx: 24, ty: 62 }, { tx: 20, ty: 72 }, { tx: 28, ty: 76 },
  { tx: 16, ty: 84 }, { tx: 30, ty: 90 }, { tx: 22, ty: 98 }, { tx: 34, ty: 66 },
];
const OUTPOST_PIPES: readonly PropPos[] = [
  { tx: 96, ty: 44 }, { tx: 102, ty: 44 }, { tx: 108, ty: 44 }, { tx: 96, ty: 58 }, { tx: 104, ty: 58 }, { tx: 108, ty: 66 },
];
const OUTPOST_MUSHROOMS: readonly PropPos[] = [
  { tx: 92, ty: 86 }, { tx: 98, ty: 90 }, { tx: 106, ty: 88 }, { tx: 94, ty: 98 }, { tx: 102, ty: 102 }, { tx: 108, ty: 96 },
];
const VAULT_TORCHES: readonly PropPos[] = [
  { tx: 56, ty: 108 }, { tx: 72, ty: 108 }, { tx: 56, ty: 90 }, { tx: 72, ty: 90 },
  { tx: 38, ty: 70 }, { tx: 38, ty: 58 }, { tx: 90, ty: 70 }, { tx: 90, ty: 58 },
  { tx: 54, ty: 46 }, { tx: 74, ty: 46 }, { tx: 52, ty: 28 }, { tx: 76, ty: 28 },
];
const VAULT_PILLARS: readonly PropPos[] = [
  { tx: 52, ty: 98 }, { tx: 76, ty: 98 }, { tx: 46, ty: 64 }, { tx: 82, ty: 64 },
  { tx: 52, ty: 38 }, { tx: 76, ty: 38 }, { tx: 56, ty: 20 }, { tx: 72, ty: 20 },
];

// ===== 3D WORLD TERRAIN, LIGHTING & DIORAMA =====
export class WorldTerrain3D {
  readonly scene: THREE.Scene;
  private readonly dirLight: THREE.DirectionalLight;
  private readonly hemiLight: THREE.HemisphereLight;
  private readonly heroLight: THREE.PointLight;
  private readonly zoneGroups = new Map<number, THREE.Group>();
  private readonly trees: THREE.Object3D[] = [];
  private readonly lanternLights: THREE.PointLight[] = [];
  private fountainCrystal: THREE.Mesh | null = null;
  private fountainRipple: THREE.Mesh | null = null;
  private sanctumRings: THREE.Mesh[] = [];
  private activeMapId = -1;

  constructor(scene: THREE.Scene) {
    this.scene = scene;
    this.hemiLight = new THREE.HemisphereLight(0xaad4ff, 0x26324d, 1.05);
    this.dirLight = new THREE.DirectionalLight(0xfff0dd, 1.45);
    this.dirLight.position.set(16, 26, 12);
    this.dirLight.castShadow = true;
    this.dirLight.shadow.mapSize.set(1024, 1024);
    this.dirLight.shadow.camera.near = 2;
    this.dirLight.shadow.camera.far = 70;
    const d = 22;
    this.dirLight.shadow.camera.left = -d;
    this.dirLight.shadow.camera.right = d;
    this.dirLight.shadow.camera.top = d;
    this.dirLight.shadow.camera.bottom = -d;
    this.dirLight.shadow.bias = -0.0005;

    this.heroLight = new THREE.PointLight(0xffcb8c, 1.8, 12, 1.6);
    this.scene.add(this.hemiLight, this.dirLight, this.dirLight.target, this.heroLight);
    this.setZone(MAP_ID.STARHAVEN_BASE);
  }

  setZone(mapId: number): void {
    if (this.activeMapId === mapId) return;
    this.activeMapId = mapId;
    for (const [id, group] of this.zoneGroups) {
      group.visible = id === mapId;
    }
    if (!this.zoneGroups.has(mapId)) {
      const grp = this.buildZoneGroup(mapId);
      this.zoneGroups.set(mapId, grp);
      this.scene.add(grp);
    }
    if (mapId === MAP_ID.VOID_VAULT) {
      this.scene.background = new THREE.Color(0x0c091a);
      this.scene.fog = new THREE.FogExp2(0x0c091a, 0.022);
      this.hemiLight.intensity = 0.72;
      this.dirLight.intensity = 0.9;
      this.dirLight.color.setHex(0xb89cff);
      this.heroLight.intensity = 2.6;
    } else if (mapId === MAP_ID.STARHAVEN_BASE) {
      this.scene.background = new THREE.Color(0x0d172c);
      this.scene.fog = new THREE.FogExp2(0x0d172c, 0.013);
      this.hemiLight.intensity = 1.22;
      this.dirLight.intensity = 1.55;
      this.dirLight.color.setHex(0xffe9cc);
      this.heroLight.intensity = 1.65;
    } else {
      this.scene.background = new THREE.Color(0x0b1526);
      this.scene.fog = new THREE.FogExp2(0x0b1526, 0.015);
      this.hemiLight.intensity = 1.25;
      this.dirLight.intensity = 1.55;
      this.dirLight.color.setHex(0xd4eeff);
      this.heroLight.intensity = 1.9;
    }
  }

  update(nowSec: number, selfX: number, selfY: number): void {
    this.dirLight.position.set(selfX + 16, 26, selfY + 12);
    this.dirLight.target.position.set(selfX, 0, selfY);
    this.heroLight.position.set(selfX, 2.2, selfY);
    if (this.fountainCrystal && this.activeMapId === MAP_ID.STARHAVEN_BASE) {
      this.fountainCrystal.rotation.y = nowSec * 1.1;
      this.fountainCrystal.position.y = 2.05 + Math.sin(nowSec * 2.4) * 0.14;
    }
    if (this.fountainRipple && this.activeMapId === MAP_ID.STARHAVEN_BASE) {
      const t = (nowSec * 0.65) % 1;
      const sc = 0.4 + t * 1.05;
      this.fountainRipple.scale.set(sc, sc, 1);
      (this.fountainRipple.material as THREE.MeshBasicMaterial).opacity = (1 - t) * 0.85;
    }
    for (let i = 0; i < this.trees.length; i++) {
      const tr = this.trees[i]!;
      tr.rotation.z = Math.sin(nowSec * 1.4 + i * 1.7) * 0.03;
    }
    for (let i = 0; i < this.lanternLights.length; i++) {
      const l = this.lanternLights[i]!;
      l.intensity = 1.65 + Math.sin(nowSec * 7 + i * 2.1) * 0.25;
    }
    for (let i = 0; i < this.sanctumRings.length; i++) {
      const ring = this.sanctumRings[i]!;
      ring.rotation.z = nowSec * (i % 2 === 0 ? 0.5 : -0.35);
    }
  }

  private buildZoneGroup(mapId: number): THREE.Group {
    const group = new THREE.Group();
    const groundGeo = new THREE.PlaneGeometry(MAP_SIZE, MAP_SIZE);
    const groundMat = new THREE.MeshStandardMaterial({
      map: buildZoneGroundTexture(mapId),
      roughness: 0.9,
      metalness: 0.05,
    });
    const ground = new THREE.Mesh(groundGeo, groundMat);
    ground.rotation.x = -Math.PI / 2;
    ground.position.set(MAP_SIZE * 0.5 - 0.5, 0, MAP_SIZE * 0.5 - 0.5);
    ground.receiveShadow = true;
    group.add(ground);

    if (mapId === MAP_ID.STARHAVEN_BASE || mapId === MAP_ID.NEBULA_OUTPOST) {
      this.addPlazaBorder(group);
      this.addGatePillars(group);
    }
    if (mapId === MAP_ID.STARHAVEN_BASE) {
      this.addStarlightFountain(group);
      for (const h of TOWN_HUTS) group.add(makeHut3D(h.tx, h.ty));
      for (const l of TOWN_LANTERNS) group.add(makeLantern3D(l.tx, l.ty, 0xffb36b, true, this.lanternLights));
      for (const t of TOWN_TREES) {
        const tree = makeTree3D(t.tx, t.ty, 0x267582);
        this.trees.push(tree);
        group.add(tree);
      }
    } else if (mapId === MAP_ID.VOID_VAULT) {
      this.addVaultWalls(group);
      this.addSanctumRings(group);
      for (const p of VAULT_PILLARS) group.add(makePillar3D(p.tx, p.ty, 0x2a2f46, 0xa85eff, 3.0));
      for (const tc of VAULT_TORCHES) group.add(makeLantern3D(tc.tx, tc.ty, 0xff9a52, false, this.lanternLights));
    } else {
      for (const cr of OUTPOST_CRYSTALS) group.add(makeCrystal3D(cr.tx, cr.ty));
      for (const r of OUTPOST_RUINS) group.add(makePillar3D(r.tx, r.ty, 0x3b445e, 0x5ee8ff, 2.2));
      for (const t of OUTPOST_FOREST) {
        const tree = makeTree3D(t.tx, t.ty, 0x1e6b7a);
        this.trees.push(tree);
        group.add(tree);
      }
      for (const pp of OUTPOST_PIPES) group.add(makePipe3D(pp.tx, pp.ty));
      for (const m of OUTPOST_MUSHROOMS) group.add(makeMushroom3D(m.tx, m.ty));
    }
    return group;
  }

  private addPlazaBorder(group: THREE.Group): void {
    const span = SAFE_ZONE_MAX - SAFE_ZONE_MIN + 1;
    const mid = (SAFE_ZONE_MIN + SAFE_ZONE_MAX) * 0.5;
    const mat = new THREE.MeshStandardMaterial({ color: 0x3a4866, emissive: 0x26c6da, emissiveIntensity: 0.35, roughness: 0.6 });
    const hGeo = new THREE.BoxGeometry(span, 0.14, 0.28);
    const vGeo = new THREE.BoxGeometry(0.28, 0.14, span);
    const n = new THREE.Mesh(hGeo, mat); n.position.set(mid, 0.07, SAFE_ZONE_MIN - 0.5);
    const s = new THREE.Mesh(hGeo, mat); s.position.set(mid, 0.07, SAFE_ZONE_MAX + 0.5);
    const w = new THREE.Mesh(vGeo, mat); w.position.set(SAFE_ZONE_MIN - 0.5, 0.07, mid);
    const e = new THREE.Mesh(vGeo, mat); e.position.set(SAFE_ZONE_MAX + 0.5, 0.07, mid);
    group.add(n, s, w, e);
  }

  private addGatePillars(group: THREE.Group): void {
    for (const p of GATE_PILLARS) group.add(makePillar3D(p.tx, p.ty, 0x36415e, 0x5ee8ff, 2.3));
  }

  private addStarlightFountain(group: THREE.Group): void {
    const f = new THREE.Group();
    f.position.set(TOWN_SPAWN_TX, 0, TOWN_SPAWN_TY - 6);
    const stoneMat = new THREE.MeshStandardMaterial({ color: 0x455270, roughness: 0.72 });
    const rim = new THREE.Mesh(new THREE.CylinderGeometry(1.9, 2.1, 0.48, 24), stoneMat);
    rim.position.y = 0.24; rim.castShadow = true; rim.receiveShadow = true;
    const water = new THREE.Mesh(
      new THREE.CircleGeometry(1.65, 24),
      new THREE.MeshStandardMaterial({ color: 0x26b4d6, emissive: 0x1e88a8, emissiveIntensity: 0.65, roughness: 0.15 }),
    );
    water.rotation.x = -Math.PI / 2; water.position.y = 0.5;
    this.fountainRipple = new THREE.Mesh(
      new THREE.RingGeometry(0.85, 1.0, 28),
      new THREE.MeshBasicMaterial({ color: 0xaef8ff, transparent: true, opacity: 0.75, side: THREE.DoubleSide }),
    );
    this.fountainRipple.rotation.x = -Math.PI / 2; this.fountainRipple.position.y = 0.52;
    const ped = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.44, 1.35, 12), stoneMat);
    ped.position.y = 0.9; ped.castShadow = true;
    this.fountainCrystal = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.46, 0),
      new THREE.MeshStandardMaterial({ color: 0x8ef8ff, emissive: 0x38d8ff, emissiveIntensity: 1.0, roughness: 0.12 }),
    );
    this.fountainCrystal.position.y = 2.05;
    f.add(rim, water, this.fountainRipple, ped, this.fountainCrystal);
    group.add(f);
  }

  private addVaultWalls(group: THREE.Group): void {
    const wallCoords: PropPos[] = [];
    for (let ty = 10; ty <= 120; ty++) {
      for (let tx = 24; tx <= 104; tx++) {
        if (!isVaultWallTile(tx, ty)) continue;
        if (tx > 25 && tx < 103 && ty > 11 && ty < 119 && ty !== 48 && ty !== 82 && tx !== 44 && tx !== 84) continue;
        wallCoords.push({ tx, ty });
      }
    }
    const mesh = new THREE.InstancedMesh(
      new THREE.BoxGeometry(1, 2.4, 1),
      new THREE.MeshStandardMaterial({ color: 0x323650, roughness: 0.85 }),
      Math.max(1, wallCoords.length),
    );
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    const mat4 = new THREE.Matrix4();
    for (let i = 0; i < wallCoords.length; i++) {
      const p = wallCoords[i]!;
      mat4.makeTranslation(p.tx, 1.2, p.ty);
      mesh.setMatrixAt(i, mat4);
    }
    mesh.instanceMatrix.needsUpdate = true;
    group.add(mesh);
  }

  private addSanctumRings(group: THREE.Group): void {
    const radii = [4.6, 3.1];
    const colors = [0xb666ff, 0x62e8ff];
    for (let i = 0; i < 2; i++) {
      const ring = new THREE.Mesh(
        new THREE.RingGeometry(radii[i]! - 0.16, radii[i]!, 40),
        new THREE.MeshBasicMaterial({ color: colors[i]!, transparent: true, opacity: 0.55, side: THREE.DoubleSide }),
      );
      ring.rotation.x = -Math.PI / 2;
      ring.position.set(VOID_WEAVER_SANCTUM_TX, 0.06, VOID_WEAVER_SANCTUM_TY);
      this.sanctumRings.push(ring);
      group.add(ring);
    }
  }
}
