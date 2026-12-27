// made by alienGraphs | client/src/render/ParticleSystem3D.ts
import { THREE, createSoftGlowTexture } from './ThreeTypes.js';

const MAX_PARTICLES = 1600;

interface BurstOpts {
  x: number;
  y: number;
  z: number;
  count: number;
  speedMin: number;
  speedMax: number;
  upBias: number;
  lifeMin: number;
  lifeMax: number;
  sizeStart: number;
  sizeEnd: number;
  colorStart: number;
  colorEnd: number;
  gravity: number;
  drag: number;
  swirl?: number;
}

// ===== GPU-ACCELERATED 3D PARTICLE SYSTEM (ZERO HOT-LOOP ALLOCS) =====
export class ParticleSystem3D {
  readonly points: THREE.Points;
  private readonly geom: THREE.BufferGeometry;
  private readonly positions: Float32Array;
  private readonly colors: Float32Array;
  private readonly sizes: Float32Array;
  private readonly alphas: Float32Array;

  private readonly vx = new Float32Array(MAX_PARTICLES);
  private readonly vy = new Float32Array(MAX_PARTICLES);
  private readonly vz = new Float32Array(MAX_PARTICLES);
  private readonly age = new Float32Array(MAX_PARTICLES);
  private readonly life = new Float32Array(MAX_PARTICLES);
  private readonly s0 = new Float32Array(MAX_PARTICLES);
  private readonly s1 = new Float32Array(MAX_PARTICLES);
  private readonly r0 = new Float32Array(MAX_PARTICLES);
  private readonly g0 = new Float32Array(MAX_PARTICLES);
  private readonly b0 = new Float32Array(MAX_PARTICLES);
  private readonly r1 = new Float32Array(MAX_PARTICLES);
  private readonly g1 = new Float32Array(MAX_PARTICLES);
  private readonly b1 = new Float32Array(MAX_PARTICLES);
  private readonly grav = new Float32Array(MAX_PARTICLES);
  private readonly drag = new Float32Array(MAX_PARTICLES);
  private readonly swirl = new Float32Array(MAX_PARTICLES);

  private cursor = 0;
  private rng = 0x9e3779b9;
  private ambientTimer = 0;
  private readonly tmpColor = new THREE.Color();

  constructor(scene: THREE.Scene) {
    this.positions = new Float32Array(MAX_PARTICLES * 3);
    this.colors = new Float32Array(MAX_PARTICLES * 3);
    this.sizes = new Float32Array(MAX_PARTICLES);
    this.alphas = new Float32Array(MAX_PARTICLES);

    this.geom = new THREE.BufferGeometry();
    this.geom.setAttribute('position', new THREE.BufferAttribute(this.positions, 3));
    this.geom.setAttribute('aColor', new THREE.BufferAttribute(this.colors, 3));
    this.geom.setAttribute('aSize', new THREE.BufferAttribute(this.sizes, 1));
    this.geom.setAttribute('aAlpha', new THREE.BufferAttribute(this.alphas, 1));

    const mat = new THREE.ShaderMaterial({
      uniforms: {
        uMap: { value: createSoftGlowTexture() },
        uScale: { value: 420.0 },
      },
      vertexShader: `
        attribute vec3 aColor;
        attribute float aSize;
        attribute float aAlpha;
        varying vec3 vColor;
        varying float vAlpha;
        uniform float uScale;
        void main() {
          vColor = aColor;
          vAlpha = aAlpha;
          vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
          gl_PointSize = clamp(aSize * (uScale / max(1.0, -mvPos.z)), 1.0, 96.0);
          gl_Position = projectionMatrix * mvPos;
        }
      `,
      fragmentShader: `
        uniform sampler2D uMap;
        varying vec3 vColor;
        varying float vAlpha;
        void main() {
          if (vAlpha <= 0.01) discard;
          vec4 tex = texture2D(uMap, gl_PointCoord);
          gl_FragColor = vec4(vColor, tex.a * vAlpha);
        }
      `,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });

    this.points = new THREE.Points(this.geom, mat);
    this.points.frustumCulled = false;
    scene.add(this.points);
  }

