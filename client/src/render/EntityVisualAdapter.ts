// made by alienGraphs | client/src/render/EntityVisualAdapter.ts
// Locked contract preparing StarBeings Online for Transmutor v3.0 GLB assets
// (RO_Chibi_MasterRig, 9 Socket_* nodes, Face_Decal 2x2 plane, Spring_* chains).
import { ENTITY_ANIM_STATE } from '@rpg/shared';
import { paintNoviceDirFrame } from './ProceduralCharacters.js';
import { resolveEightDirSpriteIndex, type BaseDir5 } from './SpriteDirections.js';
import { THREE } from './ThreeTypes.js';

export type VisualRenderMode = '3d' | 'pixel' | 'glb';

// Active default mode: sculpted 3D anime rig ('3d'), toggleable live to 'pixel' in Settings.
export const ACTIVE_VISUAL_MODE: VisualRenderMode = '3d';

export const TRANSMUTOR_SOCKET_NAMES = [
  'Socket_Hair',
  'Socket_HeadTop',
  'Socket_HeadMid',
  'Socket_Face',
  'Socket_WeaponR',
  'Socket_ShieldL',
  'Socket_Armor',
  'Socket_Shoes',
  'Socket_Back',
] as const;

export type TransmutorSocketName = (typeof TRANSMUTOR_SOCKET_NAMES)[number];

export interface VisualManifest {
  mode: VisualRenderMode;
  rigId: 'RO_Chibi_MasterRig';
  glbUrl?: string;
  sockets: Partial<Record<TransmutorSocketName, string | null>>;
  faceDecalUrl?: string;
  springChains?: string[];
}

export interface HeroVisualUpdateInput {
  wx: number;
  wy: number;
  jumpZ: number;
  screenDir8: number;
  moveSpeed: number;
  sprinting: boolean;
  dashing: boolean;
  defending: boolean;
  attackProg: number;
  casting: boolean;
  hurt: boolean;
  dead: boolean;
  sitting?: boolean;
}

// ===== 8-WAY CRISP PIXEL PLACEHOLDER HERO (SWAPPABLE TO GLB LATER) =====
export class PixelHeroSprite3D {
  readonly root = new THREE.Group();
  private readonly sprite: THREE.Sprite;
  private readonly shadow: THREE.Mesh;
  private readonly textureCache = new Map<string, THREE.CanvasTexture>();
  private lastKey = '';
  private walkAccum = 0;

  constructor(_isSelf: boolean) {
    const mat = new THREE.SpriteMaterial({
      transparent: true,
      alphaTest: 0.1,
      depthWrite: true,
    });
    this.sprite = new THREE.Sprite(mat);
    this.sprite.center.set(0.5, 0.08);
    this.sprite.scale.set(1.65, 2.05, 1);

    this.shadow = new THREE.Mesh(
      new THREE.CircleGeometry(0.42, 16),
      new THREE.MeshBasicMaterial({
        color: 0x0c1428,
        transparent: true,
        opacity: 0.34,
        depthWrite: false,
      }),
    );
    this.shadow.rotation.x = -Math.PI / 2;
    this.shadow.position.y = 0.03;

    this.root.add(this.shadow, this.sprite);
    this.applyFrame(0, false, ENTITY_ANIM_STATE.IDLE, 0);
  }

  private getTexture(baseDir5: BaseDir5, animState: number, frameIdx: number): THREE.CanvasTexture {
    const key = `${baseDir5}|${animState}|${frameIdx}`;
    let tex = this.textureCache.get(key);
    if (!tex) {
      const canvas = paintNoviceDirFrame(baseDir5, animState, frameIdx);
      tex = new THREE.CanvasTexture(canvas);
      tex.magFilter = THREE.NearestFilter;
      tex.minFilter = THREE.NearestFilter;
      tex.generateMipmaps = false;
      tex.colorSpace = THREE.SRGBColorSpace;
      this.textureCache.set(key, tex);
    }
    return tex;
  }

  private applyFrame(baseDir5: BaseDir5, mirrorX: boolean, animState: number, frameIdx: number): void {
    const key = `${baseDir5}|${mirrorX ? 1 : 0}|${animState}|${frameIdx}`;
    if (key === this.lastKey) return;
    this.lastKey = key;
    const tex = this.getTexture(baseDir5, animState, frameIdx);
    const mat = this.sprite.material as THREE.SpriteMaterial;
    mat.map = tex;
    mat.needsUpdate = true;
    this.sprite.scale.set(mirrorX ? -1.65 : 1.65, 2.05, 1);
  }

  update(input: HeroVisualUpdateInput, dtSec: number): void {
    this.root.position.set(input.wx, 0, input.wy);
    this.sprite.position.y = Math.max(0, input.jumpZ);
    const shadowScale = Math.max(0.55, 1 - input.jumpZ * 0.22);
    this.shadow.scale.set(shadowScale, shadowScale, 1);

    let animState: number = ENTITY_ANIM_STATE.IDLE;
    if (input.dead) animState = ENTITY_ANIM_STATE.DEAD;
    else if (input.hurt) animState = ENTITY_ANIM_STATE.HIT;
    else if (input.attackProg >= 0) animState = ENTITY_ANIM_STATE.ATTACK;
    else if (input.casting) animState = ENTITY_ANIM_STATE.CAST;
    else if (input.moveSpeed > 0.15 || input.dashing) animState = ENTITY_ANIM_STATE.WALK;

    let frameIdx = 0;
    if (animState === ENTITY_ANIM_STATE.WALK) {
      this.walkAccum += dtSec * (input.sprinting || input.dashing ? 11 : 7.5);
      frameIdx = Math.floor(this.walkAccum) & 3;
    } else {
      this.walkAccum = 0;
    }

    const res = resolveEightDirSpriteIndex(input.screenDir8);
    this.applyFrame(res.baseDir5, res.mirrorX, animState, frameIdx);

    const mat = this.sprite.material as THREE.SpriteMaterial;
    if (input.hurt) mat.color.setHex(0xffb4b4);
    else if (input.defending) mat.color.setHex(0xa8ecff);
    else mat.color.setHex(0xffffff);
  }

  dispose(): void {
    for (const tex of this.textureCache.values()) tex.dispose();
    this.textureCache.clear();
  }
}
