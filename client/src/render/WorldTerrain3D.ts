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
import { addToonOutline, buildSkyDome, makeToonMat, type SkyDomeHandle } from './ToonMaterials.js';
import { isVaultWallTile } from './TwilightMaps.js';
import { buildZoneFoliage, makeStylizedTree3D } from './WorldFoliage3D.js';
import {
  buildZoneGroundTexture,
  makeCrystal3D,
  makeHut3D,
  makeLantern3D,
  makeMushroom3D,
  makePillar3D,
  makePipe3D,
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
  { tx: 51, ty: 66 }, { tx: 77, ty: 66 }, { tx: 56, ty: 80 }, { tx: 72, ty: 80 },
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

// ===== SUNLIT CEL-SHADED 3D WORLD TERRAIN, SKY DOME & DIORAMA =====
export class WorldTerrain3D {
  readonly scene: THREE.Scene;
  private readonly dirLight: THREE.DirectionalLight;
  private readonly hemiLight: THREE.HemisphereLight;
  private readonly heroLight: THREE.PointLight;
  private readonly zoneGroups = new Map<number, THREE.Group>();
  private readonly skyDomes = new Map<number, SkyDomeHandle>();
  private readonly zoneGrass = new Map<number, THREE.InstancedMesh>();
  private readonly trees: THREE.Object3D[] = [];
  private readonly lanternLights: THREE.PointLight[] = [];
  private fountainCrystal: THREE.Mesh | null = null;
  private fountainHalo: THREE.Mesh | null = null;
  private fountainRipple: THREE.Mesh | null = null;
  private sanctumRings: THREE.Mesh[] = [];
  private activeMapId = -1;

  constructor(scene: THREE.Scene) {
    this.scene = scene;
    this.hemiLight = new THREE.HemisphereLight(0xc2eaff, 0x6ea84f, 1.38);
    this.dirLight = new THREE.DirectionalLight(0xfff6e0, 1.65);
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

    this.heroLight = new THREE.PointLight(0xfff2d6, 0.7, 10, 1.6);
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
      this.scene.background = new THREE.Color(0x241645);
      this.scene.fog = new THREE.FogExp2(0x2d1f54, 0.0105);
      this.hemiLight.color.setHex(0xb8a2ff);
      this.hemiLight.groundColor.setHex(0x3f3062);
      this.hemiLight.intensity = 1.08;
      this.dirLight.color.setHex(0xe0d4ff);
      this.dirLight.intensity = 1.28;
      this.heroLight.intensity = 1.45;
    } else if (mapId === MAP_ID.STARHAVEN_BASE) {
      this.scene.background = new THREE.Color(0x9bd4ff);
      this.scene.fog = new THREE.FogExp2(0xacd9ff, 0.0062);
      this.hemiLight.color.setHex(0xc2eaff);
      this.hemiLight.groundColor.setHex(0x6ea84f);
      this.hemiLight.intensity = 1.38;
      this.dirLight.color.setHex(0xfff6e0);
      this.dirLight.intensity = 1.65;
      this.heroLight.intensity = 0.55;
    } else {
      this.scene.background = new THREE.Color(0x68bddb);
      this.scene.fog = new THREE.FogExp2(0x7cc8e6, 0.0072);
      this.hemiLight.color.setHex(0xaee4ff);
      this.hemiLight.groundColor.setHex(0x4d926f);
      this.hemiLight.intensity = 1.30;
      this.dirLight.color.setHex(0xfff1d8);
      this.dirLight.intensity = 1.50;
      this.heroLight.intensity = 0.72;
    }
  }

  update(nowSec: number, selfX: number, selfY: number): void {
    this.dirLight.position.set(selfX + 16, 26, selfY + 12);
    this.dirLight.target.position.set(selfX, 0, selfY);
    this.heroLight.position.set(selfX, 2.2, selfY);

    const sky = this.skyDomes.get(this.activeMapId);
    if (sky) {
      sky.mesh.position.set(selfX, 0, selfY);
      sky.uniforms.uTime.value = nowSec;
    }
    const grass = this.zoneGrass.get(this.activeMapId);
    if (grass) {
      grass.rotation.z = Math.sin(nowSec * 1.4) * 0.0012;
    }

    if (this.fountainCrystal && this.activeMapId === MAP_ID.STARHAVEN_BASE) {
      this.fountainCrystal.rotation.y = nowSec * 1.1;
      this.fountainCrystal.position.y = 2.65 + Math.sin(nowSec * 2.4) * 0.14;
    }
    if (this.fountainHalo && this.activeMapId === MAP_ID.STARHAVEN_BASE) {
      this.fountainHalo.rotation.z = -nowSec * 0.9;
      this.fountainHalo.position.y = 2.65 + Math.sin(nowSec * 2.4) * 0.14;
    }
    if (this.fountainRipple && this.activeMapId === MAP_ID.STARHAVEN_BASE) {
      const t = (nowSec * 0.65) % 1;
      const sc = 0.4 + t * 1.1;
      this.fountainRipple.scale.set(sc, sc, 1);
      (this.fountainRipple.material as THREE.MeshBasicMaterial).opacity = (1 - t) * 0.85;
    }
    for (let i = 0; i < this.trees.length; i++) {
      this.trees[i]!.rotation.z = Math.sin(nowSec * 1.3 + i * 1.7) * 0.022;
    }
    for (let i = 0; i < this.lanternLights.length; i++) {
      this.lanternLights[i]!.intensity = 1.2 + Math.sin(nowSec * 6.5 + i * 2.1) * 0.2;
    }
    for (let i = 0; i < this.sanctumRings.length; i++) {
      this.sanctumRings[i]!.rotation.z = nowSec * (i % 2 === 0 ? 0.5 : -0.35);
    }
  }

  private buildZoneGroup(mapId: number): THREE.Group {
    const group = new THREE.Group();
    const sky = buildSkyDome(mapId);
    this.skyDomes.set(mapId, sky);
    group.add(sky.mesh);

    const groundGeo = new THREE.PlaneGeometry(MAP_SIZE, MAP_SIZE);
    const groundMat = new THREE.MeshToonMaterial({ map: buildZoneGroundTexture(mapId) });
    const ground = new THREE.Mesh(groundGeo, groundMat);
    ground.rotation.x = -Math.PI / 2;
    ground.position.set(MAP_SIZE * 0.5 - 0.5, 0, MAP_SIZE * 0.5 - 0.5);
    ground.receiveShadow = true;
    group.add(ground);

    const foliage = buildZoneFoliage(mapId);
    group.add(foliage.group);
    if (foliage.grassMesh) this.zoneGrass.set(mapId, foliage.grassMesh);

    if (mapId === MAP_ID.STARHAVEN_BASE || mapId === MAP_ID.NEBULA_OUTPOST) {
      this.addPlazaBorder(group);
      this.addGatePillars(group, mapId === MAP_ID.STARHAVEN_BASE ? 0xebe1cc : 0xc6cfde);
    }
    if (mapId === MAP_ID.STARHAVEN_BASE) {
      this.addStarlightFountain(group);
      for (const h of TOWN_HUTS) group.add(makeHut3D(h.tx, h.ty));
      for (const l of TOWN_LANTERNS) group.add(makeLantern3D(l.tx, l.ty, 0xffd082, true, this.lanternLights));
      for (const t of TOWN_TREES) {
        const tree = makeStylizedTree3D(t.tx, t.ty, 'meadow');
        this.trees.push(tree);
        group.add(tree);
      }
    } else if (mapId === MAP_ID.VOID_VAULT) {
      this.addVaultWalls(group);
      this.addSanctumRings(group);
      for (const p of VAULT_PILLARS) group.add(makePillar3D(p.tx, p.ty, 0x5c4c86, 0xc280ff, 3.0));
      for (const tc of VAULT_TORCHES) group.add(makeLantern3D(tc.tx, tc.ty, 0xffb366, false, this.lanternLights));
    } else {
      for (const cr of OUTPOST_CRYSTALS) group.add(makeCrystal3D(cr.tx, cr.ty));
      for (const r of OUTPOST_RUINS) group.add(makePillar3D(r.tx, r.ty, 0x9ab0c4, 0x62f2ff, 2.2));
      for (const t of OUTPOST_FOREST) {
        const tree = makeStylizedTree3D(t.tx, t.ty, 'twilight');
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
    const mat = makeToonMat(0xd9c7a3);
    const hGeo = new THREE.BoxGeometry(span, 0.16, 0.34);
    const vGeo = new THREE.BoxGeometry(0.34, 0.16, span);
    const n = new THREE.Mesh(hGeo, mat); n.position.set(mid, 0.08, SAFE_ZONE_MIN - 0.5); n.receiveShadow = true;
    const s = new THREE.Mesh(hGeo, mat); s.position.set(mid, 0.08, SAFE_ZONE_MAX + 0.5); s.receiveShadow = true;
    const w = new THREE.Mesh(vGeo, mat); w.position.set(SAFE_ZONE_MIN - 0.5, 0.08, mid); w.receiveShadow = true;
    const e = new THREE.Mesh(vGeo, mat); e.position.set(SAFE_ZONE_MAX + 0.5, 0.08, mid); e.receiveShadow = true;
    group.add(n, s, w, e);
  }

  private addGatePillars(group: THREE.Group, stoneHex: number): void {
    for (const p of GATE_PILLARS) group.add(makePillar3D(p.tx, p.ty, stoneHex, 0x56d8ff, 2.2));
  }

  private addStarlightFountain(group: THREE.Group): void {
    const f = new THREE.Group();
    f.position.set(TOWN_SPAWN_TX, 0, TOWN_SPAWN_TY - 6);
    const marbleMat = makeToonMat(0xf0eadb);
    const goldMat = makeToonMat(0xf5c84c, { emissive: 0xa67c18, emissiveIntensity: 0.25 });

    // Ornate carved LatheGeometry marble basin
    const basinPts = [
      new THREE.Vector2(0.0, 0.0), new THREE.Vector2(2.25, 0.0), new THREE.Vector2(2.12, 0.28),
      new THREE.Vector2(2.28, 0.56), new THREE.Vector2(2.16, 0.68), new THREE.Vector2(1.86, 0.68),
      new THREE.Vector2(1.82, 0.34), new THREE.Vector2(0.0, 0.34),
    ];
    const basin = new THREE.Mesh(new THREE.LatheGeometry(basinPts, 28), marbleMat);
    basin.castShadow = true; basin.receiveShadow = true;
    addToonOutline(basin, 1.028, 0x3b352c);

    const water = new THREE.Mesh(
      new THREE.CircleGeometry(1.85, 28),
      makeToonMat(0x4dd6f0, { emissive: 0x26b4d6, emissiveIntensity: 0.45, transparent: true, opacity: 0.9 }),
    );
    water.rotation.x = -Math.PI / 2; water.position.y = 0.56;

    this.fountainRipple = new THREE.Mesh(
      new THREE.RingGeometry(0.86, 0.98, 28),
      new THREE.MeshBasicMaterial({ color: 0xe6fcff, transparent: true, opacity: 0.85, side: THREE.DoubleSide }),
    );
    this.fountainRipple.rotation.x = -Math.PI / 2; this.fountainRipple.position.y = 0.58;

    const pedPts = [
      new THREE.Vector2(0.0, 0.34), new THREE.Vector2(0.62, 0.34), new THREE.Vector2(0.36, 0.9),
      new THREE.Vector2(0.95, 1.38), new THREE.Vector2(0.84, 1.5), new THREE.Vector2(0.24, 1.44),
      new THREE.Vector2(0.2, 2.02), new THREE.Vector2(0.0, 2.06),
    ];
    const ped = new THREE.Mesh(new THREE.LatheGeometry(pedPts, 20), marbleMat);
    ped.castShadow = true;
    addToonOutline(ped, 1.035, 0x3b352c);

    const upperWater = new THREE.Mesh(new THREE.CircleGeometry(0.82, 20), makeToonMat(0x62e8ff, { emissive: 0x38c8e8, emissiveIntensity: 0.5 }));
    upperWater.rotation.x = -Math.PI / 2; upperWater.position.y = 1.46;

    this.fountainCrystal = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.46, 0),
      makeToonMat(0xa6f9ff, { emissive: 0x38dcff, emissiveIntensity: 0.95 }),
    );
    this.fountainCrystal.scale.set(0.75, 1.25, 0.75);
    this.fountainCrystal.position.y = 2.65;
    addToonOutline(this.fountainCrystal, 1.05, 0x1d5878);

    this.fountainHalo = new THREE.Mesh(new THREE.TorusGeometry(0.62, 0.045, 8, 28), goldMat);
    this.fountainHalo.position.y = 2.65;
    this.fountainHalo.rotation.x = 0.55;

    f.add(basin, water, this.fountainRipple, ped, upperWater, this.fountainCrystal, this.fountainHalo);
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
    const mesh = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 2.4, 1), makeToonMat(0x524578), Math.max(1, wallCoords.length));
    mesh.castShadow = true; mesh.receiveShadow = true;
    const mat4 = new THREE.Matrix4();
    for (let i = 0; i < wallCoords.length; i++) {
      mat4.makeTranslation(wallCoords[i]!.tx, 1.2, wallCoords[i]!.ty);
      mesh.setMatrixAt(i, mat4);
    }
    mesh.instanceMatrix.needsUpdate = true;
    group.add(mesh);
  }

  private addSanctumRings(group: THREE.Group): void {
    const radii = [4.6, 3.1];
    const colors = [0xc880ff, 0x6ef0ff];
    for (let i = 0; i < 2; i++) {
      const ring = new THREE.Mesh(
        new THREE.RingGeometry(radii[i]! - 0.16, radii[i]!, 40),
        new THREE.MeshBasicMaterial({ color: colors[i]!, transparent: true, opacity: 0.65, side: THREE.DoubleSide }),
      );
      ring.rotation.x = -Math.PI / 2;
      ring.position.set(VOID_WEAVER_SANCTUM_TX, 0.06, VOID_WEAVER_SANCTUM_TY);
      this.sanctumRings.push(ring);
      group.add(ring);
    }
  }
}