  private rand(): number {
    let x = this.rng >>> 0;
    x ^= x << 13; x ^= x >>> 17; x ^= x << 5;
    this.rng = x >>> 0;
    return (this.rng & 0xffff) / 65536;
  }

  private spawn(
    x: number, y: number, z: number,
    vx: number, vy: number, vz: number,
    lifeSec: number, sizeStart: number, sizeEnd: number,
    c0: THREE.Color, c1: THREE.Color,
    gravity: number, dragVal: number, swirlVal = 0,
  ): void {
    const i = this.cursor;
    this.cursor = (this.cursor + 1) % MAX_PARTICLES;
    const i3 = i * 3;
    this.positions[i3] = x;
    this.positions[i3 + 1] = y;
    this.positions[i3 + 2] = z;
    this.vx[i] = vx; this.vy[i] = vy; this.vz[i] = vz;
    this.age[i] = 0; this.life[i] = lifeSec;
    this.s0[i] = sizeStart; this.s1[i] = sizeEnd;
    this.r0[i] = c0.r; this.g0[i] = c0.g; this.b0[i] = c0.b;
    this.r1[i] = c1.r; this.g1[i] = c1.g; this.b1[i] = c1.b;
    this.grav[i] = gravity; this.drag[i] = dragVal; this.swirl[i] = swirlVal;
    this.colors[i3] = c0.r; this.colors[i3 + 1] = c0.g; this.colors[i3 + 2] = c0.b;
    this.sizes[i] = sizeStart; this.alphas[i] = 1;
  }

  private burst(o: BurstOpts): void {
    const c0 = new THREE.Color(o.colorStart);
    const c1 = new THREE.Color(o.colorEnd);
    for (let k = 0; k < o.count; k++) {
      const ang = this.rand() * Math.PI * 2;
      const spd = o.speedMin + this.rand() * (o.speedMax - o.speedMin);
      const lifeSec = o.lifeMin + this.rand() * (o.lifeMax - o.lifeMin);
      this.spawn(
        o.x + (this.rand() - 0.5) * 0.25,
        o.y + this.rand() * 0.15,
        o.z + (this.rand() - 0.5) * 0.25,
        Math.cos(ang) * spd,
        o.upBias + this.rand() * spd * 0.75,
        Math.sin(ang) * spd,
        lifeSec, o.sizeStart, o.sizeEnd, c0, c1, o.gravity, o.drag, o.swirl ?? 0,
      );
    }
  }

  // ===== PRESET EMITTERS =====
  emitFootDust(wx: number, wy: number, isRun: boolean): void {
    this.burst({
      x: wx, y: 0.08, z: wy,
      count: isRun ? 6 : 3,
      speedMin: isRun ? 0.5 : 0.25,
      speedMax: isRun ? 1.5 : 0.75,
      upBias: isRun ? 0.9 : 0.5,
      lifeMin: 0.28, lifeMax: 0.52,
      sizeStart: isRun ? 0.34 : 0.24,
      sizeEnd: isRun ? 0.78 : 0.55,
      colorStart: 0xbfd4f0, colorEnd: 0x566480,
      gravity: 0.3, drag: 3.4,
    });
  }

  emitJumpDust(wx: number, wy: number): void {
    this.burst({
      x: wx, y: 0.08, z: wy, count: 10,
      speedMin: 0.9, speedMax: 2.2, upBias: 0.6,
      lifeMin: 0.32, lifeMax: 0.58,
      sizeStart: 0.36, sizeEnd: 0.85,
      colorStart: 0xd8ebff, colorEnd: 0x5f7194,
      gravity: 0.4, drag: 3.2,
    });
  }

  emitDashTrail(wx: number, wy: number): void {
    this.burst({
      x: wx, y: 0.7, z: wy, count: 14,
      speedMin: 0.6, speedMax: 2.4, upBias: 0.5,
      lifeMin: 0.25, lifeMax: 0.5,
      sizeStart: 0.45, sizeEnd: 0.08,
      colorStart: 0x7ef7ff, colorEnd: 0x9b5cff,
      gravity: -0.2, drag: 2.5,
    });
  }

