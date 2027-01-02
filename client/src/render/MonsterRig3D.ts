// made by alienGraphs | client/src/render/MonsterRig3D.ts
import { ENTITY_ANIM_STATE, MONSTER_ARCHETYPE, NPC_KIND } from '@rpg/shared';
import { buildAnimeNpc3D } from './NpcRigBuilder.js';
import { THREE, createContactShadowTexture, damp, flashMaterialGroup, shortestAngleLerp } from './ThreeTypes.js';
import { addToonOutline, makeToonMat } from './ToonMaterials.js';

export interface MobPoseInput {
  wx: number;
  wy: number;
  targetYawRad: number;
  animState: number;
  moving: boolean;
  hurt: boolean;
  dead: boolean;
}

// ===== CEL-SHADED ARTICULATED 3D MONSTER & ANIME NPC RIGS =====
export class MonsterRig3D {
  readonly root = new THREE.Group();
  private readonly body = new THREE.Group();
  private readonly shadow: THREE.Mesh;
  private readonly limbs: THREE.Object3D[] = [];
  private readonly orbitals: THREE.Object3D[] = [];
  private readonly isSlime: boolean;
  private readonly isCrawler: boolean;
  private readonly isBoss: boolean;
  private readonly isPod: boolean;
  private readonly isNpc: boolean;
  private readonly phaseOffset: number;

  private curYaw = 0;
  private walkPhase = 0;
  private flashTimer = 0;

  constructor(kind: number, isNpcFlag = false, seed = 1) {
    this.isNpc = isNpcFlag;
    this.isSlime = !isNpcFlag && (kind === MONSTER_ARCHETYPE.PORING || kind === MONSTER_ARCHETYPE.DROPS || kind === MONSTER_ARCHETYPE.POPORING);
    this.isCrawler = !isNpcFlag && kind === MONSTER_ARCHETYPE.CRAWLER;
    this.isBoss = !isNpcFlag && kind === MONSTER_ARCHETYPE.VOID_WEAVER;
    this.isPod = !isNpcFlag && kind === MONSTER_ARCHETYPE.HIVE_POD;
    this.phaseOffset = (seed % 17) * 0.7;

    const shSize = this.isBoss ? 2.6 : this.isCrawler ? 1.45 : 1.15;
    this.shadow = new THREE.Mesh(
      new THREE.PlaneGeometry(shSize, shSize),
      new THREE.MeshBasicMaterial({ map: createContactShadowTexture(), transparent: true, depthWrite: false }),
    );
    this.shadow.rotation.x = -Math.PI / 2;
    this.shadow.position.y = 0.025;
    this.root.add(this.shadow, this.body);

    if (isNpcFlag) buildAnimeNpc3D(kind === NPC_KIND.HEALER, this.body, this.orbitals);
    else if (this.isSlime) this.buildSlime(kind);
    else if (this.isCrawler) this.buildCrawler();
    else if (this.isPod) this.buildHivePod();
    else if (this.isBoss) this.buildVoidWeaver();
    else this.buildGunner();
  }

