// made by alienGraphs | client/src/render/BloomShaders.ts
// LEVEL >= 6 half-res separable HDR bloom prefilter, 9-tap Gaussian blur, and ACES/Neutral filmic composite shaders.

// ===== SHARED FULLSCREEN QUAD VERTEX SHADER =====
export const FULLSCREEN_VERT = `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = vec4(position.xy, 0.0, 1.0);
  }
`;

// ===== HDR BRIGHT-PASS PREFILTER WITH SOFT KNEE =====
export const BLOOM_PREFILTER_FRAG = `
  uniform sampler2D uSourceTex;
  uniform float uThreshold;
  uniform float uKnee;
  varying vec2 vUv;

  void main() {
    vec3 col = min(texture2D(uSourceTex, vUv).rgb, vec3(6.0));
    float br = max(col.r, max(col.g, col.b));
    float rq = clamp(br - uThreshold + uKnee, 0.0, 2.0 * uKnee);
    rq = (rq * rq) / max(4.0 * uKnee, 0.0001);
    float contrib = max(rq, br - uThreshold) / max(br, 0.0001);
    gl_FragColor = vec4(col * contrib, 1.0);
  }
`;

// ===== 9-TAP SEPARABLE GAUSSIAN BLUR =====
export const BLOOM_BLUR_FRAG = `
  uniform sampler2D uSourceTex;
  uniform vec2 uTexelStep;
  varying vec2 vUv;

  void main() {
    vec3 sum = texture2D(uSourceTex, vUv).rgb * 0.227027;
    sum += texture2D(uSourceTex, vUv + uTexelStep * 1.384615).rgb * 0.316216;
    sum += texture2D(uSourceTex, vUv - uTexelStep * 1.384615).rgb * 0.316216;
    sum += texture2D(uSourceTex, vUv + uTexelStep * 3.230769).rgb * 0.070270;
    sum += texture2D(uSourceTex, vUv - uTexelStep * 3.230769).rgb * 0.070270;
    gl_FragColor = vec4(sum, 1.0);
  }
`;

// ===== FINAL HDR COMPOSITE + CALIBRATED ACES / NEUTRAL FILMIC OUTPUT =====
export const FINAL_COMPOSITE_FRAG = `
  uniform sampler2D uColorTex;
  uniform sampler2D uBloomTex;
  uniform float uExposure;
  uniform float uBloomStrength;
  uniform int uUseFilmic;
  varying vec2 vUv;

  vec3 acesFilmic(vec3 x) {
    const float a = 2.51;
    const float b = 0.03;
    const float c = 2.43;
    const float d = 0.59;
    const float e = 0.14;
    return clamp((x * (a * x + b)) / (x * (c * x + d) + e), 0.0, 1.0);
  }

  vec3 pbrNeutral(vec3 color) {
    const float startCompression = 0.78;
    const float desaturation = 0.14;
    float x = min(color.r, min(color.g, color.b));
    float offset = x < 0.08 ? x - 6.25 * x * x : 0.04;
    color -= offset;
    float peak = max(color.r, max(color.g, color.b));
    if (peak < startCompression) return clamp(color, 0.0, 1.0);
    float d = 1.0 - startCompression;
    float newPeak = 1.0 - d * d / (peak + d - startCompression);
    color *= newPeak / max(peak, 0.0001);
    float g = 1.0 - 1.0 / (desaturation * (peak - newPeak) + 1.0);
    return clamp(mix(color, vec3(newPeak), g), 0.0, 1.0);
  }

  vec3 linearToSrgb(vec3 c) {
    vec3 low = c * 12.92;
    vec3 high = 1.055 * pow(max(c, vec3(0.0)), vec3(1.0 / 2.4)) - 0.055;
    return mix(low, high, step(vec3(0.0031308), c));
  }

  void main() {
    vec3 hdr = texture2D(uColorTex, vUv).rgb;
    if (uBloomStrength > 0.001) {
      hdr += texture2D(uBloomTex, vUv).rgb * uBloomStrength;
    }
    vec3 col = hdr * uExposure;
    if (uUseFilmic == 1) {
      // Calibrated ACES + Khronos Neutral blend preserves vibrant stylized hues while rolling off HDR peaks
      vec3 neutral = pbrNeutral(col);
      vec3 aces = acesFilmic(col * 0.92);
      col = mix(neutral, aces, 0.42);
    } else {
      col = clamp(col, 0.0, 1.0);
    }
    gl_FragColor = vec4(linearToSrgb(col), 1.0);
  }
`;
