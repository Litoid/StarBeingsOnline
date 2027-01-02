// made by alienGraphs | client/src/render/HeroRig3D.ts
import { ITEM_ID } from '@rpg/shared';
import { buildHeroHeadgear, buildHeroWeapons, getAnimeFaceTexture } from './HeroGearAndFace.js';
import { THREE, createContactShadowTexture, damp, flashMaterialGroup, shortestAngleLerp } from './ThreeTypes.js';
import { addToonOutline, makeToonMat } from './ToonMaterials.js';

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

// ===== SCULPTED CEL-SHADED 1:4.8 ANIME HERO RIG =====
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
  private readonly staffOrbMat: THREE.MeshToonMaterial;

  private curYaw = Math.PI * 0.25;
  private gaitPhase = 0;
  private lastSinSign = 1;
  private flashTimer = 0;
  private currentWeaponId = -1;
  private currentHeadgearId = -1;
  private groundingScale = 1;

  setContactGrounding(enhanced: boolean): void {
    this.groundingScale = enhanced ? 1.24 : 1.0;
    (this.shadowDisc.material as THREE.MeshBasicMaterial).opacity = enhanced ? 0.96 : 0.78;
  }

  constructor(isSelf: boolean) {
    this.root.add(this.bodyPivot);
    const inkHex = 0x261d36;

    const shadowMat = new THREE.MeshBasicMaterial({ map: createContactShadowTexture(), transparent: true, depthWrite: false });
    shadowMat.userData.noFlash = true;
    this.shadowDisc = new THREE.Mesh(new THREE.PlaneGeometry(1.18, 1.18), shadowMat);
    this.shadowDisc.rotation.x = -Math.PI / 2;
    this.shadowDisc.position.y = 0.025;
    this.root.add(this.shadowDisc);

    const coatMat = makeToonMat(isSelf ? 0x3d5cc9 : 0x2e86ab);
    const coatDarkMat = makeToonMat(isSelf ? 0x283e96 : 0x1e5c78);
    const tunicMat = makeToonMat(0xf5f0e6);
    const trimMat = makeToonMat(isSelf ? 0x62ecff : 0x7ef7b4, { emissive: isSelf ? 0x2cb4d6 : 0x28a878, emissiveIntensity: 0.3 });
    const skinMat = makeToonMat(0xffe5cc);
    const hairMat = makeToonMat(isSelf ? 0xe86c35 : 0xd99242);
    const hairHiMat = makeToonMat(isSelf ? 0xff9b5e : 0xffbe66);
    const bootMat = makeToonMat(0x5c3c2e);
    const beltMat = makeToonMat(0x7a4f30);
    const goldMat = makeToonMat(0xf5cc54, { emissive: 0xb0841a, emissiveIntensity: 0.22 });

    // Hips + flared LatheGeometry coat skirt
    this.hips.position.y = 0.6;
    this.bodyPivot.add(this.hips);
    const pelvis = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.2, 0.16, 12), coatDarkMat);
    pelvis.castShadow = true;
    this.hips.add(pelvis);

    const skirtPts = [
      new THREE.Vector2(0.16, 0.08), new THREE.Vector2(0.22, -0.02),
      new THREE.Vector2(0.32, -0.18), new THREE.Vector2(0.36, -0.28),
    ];
    const skirt = new THREE.Mesh(new THREE.LatheGeometry(skirtPts, 16), coatMat);
    skirt.castShadow = true;
    addToonOutline(skirt, 1.055, inkHex);
    const skirtTrim = new THREE.Mesh(new THREE.TorusGeometry(0.35, 0.024, 6, 20), goldMat);
    skirtTrim.rotation.x = Math.PI * 0.5; skirtTrim.position.y = -0.26;
    this.hips.add(skirt, skirtTrim);

    // Sculpted waist/chest bodice + layered tunic
    this.torso.position.y = 0.08;
    this.hips.add(this.torso);
    const bodicePts = [
      new THREE.Vector2(0.16, 0.0), new THREE.Vector2(0.15, 0.12),
      new THREE.Vector2(0.21, 0.34), new THREE.Vector2(0.18, 0.44), new THREE.Vector2(0.08, 0.48),
    ];
    const bodice = new THREE.Mesh(new THREE.LatheGeometry(bodicePts, 14), tunicMat);
    bodice.scale.set(1.06, 1.0, 0.78); bodice.castShadow = true;
    addToonOutline(bodice, 1.055, inkHex);
    const vest = new THREE.Mesh(new THREE.CylinderGeometry(0.215, 0.165, 0.32, 12), coatMat);
    vest.scale.set(1.04, 1.0, 0.76); vest.position.y = 0.22; vest.castShadow = true;
    addToonOutline(vest, 1.05, inkHex);
    const collar = new THREE.Mesh(new THREE.TorusGeometry(0.145, 0.036, 8, 16), trimMat);
    collar.rotation.x = Math.PI * 0.5; collar.position.y = 0.405;
    const belt = new THREE.Mesh(new THREE.TorusGeometry(0.185, 0.036, 8, 18), beltMat);
    belt.rotation.x = Math.PI * 0.5; belt.scale.set(1.05, 0.85, 1.0); belt.position.y = 0.03;
    const buckle = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.08, 0.04), goldMat);
    buckle.position.set(0, 0.03, 0.16);
    const scarf = new THREE.Mesh(new THREE.ConeGeometry(0.11, 0.22, 6), goldMat);
    scarf.position.set(0, 0.29, 0.16); scarf.rotation.x = Math.PI + 0.15; scarf.scale.set(0.48, 0.85, 0.18);
    this.torso.add(bodice, vest, collar, belt, buckle, scarf);

    // Dynamic twin tapered cape tails
    this.capeGroup.position.set(0, 0.42, -0.14);
    for (const side of [-1, 1] as const) {
      const tail = new THREE.Mesh(new THREE.BoxGeometry(0.21, 0.62, 0.035), coatDarkMat);
      tail.position.set(side * 0.12, -0.3, 0); tail.rotation.z = side * 0.1; tail.castShadow = true;
      addToonOutline(tail, 1.06, inkHex);
      const hem = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.05, 0.045), goldMat);
      hem.position.set(side * 0.145, -0.59, 0); hem.rotation.z = side * 0.1;
      this.capeGroup.add(tail, hem);
    }
    this.torso.add(this.capeGroup);

    // Sculpted anime head with forward (+Z) curved face patch + airy forehead bangs + side locks
    this.headGroup.position.y = 0.54;
    this.torso.add(this.headGroup);
    const skull = new THREE.Mesh(new THREE.SphereGeometry(0.275, 18, 16), skinMat);
    skull.scale.set(1.0, 0.96, 0.96); skull.position.y = 0.22; skull.castShadow = true;
    addToonOutline(skull, 1.055, inkHex);
    // In Three.js SphereGeometry, phi=PI/2 faces +Z directly (do NOT rotate.y by PI/2!)
    const faceGeo = new THREE.SphereGeometry(0.28, 18, 14, Math.PI * 0.24, Math.PI * 0.52, Math.PI * 0.24, Math.PI * 0.58);
    const faceMesh = new THREE.Mesh(faceGeo, makeToonMat(0xffffff, { map: getAnimeFaceTexture('hero') }));
    faceMesh.scale.set(1.0, 0.96, 0.96);
    faceMesh.position.y = 0.22;

    const hairTop = new THREE.Mesh(new THREE.SphereGeometry(0.295, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.44), hairMat);
    hairTop.position.set(0, 0.255, -0.02); hairTop.castShadow = true;
    addToonOutline(hairTop, 1.04, inkHex);
    // 5 airy tapered bangs tucked above eyebrows so full anime eyes shine clearly
    const bangSpecs: readonly [number, number, number, number, number][] = [
      [-0.155, 0.415, 0.175, 0.22, 0.34], [-0.078, 0.44, 0.205, 0.24, 0.14],
      [0.0, 0.445, 0.215, 0.24, 0.0], [0.078, 0.44, 0.205, 0.24, -0.14], [0.155, 0.415, 0.175, 0.22, -0.34],
    ];
    for (const [bx, by, bz, rx, rz] of bangSpecs) {
      const b = new THREE.Mesh(new THREE.ConeGeometry(0.056, 0.135, 6), hairHiMat);
      b.position.set(bx, by, bz); b.rotation.set(Math.PI + rx, 0, rz); b.scale.set(1.08, 1.0, 0.45);
      this.headGroup.add(b);
    }
    // Twin tapered side-framing hair locks tucked flush against temples
    for (const side of [-1, 1] as const) {
      const lock = new THREE.Mesh(new THREE.ConeGeometry(0.07, 0.34, 6), hairMat);
      lock.position.set(side * 0.24, 0.16, 0.03); lock.rotation.set(0.04, 0, side * 0.08 + Math.PI);
      addToonOutline(lock, 1.05, inkHex);
      this.headGroup.add(lock);
    }
    // Animated multi-strand flowing ponytail
    this.hairBack.position.set(0, 0.26, -0.24);
    const knot = new THREE.Mesh(new THREE.SphereGeometry(0.09, 10, 8), goldMat);
    const maneA = new THREE.Mesh(new THREE.ConeGeometry(0.14, 0.56, 7), hairMat);
    maneA.position.set(0, -0.24, -0.06); maneA.rotation.x = Math.PI + 0.24; maneA.castShadow = true;
    addToonOutline(maneA, 1.055, inkHex);
    const maneB = new THREE.Mesh(new THREE.ConeGeometry(0.09, 0.44, 6), hairHiMat);
    maneB.position.set(0.06, -0.2, -0.11); maneB.rotation.set(Math.PI + 0.3, 0, 0.18);
    this.hairBack.add(knot, maneA, maneB);
    this.headGroup.add(skull, faceMesh, hairTop, this.hairBack);

    buildHeroHeadgear(this.hatComet, this.hatVoid, this.hatCirclet, goldMat, trimMat);
    this.headGroup.add(this.hatComet, this.hatVoid, this.hatCirclet);

    // Tapered rounded arms & cuffed gloves
    const pauldronGeo = new THREE.SphereGeometry(0.105, 10, 8);
    for (const [side, sh, fa] of [[-1, this.shoulderL, this.forearmL], [1, this.shoulderR, this.forearmR]] as const) {
      sh.position.set(side * 0.24, 0.36, 0);
      this.torso.add(sh);
      const pad = new THREE.Mesh(pauldronGeo, goldMat);
      pad.scale.set(1.1, 0.72, 1.0);
      const uArm = new THREE.Mesh(new THREE.CylinderGeometry(0.068, 0.056, 0.25, 10), tunicMat);
      uArm.position.y = -0.12; uArm.castShadow = true;
      addToonOutline(uArm, 1.07, inkHex);
      fa.position.y = -0.24;
      const fArm = new THREE.Mesh(new THREE.CylinderGeometry(0.058, 0.05, 0.22, 10), coatDarkMat);
      fArm.position.y = -0.11; fArm.castShadow = true;
      addToonOutline(fArm, 1.07, inkHex);
      const hand = new THREE.Mesh(new THREE.SphereGeometry(0.058, 8, 8), skinMat);
      hand.position.y = -0.24;
      sh.add(pad, uArm, fa);
      fa.add(fArm, hand);
    }

    // Swappable Weapon Mount on Right Hand
    const weaponMount = new THREE.Group();
    weaponMount.position.set(0, -0.24, 0.05);
    this.staffOrbMat = makeToonMat(0x9ef8ff, { emissive: 0x42deff, emissiveIntensity: 1.2 });
    buildHeroWeapons(this.weaponStaff, this.weaponKnife, this.weaponBow, this.staffOrbMat, goldMat);
    weaponMount.add(this.weaponStaff, this.weaponKnife, this.weaponBow);
    this.forearmR.add(weaponMount);

    // Slim tapered legs & cuffed boots
    this.hipL.position.set(-0.115, -0.06, 0);
    this.hipR.position.set(0.115, -0.06, 0);
    this.hips.add(this.hipL, this.hipR);
    for (const [hip, shin] of [[this.hipL, this.shinL], [this.hipR, this.shinR]] as const) {
      const thigh = new THREE.Mesh(new THREE.CylinderGeometry(0.072, 0.058, 0.28, 10), tunicMat);
      thigh.position.y = -0.14; thigh.castShadow = true;
      addToonOutline(thigh, 1.07, inkHex);
      shin.position.y = -0.26;
      const cuff = new THREE.Mesh(new THREE.CylinderGeometry(0.076, 0.068, 0.06, 10), goldMat);
      cuff.position.y = -0.02;
      const calf = new THREE.Mesh(new THREE.CylinderGeometry(0.066, 0.058, 0.24, 10), bootMat);
      calf.position.y = -0.13; calf.castShadow = true;
      addToonOutline(calf, 1.07, inkHex);
      const foot = new THREE.Mesh(new THREE.SphereGeometry(0.078, 10, 8), bootMat);
      foot.scale.set(0.95, 0.65, 1.65); foot.position.set(0, -0.25, 0.055); foot.castShadow = true;
      addToonOutline(foot, 1.07, inkHex);
      hip.add(thigh, shin);
      shin.add(cuff, calf, foot);
    }

    // Glowing Hexagonal 3D Shield Dome (Ctrl Guard)
    this.shieldDome = new THREE.Mesh(
      new THREE.IcosahedronGeometry(0.94, 1),
      new THREE.MeshBasicMaterial({ color: 0x5ee8ff, transparent: true, opacity: 0.0, side: THREE.DoubleSide, depthWrite: false }),
    );
    this.shieldDome.position.y = 0.88; this.shieldDome.visible = false; this.shieldDome.userData.noFlash = true;
    this.shieldDome.add(new THREE.Mesh(
      new THREE.IcosahedronGeometry(0.96, 1),
      new THREE.MeshBasicMaterial({ color: 0xd0fcff, wireframe: true, transparent: true, opacity: 0.55 }),
    ));
    this.root.add(this.shieldDome);

    // 3D Attack Crescent Slash Arc
    this.slashArc = new THREE.Mesh(
      new THREE.TorusGeometry(0.96, 0.1, 6, 20, Math.PI * 0.85),
      new THREE.MeshBasicMaterial({ color: 0x7ef8ff, transparent: true, opacity: 0, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, depthWrite: false }),
    );
    this.slashArc.rotation.x = Math.PI * 0.5; this.slashArc.position.set(0, 0.85, 0.35);
    this.slashArc.visible = false; this.slashArc.userData.noFlash = true;
    this.bodyPivot.add(this.slashArc);
  }

  private syncGear(weaponId: number, headgearId: number): void {
    if (weaponId !== this.currentWeaponId) {
      this.currentWeaponId = weaponId;
      this.weaponStaff.visible = weaponId === 0 || weaponId === ITEM_ID.APPRENTICE_STAFF || weaponId === ITEM_ID.STARWOOD_STAFF;
      this.weaponKnife.visible = weaponId === ITEM_ID.NOVICE_KNIFE;
      this.weaponBow.visible = weaponId === ITEM_ID.HUNTER_BOW;
      this.staffOrbMat.color.setHex(weaponId === ITEM_ID.STARWOOD_STAFF ? 0x9ef8ff : 0xc8d4ff);
      this.staffOrbMat.emissive.setHex(weaponId === ITEM_ID.STARWOOD_STAFF ? 0x38dcff : 0x7c8cff);
    }
    if (headgearId !== this.currentHeadgearId) {
      this.currentHeadgearId = headgearId;
      this.hatComet.visible = headgearId === ITEM_ID.COMET_HAT;
      this.hatVoid.visible = headgearId === ITEM_ID.VOID_HELM;
      this.hatCirclet.visible = headgearId === ITEM_ID.RUNE_CIRCLET;
    }
  }

  update(
    pose: HeroPoseInput, dtSec: number, nowSec: number,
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
      const sign = Math.sin(this.gaitPhase) >= 0 ? 1 : -1;
      if (sign !== this.lastSinSign && onFootstep && !pose.dashing) {
        const sideOffset = sign > 0 ? -0.14 : 0.14;
        onFootstep(pose.wx + Math.cos(this.curYaw) * sideOffset, pose.wy - Math.sin(this.curYaw) * sideOffset, isRun);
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
    let torsoYaw = 0, capePitch = 0.18 + Math.sin(nowSec * 2.5) * 0.06, hairPitch = 0.12 + Math.sin(nowSec * 2.2) * 0.05;

    if (pose.dead) {
      bodyY = 0.16; bodyPitch = -Math.PI * 0.48;
      armPitchL = -0.2; armPitchR = -0.3; capePitch = 0.02;
    } else if (pose.jumpZ > 0.08) {
      hipPitchL = -0.55; hipPitchR = 0.35; kneeL = 0.85; kneeR = 0.45;
      armPitchL = -1.1; armPitchR = -1.25; capePitch = 0.68; hairPitch = 0.48;
    } else if (pose.dashing) {
      bodyPitch = 0.54; hipPitchL = -0.75; hipPitchR = 0.55; kneeL = 0.9; kneeR = 0.5;
      armPitchL = 0.85; armPitchR = 0.85; capePitch = 1.15; hairPitch = 0.85;
    } else if (pose.defending) {
      bodyY = -0.05; bodyPitch = 0.14; hipPitchL = -0.28; hipPitchR = 0.24; kneeL = 0.32; kneeR = 0.28;
      armPitchL = -1.15; elbowL = -0.75; armPitchR = -0.2;
    } else if (pose.hurt) {
      bodyPitch = -0.3; armPitchL = -0.45; armPitchR = -0.45; capePitch = 0.42;
    } else if (isRun) {
      bodyY = Math.abs(c) * 0.14; bodyPitch = 0.34;
      hipPitchL = s * 0.98; hipPitchR = -s * 0.98;
      kneeL = Math.max(0.15, -s * 1.25 + 0.35); kneeR = Math.max(0.15, s * 1.25 + 0.35);
      armPitchL = -s * 0.92; armPitchR = s * 0.8 - 0.15; elbowL = -1.1; elbowR = -1.0;
      torsoYaw = -s * 0.18; capePitch = 0.85 + Math.abs(s) * 0.2; hairPitch = 0.62;
    } else if (moving) {
      bodyY = Math.abs(c) * 0.05; bodyPitch = 0.06;
      hipPitchL = s * 0.56; hipPitchR = -s * 0.56;
      kneeL = Math.max(0, -s * 0.55 + 0.12); kneeR = Math.max(0, s * 0.55 + 0.12);
      armPitchL = -s * 0.48; armPitchR = s * 0.42 - 0.18; elbowL = -0.28; elbowR = -0.38;
      torsoYaw = -s * 0.08; capePitch = 0.34; hairPitch = 0.26;
    } else {
      bodyY = Math.sin(nowSec * 3.0) * 0.025;
      armPitchL = 0.08 + Math.sin(nowSec * 2.2) * 0.03;
      armPitchR = -0.22 + Math.cos(nowSec * 2.2) * 0.04;
    }

    if (pose.attackProg >= 0 && !pose.dead) {
      const swing = Math.sin(pose.attackProg * Math.PI);
      torsoYaw = -0.55 + pose.attackProg * 1.15;
      armPitchR = -1.8 + pose.attackProg * 2.4; elbowR = -0.2;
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
      this.staffOrbMat.emissiveIntensity = 2.4 + Math.sin(nowSec * 18) * 0.5;
    } else {
      this.staffOrbMat.emissiveIntensity = 1.2;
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

    const shScale = Math.max(0.55, 1 - pose.jumpZ * 0.25) * this.groundingScale;
    this.shadowDisc.scale.set(shScale, shScale, 1);

    this.shieldDome.visible = pose.defending && !pose.dead;
    if (this.shieldDome.visible) {
      this.shieldDome.rotation.y = nowSec * 1.4;
      (this.shieldDome.material as THREE.MeshBasicMaterial).opacity = 0.22 + Math.sin(nowSec * 9) * 0.05;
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