  emitFireBurst(wx: number, wy: number, big = false): void {
    this.burst({
      x: wx, y: 0.45, z: wy, count: big ? 60 : 36,
      speedMin: 1.4, speedMax: big ? 6.4 : 4.6, upBias: big ? 3.5 : 2.5,
      lifeMin: 0.65, lifeMax: 1.35,
      sizeStart: big ? 1.35 : 0.95, sizeEnd: 0.14,
      colorStart: 0xfff3a8, colorEnd: 0xff3b0e,
      gravity: -2.2, drag: 1.6,
    });
  }

  emitFrostBurst(wx: number, wy: number): void {
    this.burst({
      x: wx, y: 0.5, z: wy, count: 34,
      speedMin: 1.0, speedMax: 4.4, upBias: 1.8,
      lifeMin: 0.6, lifeMax: 1.25,
      sizeStart: 0.85, sizeEnd: 0.12,
      colorStart: 0xe6fbff, colorEnd: 0x2698ff,
      gravity: 2.5, drag: 1.8,
    });
  }

  emitLightningSparks(wx: number, wy: number): void {
    this.burst({
      x: wx, y: 0.65, z: wy, count: 34,
      speedMin: 2.6, speedMax: 7.4, upBias: 2.4,
      lifeMin: 0.4, lifeMax: 0.85,
      sizeStart: 0.72, sizeEnd: 0.08,
      colorStart: 0xffffd8, colorEnd: 0x4cc9ff,
      gravity: 6.5, drag: 1.3,
    });
  }

  emitVoidVortex(wx: number, wy: number): void {
    this.burst({
      x: wx, y: 0.55, z: wy, count: 44,
      speedMin: 0.8, speedMax: 3.6, upBias: 1.2,
      lifeMin: 0.75, lifeMax: 1.4,
      sizeStart: 0.95, sizeEnd: 0.1,
      colorStart: 0xf0c4ff, colorEnd: 0x6c24ff,
      gravity: -0.4, drag: 1.2, swirl: 5.5,
    });
  }

  emitHealAura(wx: number, wy: number): void {
    this.burst({
      x: wx, y: 0.25, z: wy, count: 24,
      speedMin: 0.4, speedMax: 1.6, upBias: 2.8,
      lifeMin: 0.55, lifeMax: 1.15,
      sizeStart: 0.42, sizeEnd: 0.08,
      colorStart: 0xc4ffdc, colorEnd: 0x22e088,
      gravity: -1.4, drag: 1.5, swirl: 2.8,
    });
  }

  emitHitSparks(wx: number, wy: number, isCrit: boolean): void {
    this.burst({
      x: wx, y: 0.75, z: wy, count: isCrit ? 20 : 10,
      speedMin: 2.2, speedMax: isCrit ? 6.0 : 4.0, upBias: 1.8,
      lifeMin: 0.16, lifeMax: 0.34,
      sizeStart: isCrit ? 0.52 : 0.36, sizeEnd: 0.05,
      colorStart: isCrit ? 0xfff08a : 0xffffff,
      colorEnd: isCrit ? 0xff4a4a : 0x6ef0ff,
      gravity: 6.5, drag: 2.2,
    });
  }

  emitDeathBurst(wx: number, wy: number): void {
    this.burst({
      x: wx, y: 0.6, z: wy, count: 24,
      speedMin: 1.2, speedMax: 4.0, upBias: 2.6,
      lifeMin: 0.4, lifeMax: 0.85,
      sizeStart: 0.55, sizeEnd: 0.08,
      colorStart: 0xf5c8ff, colorEnd: 0x8f3eff,
      gravity: 3.5, drag: 2.0,
    });
  }

  emitChestBurst(wx: number, wy: number): void {
    this.burst({
      x: wx, y: 0.6, z: wy, count: 30,
      speedMin: 1.2, speedMax: 4.5, upBias: 3.6,
      lifeMin: 0.55, lifeMax: 1.15,
      sizeStart: 0.52, sizeEnd: 0.08,
      colorStart: 0xfff8bd, colorEnd: 0xffa824,
      gravity: 3.8, drag: 1.6,
    });
  }

