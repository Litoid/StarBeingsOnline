// made by alienGraphs | client/src/render/WorldTerrain3D.ts
import { MAP_ID, MAP_SIZE } from '@rpg/shared';
import type { GraphicsState, LightingMood } from './GraphicsConfig.js';
import { buildZoneGroundPbrMaterial, getPbrMaterialSet, type PbrMaterialSet } from './PbrMaterialFactory.js';
import { THREE } from './ThreeTypes.js';
import { buildSkyDome, type SkyDomeHandle } from './ToonMaterials.js';
import {
  applySkyDomeMood, configureKeyShadow, getMoodPreset, heightFogUniform,
  patchHeightFogMaterial, SkyPmremCache, snapKeyLightToTexels,
} from './WorldAtmosphere3D.js';
import { buildZoneFoliage, buildZoneFoliageInstanced, makeStylizedTree3D } from './WorldFoliage3D.js';
import {
  addPlazaBorder, addSanctumRings, addStarlightFountain, addVaultWalls,
  GATE_PILLARS, OUTPOST_CRYSTALS, OUTPOST_FOREST, OUTPOST_MUSHROOMS,
  OUTPOST_PIPES, OUTPOST_RUINS, TOWN_HUTS, TOWN_LANTERNS, TOWN_TREES,
  VAULT_PILLARS, VAULT_TORCHES,
} from './WorldLandmarks3D.js';
import {
  buildInstancedCrystals, buildInstancedLanterns, buildInstancedMushrooms,
  buildInstancedPillars, buildInstancedPipes, buildZoneGroundTexture,
  makeCrystal3D, makeHut3D, makeLantern3D, makeMushroom3D, makePillar3D, makePipe3D,
} from './WorldProps3D.js';
import { AtmosphereShafts3D, buildStaticContactGrounding } from './WorldGroundingAndShafts3D.js';
import { buildNebulaCrystalBasins, syncWaterMood, updateAnimatedWater, type AnimatedWaterHandle } from './WorldWater3D.js';

function resolveBuildTier(level: number): number {
  return level >= 4 ? 4 : level >= 2 ? 2 : level >= 1 ? 1 : 0;
}

// ===== SUNLIT CEL-SHADED / HD-2D PBR 3D WORLD TERRAIN, SKY DOME & ATMOSPHERE =====
export class WorldTerrain3D {
  readonly scene: THREE.Scene;
  private readonly dirLight: THREE.DirectionalLight;
  private readonly hemiLight: THREE.HemisphereLight;
  private readonly heroLight: THREE.PointLight;
  private readonly pmremCache: SkyPmremCache;
  private readonly atmosphereShafts: AtmosphereShafts3D;
  private readonly zoneGroups = new Map<number, THREE.Group>();
  private readonly skyDomes = new Map<number, SkyDomeHandle>();
  private readonly zoneGrass = new Map<number, THREE.InstancedMesh[]>();
  private readonly zoneCanopies = new Map<number, THREE.InstancedMesh[]>();
  private readonly zoneWater = new Map<number, AnimatedWaterHandle[]>();
  private readonly zoneGrounding = new Map<number, THREE.InstancedMesh>();
  private readonly trees: THREE.Object3D[] = [];
  private readonly lanternLights: THREE.PointLight[] = [];
  private fountainCrystal: THREE.Mesh | null = null;
  private fountainHalo: THREE.Mesh | null = null;
  private fountainRipple: THREE.Mesh | null = null;
  private sanctumRings: THREE.Mesh[] = [];
  private activeMapId = -1;
  private currentLevel = 0;
  private currentBuildTier = 0;
  private currentMood: LightingMood = 'day';
  private currentFastMode = false;
  private activeSunDir: readonly [number, number, number] = [16, 26, 12];
  private activeLanternBase = 1.2;
  private shadowFrustumHalf = 22;
  private shadowMapSize = 1024;

