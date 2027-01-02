// made by alienGraphs | client/src/audio/ZoneAmbience.ts
// Procedural Web Audio zone ambience beds: Starhaven breeze + fountain hum, Nebula shimmer, Void Vault cosmic drone.
import { MAP_ID } from '@rpg/shared';

interface AmbienceGraph {
  bus: GainNode;
  stop: () => void;
}

// ===== PROCEDURAL ZONE AMBIENCE SYNTHESIZER =====
export class ZoneAmbience {
  private activeMapId = -1;
  private activeGraph: AmbienceGraph | null = null;
  private noiseBuf: AudioBuffer | null = null;

  private ensureNoise(ctx: AudioContext): AudioBuffer {
    if (this.noiseBuf && this.noiseBuf.sampleRate === ctx.sampleRate) return this.noiseBuf;
    const len = Math.floor(ctx.sampleRate * 2.5);
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buf.getChannelData(0);
    // Soft pink-ish filtered noise for natural breeze/water
    let b0 = 0;
    let b1 = 0;
    let b2 = 0;
    for (let i = 0; i < len; i++) {
      const w = Math.random() * 2 - 1;
      b0 = 0.997 * b0 + w * 0.029;
      b1 = 0.985 * b1 + w * 0.032;
      b2 = 0.95 * b2 + w * 0.048;
      data[i] = Math.max(-1, Math.min(1, (b0 + b1 + b2 + w * 0.02) * 1.4));
    }
    this.noiseBuf = buf;
    return buf;
  }

  sync(ctx: AudioContext | null, master: GainNode | null, mapId: number, muted: boolean): void {
    if (!ctx || !master || muted || ctx.state !== 'running') {
      this.stopActive(ctx);
      return;
    }
    if (this.activeMapId === mapId && this.activeGraph) return;
    this.stopActive(ctx);
    this.activeMapId = mapId;
    this.activeGraph = this.startZoneGraph(ctx, master, mapId);
  }

  private stopActive(ctx: AudioContext | null): void {
    if (!this.activeGraph) {
      this.activeMapId = -1;
      return;
    }
    const g = this.activeGraph;
    this.activeGraph = null;
    this.activeMapId = -1;
    if (ctx) {
      const now = ctx.currentTime;
      g.bus.gain.cancelScheduledValues(now);
      g.bus.gain.setTargetAtTime(0.0001, now, 0.14);
      setTimeout(() => g.stop(), 550);
    } else {
      g.stop();
    }
  }

  private startZoneGraph(ctx: AudioContext, master: GainNode, mapId: number): AmbienceGraph {
    const now = ctx.currentTime;
    const bus = ctx.createGain();
    bus.gain.setValueAtTime(0.0001, now);
    bus.gain.linearRampToValueAtTime(0.055, now + 0.65);
    bus.connect(master);

    const stoppables: AudioScheduledSourceNode[] = [];
    const disconnectables: AudioNode[] = [bus];

    // Looping pink noise bed for breeze / fountain / shimmer
    const noise = ctx.createBufferSource();
    noise.buffer = this.ensureNoise(ctx);
    noise.loop = true;

    const filter = ctx.createBiquadFilter();
    const lfo = ctx.createOscillator();
    const lfoDepth = ctx.createGain();
    const noiseGain = ctx.createGain();

    if (mapId === MAP_ID.VOID_VAULT) {
      // Deep cosmic drone + eerie sub-fifth resonance
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(210, now);
      filter.Q.value = 2.4;
      lfo.frequency.setValueAtTime(0.07, now);
      lfoDepth.gain.setValueAtTime(75, now);
      noiseGain.gain.setValueAtTime(0.32, now);

      this.addDroneOsc(ctx, bus, 55, 'triangle', 0.24, 160, stoppables, disconnectables);
      this.addDroneOsc(ctx, bus, 82.41, 'sine', 0.16, 220, stoppables, disconnectables);
    } else if (mapId === MAP_ID.NEBULA_OUTPOST) {
      // Airy crystalline shimmer + soft highland breeze
      filter.type = 'bandpass';
      filter.frequency.setValueAtTime(1150, now);
      filter.Q.value = 1.6;
      lfo.frequency.setValueAtTime(0.14, now);
      lfoDepth.gain.setValueAtTime(340, now);
      noiseGain.gain.setValueAtTime(0.35, now);

      this.addDroneOsc(ctx, bus, 528, 'sine', 0.065, 1600, stoppables, disconnectables);
      this.addDroneOsc(ctx, bus, 792, 'sine', 0.04, 2100, stoppables, disconnectables);
    } else {
      // Starhaven Base: warm meadow breeze + gentle fountain hum
      filter.type = 'bandpass';
      filter.frequency.setValueAtTime(540, now);
      filter.Q.value = 0.85;
      lfo.frequency.setValueAtTime(0.11, now);
      lfoDepth.gain.setValueAtTime(190, now);
      noiseGain.gain.setValueAtTime(0.55, now);

      this.addDroneOsc(ctx, bus, 196, 'sine', 0.07, 460, stoppables, disconnectables);
      this.addDroneOsc(ctx, bus, 293.66, 'triangle', 0.035, 620, stoppables, disconnectables);
    }

    lfo.connect(lfoDepth);
    lfoDepth.connect(filter.frequency);
    noise.connect(filter);
    filter.connect(noiseGain);
    noiseGain.connect(bus);

    noise.start(now);
    lfo.start(now);
    stoppables.push(noise, lfo);
    disconnectables.push(noise, filter, lfo, lfoDepth, noiseGain);

    return {
      bus,
      stop: () => {
        for (const s of stoppables) {
          try { s.stop(); } catch { /* already stopped */ }
        }
        for (const n of disconnectables) {
          try { n.disconnect(); } catch { /* ignore */ }
        }
      },
    };
  }

  private addDroneOsc(
    ctx: AudioContext,
    bus: GainNode,
    freq: number,
    type: OscillatorType,
    vol: number,
    cutoffHz: number,
    stoppables: AudioScheduledSourceNode[],
    disconnectables: AudioNode[],
  ): void {
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const lp = ctx.createBiquadFilter();
    const g = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(cutoffHz, now);
    g.gain.setValueAtTime(vol, now);
    osc.connect(lp);
    lp.connect(g);
    g.connect(bus);
    osc.start(now);
    stoppables.push(osc);
    disconnectables.push(osc, lp, g);
  }
}
