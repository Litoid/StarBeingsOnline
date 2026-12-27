// made by alienGraphs | client/src/render/MonsterRig3D.ts
import { ENTITY_ANIM_STATE, MONSTER_ARCHETYPE, NPC_KIND } from '@rpg/shared';
import { THREE, createContactShadowTexture, damp, flashMaterialGroup, shortestAngleLerp } from './ThreeTypes.js';

export interface MobPoseInput {
  wx: number;
  wy: number;
  targetYawRad: number;
  animState: number;
  moving: boolean;
  hurt: boolean;
  dead: boolean;
}

// ===== ARTICULATED 3D MONSTER & NPC RIGS =====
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

    if (isNpcFlag) this.buildNpc(kind === NPC_KIND.HEALER);
    else if (this.isSlime) this.buildSlime(kind);
    else if (this.isCrawler) this.buildCrawler();
    else if (this.isPod) this.buildHivePod();
    else if (this.isBoss) this.buildVoidWeaver();
    else this.buildGunner();
  }

  private buildSlime(arch: number): void {
    const hex = arch === MONSTER_ARCHETYPE.DROPS ? 0xffa64a : arch === MONSTER_ARCHETYPE.POPORING ? 0x52db7a : 0xff8bb8;
    const mat = new THREE.MeshStandardMaterial({ color: hex, roughness: 0.22, metalness: 0.05, transparent: true, opacity: 0.92 });
    const jelly = new THREE.Mesh(new THREE.SphereGeometry(0.46, 16, 14), mat);
    jelly.scale.set(1.05, 0.88, 1.0); jelly.position.y = 0.36; jelly.castShadow = true;
    const tip = new THREE.Mesh(new THREE.ConeGeometry(0.14, 0.24, 10), mat);
    tip.position.y = 0.82;
    const eyeMat = new THREE.MeshBasicMaterial({ color: 0x261422 });
    const eyeL = new THREE.Mesh(new THREE.SphereGeometry(0.06, 8, 8), eyeMat); eyeL.position.set(-0.15, 0.42, 0.4);
    const eyeR = new THREE.Mesh(new THREE.SphereGeometry(0.06, 8, 8), eyeMat); eyeR.position.set(0.15, 0.42, 0.4);
    const blushMat = new THREE.MeshBasicMaterial({ color: 0xff4f86 });
    const bL = new THREE.Mesh(new THREE.SphereGeometry(0.055, 6, 6), blushMat); bL.scale.set(1.4, 0.55, 0.5); bL.position.set(-0.24, 0.34, 0.38);
    const bR = new THREE.Mesh(new THREE.SphereGeometry(0.055, 6, 6), blushMat); bR.scale.set(1.4, 0.55, 0.5); bR.position.set(0.24, 0.34, 0.38);
    const sheen = new THREE.Mesh(new THREE.SphereGeometry(0.12, 8, 8), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.55 }));
    sheen.scale.set(1.2, 0.65, 0.45); sheen.position.set(-0.18, 0.62, 0.28);
    this.body.add(jelly, tip, eyeL, eyeR, bL, bR, sheen);
  }

  private buildCrawler(): void {
    const shellMat = new THREE.MeshStandardMaterial({ color: 0x5c3e96, roughness: 0.38, metalness: 0.25 });
    const darkMat = new THREE.MeshStandardMaterial({ color: 0x3c2766, roughness: 0.6 });
    const eyeMat = new THREE.MeshBasicMaterial({ color: 0xff66cc });
    const thorax = new THREE.Mesh(new THREE.SphereGeometry(0.45, 14, 10), shellMat);
    thorax.scale.set(0.95, 0.55, 1.35); thorax.position.y = 0.46; thorax.castShadow = true;
    const plate = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.16, 0.72), darkMat);
    plate.position.set(0, 0.62, -0.05);
    const dorsalStrip = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.06, 0.66), eyeMat);
    dorsalStrip.position.set(0, 0.71, -0.05);
    const eyeL = new THREE.Mesh(new THREE.SphereGeometry(0.075, 8, 8), eyeMat); eyeL.position.set(-0.17, 0.48, 0.54);
    const eyeR = new THREE.Mesh(new THREE.SphereGeometry(0.075, 8, 8), eyeMat); eyeR.position.set(0.17, 0.48, 0.54);
    const mL = new THREE.Mesh(new THREE.ConeGeometry(0.07, 0.3, 6), eyeMat); mL.position.set(-0.18, 0.36, 0.66); mL.rotation.x = Math.PI * 0.5;
    const mR = new THREE.Mesh(new THREE.ConeGeometry(0.07, 0.3, 6), eyeMat); mR.position.set(0.18, 0.36, 0.66); mR.rotation.x = Math.PI * 0.5;
    this.body.add(thorax, plate, dorsalStrip, eyeL, eyeR, mL, mR);

    for (let side = -1; side <= 1; side += 2) {
      for (let i = 0; i < 3; i++) {
        const pivot = new THREE.Group();
        pivot.position.set(side * 0.38, 0.38, 0.28 - i * 0.28);
        const seg = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.08, 0.08), darkMat);
        seg.position.set(side * 0.22, -0.1, 0);
        seg.rotation.z = side * -0.58; seg.castShadow = true;
        pivot.add(seg);
        this.limbs.push(pivot);
        this.body.add(pivot);
      }
    }
  }

  private buildGunner(): void {
    const armorMat = new THREE.MeshStandardMaterial({ color: 0x564994, metalness: 0.42, roughness: 0.38 });
    const darkMat = new THREE.MeshStandardMaterial({ color: 0x2c244a, roughness: 0.65 });
    const padMat = new THREE.MeshStandardMaterial({ color: 0x9aa8cc, metalness: 0.55, roughness: 0.3 });
    const visorMat = new THREE.MeshStandardMaterial({ color: 0x5ef0ff, emissive: 0x26d0ff, emissiveIntensity: 1.5 });
    const torso = new THREE.Mesh(new THREE.BoxGeometry(0.54, 0.62, 0.34), armorMat);
    torso.position.y = 0.94; torso.castShadow = true;
    const chestCore = new THREE.Mesh(new THREE.OctahedronGeometry(0.1, 0), visorMat);
    chestCore.position.set(0, 1.0, 0.19);
    const padL = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.18, 0.32), padMat); padL.position.set(-0.34, 1.16, 0); padL.castShadow = true;
    const padR = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.18, 0.32), padMat); padR.position.set(0.34, 1.16, 0); padR.castShadow = true;
    const helm = new THREE.Mesh(new THREE.SphereGeometry(0.27, 12, 10), armorMat);
    helm.position.y = 1.48; helm.castShadow = true;
    const visor = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.1, 0.14), visorMat);
    visor.position.set(0, 1.48, 0.22);
    this.body.add(torso, chestCore, padL, padR, helm, visor);

    for (const side of [-1, 1]) {
      const leg = new THREE.Group(); leg.position.set(side * 0.16, 0.62, 0);
      const lm = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.58, 0.2), darkMat);
      lm.position.y = -0.29; lm.castShadow = true;
      leg.add(lm); this.limbs.push(leg); this.body.add(leg);
    }
    const riflePivot = new THREE.Group(); riflePivot.position.set(0.32, 1.0, 0.1);
    const rifle = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.16, 0.78), new THREE.MeshStandardMaterial({ color: 0x627391, metalness: 0.7 }));
    rifle.position.set(0, 0, 0.35); rifle.castShadow = true;
    const muzzle = new THREE.Mesh(new THREE.SphereGeometry(0.09, 8, 8), new THREE.MeshBasicMaterial({ color: 0xff4f72 }));
    muzzle.position.set(0, 0, 0.78);
    riflePivot.add(rifle, muzzle); this.limbs.push(riflePivot); this.body.add(riflePivot);
  }

  private buildHivePod(): void {
    const outer = new THREE.Mesh(new THREE.CylinderGeometry(0.46, 0.62, 1.15, 10), new THREE.MeshStandardMaterial({ color: 0x4f205c, roughness: 0.55 }));
    outer.position.y = 0.58; outer.castShadow = true;
    const core = new THREE.Mesh(new THREE.OctahedronGeometry(0.38, 1), new THREE.MeshStandardMaterial({ color: 0xf270e0, emissive: 0xd938c0, emissiveIntensity: 1.2 }));
    core.position.y = 1.22;
    this.orbitals.push(core);
    this.body.add(outer, core);
    for (let i = 0; i < 4; i++) {
      const a = (i * Math.PI) / 2;
      const tendril = new THREE.Mesh(new THREE.ConeGeometry(0.14, 0.68, 6), new THREE.MeshStandardMaterial({ color: 0x361442 }));
      tendril.position.set(Math.cos(a) * 0.52, 0.25, Math.sin(a) * 0.52);
      tendril.rotation.z = -Math.cos(a) * 0.7; tendril.rotation.x = Math.sin(a) * 0.7;
      this.limbs.push(tendril); this.body.add(tendril);
    }
  }

  private buildVoidWeaver(): void {
    const coreMat = new THREE.MeshStandardMaterial({ color: 0x381366, emissive: 0x8f2eff, emissiveIntensity: 0.9, roughness: 0.2 });
    const core = new THREE.Mesh(new THREE.OctahedronGeometry(0.85, 0), coreMat);
    core.position.y = 1.7; core.castShadow = true;
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.28, 12, 12), new THREE.MeshBasicMaterial({ color: 0x8af8ff }));
    eye.position.set(0, 1.72, 0.65);
    const ring1 = new THREE.Mesh(new THREE.TorusGeometry(1.45, 0.08, 8, 36), new THREE.MeshBasicMaterial({ color: 0xb866ff }));
    ring1.position.y = 1.7; ring1.rotation.x = 0.6;
    const ring2 = new THREE.Mesh(new THREE.TorusGeometry(1.15, 0.06, 8, 32), new THREE.MeshBasicMaterial({ color: 0x62f0ff }));
    ring2.position.y = 1.7; ring2.rotation.y = 0.8;
    this.orbitals.push(ring1, ring2);
    for (let i = 0; i < 4; i++) {
      const sh = new THREE.Mesh(new THREE.OctahedronGeometry(0.24, 0), new THREE.MeshStandardMaterial({ color: 0xd496ff, emissive: 0xa44aff, emissiveIntensity: 1.0 }));
      this.orbitals.push(sh);
      this.body.add(sh);
    }
    this.body.add(core, eye, ring1, ring2);
  }

  private buildNpc(isHealer: boolean): void {
    const robeMat = new THREE.MeshStandardMaterial({ color: isHealer ? 0xe4f5ff : 0x3a4a9e, roughness: 0.55 });
    const trimMat = new THREE.MeshStandardMaterial({ color: isHealer ? 0x4ef0b4 : 0x62e8ff, emissive: isHealer ? 0x28c488 : 0x28b8e6, emissiveIntensity: 0.7 });
    const skinMat = new THREE.MeshStandardMaterial({ color: 0xffe2c9, roughness: 0.6 });
    const eyeMat = new THREE.MeshBasicMaterial({ color: 0x241838 });
    const cheekMat = new THREE.MeshBasicMaterial({ color: 0xff9fb2 });
    const dress = new THREE.Mesh(new THREE.ConeGeometry(0.42, 1.15, 12), robeMat); dress.position.y = 0.58; dress.castShadow = true;
    const shoulders = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.18, 0.3), robeMat); shoulders.position.y = 0.98; shoulders.castShadow = true;
    const armL = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.1, 0.38, 8), robeMat); armL.position.set(-0.3, 0.82, 0.04); armL.rotation.z = 0.32;
    const armR = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.1, 0.38, 8), robeMat); armR.position.set(0.3, 0.82, 0.04); armR.rotation.z = -0.32;
    const trim = new THREE.Mesh(new THREE.TorusGeometry(0.32, 0.05, 6, 16), trimMat); trim.rotation.x = Math.PI * 0.5; trim.position.y = 0.3;
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.25, 14, 12), skinMat); head.position.y = 1.3; head.castShadow = true;
    const eyeL = new THREE.Mesh(new THREE.SphereGeometry(0.032, 6, 6), eyeMat); eyeL.position.set(-0.08, 1.3, 0.22);
    const eyeR = new THREE.Mesh(new THREE.SphereGeometry(0.032, 6, 6), eyeMat); eyeR.position.set(0.08, 1.3, 0.22);
    const chL = new THREE.Mesh(new THREE.SphereGeometry(0.03, 6, 6), cheekMat); chL.scale.set(1.2, 0.55, 0.4); chL.position.set(-0.13, 1.24, 0.21);
    const chR = new THREE.Mesh(new THREE.SphereGeometry(0.03, 6, 6), cheekMat); chR.scale.set(1.2, 0.55, 0.4); chR.position.set(0.13, 1.24, 0.21);
    const hair = new THREE.Mesh(new THREE.SphereGeometry(0.27, 12, 10, 0, Math.PI * 2, 0, Math.PI * 0.6), new THREE.MeshStandardMaterial({ color: isHealer ? 0x70d8b8 : 0x869eff }));
    hair.position.set(0, 1.34, -0.02);
    const halo = isHealer
      ? new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.42, 0.12), trimMat)
      : new THREE.Mesh(new THREE.OctahedronGeometry(0.22, 0), trimMat);
    halo.position.y = 1.98;
    if (isHealer) {
      const bar = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.12, 0.12), trimMat);
      halo.add(bar);
    }
    this.orbitals.push(halo);
    this.body.add(dress, shoulders, armL, armR, trim, head, eyeL, eyeR, chL, chR, hair, halo);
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
        const swing = walking ? Math.sin(this.walkPhase + (i % 2 === 0 ? 0 : Math.PI)) * 0.48 : Math.sin(p + i) * 0.06;
        this.limbs[i]!.rotation.y = swing;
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
      this.body.position.y = Math.sin(p * 0.8) * 0.04;
      if (this.orbitals[0]) {
        this.orbitals[0].rotation.y = nowSec * 1.8;
        this.orbitals[0].position.y = 1.98 + Math.sin(p) * 0.08;
      }
    } else {
      // Gunner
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
}
