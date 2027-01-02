// made by alienGraphs | client/src/audio/SoundEngine.ts
// Real HTMLAudio BGM player + procedural WebAudio zone ambiences + surface-aware footsteps & layered SFX.
import { MAP_ID, SAFE_ZONE_MAX, SAFE_ZONE_MIN } from '@rpg/shared';
import { ZoneAmbience } from './ZoneAmbience.js';

export type FootstepSurface = 'stone' | 'meadow' | 'void';

export function resolveFootstepSurface(mapId: number, tx: number, ty: number): FootstepSurface {
  if (mapId === MAP_ID.VOID_VAULT) return 'void';
  if (tx >= SAFE_ZONE_MIN - 0.5 && tx <= SAFE_ZONE_MAX + 0.5 && ty >= SAFE_ZONE_MIN - 0.5 && ty <= SAFE_ZONE_MAX + 0.5) {
    return 'stone';
  }
  return 'meadow';
}

export class SoundEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private noiseBuf: AudioBuffer | null = null;
  private readonly ambience = new ZoneAmbience();
  private bgmAudio: HTMLAudioElement | null = null;
  private bgmUrls: { town: string; field: string } = { town: '', field: '' };
  private bgmTrackKey: 'town' | 'field' | '' = '';
  private muted = false;
  private volume = 0.55;
  private inSafeZone = true;
  private currentMapId: number = MAP_ID.STARHAVEN_BASE;

  constructor() {
    if (typeof window !== 'undefined') {
      const unlockHandler = (): void => {
        this.unlock();
        if (this.ctx && this.ctx.state === 'running') {
          window.removeEventListener('touchend', unlockHandler);
          window.removeEventListener('click', unlockHandler);
          window.removeEventListener('pointerdown', unlockHandler);
          window.removeEventListener('keydown', unlockHandler);
        }
      };
      window.addEventListener('touchend', unlockHandler, { passive: true });
      window.addEventListener('click', unlockHandler, { passive: true });
      window.addEventListener('pointerdown', unlockHandler, { passive: true });
      window.addEventListener('keydown', unlockHandler, { passive: true });
    }
  }

  setBgmUrls(townUrl: string, fieldUrl: string): void {
    this.bgmUrls = { town: townUrl, field: fieldUrl };
    this.bgmTrackKey = '';
    this.syncBgmTrack();
  }

  unlock(): void {
    if (typeof window === 'undefined') return;
    if (!this.ctx) {
      const AudioCtor =
        window.AudioContext ??
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtor) return;
      try {
        this.ctx = new AudioCtor();
        this.masterGain = this.ctx.createGain();
        this.masterGain.gain.value = this.muted ? 0 : this.volume;
        this.masterGain.connect(this.ctx.destination);
        this.noiseBuf = this.buildNoiseBuffer(this.ctx);
      } catch {
        return;
      }
    }
    if (this.ctx.state !== 'running') {
      void this.ctx.resume().then(() => {
        this.ambience.sync(this.ctx, this.masterGain, this.currentMapId, this.muted);
      }).catch(() => { /* retry on next gesture */ });
    } else {
      this.ambience.sync(this.ctx, this.masterGain, this.currentMapId, this.muted);
    }
    this.syncBgmTrack();
  }

  setVolume(level: number): void {
    this.volume = Math.max(0, Math.min(1, level));
    if (this.masterGain && this.ctx && !this.muted) {
      this.masterGain.gain.setTargetAtTime(this.volume, this.ctx.currentTime, 0.03);
    }
    if (this.bgmAudio) {
      this.bgmAudio.volume = this.muted ? 0 : this.volume * 0.42;
    }
  }

  getVolume(): number { return this.volume; }

  setMuted(muted: boolean): void {
    this.muted = muted;
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(muted ? 0 : this.volume, this.ctx.currentTime, 0.03);
    }
    this.ambience.sync(this.ctx, this.masterGain, this.currentMapId, muted);
    if (this.bgmAudio) {
      this.bgmAudio.volume = muted ? 0 : this.volume * 0.42;
      if (muted) this.bgmAudio.pause();
      else void this.bgmAudio.play().catch(() => { /* autoplay gate */ });
    }
  }

  isMuted(): boolean { return this.muted; }

  toggleMute(): boolean {
    this.unlock();
    this.setMuted(!this.muted);
    return this.muted;
  }

  setZone(inSafeZone: boolean): void {
    if (this.inSafeZone === inSafeZone) return;
    this.inSafeZone = inSafeZone;
    this.syncBgmTrack();
  }

  setMapZone(mapId: number, inSafeZone: boolean): void {
    this.currentMapId = mapId;
    this.inSafeZone = inSafeZone;
    this.syncBgmTrack();
    this.ambience.sync(this.ctx, this.masterGain, mapId, this.muted);
  }

  private syncBgmTrack(): void {
    if (typeof Audio === 'undefined') return;
    const nextKey = this.inSafeZone ? 'town' : 'field';
    const src = nextKey === 'town' ? this.bgmUrls.town : this.bgmUrls.field;
    if (!src) {
      if (this.bgmAudio) { this.bgmAudio.pause(); this.bgmAudio = null; }
      this.bgmTrackKey = '';
      return;
    }
    if (this.bgmTrackKey === nextKey && this.bgmAudio) {
      if (!this.muted && this.bgmAudio.paused) {
        void this.bgmAudio.play().catch(() => { /* autoplay gate */ });
      }
      return;
    }
    this.bgmTrackKey = nextKey;
    if (this.bgmAudio) {
      this.bgmAudio.pause();
      this.bgmAudio = null;
    }
    const el = new Audio(src);
    el.loop = true;
    el.preload = 'none';
    el.volume = this.muted ? 0 : this.volume * 0.42;
    this.bgmAudio = el;
    if (!this.muted) {
      void el.play().catch(() => { /* autoplay gate */ });
    }
  }

  private buildNoiseBuffer(ctx: AudioContext): AudioBuffer {
    const len = Math.floor(ctx.sampleRate * 0.35);
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const ch = buf.getChannelData(0);
    for (let i = 0; i < len; i++) ch[i] = Math.random() * 2 - 1;
    return buf;
  }

  private playFilteredTone(
    freqStart: number,
    freqEnd: number,
    durationSec: number,
    type: OscillatorType,
    volume: number,
    cutoffHz = 1800,
    delaySec = 0,
  ): void {
    if (!this.ctx || !this.masterGain || this.muted || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime + delaySec;
    const osc = this.ctx.createOscillator();
    const filter = this.ctx.createBiquadFilter();
    const gain = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freqStart, now);
    if (freqEnd !== freqStart) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(35, freqEnd), now + durationSec);
    }
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(cutoffHz, now);
    filter.Q.value = 1.2;
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(volume, now + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + durationSec);
    osc.connect(filter);
    filter.connect(gain);
    gain.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + durationSec + 0.02);
  }

  private playNoiseBurst(durationSec: number, filterType: BiquadFilterType, freqStart: number, freqEnd: number, volume: number, delaySec = 0): void {
    if (!this.ctx || !this.masterGain || !this.noiseBuf || this.muted || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime + delaySec;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuf;
    const filter = this.ctx.createBiquadFilter();
    filter.type = filterType;
    filter.frequency.setValueAtTime(freqStart, now);
    if (freqEnd !== freqStart) filter.frequency.exponentialRampToValueAtTime(Math.max(80, freqEnd), now + durationSec);
    filter.Q.value = 1.5;
    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(volume, now + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + durationSec);
    src.connect(filter);
    filter.connect(gain);
    gain.connect(this.masterGain);
    src.start(now);
    src.stop(now + durationSec + 0.02);
  }

  private stepAlt = false;

  playFootstep(isRun = false, surface: FootstepSurface = 'meadow'): void {
    this.stepAlt = !this.stepAlt;
    if (surface === 'stone') {
      // Crisp Starhaven limestone plaza tap
      const tapHz = this.stepAlt ? 215 : 248;
      this.playFilteredTone(tapHz, 125, isRun ? 0.026 : 0.02, 'triangle', isRun ? 0.038 : 0.024, 950);
      this.playNoiseBurst(isRun ? 0.02 : 0.015, 'bandpass', 1850, 980, isRun ? 0.02 : 0.012);
      return;
    }
    if (surface === 'void') {
      // Deep resonant Void Vault obsidian thud + metallic chime
      const lowHz = this.stepAlt ? 82 : 94;
      this.playFilteredTone(lowHz, 48, isRun ? 0.05 : 0.038, 'sine', isRun ? 0.048 : 0.03, 280);
      this.playFilteredTone(this.stepAlt ? 520 : 590, 410, 0.032, 'sine', isRun ? 0.014 : 0.008, 1200);
      return;
    }
    // Meadow grass/dirt: soft organic heel thud + grassy brush
    const baseHz = this.stepAlt ? 114 : 132;
    this.playFilteredTone(baseHz, 64, isRun ? 0.036 : 0.026, 'sine', isRun ? 0.04 : 0.024, 310);
    this.playNoiseBurst(isRun ? 0.03 : 0.02, 'bandpass', 840, 560, isRun ? 0.02 : 0.011);
  }

  playStep(): void {
    this.playFootstep(false);
  }

  playJump(): void {
    this.playFilteredTone(185, 340, 0.09, 'sine', 0.055, 900);
    this.playNoiseBurst(0.05, 'bandpass', 600, 1100, 0.025);
  }

  playLand(): void {
    this.playFilteredTone(125, 58, 0.05, 'sine', 0.048, 360);
    this.playNoiseBurst(0.04, 'lowpass', 480, 160, 0.022);
  }

  playShieldGuard(): void {
    this.playFilteredTone(420, 560, 0.08, 'triangle', 0.05, 1600);
  }

  playEmotePop(): void {
    this.playFilteredTone(660, 990, 0.09, 'sine', 0.045, 2600);
  }

  playCastStart(skillId: number): void {
    if (skillId === 2) {
      this.playFilteredTone(523.25, 783.99, 0.24, 'sine', 0.14, 2400);
      this.playFilteredTone(783.99, 1046.5, 0.26, 'triangle', 0.08, 2600, 0.05);
    } else if (skillId >= 7 && skillId <= 9) {
      this.playNoiseBurst(0.16, 'highpass', 1400, 3200, 0.1);
      this.playFilteredTone(420, 960, 0.18, 'triangle', 0.12, 2200);
    } else {
      this.playNoiseBurst(0.18, 'bandpass', 600, 1400, 0.08);
      this.playFilteredTone(330, 660, 0.22, 'sine', 0.13, 1800);
    }
  }

  playSkillHit(skillId: number, isCrit: boolean): void {
    const boost = isCrit ? 1.3 : 1.0;
    this.playNoiseBurst(0.16, 'lowpass', 950, 180, 0.18 * boost);
    this.playFilteredTone(skillId === 3 ? 160 : 210, 52, 0.22, 'triangle', 0.22 * boost, 900);
    if (isCrit) {
      this.playFilteredTone(880, 1318.5, 0.14, 'sine', 0.12, 2800, 0.02);
    }
  }

  playHeal(): void {
    this.playFilteredTone(523.25, 523.25, 0.14, 'sine', 0.15, 2200, 0);
    this.playFilteredTone(659.25, 659.25, 0.16, 'sine', 0.15, 2400, 0.07);
    this.playFilteredTone(783.99, 1046.5, 0.24, 'triangle', 0.14, 2800, 0.14);
  }

  playMonsterHit(isCrit: boolean): void {
    this.playNoiseBurst(0.09, 'lowpass', 620, 160, isCrit ? 0.2 : 0.13);
    this.playFilteredTone(isCrit ? 165 : 130, 55, 0.12, 'triangle', isCrit ? 0.2 : 0.14, 700);
  }

  playMonsterDie(): void {
    this.playNoiseBurst(0.18, 'bandpass', 900, 260, 0.12);
    this.playFilteredTone(360, 110, 0.22, 'sine', 0.14, 1200);
  }

  playDropSpawn(): void {
    this.playFilteredTone(987.77, 1318.5, 0.11, 'sine', 0.1, 3000);
  }

  playPickup(): void {
    this.playFilteredTone(659.25, 880, 0.09, 'sine', 0.14, 2600, 0);
    this.playFilteredTone(987.77, 1318.5, 0.14, 'triangle', 0.14, 3000, 0.05);
  }

  playPlayerDeath(): void {
    this.playFilteredTone(293.66, 196.0, 0.3, 'triangle', 0.16, 900, 0);
    this.playFilteredTone(196.0, 98.0, 0.45, 'sine', 0.18, 650, 0.2);
  }

  playRespawn(): void {
    this.playFilteredTone(392.0, 523.25, 0.18, 'sine', 0.16, 2000, 0);
    this.playFilteredTone(523.25, 783.99, 0.26, 'triangle', 0.15, 2400, 0.11);
  }

  playLevelUp(): void {
    this.playFilteredTone(523.25, 523.25, 0.14, 'triangle', 0.14, 2400, 0);
    this.playFilteredTone(659.25, 659.25, 0.14, 'triangle', 0.14, 2400, 0.09);
    this.playFilteredTone(783.99, 783.99, 0.16, 'triangle', 0.15, 2600, 0.18);
    this.playFilteredTone(1046.5, 1046.5, 0.32, 'sine', 0.18, 3200, 0.27);
  }

  playBlocked(): void {
    this.playFilteredTone(165, 115, 0.1, 'triangle', 0.12, 600);
  }

  playLaserBolt(): void {
    this.playNoiseBurst(0.08, 'bandpass', 1800, 620, 0.09);
    this.playFilteredTone(860, 260, 0.11, 'sine', 0.13, 2200);
  }

  playMeleeSlash(): void {
    this.playNoiseBurst(0.11, 'bandpass', 1500, 380, 0.16);
    this.playFilteredTone(240, 85, 0.09, 'triangle', 0.12, 900);
  }

  playEquipClink(): void {
    this.playFilteredTone(1174.66, 1567.98, 0.08, 'sine', 0.11, 3200, 0);
    this.playFilteredTone(1567.98, 1975.53, 0.1, 'triangle', 0.09, 3200, 0.045);
  }

  playChestOpen(): void {
    this.playFilteredTone(440, 554.37, 0.14, 'triangle', 0.14, 2200, 0);
    this.playFilteredTone(659.25, 880, 0.18, 'sine', 0.15, 2600, 0.08);
    this.playFilteredTone(1174.66, 1567.98, 0.28, 'sine', 0.15, 3000, 0.16);
  }

  playWarpDash(): void {
    this.playNoiseBurst(0.14, 'bandpass', 520, 2200, 0.14);
    this.playFilteredTone(480, 180, 0.14, 'sine', 0.13, 1800);
  }

  playNpcChime(): void {
    this.playFilteredTone(659.25, 659.25, 0.11, 'sine', 0.12, 2600, 0);
    this.playFilteredTone(987.77, 987.77, 0.18, 'sine', 0.13, 2800, 0.08);
  }
}
