export type CosmicSoundscape = 'off' | 'cosmic' | 'wind' | 'rain';

interface ActiveSoundGraph {
  mode: CosmicSoundscape;
  master: GainNode;
  cleanup: () => void;
}

class CosmicAudioEngine {
  private ctx: AudioContext | null = null;
  private graph: ActiveSoundGraph | null = null;
  private currentMode: CosmicSoundscape = 'off';

  private ensureContext(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    if (!this.ctx) {
      const Ctx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!Ctx) return null;
      this.ctx = new Ctx();
    }
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  private createNoiseBuffer(ctx: AudioContext, type: 'pink' | 'brown' | 'white'): AudioBuffer {
    const length = ctx.sampleRate * 3;
    const buffer = ctx.createBuffer(2, length, ctx.sampleRate);
    for (let ch = 0; ch < 2; ch++) {
      const data = buffer.getChannelData(ch);
      if (type === 'white') {
        for (let i = 0; i < length; i++) data[i] = Math.random() * 2 - 1;
      } else if (type === 'pink') {
        let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0;
        for (let i = 0; i < length; i++) {
          const white = Math.random() * 2 - 1;
          b0 = 0.99886 * b0 + white * 0.0555179;
          b1 = 0.99332 * b1 + white * 0.0750759;
          b2 = 0.96900 * b2 + white * 0.1538520;
          b3 = 0.86650 * b3 + white * 0.3104856;
          b4 = 0.55000 * b4 + white * 0.5329522;
          b5 = -0.7616 * b5 - white * 0.0168980;
          data[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + white * 0.5362) * 0.045;
          b6 = white * 0.115926;
        }
      } else {
        let lastOut = 0;
        for (let i = 0; i < length; i++) {
          const white = Math.random() * 2 - 1;
          data[i] = (lastOut + 0.02 * white) / 1.02;
          lastOut = data[i];
          data[i] *= 0.28;
        }
      }
    }
    return buffer;
  }

  public setMode(mode: CosmicSoundscape): void {
    if (this.currentMode === mode) return;
    this.stopGraph();
    this.currentMode = mode;
    if (mode === 'off') return;

    const ctx = this.ensureContext();
    if (!ctx) return;

    const master = ctx.createGain();
    master.gain.setValueAtTime(0.0001, ctx.currentTime);
    master.connect(ctx.destination);

    const stopNodes: Array<AudioScheduledSourceNode> = [];
    const allNodes: AudioNode[] = [master];

    if (mode === 'cosmic') {
      // Serene evolving ambient chord (Fmaj9 harmonic pad)
      const freqs = [174.61, 220.0, 261.63, 329.63, 392.0];
      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(420, ctx.currentTime);
      filter.Q.setValueAtTime(0.8, ctx.currentTime);
      filter.connect(master);
      allNodes.push(filter);

      const lfo = ctx.createOscillator();
      const lfoGain = ctx.createGain();
      lfo.type = 'sine';
      lfo.frequency.setValueAtTime(0.06, ctx.currentTime);
      lfoGain.gain.setValueAtTime(160, ctx.currentTime);
      lfo.connect(lfoGain);
      lfoGain.connect(filter.frequency);
      lfo.start();
      stopNodes.push(lfo);
      allNodes.push(lfo, lfoGain);

      freqs.forEach((freq, idx) => {
        const osc = ctx.createOscillator();
        const g = ctx.createGain();
        osc.type = idx % 2 === 0 ? 'sine' : 'triangle';
        osc.frequency.setValueAtTime(freq, ctx.currentTime);
        osc.detune.setValueAtTime((idx - 2) * 3.5, ctx.currentTime);
        g.gain.setValueAtTime(0.032 / (idx * 0.35 + 1), ctx.currentTime);
        osc.connect(g);
        g.connect(filter);
        osc.start();
        stopNodes.push(osc);
        allNodes.push(osc, g);
      });

      master.gain.exponentialRampToValueAtTime(0.26, ctx.currentTime + 1.4);
    } else if (mode === 'wind') {
      const buf = this.createNoiseBuffer(ctx, 'pink');
      const src = ctx.createBufferSource();
      src.buffer = buf;
      src.loop = true;

      const filter = ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.setValueAtTime(340, ctx.currentTime);
      filter.Q.setValueAtTime(1.4, ctx.currentTime);

      const lfo = ctx.createOscillator();
      const lfoGain = ctx.createGain();
      lfo.type = 'sine';
      lfo.frequency.setValueAtTime(0.09, ctx.currentTime);
      lfoGain.gain.setValueAtTime(150, ctx.currentTime);
      lfo.connect(lfoGain);
      lfoGain.connect(filter.frequency);
      lfo.start();

      src.connect(filter);
      filter.connect(master);
      src.start();
      stopNodes.push(src, lfo);
      allNodes.push(src, filter, lfo, lfoGain);

      master.gain.exponentialRampToValueAtTime(0.32, ctx.currentTime + 1.2);
    } else if (mode === 'rain') {
      const buf = this.createNoiseBuffer(ctx, 'pink');
      const src = ctx.createBufferSource();
      src.buffer = buf;
      src.loop = true;

      const high = ctx.createBiquadFilter();
      high.type = 'highpass';
      high.frequency.setValueAtTime(480, ctx.currentTime);

      const low = ctx.createBiquadFilter();
      low.type = 'lowpass';
      low.frequency.setValueAtTime(2800, ctx.currentTime);

      src.connect(high);
      high.connect(low);
      low.connect(master);
      src.start();

      // Deep warm distant undertone
      const subBuf = this.createNoiseBuffer(ctx, 'brown');
      const subSrc = ctx.createBufferSource();
      subSrc.buffer = subBuf;
      subSrc.loop = true;
      const subGain = ctx.createGain();
      subGain.gain.setValueAtTime(0.24, ctx.currentTime);
      subSrc.connect(subGain);
      subGain.connect(master);
      subSrc.start();

      stopNodes.push(src, subSrc);
      allNodes.push(src, high, low, subSrc, subGain);

      master.gain.exponentialRampToValueAtTime(0.28, ctx.currentTime + 1.2);
    }

    this.graph = {
      mode,
      master,
      cleanup: () => {
        try {
          master.gain.cancelScheduledValues(ctx.currentTime);
          master.gain.setTargetAtTime(0.0001, ctx.currentTime, 0.16);
        } catch {
          // ignore
        }
        window.setTimeout(() => {
          stopNodes.forEach((n) => {
            try {
              n.stop();
            } catch {
              // ignore
            }
          });
          allNodes.forEach((n) => {
            try {
              n.disconnect();
            } catch {
              // ignore
            }
          });
        }, 480);
      },
    };
  }

