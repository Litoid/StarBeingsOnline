// made by alienGraphs | client/src/render/HeroRig3D.ts
import { ITEM_ID } from '@rpg/shared';
import { buildHeroHeadgear, buildHeroWeapons, getAnimeFaceTexture } from './HeroGearAndFace.js';
import { THREE, createContactShadowTexture, damp, flashMaterialGroup, shortestAngleLerp } from './ThreeTypes.js';

export interface HeroPoseInput {
  wx: number;
  wy: number;
  jumpZ: number;
  targetYawRad: number;
  moveSpeed: number;
  sprinting: boolean;
  dashing: boolean;
  defending: boolean;
  attackProg: number; // -1 if idle, 0..1 during slash
  casting: boolean;
  hurt: boolean;
  dead: boolean;
  weaponId: number;
  headgearId: number;
}

// ===== ARTICULATED 3D HERO CHARACTER RIG =====
export class HeroRig3D {
  readonly root = new THREE.Group();
  private readonly bodyPivot = new THREE.Group();
  private readonly hips = new THREE.Group();
  private readonly torso = new THREE.Group();
  private readonly headGroup = new THREE.Group();
  private readonly hairBack = new THREE.Group();
  private readonly capeGroup = new THREE.Group();
  private readonly shoulderL = new THREE.Group();
  private readonly forearmL = new THREE.Group();
  private readonly shoulderR = new THREE.Group();
  private readonly forearmR = new THREE.Group();
  private readonly hipL = new THREE.Group();
  private readonly shinL = new THREE.Group();
  private readonly hipR = new THREE.Group();
  private readonly shinR = new THREE.Group();
  private readonly shadowDisc: THREE.Mesh;
  private readonly shieldDome: THREE.Mesh;
  private readonly slashArc: THREE.Mesh;

  private readonly weaponStaff = new THREE.Group();
  private readonly weaponKnife = new THREE.Group();
  private readonly weaponBow = new THREE.Group();
  private readonly hatComet = new THREE.Group();
  private readonly hatVoid = new THREE.Group();
  private readonly hatCirclet = new THREE.Group();
  private readonly staffOrbMat: THREE.MeshStandardMaterial;

  private curYaw = Math.PI * 0.25;
  private gaitPhase = 0;
  private lastSinSign = 1;
  private flashTimer = 0;
  private currentWeaponId = -1;
  private currentHeadgearId = -1;