  emitTrailPoint(x: number, y: number, z: number, hex: number, size = 0.4): void {
    this.tmpColor.setHex(hex);
    this.spawn(
      x + (this.rand() - 0.5) * 0.12, y + (this.rand() - 0.5) * 0.12, z + (this.rand() - 0.5) * 0.12,
      (this.rand() - 0.5) * 0.6, (this.rand() - 0.2) * 0.6, (this.rand() - 0.5) * 0.6,
      0.22 + this.rand() * 0.18, size, 0.04, this.tmpColor, this.tmpColor, 0, 2.2,
    );
  }

  // ===== FIXED-MEMORY PHYSICS UPDATE =====
  update(dtSec: number, focusX: number, focusY: number, mapId: number, viewportH: number): void {
    const mat = this.points.material as THREE.ShaderMaterial;
    if (mat.uniforms?.uScale) mat.uniforms.uScale.value = Math.max(300, viewportH * 0.95);

    this.ambientTimer += dtSec;
    if (this.ambientTimer >= 0.11) {
      this.ambientTimer = 0;
      const col = mapId === 2 ? 0xc480ff : 0x7ef5ff;
      this.tmpColor.setHex(col);
      this.spawn(
        focusX + (this.rand() - 0.5) * 24,
        0.5 + this.rand() * 3.8,
        focusY + (this.rand() - 0.5) * 24,
        (this.rand() - 0.5) * 0.3,
        0.18 + this.rand() * 0.25,
        (this.rand() - 0.5) * 0.3,
        2.2 + this.rand() * 1.4,
        0.22, 0.04, this.tmpColor, this.tmpColor, 0, 0.4, 0.4,
      );
    }

    for (let i = 0; i < MAX_PARTICLES; i++) {
      const lifeVal = this.life[i] ?? 0;
      if (lifeVal <= 0) {
        this.alphas[i] = 0;
        continue;
      }
      const nextAge = (this.age[i] ?? 0) + dtSec;
      if (nextAge >= lifeVal) {
        this.life[i] = 0;
        this.alphas[i] = 0;
        continue;
      }
      this.age[i] = nextAge;
      const t = nextAge / lifeVal;
      const invT = 1 - t;
      const i3 = i * 3;
      const dampVal = Math.max(0, 1 - (this.drag[i] ?? 0) * dtSec);
      let vx = (this.vx[i] ?? 0) * dampVal;
      let vy = ((this.vy[i] ?? 0) - (this.grav[i] ?? 0) * dtSec) * dampVal;
      let vz = (this.vz[i] ?? 0) * dampVal;
      const sw = this.swirl[i] ?? 0;
      if (sw !== 0) {
        const rx = -vz;
        const rz = vx;
        vx += rx * sw * dtSec * 0.25;
        vz += rz * sw * dtSec * 0.25;
      }
      this.vx[i] = vx; this.vy[i] = vy; this.vz[i] = vz;
      this.positions[i3] = (this.positions[i3] ?? 0) + vx * dtSec;
      this.positions[i3 + 1] = Math.max(0.03, (this.positions[i3 + 1] ?? 0) + vy * dtSec);
      this.positions[i3 + 2] = (this.positions[i3 + 2] ?? 0) + vz * dtSec;

      this.colors[i3] = (this.r0[i] ?? 1) * invT + (this.r1[i] ?? 1) * t;
      this.colors[i3 + 1] = (this.g0[i] ?? 1) * invT + (this.g1[i] ?? 1) * t;
      this.colors[i3 + 2] = (this.b0[i] ?? 1) * invT + (this.b1[i] ?? 1) * t;
      this.sizes[i] = (this.s0[i] ?? 0.3) * invT + (this.s1[i] ?? 0.05) * t;
      this.alphas[i] = t < 0.14 ? t / 0.14 : (1 - t) / 0.86;
    }
    this.geom.attributes.position!.needsUpdate = true;
    this.geom.attributes.aColor!.needsUpdate = true;
    this.geom.attributes.aSize!.needsUpdate = true;
    this.geom.attributes.aAlpha!.needsUpdate = true;
  }
}