  private stopGraph(): void {
    if (this.graph) {
      this.graph.cleanup();
      this.graph = null;
    }
  }

  public playTone(kind: 'spawn' | 'bloom' | 'dissolve'): void {
    if (this.currentMode === 'off') return;
    const ctx = this.ensureContext();
    if (!ctx) return;

    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();

    if (kind === 'spawn') {
      osc.type = 'sine';
      osc.frequency.setValueAtTime(440, now);
      osc.frequency.exponentialRampToValueAtTime(660, now + 0.18);
      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.exponentialRampToValueAtTime(0.045, now + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.34);
    } else if (kind === 'bloom') {
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(523.25, now);
      osc.frequency.exponentialRampToValueAtTime(783.99, now + 0.28);
      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.exponentialRampToValueAtTime(0.036, now + 0.03);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.55);
    } else {
      // Airy dissolve swoosh
      const buf = this.createNoiseBuffer(ctx, 'pink');
      const src = ctx.createBufferSource();
      src.buffer = buf;
      const filter = ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.setValueAtTime(1200, now);
      filter.frequency.exponentialRampToValueAtTime(220, now + 0.32);
      const ng = ctx.createGain();
      ng.gain.setValueAtTime(0.0001, now);
      ng.gain.exponentialRampToValueAtTime(0.11, now + 0.04);
      ng.gain.exponentialRampToValueAtTime(0.0001, now + 0.36);
      src.connect(filter);
      filter.connect(ng);
      ng.connect(ctx.destination);
      src.start(now);
      src.stop(now + 0.4);
      return;
    }

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.6);
  }

  public dispose(): void {
    this.currentMode = 'off';
    this.stopGraph();
  }
}

export const cosmicAudio = new CosmicAudioEngine();

export function triggerCosmicHaptic(pattern: number | number[] = 12): void {
  try {
    if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
      navigator.vibrate(pattern);
    }
  } catch {
    // ignore unsupported vibration API
  }
}