  constructor(isSelf: boolean) {
    this.root.add(this.bodyPivot);

    // Soft grounded contact shadow
    const shadowMat = new THREE.MeshBasicMaterial({
      map: createContactShadowTexture(),
      transparent: true,
      depthWrite: false,
    });
    shadowMat.userData.noFlash = true;
    this.shadowDisc = new THREE.Mesh(new THREE.PlaneGeometry(1.18, 1.18), shadowMat);
    this.shadowDisc.rotation.x = -Math.PI / 2;
    this.shadowDisc.position.y = 0.025;
    this.root.add(this.shadowDisc);

    const coatColor = isSelf ? 0x2e2f78 : 0x274c6e;
    const trimColor = isSelf ? 0x62ecff : 0x7ef7b4;
    const coatMat = new THREE.MeshStandardMaterial({ color: coatColor, roughness: 0.58 });
    const coatDarkMat = new THREE.MeshStandardMaterial({ color: 0x1c1d4f, roughness: 0.65 });
    const trimMat = new THREE.MeshStandardMaterial({ color: trimColor, emissive: trimColor, emissiveIntensity: 0.45, roughness: 0.3 });
    const skinMat = new THREE.MeshStandardMaterial({ color: 0xffe2c9, roughness: 0.62 });
    const hairMat = new THREE.MeshStandardMaterial({ color: isSelf ? 0xe8622c : 0xd98e3b, roughness: 0.48 });
    const hairHiMat = new THREE.MeshStandardMaterial({ color: isSelf ? 0xff8d4a : 0xffbe66, roughness: 0.44 });
    const bootMat = new THREE.MeshStandardMaterial({ color: 0x452f27, roughness: 0.72 });
    const beltMat = new THREE.MeshStandardMaterial({ color: 0x754a2a, roughness: 0.68 });
    const goldMat = new THREE.MeshStandardMaterial({ color: 0xf5cc54, metalness: 0.6, roughness: 0.28 });

    // Hips at height 0.56
    this.hips.position.y = 0.56;
    this.bodyPivot.add(this.hips);
    const pelvis = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.18, 0.28), coatDarkMat);
    pelvis.castShadow = true;
    this.hips.add(pelvis);

    // Skirt / Coat lower flare
    const skirt = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.34, 0.28, 10), coatMat);
    skirt.position.y = -0.06;
    skirt.castShadow = true;
    this.hips.add(skirt);

    // Torso
    this.torso.position.y = 0.12;
    this.hips.add(this.torso);
    const chest = new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.46, 0.29), coatMat);
    chest.position.y = 0.23;
    chest.castShadow = true;
    const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.27, 0.12, 10), trimMat);
    collar.position.y = 0.46;
    const belt = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.08, 0.31), beltMat);
    belt.position.y = 0.04;
    const buckle = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.09, 0.05), goldMat);
    buckle.position.set(0, 0.04, 0.16);
    const stripe = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.38, 0.31), trimMat);
    stripe.position.set(0, 0.24, 0.01);
    this.torso.add(chest, collar, belt, buckle, stripe);

    // Flowing Cape
    this.capeGroup.position.set(0, 0.42, -0.15);
    const cape = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.62, 0.05), coatDarkMat);
    cape.position.y = -0.3;
    cape.castShadow = true;
    const capeTrim = new THREE.Mesh(new THREE.BoxGeometry(0.47, 0.06, 0.06), trimMat);
    capeTrim.position.y = -0.58;
    this.capeGroup.add(cape, capeTrim);
    this.torso.add(this.capeGroup);

    // Head + Painted Anime Face (front = +Z)
    this.headGroup.position.y = 0.56;
    this.torso.add(this.headGroup);
    const skull = new THREE.Mesh(new THREE.SphereGeometry(0.28, 16, 14), skinMat);
    skull.position.y = 0.22;
    skull.castShadow = true;
    const facePlate = new THREE.Mesh(
      new THREE.CircleGeometry(0.22, 18),
      new THREE.MeshStandardMaterial({ map: getAnimeFaceTexture(), roughness: 0.55 }),
    );
    facePlate.position.set(0, 0.21, 0.205);
    facePlate.scale.set(0.95, 1.0, 1);
    // Hair cap + sculpted bangs + animated ponytail/back hair
    const hairTop = new THREE.Mesh(new THREE.SphereGeometry(0.3, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.58), hairMat);
    hairTop.position.set(0, 0.24, -0.02);
    hairTop.castShadow = true;
    const bangL = new THREE.Mesh(new THREE.ConeGeometry(0.11, 0.26, 5), hairHiMat);
    bangL.position.set(-0.14, 0.32, 0.21); bangL.rotation.set(0.3, 0, 0.32);
    const bangC = new THREE.Mesh(new THREE.ConeGeometry(0.1, 0.22, 5), hairHiMat);
    bangC.position.set(0, 0.36, 0.24); bangC.rotation.set(0.4, 0, 0);
    const bangR = new THREE.Mesh(new THREE.ConeGeometry(0.11, 0.26, 5), hairHiMat);
    bangR.position.set(0.14, 0.32, 0.21); bangR.rotation.set(0.3, 0, -0.32);
    const sideL = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.34, 0.16), hairMat);
    sideL.position.set(-0.24, 0.12, 0.06);
    const sideR = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.34, 0.16), hairMat);
    sideR.position.set(0.24, 0.12, 0.06);

    this.hairBack.position.set(0, 0.18, -0.22);
    const backMane = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.48, 0.16), hairMat);
    backMane.position.y = -0.14;
    backMane.castShadow = true;
    this.hairBack.add(backMane);
    this.headGroup.add(skull, facePlate, hairTop, bangL, bangC, bangR, sideL, sideR, this.hairBack);

    // Swappable 3D Headgear
    buildHeroHeadgear(this.hatComet, this.hatVoid, this.hatCirclet, goldMat, trimMat);
    this.headGroup.add(this.hatComet, this.hatVoid, this.hatCirclet);

    // Left Arm (with compact shield mount)
    this.shoulderL.position.set(-0.29, 0.38, 0);
    this.torso.add(this.shoulderL);
    const uArmL = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.065, 0.26, 8), coatMat);
    uArmL.position.y = -0.12; uArmL.castShadow = true;
    this.forearmL.position.y = -0.24;
    const fArmL = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.055, 0.24, 8), coatDarkMat);
    fArmL.position.y = -0.12; fArmL.castShadow = true;
    const handL = new THREE.Mesh(new THREE.SphereGeometry(0.065, 8, 8), skinMat);
    handL.position.y = -0.26;
    this.shoulderL.add(uArmL, this.forearmL);
    this.forearmL.add(fArmL, handL);

    // Right Arm (with swappable weapon mount)
    this.shoulderR.position.set(0.29, 0.38, 0);
    this.torso.add(this.shoulderR);
    const uArmR = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.065, 0.26, 8), coatMat);
    uArmR.position.y = -0.12; uArmR.castShadow = true;
    this.forearmR.position.y = -0.24;
    const fArmR = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.055, 0.24, 8), coatDarkMat);
    fArmR.position.y = -0.12; fArmR.castShadow = true;
    const handR = new THREE.Mesh(new THREE.SphereGeometry(0.065, 8, 8), skinMat);
    handR.position.y = -0.26;
    const weaponMount = new THREE.Group();
    weaponMount.position.set(0, -0.26, 0.06);
    this.staffOrbMat = new THREE.MeshStandardMaterial({ color: 0x9ef8ff, emissive: 0x5ee8ff, emissiveIntensity: 1.4, roughness: 0.1 });
    buildHeroWeapons(this.weaponStaff, this.weaponKnife, this.weaponBow, this.staffOrbMat, goldMat);
    weaponMount.add(this.weaponStaff, this.weaponKnife, this.weaponBow);
    this.shoulderR.add(uArmR, this.forearmR);
    this.forearmR.add(fArmR, handR, weaponMount);

    // Articulated Legs (hip -> thigh -> shin -> boot)
    this.hipL.position.set(-0.13, -0.05, 0);
    this.hipR.position.set(0.13, -0.05, 0);
    this.hips.add(this.hipL, this.hipR);
    for (const [hip, shin] of [[this.hipL, this.shinL], [this.hipR, this.shinR]] as const) {
      const thigh = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.072, 0.26, 8), coatDarkMat);
      thigh.position.y = -0.13; thigh.castShadow = true;
      shin.position.y = -0.25;
      const calf = new THREE.Mesh(new THREE.CylinderGeometry(0.072, 0.065, 0.22, 8), bootMat);
      calf.position.y = -0.11; calf.castShadow = true;
      const foot = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.1, 0.24), bootMat);
      foot.position.set(0, -0.22, 0.05); foot.castShadow = true;
      hip.add(thigh, shin);
      shin.add(calf, foot);
    }

    // Glowing Hexagonal 3D Shield Dome (Ctrl Guard)
    this.shieldDome = new THREE.Mesh(
      new THREE.IcosahedronGeometry(0.92, 1),
      new THREE.MeshBasicMaterial({
        color: 0x5ee8ff, wireframe: false, transparent: true, opacity: 0.0,
        side: THREE.DoubleSide, depthWrite: false,
      }),
    );
    this.shieldDome.position.y = 0.85;
    this.shieldDome.visible = false;
    this.shieldDome.userData.noFlash = true;
    const shieldWire = new THREE.Mesh(
      new THREE.IcosahedronGeometry(0.94, 1),
      new THREE.MeshBasicMaterial({ color: 0xbef9ff, wireframe: true, transparent: true, opacity: 0.55 }),
    );
    this.shieldDome.add(shieldWire);
    this.root.add(this.shieldDome);

    // 3D Attack Crescent Slash Arc
    this.slashArc = new THREE.Mesh(
      new THREE.TorusGeometry(0.95, 0.1, 6, 20, Math.PI * 0.85),
      new THREE.MeshBasicMaterial({ color: 0x7ef8ff, transparent: true, opacity: 0, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, depthWrite: false }),
    );
    this.slashArc.rotation.x = Math.PI * 0.5;
    this.slashArc.position.set(0, 0.85, 0.35);
    this.slashArc.visible = false;
    this.slashArc.userData.noFlash = true;
    this.bodyPivot.add(this.slashArc);
  }

  private syncGear(weaponId: number, headgearId: number): void {
    if (weaponId !== this.currentWeaponId) {
      this.currentWeaponId = weaponId;
      this.weaponStaff.visible = weaponId === 0 || weaponId === ITEM_ID.APPRENTICE_STAFF || weaponId === ITEM_ID.STARWOOD_STAFF;
      this.weaponKnife.visible = weaponId === ITEM_ID.NOVICE_KNIFE;
      this.weaponBow.visible = weaponId === ITEM_ID.HUNTER_BOW;
      this.staffOrbMat.color.setHex(weaponId === ITEM_ID.STARWOOD_STAFF ? 0x9ef8ff : 0xb8c4ff);
      this.staffOrbMat.emissive.setHex(weaponId === ITEM_ID.STARWOOD_STAFF ? 0x38d8ff : 0x7c8cff);
    }
    if (headgearId !== this.currentHeadgearId) {
      this.currentHeadgearId = headgearId;
      this.hatComet.visible = headgearId === ITEM_ID.COMET_HAT;
      this.hatVoid.visible = headgearId === ITEM_ID.VOID_HELM;
      this.hatCirclet.visible = headgearId === ITEM_ID.RUNE_CIRCLET;
    }
  }

  update(
    pose: HeroPoseInput,
    dtSec: number,
    nowSec: number,
    onFootstep?: (footX: number, footY: number, isRun: boolean) => void,
  ): void {
    this.syncGear(pose.weaponId, pose.headgearId);
    this.root.position.set(pose.wx, 0, pose.wy);
    this.curYaw = shortestAngleLerp(this.curYaw, pose.targetYawRad, 1 - Math.exp(-15 * dtSec));
    this.bodyPivot.rotation.y = this.curYaw;

    const moving = !pose.dead && pose.moveSpeed > 0.12 && pose.jumpZ < 0.08;
    const isRun = moving && (pose.sprinting || pose.moveSpeed > 5.8);
    if (moving) {
      const rate = pose.dashing ? 16 : isRun ? 13.5 : 8.2;
      this.gaitPhase += dtSec * rate;
      const sinVal = Math.sin(this.gaitPhase);
      const sign = sinVal >= 0 ? 1 : -1;
      if (sign !== this.lastSinSign && onFootstep && !pose.dashing) {
        const sideOffset = sign > 0 ? -0.14 : 0.14;
        const fx = pose.wx + Math.cos(this.curYaw) * sideOffset;
        const fy = pose.wy - Math.sin(this.curYaw) * sideOffset;
        onFootstep(fx, fy, isRun);
      }
      this.lastSinSign = sign;
    }

    const s = Math.sin(this.gaitPhase);
    const c = Math.cos(this.gaitPhase);
    const k = 15;
    let bodyY = pose.jumpZ;
    let bodyPitch = 0;
    let hipPitchL = 0, hipPitchR = 0, kneeL = 0, kneeR = 0;
    let armPitchL = 0.08, armPitchR = -0.18, elbowL = -0.18, elbowR = -0.35;
    let torsoYaw = 0, capePitch = 0.14 + Math.sin(nowSec * 2.5) * 0.06, hairPitch = 0.08;

    if (pose.dead) {
      bodyY = 0.16; bodyPitch = -Math.PI * 0.48;
      armPitchL = -0.2; armPitchR = -0.3; capePitch = 0.02;
    } else if (pose.jumpZ > 0.08) {
      hipPitchL = -0.55; hipPitchR = 0.35; kneeL = 0.85; kneeR = 0.45;
      armPitchL = -1.1; armPitchR = -1.25; capePitch = 0.65; hairPitch = 0.45;
    } else if (pose.dashing) {
      bodyPitch = 0.56; hipPitchL = -0.75; hipPitchR = 0.55; kneeL = 0.9; kneeR = 0.5;
      armPitchL = 0.85; armPitchR = 0.85; capePitch = 1.15; hairPitch = 0.85;
    } else if (pose.defending) {
      bodyY = -0.06; bodyPitch = 0.16; hipPitchL = -0.3; hipPitchR = 0.25; kneeL = 0.35; kneeR = 0.3;
      armPitchL = -1.15; elbowL = -0.75; armPitchR = -0.2;
    } else if (pose.hurt) {
      bodyPitch = -0.32; armPitchL = -0.45; armPitchR = -0.45; capePitch = 0.4;
    } else if (isRun) {
      bodyY = Math.abs(c) * 0.14;
      bodyPitch = 0.36;
      hipPitchL = s * 0.98; hipPitchR = -s * 0.98;
      kneeL = Math.max(0.15, -s * 1.25 + 0.35);
      kneeR = Math.max(0.15, s * 1.25 + 0.35);
      armPitchL = -s * 0.95; armPitchR = s * 0.82 - 0.15;
      elbowL = -1.1; elbowR = -1.0;
      torsoYaw = -s * 0.18; capePitch = 0.82 + Math.abs(s) * 0.2; hairPitch = 0.58;
    } else if (moving) {
      bodyY = Math.abs(c) * 0.05;
      bodyPitch = 0.06;
      hipPitchL = s * 0.56; hipPitchR = -s * 0.56;
      kneeL = Math.max(0, -s * 0.55 + 0.12);
      kneeR = Math.max(0, s * 0.55 + 0.12);
      armPitchL = -s * 0.48; armPitchR = s * 0.42 - 0.18;
      elbowL = -0.28; elbowR = -0.38;
      torsoYaw = -s * 0.08; capePitch = 0.32; hairPitch = 0.22;
    } else {
      bodyY = Math.sin(nowSec * 3.0) * 0.025;
      armPitchL = 0.08 + Math.sin(nowSec * 2.2) * 0.03;
      armPitchR = -0.22 + Math.cos(nowSec * 2.2) * 0.04;
    }

    if (pose.attackProg >= 0 && !pose.dead) {
      const swing = Math.sin(pose.attackProg * Math.PI);
      torsoYaw = -0.55 + pose.attackProg * 1.15;
      armPitchR = -1.8 + pose.attackProg * 2.4;
      elbowR = -0.2;
      this.slashArc.visible = pose.attackProg < 0.92;
      this.slashArc.rotation.z = -1.4 + pose.attackProg * 2.1;
      (this.slashArc.material as THREE.MeshBasicMaterial).opacity = Math.max(0, (1 - pose.attackProg) * 0.85 * swing * 1.3);
    } else {
      this.slashArc.visible = false;
    }

    if (pose.casting && !pose.dead) {
      armPitchL = -1.35 + Math.sin(nowSec * 9) * 0.08;
      armPitchR = -1.65 + Math.cos(nowSec * 9) * 0.08;
      elbowL = -0.35; elbowR = -0.2;
      this.staffOrbMat.emissiveIntensity = 2.6 + Math.sin(nowSec * 18) * 0.6;
    } else {
      this.staffOrbMat.emissiveIntensity = 1.4;
    }

    this.bodyPivot.position.y = damp(this.bodyPivot.position.y, bodyY, k, dtSec);
    this.bodyPivot.rotation.x = damp(this.bodyPivot.rotation.x, bodyPitch, k, dtSec);
    this.torso.rotation.y = damp(this.torso.rotation.y, torsoYaw, k, dtSec);
    this.hipL.rotation.x = damp(this.hipL.rotation.x, hipPitchL, k, dtSec);
    this.hipR.rotation.x = damp(this.hipR.rotation.x, hipPitchR, k, dtSec);
    this.shinL.rotation.x = damp(this.shinL.rotation.x, kneeL, k, dtSec);
    this.shinR.rotation.x = damp(this.shinR.rotation.x, kneeR, k, dtSec);
    this.shoulderL.rotation.x = damp(this.shoulderL.rotation.x, armPitchL, k, dtSec);
    this.shoulderR.rotation.x = damp(this.shoulderR.rotation.x, armPitchR, k, dtSec);
    this.forearmL.rotation.x = damp(this.forearmL.rotation.x, elbowL, k, dtSec);
    this.forearmR.rotation.x = damp(this.forearmR.rotation.x, elbowR, k, dtSec);
    this.capeGroup.rotation.x = damp(this.capeGroup.rotation.x, capePitch, 10, dtSec);
    this.hairBack.rotation.x = damp(this.hairBack.rotation.x, hairPitch, 10, dtSec);

    const shScale = Math.max(0.55, 1 - pose.jumpZ * 0.25);
    this.shadowDisc.scale.set(shScale, shScale, 1);

    this.shieldDome.visible = pose.defending && !pose.dead;
    if (this.shieldDome.visible) {
      this.shieldDome.rotation.y = nowSec * 1.4;
      (this.shieldDome.material as THREE.MeshBasicMaterial).opacity = 0.2 + Math.sin(nowSec * 9) * 0.05;
    }

    if (pose.hurt && this.flashTimer <= 0) {
      this.flashTimer = 0.14;
      flashMaterialGroup(this.bodyPivot, 0xff4a68, 1.3);
    } else if (this.flashTimer > 0) {
      this.flashTimer -= dtSec;
      if (this.flashTimer <= 0) flashMaterialGroup(this.bodyPivot, 0, 0);
    }
  }
}
