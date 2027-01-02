// made by alienGraphs | client/src/render/WorldAtmosphere3D.ts
// LEVEL 3 One Key Light + texel-snapped shadows (2048/1024), cached PMREM Sky IBL, horizon height fog & Day/Eve/Night moods.
import { MAP_ID } from '@rpg/shared';
import type { LightingMood } from './GraphicsConfig.js';
import { THREE } from './ThreeTypes.js';
import type { SkyDomeHandle } from './ToonMaterials.js';

export interface MoodAtmospherePreset {
  zenithHex: number;
  midHex: number;
  horizonHex: number;
  cloudHex: number;
  cloudAlpha: number;
  stars: number;
  fogDensity: number;
  keyColor: number;
  keyIntensity: number;
  sunDir: readonly [number, number, number];
  hemiSky: number;
  hemiGround: number;
  hemiIntensity: number;
  envIntensity: number;
  lanternIntensity: number;
  heroLightIntensity: number;
}

// ===== PER-ZONE x MOOD ATMOSPHERE PRESETS =====
export function getMoodPreset(mapId: number, mood: LightingMood): MoodAtmospherePreset {
  if (mapId === MAP_ID.VOID_VAULT) {
    if (mood === 'evening') {
      return {
        zenithHex: 0x1c1038, midHex: 0x45226e, horizonHex: 0x7a3d7a,
        cloudHex: 0xd494ff, cloudAlpha: 0.24, stars: 0.78, fogDensity: 0.0115,
        keyColor: 0xe6b8ff, keyIntensity: 1.55, sunDir: [18, 18, 14],
        hemiSky: 0xa480e8, hemiGround: 0x352254, hemiIntensity: 0.35, envIntensity: 0.72,
        lanternIntensity: 1.4, heroLightIntensity: 0.65,
      };
    }
    if (mood === 'night') {
      return {
        zenithHex: 0x0c071e, midHex: 0x221448, horizonHex: 0x3d246e,
        cloudHex: 0x8f68cc, cloudAlpha: 0.18, stars: 0.98, fogDensity: 0.013,
        keyColor: 0x9fa8ff, keyIntensity: 1.25, sunDir: [-14, 24, 16],
        hemiSky: 0x7068c8, hemiGround: 0x201538, hemiIntensity: 0.28, envIntensity: 0.62,
        lanternIntensity: 1.75, heroLightIntensity: 0.85,
      };
    }
    return {
      zenithHex: 0x241448, midHex: 0x4b2b88, horizonHex: 0x714bb0,
      cloudHex: 0xc59eff, cloudAlpha: 0.24, stars: 0.85, fogDensity: 0.0105,
      keyColor: 0xe0d4ff, keyIntensity: 1.75, sunDir: [16, 26, 12],
      hemiSky: 0xb8a2ff, hemiGround: 0x3f3062, hemiIntensity: 0.42, envIntensity: 0.78,
      lanternIntensity: 1.2, heroLightIntensity: 0.5,
    };
  }

  if (mapId === MAP_ID.NEBULA_OUTPOST) {
    if (mood === 'evening') {
      return {
        zenithHex: 0x23336e, midHex: 0x885c9e, horizonHex: 0xf7a47c,
        cloudHex: 0xffd0b0, cloudAlpha: 0.38, stars: 0.45, fogDensity: 0.0095,
        keyColor: 0xffb37a, keyIntensity: 2.05, sunDir: [24, 14, 14],
        hemiSky: 0xe2a8c8, hemiGround: 0x4b3b52, hemiIntensity: 0.34, envIntensity: 0.8,
        lanternIntensity: 1.45, heroLightIntensity: 0.25,
      };
    }
    if (mood === 'night') {
      return {
        zenithHex: 0x0a1430, midHex: 0x173157, horizonHex: 0x2a5478,
        cloudHex: 0x6ea8cc, cloudAlpha: 0.22, stars: 0.94, fogDensity: 0.011,
        keyColor: 0x9cd0ff, keyIntensity: 1.35, sunDir: [-16, 24, 14],
        hemiSky: 0x6ea2d8, hemiGround: 0x1c3042, hemiIntensity: 0.26, envIntensity: 0.65,
        lanternIntensity: 1.85, heroLightIntensity: 0.45,
      };
    }
    return {
      zenithHex: 0x2d62ad, midHex: 0x69c8dc, horizonHex: 0xdff2f7,
      cloudHex: 0xf0fbff, cloudAlpha: 0.36, stars: 0.25, fogDensity: 0.0072,
      keyColor: 0xfff1d8, keyIntensity: 2.2, sunDir: [18, 28, 12],
      hemiSky: 0xaee4ff, hemiGround: 0x4d926f, hemiIntensity: 0.38, envIntensity: 0.85,
      lanternIntensity: 0.35, heroLightIntensity: 0.0,
    };
  }

  // STARHAVEN_BASE
  if (mood === 'evening') {
    return {
      zenithHex: 0x2c4782, midHex: 0xb86e82, horizonHex: 0xffad70,
      cloudHex: 0xffd5a8, cloudAlpha: 0.44, stars: 0.35, fogDensity: 0.0088,
      keyColor: 0xffae66, keyIntensity: 2.25, sunDir: [26, 13, 14],
      hemiSky: 0xf2b494, hemiGround: 0x5c4632, hemiIntensity: 0.34, envIntensity: 0.82,
      lanternIntensity: 1.55, heroLightIntensity: 0.15,
    };
  }
  if (mood === 'night') {
    return {
      zenithHex: 0x0b132e, midHex: 0x192a54, horizonHex: 0x2c4270,
      cloudHex: 0x6f8ec2, cloudAlpha: 0.24, stars: 0.94, fogDensity: 0.0105,
      keyColor: 0xa8c8ff, keyIntensity: 1.35, sunDir: [-16, 25, 16],
      hemiSky: 0x7096d6, hemiGround: 0x202b3d, hemiIntensity: 0.28, envIntensity: 0.64,
      lanternIntensity: 1.9, heroLightIntensity: 0.35,
    };
  }
  return {
    zenithHex: 0x4ca8ff, midHex: 0x9ad9ff, horizonHex: 0xf7ebd2,
    cloudHex: 0xffffff, cloudAlpha: 0.42, stars: 0.0, fogDensity: 0.0064,
    keyColor: 0xfff4dc, keyIntensity: 2.45, sunDir: [18, 28, 12],
    hemiSky: 0xc2eaff, hemiGround: 0x6ea84f, hemiIntensity: 0.38, envIntensity: 0.88,
    lanternIntensity: 0.0, heroLightIntensity: 0.0,
  };
}

