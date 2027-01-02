// made by alienGraphs | client/src/render/RenderPipeline3D.ts
// HDR Half-Float render target + DepthTexture + single final display tone-map pass.
import type { GraphicsState } from './GraphicsConfig.js';
import { THREE } from './ThreeTypes.js';

export interface RenderTelemetry {
  calls: number;
  triangles: number;
  points: number;
  lines: number;
  hdrActive: boolean;
  level: number;
  mood: string;
  heroMode: string;
  fastMode: boolean;
}

// ===== SINGLE-PASS HDR DISPLAY BLIT SHADER =====
const FINAL_VERT = `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = vec4(position.xy, 0.0, 1.0);
  }
`;

const FINAL_FRAG = `
  uniform sampler2D uColorTex;
  uniform float uExposure;
  uniform int uUseAces;
  varying vec2 vUv;

  vec3 acesFilmic(vec3 x) {
    const float a = 2.51;
    const float b = 0.03;
    const float c = 2.43;
    const float d = 0.59;
    const float e = 0.14;
    return clamp((x * (a * x + b)) / (x * (c * x + d) + e), 0.0, 1.0);
  }

  vec3 linearToSrgb(vec3 c) {
    vec3 low = c * 12.92;
    vec3 high = 1.055 * pow(max(c, vec3(0.0)), vec3(1.0 / 2.4)) - 0.055;
    return mix(low, high, step(vec3(0.0031308), c));
  }

  void main() {
    vec4 sampleCol = texture2D(uColorTex, vUv);
    vec3 col = sampleCol.rgb * uExposure;
    if (uUseAces == 1) {
      col = acesFilmic(col);
    } else {
      col = clamp(col, 0.0, 1.0);
    }
    gl_FragColor = vec4(linearToSrgb(col), 1.0);
  }
`;

// ===== HDR HALF-FLOAT RENDER PIPELINE =====
export class RenderPipeline3D {
  readonly hdrSupported: boolean;
  private readonly renderer: THREE.WebGLRenderer;
  private hdrTarget: THREE.WebGLRenderTarget | null = null;
  private depthTexture: THREE.DepthTexture | null = null;
  private readonly postScene: THREE.Scene;
  private readonly postCamera: THREE.OrthographicCamera;
  private readonly finalMat: THREE.ShaderMaterial;
  private readonly finalQuad: THREE.Mesh;
  private targetW = 1;
  private targetH = 1;
  private lastCalls = 0;
  private lastTriangles = 0;
  private lastPoints = 0;
  private lastLines = 0;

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
    this.finalMat = new THREE.ShaderMaterial({
      uniforms: {
        uColorTex: { value: null },
        uExposure: { value: 1.04 },
        uUseAces: { value: 0 },
      },
      vertexShader: FINAL_VERT,
      fragmentShader: FINAL_FRAG,
      depthTest: false,
      depthWrite: false,
      toneMapped: false,
    });
    this.finalQuad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.finalMat);
    this.finalQuad.frustumCulled = false;
    this.postScene.add(this.finalQuad);

    if (this.hdrSupported) {
      this.createHdrTarget(64, 64);
    }
  }

  private createHdrTarget(pixelW: number, pixelH: number): void {
    this.hdrTarget?.dispose();
    this.depthTexture?.dispose();

    const w = Math.max(1, Math.floor(pixelW));
    const h = Math.max(1, Math.floor(pixelH));
    this.targetW = w;
    this.targetH = h;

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
    this.finalMat.uniforms.uColorTex!.value = this.hdrTarget.texture;
  }

  setSize(cssWidth: number, cssHeight: number, dpr: number): void {
    const pixelW = Math.max(1, Math.floor(cssWidth * dpr));
    const pixelH = Math.max(1, Math.floor(cssHeight * dpr));
    if (!this.hdrSupported) return;
    if (!this.hdrTarget || pixelW !== this.targetW || pixelH !== this.targetH) {
      this.createHdrTarget(pixelW, pixelH);
    }
  }

  getDepthTexture(): THREE.DepthTexture | null {
    return this.depthTexture;
  }

  render(scene: THREE.Scene, camera: THREE.Camera, gfx: Readonly<GraphicsState>): void {
    // At LEVEL 0 with HDR supported: render into HalfFloat HDR buffer + single linear display blit
    if (!this.hdrSupported || !this.hdrTarget) {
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

    this.finalMat.uniforms.uExposure!.value = 1.04;
    this.finalMat.uniforms.uUseAces!.value = gfx.level >= 9 ? 1 : 0;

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
      level: gfx.level,
      mood: gfx.mood,
      heroMode: gfx.heroMode,
      fastMode: gfx.fastMode,
    };
  }

  dispose(): void {
    this.hdrTarget?.dispose();
    this.depthTexture?.dispose();
    this.finalQuad.geometry.dispose();
    this.finalMat.dispose();
  }
}