  private buildSlime(arch: number): void {
    const isDrops = arch === MONSTER_ARCHETYPE.DROPS;
    const isPopo = arch === MONSTER_ARCHETYPE.POPORING;
    const hex = isDrops ? 0xffa64a : isPopo ? 0x56df82 : 0xff8bb8;
    const ink = isDrops ? 0x5a2e10 : isPopo ? 0x164a28 : 0x5a2240;

    // Authentic RO teardrop LatheGeometry slime body
    const pts = [
      new THREE.Vector2(0.0, 0.02), new THREE.Vector2(0.32, 0.03),
      new THREE.Vector2(0.49, 0.16), new THREE.Vector2(0.51, 0.34),
      new THREE.Vector2(0.42, 0.54), new THREE.Vector2(0.24, 0.7),
      new THREE.Vector2(0.09, 0.82), new THREE.Vector2(0.0, 0.9),
    ];
    const jelly = new THREE.Mesh(
      new THREE.LatheGeometry(pts, 20),
      makeToonMat(hex, { transparent: true, opacity: 0.93 }),
    );
    jelly.castShadow = true;
    addToonOutline(jelly, 1.055, ink);

    const eyeMat = new THREE.MeshBasicMaterial({ color: 0x261422 });
    const glintMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
    for (const side of [-1, 1] as const) {
      const eye = new THREE.Mesh(new THREE.SphereGeometry(0.056, 8, 8), eyeMat);
      eye.position.set(side * 0.15, 0.36, 0.45);
      const glint = new THREE.Mesh(new THREE.SphereGeometry(0.022, 6, 6), glintMat);
      glint.position.set(side * 0.15 - 0.018, 0.382, 0.495);
      const blush = new THREE.Mesh(new THREE.SphereGeometry(0.052, 6, 6), new THREE.MeshBasicMaterial({ color: 0xff5a8e }));
      blush.scale.set(1.45, 0.52, 0.42);
      blush.position.set(side * 0.25, 0.29, 0.4);
      this.body.add(eye, glint, blush);
    }
    // Cute curved smile
    const smile = new THREE.Mesh(new THREE.TorusGeometry(0.055, 0.014, 6, 12, Math.PI), eyeMat);
    smile.position.set(0, 0.31, 0.47);
    smile.rotation.z = Math.PI;
    // Glossy specular sheen
    const sheen = new THREE.Mesh(
      new THREE.SphereGeometry(0.14, 10, 8),
      new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.65 }),
    );
    sheen.scale.set(1.25, 0.58, 0.4);
    sheen.position.set(-0.18, 0.56, 0.28);
    sheen.rotation.set(-0.35, -0.35, 0.4);
    this.body.add(jelly, smile, sheen);
  }

  private buildCrawler(): void {
    const ink = 0x24143e;
    const shellMat = makeToonMat(0x7050b8);
    const darkMat = makeToonMat(0x493080);
    const eyeMat = new THREE.MeshBasicMaterial({ color: 0xff6ee0 });
    const thorax = new THREE.Mesh(new THREE.SphereGeometry(0.45, 16, 12), shellMat);
    thorax.scale.set(0.95, 0.56, 1.35); thorax.position.y = 0.46; thorax.castShadow = true;
    addToonOutline(thorax, 1.055, ink);
    const plate = new THREE.Mesh(new THREE.SphereGeometry(0.36, 12, 8), darkMat);
    plate.scale.set(1.0, 0.45, 1.18); plate.position.set(0, 0.64, -0.05);
    addToonOutline(plate, 1.055, ink);
    const dorsalStrip = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.06, 0.6), eyeMat);
    dorsalStrip.position.set(0, 0.78, -0.05);
    const eyeL = new THREE.Mesh(new THREE.SphereGeometry(0.075, 8, 8), eyeMat); eyeL.position.set(-0.17, 0.48, 0.54);
    const eyeR = new THREE.Mesh(new THREE.SphereGeometry(0.075, 8, 8), eyeMat); eyeR.position.set(0.17, 0.48, 0.54);
    const mL = new THREE.Mesh(new THREE.ConeGeometry(0.07, 0.3, 6), eyeMat); mL.position.set(-0.18, 0.36, 0.66); mL.rotation.x = Math.PI * 0.5;
    const mR = new THREE.Mesh(new THREE.ConeGeometry(0.07, 0.3, 6), eyeMat); mR.position.set(0.18, 0.36, 0.66); mR.rotation.x = Math.PI * 0.5;
    this.body.add(thorax, plate, dorsalStrip, eyeL, eyeR, mL, mR);

    for (let side = -1; side <= 1; side += 2) {
      for (let i = 0; i < 3; i++) {
        const pivot = new THREE.Group();
        pivot.position.set(side * 0.28, 0.4, 0.26 - i * 0.26);
        const femur = new THREE.Mesh(new THREE.CylinderGeometry(0.046, 0.038, 0.32, 6), darkMat);
        femur.position.set(side * 0.14, 0.04, 0);
        femur.rotation.z = side * -1.32;
        femur.castShadow = true;
        addToonOutline(femur, 1.07, ink);
        const tibia = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.022, 0.44, 6), darkMat);
        tibia.position.set(side * 0.36, -0.14, 0);
        tibia.rotation.z = side * -0.34;
        tibia.castShadow = true;
        addToonOutline(tibia, 1.07, ink);
        pivot.add(femur, tibia);
        this.limbs.push(pivot);
        this.body.add(pivot);
      }
    }
  }

  private buildGunner(): void {
    const ink = 0x1e1836;
    const armorMat = makeToonMat(0x6355b0);
    const darkMat = makeToonMat(0x3a2f63);
    const padMat = makeToonMat(0xb2c2e6);
    const visorMat = makeToonMat(0x6ef4ff, { emissive: 0x26d0ff, emissiveIntensity: 1.2 });
    const torso = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.22, 0.62, 10), armorMat);
    torso.scale.set(1.08, 1.0, 0.72); torso.position.y = 0.94; torso.castShadow = true;
    addToonOutline(torso, 1.055, ink);
    const chestCore = new THREE.Mesh(new THREE.OctahedronGeometry(0.1, 0), visorMat);
    chestCore.position.set(0, 1.0, 0.21);
    const padL = new THREE.Mesh(new THREE.SphereGeometry(0.14, 10, 8), padMat); padL.position.set(-0.32, 1.15, 0); padL.castShadow = true;
    addToonOutline(padL, 1.06, ink);
    const padR = new THREE.Mesh(new THREE.SphereGeometry(0.14, 10, 8), padMat); padR.position.set(0.32, 1.15, 0); padR.castShadow = true;
    addToonOutline(padR, 1.06, ink);
    const helm = new THREE.Mesh(new THREE.SphereGeometry(0.27, 14, 12), armorMat);
    helm.position.y = 1.48; helm.castShadow = true;
    addToonOutline(helm, 1.055, ink);
    const visor = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.095, 0.14), visorMat);
    visor.position.set(0, 1.48, 0.22);
    this.body.add(torso, chestCore, padL, padR, helm, visor);

    for (const side of [-1, 1]) {
      const leg = new THREE.Group(); leg.position.set(side * 0.15, 0.64, 0);
      const lm = new THREE.Mesh(new THREE.CylinderGeometry(0.088, 0.072, 0.6, 8), darkMat);
      lm.position.y = -0.3; lm.castShadow = true;
      addToonOutline(lm, 1.06, ink);
      leg.add(lm); this.limbs.push(leg); this.body.add(leg);
    }
    const riflePivot = new THREE.Group(); riflePivot.position.set(0.32, 1.0, 0.1);
    const rifle = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.085, 0.78, 8), makeToonMat(0x7c8fb0));
    rifle.rotation.x = Math.PI * 0.5; rifle.position.set(0, 0, 0.35); rifle.castShadow = true;
    addToonOutline(rifle, 1.06, ink);
    const muzzle = new THREE.Mesh(new THREE.SphereGeometry(0.09, 8, 8), new THREE.MeshBasicMaterial({ color: 0xff5a7a }));
    muzzle.position.set(0, 0, 0.78);
    riflePivot.add(rifle, muzzle); this.limbs.push(riflePivot); this.body.add(riflePivot);
  }

  private buildHivePod(): void {
    const ink = 0x260c30;
    const outer = new THREE.Mesh(new THREE.CylinderGeometry(0.46, 0.62, 1.12, 12), makeToonMat(0x6d3080));
    outer.position.y = 0.56; outer.castShadow = true;
    addToonOutline(outer, 1.05, ink);
    const core = new THREE.Mesh(new THREE.OctahedronGeometry(0.38, 1), makeToonMat(0xf580e8, { emissive: 0xd938c0, emissiveIntensity: 1.0 }));
    core.position.y = 1.24;
    addToonOutline(core, 1.055, ink);
    this.orbitals.push(core);
    this.body.add(outer, core);
    for (let i = 0; i < 4; i++) {
      const a = (i * Math.PI) / 2;
      const tendril = new THREE.Mesh(new THREE.ConeGeometry(0.14, 0.68, 7), makeToonMat(0x4a1d59));
      tendril.position.set(Math.cos(a) * 0.52, 0.25, Math.sin(a) * 0.52);
      tendril.rotation.z = -Math.cos(a) * 0.7; tendril.rotation.x = Math.sin(a) * 0.7;
      addToonOutline(tendril, 1.06, ink);
      this.limbs.push(tendril); this.body.add(tendril);
    }
  }

  private buildVoidWeaver(): void {
    const core = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.88, 0),
      makeToonMat(0x5d28a6, { emissive: 0x9b3eff, emissiveIntensity: 0.9 }),
    );
    core.position.y = 1.7; core.castShadow = true;
    addToonOutline(core, 1.05, 0x1b0b33);
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.28, 12, 12), new THREE.MeshBasicMaterial({ color: 0x96f8ff }));
    eye.position.set(0, 1.72, 0.65);
    const ring1 = new THREE.Mesh(new THREE.TorusGeometry(1.45, 0.08, 8, 36), new THREE.MeshBasicMaterial({ color: 0xc878ff }));
    ring1.position.y = 1.7; ring1.rotation.x = 0.6;
    const ring2 = new THREE.Mesh(new THREE.TorusGeometry(1.15, 0.06, 8, 32), new THREE.MeshBasicMaterial({ color: 0x6ef2ff }));
    ring2.position.y = 1.7; ring2.rotation.y = 0.8;
    this.orbitals.push(ring1, ring2);
    for (let i = 0; i < 4; i++) {
      const sh = new THREE.Mesh(new THREE.OctahedronGeometry(0.24, 0), makeToonMat(0xdc9eff, { emissive: 0xa44aff, emissiveIntensity: 1.0 }));
      addToonOutline(sh, 1.06, 0x1b0b33);
      this.orbitals.push(sh);
      this.body.add(sh);
    }
    this.body.add(core, eye, ring1, ring2);
  }

  update(pose: MobPoseInput, dtSec: number, nowSec: number): void {
    this.root.position.set(pose.wx, 0, pose.wy);
    this.curYaw = shortestAngleLerp(this.curYaw, pose.targetYawRad, 1 - Math.exp(-12 * dtSec));
    this.body.rotation.y = this.curYaw;
    const walking = !pose.dead && (pose.moving || pose.animState === ENTITY_ANIM_STATE.WALK);
    const attacking = !pose.dead && pose.animState === ENTITY_ANIM_STATE.ATTACK;
    if (walking) this.walkPhase += dtSec * (this.isCrawler ? 14 : 9);
    const p = nowSec * 3.0 + this.phaseOffset;

    if (pose.dead) {
      this.body.scale.set(damp(this.body.scale.x, 1.25, 10, dtSec), damp(this.body.scale.y, 0.22, 10, dtSec), damp(this.body.scale.z, 1.2, 10, dtSec));
      this.body.position.y = damp(this.body.position.y, 0.04, 10, dtSec);
      this.body.rotation.x = this.isSlime ? 0 : damp(this.body.rotation.x, Math.PI * 0.45, 9, dtSec);
    } else if (this.isSlime) {
      const hop = walking ? Math.abs(Math.sin(this.walkPhase)) : 0;
      const breath = Math.sin(p) * 0.05;
      const sq = attacking ? 0.82 : pose.hurt ? 0.72 : 1 - hop * 0.16 + breath;
      this.body.position.y = hop * 0.42 + (attacking ? 0.15 : 0);
      this.body.scale.set(1 / Math.sqrt(sq), sq, 1 / Math.sqrt(sq));
      this.body.rotation.x = attacking ? 0.35 : 0;
    } else if (this.isCrawler) {
      this.body.position.y = walking ? Math.abs(Math.sin(this.walkPhase)) * 0.06 : Math.sin(p) * 0.02;
      this.body.scale.set(1, 1, 1);
      this.body.rotation.x = attacking ? -0.35 : pose.hurt ? -0.22 : 0;
      for (let i = 0; i < this.limbs.length; i++) {
        this.limbs[i]!.rotation.y = walking ? Math.sin(this.walkPhase + (i % 2 === 0 ? 0 : Math.PI)) * 0.48 : Math.sin(p + i) * 0.06;
      }
    } else if (this.isBoss) {
      this.body.position.y = Math.sin(p * 0.7) * 0.25 + (pose.animState === ENTITY_ANIM_STATE.CAST ? 0.38 : 0);
      this.body.rotation.x = pose.hurt ? -0.18 : 0;
      this.orbitals[0]!.rotation.z = nowSec * 1.1;
      this.orbitals[1]!.rotation.x = nowSec * -1.4;
      for (let i = 2; i < this.orbitals.length; i++) {
        const ang = nowSec * 1.5 + ((i - 2) * Math.PI) / 2;
        this.orbitals[i]!.position.set(Math.cos(ang) * 1.45, 1.7 + Math.sin(ang * 2) * 0.3, Math.sin(ang) * 1.45);
        this.orbitals[i]!.rotation.y = nowSec * 2.5;
      }
    } else if (this.isPod) {
      const pulse = 1 + Math.sin(p * 1.6) * (pose.animState === ENTITY_ANIM_STATE.CAST ? 0.14 : 0.06);
      this.body.scale.set(pulse, 1 / Math.sqrt(pulse), pulse);
      if (this.orbitals[0]) this.orbitals[0].rotation.y = nowSec * 1.8;
    } else if (this.isNpc) {
      this.body.position.y = Math.sin(p * 0.8) * 0.035;
      if (this.orbitals[0]) {
        this.orbitals[0].rotation.y = nowSec * 1.8;
        this.orbitals[0].position.y = 2.02 + Math.sin(p) * 0.08;
      }
    } else {
      this.body.position.y = walking ? Math.abs(Math.cos(this.walkPhase)) * 0.06 : 0;
      this.body.rotation.x = attacking ? -0.14 : pose.hurt ? -0.25 : 0;
      const legS = walking ? Math.sin(this.walkPhase) * 0.55 : 0;
      if (this.limbs[0]) this.limbs[0].rotation.x = legS;
      if (this.limbs[1]) this.limbs[1].rotation.x = -legS;
      if (this.limbs[2]) this.limbs[2].rotation.x = attacking ? -0.28 : 0;
    }

    if (pose.hurt && this.flashTimer <= 0) {
      this.flashTimer = 0.13;
      flashMaterialGroup(this.body, 0xffffff, 1.5);
    } else if (this.flashTimer > 0) {
      this.flashTimer -= dtSec;
      if (this.flashTimer <= 0) flashMaterialGroup(this.body, 0, 0);
    }
  }

  setContactGrounding(enhanced: boolean): void {
    const s = enhanced ? 1.24 : 1.0;
    this.shadow.scale.set(s, s, 1);
    (this.shadow.material as THREE.MeshBasicMaterial).opacity = enhanced ? 0.96 : 0.78;
  }
}