  constructor(scene: THREE.Scene, renderer: THREE.WebGLRenderer | null = null, initialGfx?: Readonly<GraphicsState>) {
    this.scene = scene;
    this.pmremCache = new SkyPmremCache(renderer);
    this.atmosphereShafts = new AtmosphereShafts3D(scene);
    this.hemiLight = new THREE.HemisphereLight(0xc2eaff, 0x6ea84f, 1.38);
    this.dirLight = new THREE.DirectionalLight(0xfff6e0, 1.65);
    this.dirLight.position.set(16, 26, 12);
    this.dirLight.castShadow = true;
    this.heroLight = new THREE.PointLight(0xfff2d6, 0.7, 10, 1.6);
    this.scene.add(this.hemiLight, this.dirLight, this.dirLight.target, this.heroLight);

    if (initialGfx) {
      this.currentLevel = initialGfx.level;
      this.currentBuildTier = resolveBuildTier(initialGfx.level);
      this.currentMood = initialGfx.mood;
      this.currentFastMode = initialGfx.fastMode;
    }
    this.setZone(MAP_ID.STARHAVEN_BASE);
  }

  applyGraphicsState(gfx: Readonly<GraphicsState>): void {
    const nextTier = resolveBuildTier(gfx.level);
    const tierChanged = nextTier !== this.currentBuildTier;
    const stateChanged =
      tierChanged ||
      gfx.level !== this.currentLevel ||
      gfx.mood !== this.currentMood ||
      gfx.fastMode !== this.currentFastMode;
    if (!stateChanged) return;

    this.currentLevel = gfx.level;
    this.currentBuildTier = nextTier;
    this.currentMood = gfx.mood;
    this.currentFastMode = gfx.fastMode;

    if (tierChanged) {
      this.clearBuiltZones();
      const mapId = this.activeMapId >= 0 ? this.activeMapId : MAP_ID.STARHAVEN_BASE;
      this.activeMapId = -1;
      this.setZone(mapId);
    } else if (this.activeMapId >= 0) {
      this.applyZoneLighting(this.activeMapId);
    }
  }

  setZone(mapId: number): void {
    if (this.activeMapId === mapId) return;
    this.activeMapId = mapId;
    for (const [id, group] of this.zoneGroups) group.visible = id === mapId;
    if (!this.zoneGroups.has(mapId)) {
      const grp = this.buildZoneGroup(mapId);
      this.zoneGroups.set(mapId, grp);
      this.scene.add(grp);
    }
    this.applyZoneLighting(mapId);
  }

  private clearBuiltZones(): void {
    for (const group of this.zoneGroups.values()) this.scene.remove(group);
    this.zoneGroups.clear();
    this.skyDomes.clear();
    this.zoneGrass.clear();
    this.zoneCanopies.clear();
    this.zoneWater.clear();
    this.zoneGrounding.clear();
    this.trees.length = 0;
    this.lanternLights.length = 0;
    this.sanctumRings.length = 0;
    this.fountainCrystal = null;
    this.fountainHalo = null;
    this.fountainRipple = null;
  }