// ===== APPLY MOOD TO LIVE SKY DOME =====
export function applySkyDomeMood(sky: SkyDomeHandle, preset: MoodAtmospherePreset): void {
  sky.uniforms.uZenith.value.setHex(preset.zenithHex);
  sky.uniforms.uMid.value.setHex(preset.midHex);
  sky.uniforms.uHorizon.value.setHex(preset.horizonHex);
  sky.uniforms.uCloud.value.setHex(preset.cloudHex);
  sky.uniforms.uCloudAlpha.value = preset.cloudAlpha;
  sky.uniforms.uStars.value = preset.stars;
}

// ===== CACHED PMREM SKY IBL GENERATOR (REBUILT ONLY ON ZONE OR MOOD CHANGE) =====
export class SkyPmremCache {
  private readonly pmrem: THREE.PMREMGenerator | null;
  private readonly cache = new Map<string, THREE.WebGLRenderTarget>();
  private readonly bakeScene: THREE.Scene;
  private readonly skyMat: THREE.ShaderMaterial;

  constructor(renderer: THREE.WebGLRenderer | null) {
    this.pmrem = renderer ? new THREE.PMREMGenerator(renderer) : null;
    if (this.pmrem) this.pmrem.compileEquirectangularShader();

    this.bakeScene = new THREE.Scene();
    this.skyMat = new THREE.ShaderMaterial({
      side: THREE.BackSide,
      uniforms: {
        uZenith: { value: new THREE.Color(0x4ca8ff) },
        uMid: { value: new THREE.Color(0x9ad9ff) },
        uHorizon: { value: new THREE.Color(0xf7ebd2) },
        uGround: { value: new THREE.Color(0x6ea84f) },
      },
      vertexShader: `
        varying vec3 vDir;
        void main() {
          vDir = normalize(position);
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: `
        uniform vec3 uZenith;
        uniform vec3 uMid;
        uniform vec3 uHorizon;
        uniform vec3 uGround;
        varying vec3 vDir;
        void main() {
          float y = vDir.y;
          vec3 sky = mix(uHorizon, uMid, smoothstep(0.0, 0.35, max(y, 0.0)));
          sky = mix(sky, uZenith, smoothstep(0.3, 0.92, max(y, 0.0)));
          vec3 col = mix(uGround, sky, smoothstep(-0.18, 0.06, y));
          gl_FragColor = vec4(col, 1.0);
        }
      `,
    });
    const sphere = new THREE.Mesh(new THREE.SphereGeometry(20, 20, 14), this.skyMat);
    this.bakeScene.add(sphere);
  }

  getEnvironment(mapId: number, mood: LightingMood, preset: MoodAtmospherePreset): THREE.Texture | null {
    if (!this.pmrem) return null;
    const key = `${mapId}:${mood}`;
    let rt = this.cache.get(key);
    if (!rt) {
      this.skyMat.uniforms.uZenith!.value.setHex(preset.zenithHex);
      this.skyMat.uniforms.uMid!.value.setHex(preset.midHex);
      this.skyMat.uniforms.uHorizon!.value.setHex(preset.horizonHex);
      this.skyMat.uniforms.uGround!.value.setHex(preset.hemiGround);
      rt = this.pmrem.fromScene(this.bakeScene, 0.04);
      this.cache.set(key, rt);
    }
    return rt.texture;
  }

  dispose(): void {
    for (const rt of this.cache.values()) rt.dispose();
    this.cache.clear();
    this.skyMat.dispose();
    this.pmrem?.dispose();
  }
}

// ===== SHADOW FRUSTUM UPGRADE + TEXEL SNAPPING =====
export function configureKeyShadow(
  dirLight: THREE.DirectionalLight,
  level: number,
  fastMode: boolean,
): { frustumHalf: number; mapSize: number } {
  const isL3 = level >= 3;
  const mapSize = isL3 ? (fastMode ? 1024 : 2048) : 1024;
  const frustumHalf = isL3 ? 26 : 22;

  if (dirLight.shadow.mapSize.x !== mapSize || dirLight.shadow.mapSize.y !== mapSize) {
    dirLight.shadow.mapSize.set(mapSize, mapSize);
    if (dirLight.shadow.map) {
      dirLight.shadow.map.dispose();
      dirLight.shadow.map = null;
    }
  }
  const cam = dirLight.shadow.camera;
  cam.near = 2;
  cam.far = isL3 ? 85 : 70;
  cam.left = -frustumHalf;
  cam.right = frustumHalf;
  cam.top = frustumHalf;
  cam.bottom = -frustumHalf;
  cam.updateProjectionMatrix();

  dirLight.shadow.bias = isL3 ? -0.0004 : -0.0005;
  dirLight.shadow.normalBias = isL3 ? 0.035 : 0.0;
  return { frustumHalf, mapSize };
}

export function snapKeyLightToTexels(
  dirLight: THREE.DirectionalLight,
  targetX: number,
  targetZ: number,
  sunDir: readonly [number, number, number],
  frustumHalf: number,
  mapSize: number,
  enableSnap: boolean,
): void {
  let sx = targetX;
  let sz = targetZ;
  if (enableSnap && mapSize > 0) {
    const texelWorld = (frustumHalf * 2) / mapSize;
    sx = Math.round(targetX / texelWorld) * texelWorld;
    sz = Math.round(targetZ / texelWorld) * texelWorld;
  }
  dirLight.target.position.set(sx, 0, sz);
  dirLight.position.set(sx + sunDir[0], sunDir[1], sz + sunDir[2]);
}

// ===== HORIZON-MATCHED HEIGHT FOG PATCH FOR PBR MATERIALS =====
export const heightFogUniform = { value: 0.0 };

export function patchHeightFogMaterial(mat: THREE.MeshStandardMaterial): void {
  if (mat.userData.__heightFogPatched) return;
  mat.userData.__heightFogPatched = true;
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uHeightFogStrength = heightFogUniform;
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying float vWorldFogY;')
      .replace(
        '#include <worldpos_vertex>',
        `#include <worldpos_vertex>
        vec4 fogWp = vec4(transformed, 1.0);
        #ifdef USE_INSTANCING
          fogWp = instanceMatrix * fogWp;
        #endif
        vWorldFogY = (modelMatrix * fogWp).y;`,
      );
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform float uHeightFogStrength;\nvarying float vWorldFogY;')
      .replace(
        '#include <fog_fragment>',
        `#ifdef USE_FOG
          float heightAtten = mix(1.0, exp(-max(0.0, vWorldFogY) * 0.14), uHeightFogStrength);
          #ifdef FOG_EXP2
            float fogFactor = 1.0 - exp(-fogDensity * fogDensity * vFogDepth * vFogDepth * heightAtten);
          #else
            float fogFactor = smoothstep(fogNear, fogFar, vFogDepth) * heightAtten;
          #endif
          gl_FragColor.rgb = mix(gl_FragColor.rgb, fogColor, clamp(fogFactor, 0.0, 0.92));
        #endif`,
      );
  };
  mat.needsUpdate = true;
}
