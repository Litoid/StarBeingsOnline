// made by alienGraphs | client/src/render/RenderPipeline3D.ts
// HDR Half-Float render target + DepthTexture + LEVEL >= 6 half-res separable HDR bloom & ACES/Neutral filmic pass.
import {
  BLOOM_BLUR_FRAG,
  BLOOM_PREFILTER_FRAG,
  FINAL_COMPOSITE_FRAG,
  FULLSCREEN_VERT,
} from './BloomShaders.js';
import type { GraphicsState } from './GraphicsConfig.js';
import { THREE } from './ThreeTypes.js';

export interface RenderTelemetry {
  calls: number;
  triangles: number;
  points: number;
  lines: number;
  hdrActive: boolean;
  bloomActive: boolean;
  level: number;
  mood: string;
  heroMode: string;
  fastMode: boolean;
}

// ===== HDR HALF-FLOAT RENDER PIPELINE WITH LEVEL >= 6 SELECTIVE BLOOM =====
export class RenderPipeline3D {
  readonly hdrSupported: boolean;
  private readonly renderer: THREE.WebGLRenderer;
  private hdrTarget: THREE.WebGLRenderTarget | null = null;
  private bloomTargetA: THREE.WebGLRenderTarget | null = null;
  private bloomTargetB: THREE.WebGLRenderTarget | null = null;
  private depthTexture: THREE.DepthTexture | null = null;

  private readonly postScene: THREE.Scene;
  private readonly postCamera: THREE.OrthographicCamera;
  private readonly quadGeo: THREE.PlaneGeometry;
  private readonly quadMesh: THREE.Mesh;
  private readonly prefilterMat: THREE.ShaderMaterial;
  private readonly blurMat: THREE.ShaderMaterial;
  private readonly finalMat: THREE.ShaderMaterial;

  private targetW = 1;
  private targetH = 1;
  private bloomW = 1;
  private bloomH = 1;
  private bloomQuarterRes = false;
  private lastCalls = 0;
  private lastTriangles = 0;
  private lastPoints = 0;
  private lastLines = 0;
  private lastBloomActive = false;

  constructor(renderer: THREE.WebGLRenderer) {
    this.renderer = renderer;
    const gl = renderer.getContext();
    const isWebGL2 = typeof WebGL2RenderingContext !== 'undefined' && gl instanceof WebGL2RenderingContext;
    const hasHalfFloatExt = isWebGL2
      ? !!gl.getExtension('EXT_color_buffer_float') || !!gl.getExtension('EXT_color_buffer_half_float')
      : !!gl.getExtension('OES_texture_half_float');
    this.hdrSupported = isWebGL2 && hasHalfFloatExt;

    this.postScene = new THREE.Scene();
    this.postCamera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    this.quadGeo = new THREE.PlaneGeometry(2, 2);

    this.prefilterMat = new THREE.ShaderMaterial({
      uniforms: {
        uSourceTex: { value: null },
        uThreshold: { value: 0.88 },
        uKnee: { value: 0.35 },
      },
      vertexShader: FULLSCREEN_VERT,
      fragmentShader: BLOOM_PREFILTER_FRAG,
      depthTest: false,
      depthWrite: false,
      toneMapped: false,
    });

    this.blurMat = new THREE.ShaderMaterial({
      uniforms: {
        uSourceTex: { value: null },
        uTexelStep: { value: new THREE.Vector2(1 / 64, 0) },
      },
      vertexShader: FULLSCREEN_VERT,
      fragmentShader: BLOOM_BLUR_FRAG,
      depthTest: false,
      depthWrite: false,
      toneMapped: false,
    });

    this.finalMat = new THREE.ShaderMaterial({
      uniforms: {
        uColorTex: { value: null },
        uBloomTex: { value: null },
        uExposure: { value: 1.04 },
        uBloomStrength: { value: 0.0 },
        uUseFilmic: { value: 0 },
      },
      vertexShader: FULLSCREEN_VERT,
      fragmentShader: FINAL_COMPOSITE_FRAG,
      depthTest: false,
      depthWrite: false,
      toneMapped: false,
    });

    this.quadMesh = new THREE.Mesh(this.quadGeo, this.finalMat);
    this.quadMesh.frustumCulled = false;
    this.postScene.add(this.quadMesh);

    if (this.hdrSupported) {
      this.createTargets(64, 64, false);
    }
  }

  private createTargets(pixelW: number, pixelH: number, quarterBloom: boolean): void {
    this.hdrTarget?.dispose();
    this.bloomTargetA?.dispose();
    this.bloomTargetB?.dispose();
    this.depthTexture?.dispose();

    const w = Math.max(1, Math.floor(pixelW));
    const h = Math.max(1, Math.floor(pixelH));
    this.targetW = w;
    this.targetH = h;
    this.bloomQuarterRes = quarterBloom;

    const div = quarterBloom ? 4 : 2;
    this.bloomW = Math.max(1, Math.floor(w / div));
    this.bloomH = Math.max(1, Math.floor(h / div));

    this.depthTexture = new THREE.DepthTexture(w, h);
    this.depthTexture.type = THREE.UnsignedIntType;

    this.hdrTarget = new THREE.WebGLRenderTarget(w, h, {
      type: THREE.HalfFloatType,
      format: THREE.RGBAFormat,
      minFilter: THREE.LinearFilter,
      magFilter: THREE.LinearFilter,
      depthBuffer: true,
      stencilBuffer: false,
      depthTexture: this.depthTexture,
    });

    const bloomOpts: THREE.RenderTargetOptions = {
      type: THREE.HalfFloatType,
      format: THREE.RGBAFormat,
      minFilter: THREE.LinearFilter,
      magFilter: THREE.LinearFilter,
      depthBuffer: false,
      stencilBuffer: false,
    };
    this.bloomTargetA = new THREE.WebGLRenderTarget(this.bloomW, this.bloomH, bloomOpts);
    this.bloomTargetB = new THREE.WebGLRenderTarget(this.bloomW, this.bloomH, bloomOpts);

    this.prefilterMat.uniforms.uSourceTex!.value = this.hdrTarget.texture;
    this.finalMat.uniforms.uColorTex!.value = this.hdrTarget.texture;
    this.finalMat.uniforms.uBloomTex!.value = this.bloomTargetA.texture;
  }