  private applyZoneLighting(mapId: number): void {
    const sh = configureKeyShadow(this.dirLight, this.currentLevel, this.currentFastMode);
    this.shadowFrustumHalf = sh.frustumHalf;
    this.shadowMapSize = sh.mapSize;
    heightFogUniform.value = this.currentLevel >= 3 ? 1.0 : 0.0;

    const grounding = this.zoneGrounding.get(mapId);
    if (grounding) grounding.visible = this.currentLevel >= 5;

    if (this.currentLevel >= 3) {
      const preset = getMoodPreset(mapId, this.currentMood);
      const sky = this.skyDomes.get(mapId);
      if (sky) applySkyDomeMood(sky, preset);
      const water = this.zoneWater.get(mapId);
      if (water) syncWaterMood(water, preset);
      this.atmosphereShafts.configure(this.currentLevel, mapId, this.currentMood, preset, this.currentFastMode);

      this.scene.background = new THREE.Color(preset.horizonHex);
      this.scene.fog = new THREE.FogExp2(preset.horizonHex, preset.fogDensity);
      this.scene.environment = this.pmremCache.getEnvironment(mapId, this.currentMood, preset);
      if ('environmentIntensity' in this.scene) {
        (this.scene as THREE.Scene & { environmentIntensity: number }).environmentIntensity = preset.envIntensity;
      }

      this.hemiLight.color.setHex(preset.hemiSky);
      this.hemiLight.groundColor.setHex(preset.hemiGround);
      this.hemiLight.intensity = preset.hemiIntensity;
      this.dirLight.color.setHex(preset.keyColor);
      this.dirLight.intensity = preset.keyIntensity;
      this.activeSunDir = preset.sunDir;
      this.heroLight.intensity = preset.heroLightIntensity;
      this.activeLanternBase = preset.lanternIntensity;
      for (let i = 0; i < this.lanternLights.length; i++) {
        this.lanternLights[i]!.intensity = preset.lanternIntensity;
      }
      return;
    }

    // Baseline lighting for LEVEL 0 / 1 / 2
    this.atmosphereShafts.configure(this.currentLevel, mapId, 'day', getMoodPreset(mapId, 'day'), this.currentFastMode);
    this.scene.environment = null;
    this.activeSunDir = [16, 26, 12];
    this.activeLanternBase = 1.2;
    const sky = this.skyDomes.get(mapId);
    if (sky) applySkyDomeMood(sky, getMoodPreset(mapId, 'day'));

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
      this.hemiLight.intensity = 1.3;
      this.dirLight.color.setHex(0xfff1d8);
      this.dirLight.intensity = 1.5;
      this.heroLight.intensity = 0.72;
    }
  }

  update(nowSec: number, selfX: number, selfY: number): void {
    snapKeyLightToTexels(
      this.dirLight,
      selfX,
      selfY,
      this.activeSunDir,
      this.shadowFrustumHalf,
      this.shadowMapSize,
      this.currentLevel >= 3,
    );
    this.heroLight.position.set(selfX, 2.2, selfY);

    const sky = this.skyDomes.get(this.activeMapId);
    if (sky) {
      sky.mesh.position.set(selfX, 0, selfY);
      sky.uniforms.uTime.value = nowSec;
    }
    const waterList = this.zoneWater.get(this.activeMapId);
    if (waterList) updateAnimatedWater(waterList, nowSec);
    this.atmosphereShafts.update(nowSec, selfX, selfY);

    const grassList = this.zoneGrass.get(this.activeMapId);
    if (grassList) {
      const sway = Math.sin(nowSec * 1.4) * 0.0012;
      for (let i = 0; i < grassList.length; i++) grassList[i]!.rotation.z = sway;
    }
    const canopies = this.zoneCanopies.get(this.activeMapId);
    if (canopies) {
      for (let i = 0; i < canopies.length; i++) {
        canopies[i]!.position.x = Math.sin(nowSec * 1.15 + i * 1.3) * 0.04;
      }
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
    if (this.activeLanternBase > 0.01) {
      for (let i = 0; i < this.lanternLights.length; i++) {
        this.lanternLights[i]!.intensity = this.activeLanternBase + Math.sin(nowSec * 6.5 + i * 2.1) * 0.18;
      }
    }
    for (let i = 0; i < this.sanctumRings.length; i++) {
      this.sanctumRings[i]!.rotation.z = nowSec * (i % 2 === 0 ? 0.5 : -0.35);
    }
  }

  private buildZoneGroup(mapId: number): THREE.Group {
    const group = new THREE.Group();
    const useInstancing = this.currentBuildTier >= 1;
    const useShaderWater = this.currentBuildTier >= 4;
    const waterHandles: AnimatedWaterHandle[] = [];
    const pbr: PbrMaterialSet | null = this.currentBuildTier >= 2 ? getPbrMaterialSet() : null;
    if (pbr) {
      for (let i = 0; i < pbr.allMaterials.length; i++) patchHeightFogMaterial(pbr.allMaterials[i]!);
    }

    const sky = buildSkyDome(mapId);
    this.skyDomes.set(mapId, sky);
    group.add(sky.mesh);

    const groundTex = buildZoneGroundTexture(mapId);
    const groundMat: THREE.Material = pbr
      ? (() => {
          const m = buildZoneGroundPbrMaterial(mapId, groundTex);
          patchHeightFogMaterial(m);
          return m;
        })()
      : new THREE.MeshToonMaterial({ map: groundTex });
    const ground = new THREE.Mesh(new THREE.PlaneGeometry(MAP_SIZE, MAP_SIZE), groundMat);
    ground.rotation.x = -Math.PI / 2;
    ground.position.set(MAP_SIZE * 0.5 - 0.5, 0, MAP_SIZE * 0.5 - 0.5);
    ground.receiveShadow = true;
    group.add(ground);

    if (useInstancing) {
      const baseTrees = mapId === MAP_ID.STARHAVEN_BASE ? TOWN_TREES : mapId === MAP_ID.NEBULA_OUTPOST ? OUTPOST_FOREST : [];
      const inst = buildZoneFoliageInstanced(mapId, baseTrees, pbr);
      group.add(inst.group);
      if (inst.grassMeshes.length > 0) this.zoneGrass.set(mapId, inst.grassMeshes);
      if (inst.canopyMeshes.length > 0) this.zoneCanopies.set(mapId, inst.canopyMeshes);
    } else {
      const foliage = buildZoneFoliage(mapId);
      group.add(foliage.group);
      if (foliage.grassMesh) this.zoneGrass.set(mapId, [foliage.grassMesh]);
    }

    if (mapId === MAP_ID.STARHAVEN_BASE || mapId === MAP_ID.NEBULA_OUTPOST) {
      addPlazaBorder(group, pbr);
      const stoneHex = mapId === MAP_ID.STARHAVEN_BASE ? 0xebe1cc : 0xc6cfde;
      if (useInstancing) group.add(buildInstancedPillars(GATE_PILLARS, stoneHex, 0x56d8ff, 2.2, pbr));
      else for (const p of GATE_PILLARS) group.add(makePillar3D(p.tx, p.ty, stoneHex, 0x56d8ff, 2.2));
    }

    if (mapId === MAP_ID.STARHAVEN_BASE) {
      const fRefs = addStarlightFountain(group, pbr, useShaderWater);
      this.fountainCrystal = fRefs.crystal;
      this.fountainHalo = fRefs.halo;
      this.fountainRipple = fRefs.ripple;
      waterHandles.push(...fRefs.waterHandles);
      for (const h of TOWN_HUTS) group.add(makeHut3D(h.tx, h.ty, pbr, useInstancing));
      if (useInstancing) {
        group.add(buildInstancedLanterns(TOWN_LANTERNS, 0xffd082, true, this.lanternLights, pbr));
      } else {
        for (const l of TOWN_LANTERNS) group.add(makeLantern3D(l.tx, l.ty, 0xffd082, true, this.lanternLights));
        for (const t of TOWN_TREES) {
          const tree = makeStylizedTree3D(t.tx, t.ty, 'meadow');
          this.trees.push(tree);
          group.add(tree);
        }
      }
    } else if (mapId === MAP_ID.VOID_VAULT) {
      addVaultWalls(group, pbr);
      addSanctumRings(group, this.sanctumRings, useShaderWater, waterHandles);
      if (useInstancing) {
        group.add(buildInstancedPillars(VAULT_PILLARS, 0x5c4c86, 0xc280ff, 3.0, pbr, true));
        group.add(buildInstancedLanterns(VAULT_TORCHES, 0xffb366, false, this.lanternLights, pbr));
      } else {
        for (const p of VAULT_PILLARS) group.add(makePillar3D(p.tx, p.ty, 0x5c4c86, 0xc280ff, 3.0));
        for (const tc of VAULT_TORCHES) group.add(makeLantern3D(tc.tx, tc.ty, 0xffb366, false, this.lanternLights));
      }
    } else {
      if (useShaderWater) buildNebulaCrystalBasins(group, pbr, waterHandles);
      if (useInstancing) {
        group.add(buildInstancedCrystals(OUTPOST_CRYSTALS, pbr));
        group.add(buildInstancedPillars(OUTPOST_RUINS, 0x9ab0c4, 0x62f2ff, 2.2, pbr));
        group.add(buildInstancedPipes(OUTPOST_PIPES, pbr));
        group.add(buildInstancedMushrooms(OUTPOST_MUSHROOMS, pbr));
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
    }

    if (waterHandles.length > 0) this.zoneWater.set(mapId, waterHandles);
    const grounding = buildStaticContactGrounding(
      mapId,
      mapId === MAP_ID.STARHAVEN_BASE ? TOWN_HUTS : [],
      mapId === MAP_ID.STARHAVEN_BASE ? TOWN_TREES : mapId === MAP_ID.NEBULA_OUTPOST ? OUTPOST_FOREST : [],
      mapId === MAP_ID.VOID_VAULT ? VAULT_PILLARS : mapId === MAP_ID.NEBULA_OUTPOST ? [...GATE_PILLARS, ...OUTPOST_RUINS] : GATE_PILLARS,
      mapId === MAP_ID.NEBULA_OUTPOST ? OUTPOST_CRYSTALS : [],
    );
    grounding.visible = this.currentLevel >= 5;
    this.zoneGrounding.set(mapId, grounding);
    group.add(grounding);
    return group;
  }
}