  setSize(cssWidth: number, cssHeight: number, dpr: number, fastMode = false): void {
    const pixelW = Math.max(1, Math.floor(cssWidth * dpr));
    const pixelH = Math.max(1, Math.floor(cssHeight * dpr));
    if (!this.hdrSupported) return;
    if (!this.hdrTarget || pixelW !== this.targetW || pixelH !== this.targetH || fastMode !== this.bloomQuarterRes) {
      this.createTargets(pixelW, pixelH, fastMode);
    }
  }

  getDepthTexture(): THREE.DepthTexture | null {
    return this.depthTexture;
  }

  render(scene: THREE.Scene, camera: THREE.Camera, gfx: Readonly<GraphicsState>): void {
    if (!this.hdrSupported || !this.hdrTarget) {
      this.lastBloomActive = false;
      this.renderer.setRenderTarget(null);
      this.renderer.render(scene, camera);
      const r = this.renderer.info.render;
      this.lastCalls = r.calls;
      this.lastTriangles = r.triangles;
      this.lastPoints = r.points;
      this.lastLines = r.lines;
      return;
    }

    const prevTone = this.renderer.toneMapping;
    this.renderer.toneMapping = THREE.NoToneMapping;
    this.renderer.setRenderTarget(this.hdrTarget);
    this.renderer.clear(true, true, false);
    this.renderer.render(scene, camera);

    const r = this.renderer.info.render;
    this.lastCalls = r.calls;
    this.lastTriangles = r.triangles;
    this.lastPoints = r.points;
    this.lastLines = r.lines;

    const useBloom = gfx.level >= 6 && this.bloomTargetA !== null && this.bloomTargetB !== null;
    this.lastBloomActive = useBloom;

    if (useBloom) {
      // 1. Bright-pass prefilter into half/quarter-res target A
      this.prefilterMat.uniforms.uThreshold!.value = gfx.mood === 'night' ? 0.78 : gfx.mood === 'evening' ? 0.84 : 0.9;
      this.quadMesh.material = this.prefilterMat;
      this.renderer.setRenderTarget(this.bloomTargetA);
      this.renderer.render(this.postScene, this.postCamera);

      // 2. Separable horizontal Gaussian blur (A -> B)
      this.blurMat.uniforms.uSourceTex!.value = this.bloomTargetA!.texture;
      (this.blurMat.uniforms.uTexelStep!.value as THREE.Vector2).set(1.35 / this.bloomW, 0);
      this.quadMesh.material = this.blurMat;
      this.renderer.setRenderTarget(this.bloomTargetB);
      this.renderer.render(this.postScene, this.postCamera);

      // 3. Separable vertical Gaussian blur (B -> A)
      this.blurMat.uniforms.uSourceTex!.value = this.bloomTargetB!.texture;
      (this.blurMat.uniforms.uTexelStep!.value as THREE.Vector2).set(0, 1.35 / this.bloomH);
      this.renderer.setRenderTarget(this.bloomTargetA);
      this.renderer.render(this.postScene, this.postCamera);

      const moodStrength = gfx.mood === 'night' ? 0.56 : gfx.mood === 'evening' ? 0.46 : 0.34;
      this.finalMat.uniforms.uBloomStrength!.value = gfx.fastMode ? moodStrength * 0.8 : moodStrength;
      this.finalMat.uniforms.uExposure!.value = gfx.mood === 'night' ? 1.14 : gfx.mood === 'evening' ? 1.09 : 1.06;
      this.finalMat.uniforms.uUseFilmic!.value = 1;
    } else {
      // LEVEL 0-5 unchanged: single linear display blit (0 bloom, 0 filmic shift)
      this.finalMat.uniforms.uBloomStrength!.value = 0.0;
      this.finalMat.uniforms.uExposure!.value = 1.04;
      this.finalMat.uniforms.uUseFilmic!.value = 0;
    }

    this.quadMesh.material = this.finalMat;
    this.renderer.setRenderTarget(null);
    this.renderer.render(this.postScene, this.postCamera);
    this.renderer.toneMapping = prevTone;
  }

  getTelemetry(gfx: Readonly<GraphicsState>): RenderTelemetry {
    return {
      calls: this.lastCalls,
      triangles: this.lastTriangles,
      points: this.lastPoints,
      lines: this.lastLines,
      hdrActive: this.hdrSupported && this.hdrTarget !== null,
      bloomActive: this.lastBloomActive,
      level: gfx.level,
      mood: gfx.mood,
      heroMode: gfx.heroMode,
      fastMode: gfx.fastMode,
    };
  }

  dispose(): void {
    this.hdrTarget?.dispose();
    this.bloomTargetA?.dispose();
    this.bloomTargetB?.dispose();
    this.depthTexture?.dispose();
    this.quadGeo.dispose();
    this.prefilterMat.dispose();
    this.blurMat.dispose();
    this.finalMat.dispose();
  }
}
