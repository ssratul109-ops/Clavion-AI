// Procedural atmospheric sound engine for Clavion AI — strict no-autoplay (starts only on explicit click)

class SupernaturalAudioEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private noiseSource: AudioBufferSourceNode | null = null;
  private droneOscA: OscillatorNode | null = null;
  private droneOscB: OscillatorNode | null = null;
  private windLfo: OscillatorNode | null = null;
  private enabled = false;
  private lightningBound = false;

  private readonly handleLightningEvent = () => {
    if (!this.enabled || !this.ctx || !this.masterGain) return;
    this.triggerDistantThunder();
  };

  public isEnabled(): boolean {
    return this.enabled;
  }

  public async toggle(): Promise<boolean> {
    if (this.enabled) {
      this.disable();
      return false;
    }
    await this.enable();
    return this.enabled;
  }

  public async enable(): Promise<void> {
    if (typeof window === 'undefined') return;
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;

    if (!this.ctx) {
      this.ctx = new AudioCtx();
    }
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume().catch(() => {});
    }

    if (!this.masterGain) {
      const ctx = this.ctx;
      const master = ctx.createGain();
      master.gain.setValueAtTime(0.0001, ctx.currentTime);
      master.connect(ctx.destination);
      this.masterGain = master;

      // 1. Eerie wind loop via filtered brown noise + slow sweeping bandpass
      const sampleRate = ctx.sampleRate;
      const bufferSeconds = 6;
      const buffer = ctx.createBuffer(1, sampleRate * bufferSeconds, sampleRate);
      const data = buffer.getChannelData(0);
      let lastOut = 0;
      for (let i = 0; i < data.length; i += 1) {
        const white = Math.random() * 2 - 1;
        lastOut = (lastOut + 0.024 * white) / 1.024;
        data[i] = lastOut * 2.6;
      }

      const noise = ctx.createBufferSource();
      noise.buffer = buffer;
      noise.loop = true;

      const windFilter = ctx.createBiquadFilter();
      windFilter.type = 'bandpass';
      windFilter.frequency.value = 240;
      windFilter.Q.value = 1.65;

      const lfo = ctx.createOscillator();
      lfo.type = 'sine';
      lfo.frequency.value = 0.085;
      const lfoGain = ctx.createGain();
      lfoGain.gain.value = 115;
      lfo.connect(lfoGain);
      lfoGain.connect(windFilter.frequency);

      const windGain = ctx.createGain();
      windGain.gain.value = 0.48;

      noise.connect(windFilter);
      windFilter.connect(windGain);
      windGain.connect(master);

      noise.start();
      lfo.start();
      this.noiseSource = noise;
      this.windLfo = lfo;

      // 2. Subtle deep obsidian cavern harmonic drone (55Hz + 82.4Hz)
      const droneFilter = ctx.createBiquadFilter();
      droneFilter.type = 'lowpass';
      droneFilter.frequency.value = 150;

      const droneGain = ctx.createGain();
      droneGain.gain.value = 0.095;
      droneFilter.connect(droneGain);
      droneGain.connect(master);

      const oscA = ctx.createOscillator();
      oscA.type = 'sine';
      oscA.frequency.value = 55;
      oscA.connect(droneFilter);

      const oscB = ctx.createOscillator();
      oscB.type = 'triangle';
      oscB.frequency.value = 82.41;
      const oscBGain = ctx.createGain();
      oscBGain.gain.value = 0.35;
      oscB.connect(oscBGain);
      oscBGain.connect(droneFilter);

      oscA.start();
      oscB.start();
      this.droneOscA = oscA;
      this.droneOscB = oscB;
    }

    if (!this.lightningBound) {
      window.addEventListener('clavion:lightning', this.handleLightningEvent);
      this.lightningBound = true;
    }

    const now = this.ctx.currentTime;
    this.masterGain.gain.cancelScheduledValues(now);
    this.masterGain.gain.setValueAtTime(Math.max(0.0001, this.masterGain.gain.value), now);
    this.masterGain.gain.exponentialRampToValueAtTime(0.22, now + 1.3);
    this.enabled = true;
  }

  public disable(): void {
    this.enabled = false;
    if (this.lightningBound && typeof window !== 'undefined') {
      window.removeEventListener('clavion:lightning', this.handleLightningEvent);
      this.lightningBound = false;
    }
    if (this.ctx && this.masterGain) {
      const now = this.ctx.currentTime;
      this.masterGain.gain.cancelScheduledValues(now);
      this.masterGain.gain.setValueAtTime(Math.max(0.0001, this.masterGain.gain.value), now);
      this.masterGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.35);
      const ctxRef = this.ctx;
      window.setTimeout(() => {
        if (!this.enabled && ctxRef.state === 'running') {
          void ctxRef.suspend().catch(() => {});
        }
      }, 420);
    }
  }

  public destroy(): void {
    this.disable();
    try {
      this.noiseSource?.stop();
      this.windLfo?.stop();
      this.droneOscA?.stop();
      this.droneOscB?.stop();
      if (this.ctx && this.ctx.state !== 'closed') {
        void this.ctx.close().catch(() => {});
      }
    } catch {
      // Ignore cleanup failures
    }
    this.ctx = null;
    this.masterGain = null;
    this.noiseSource = null;
    this.windLfo = null;
    this.droneOscA = null;
    this.droneOscB = null;
  }

  private triggerDistantThunder(): void {
    const ctx = this.ctx;
    const master = this.masterGain;
    if (!ctx || !master) return;

    const now = ctx.currentTime + 0.14;
    const duration = 2.6;
    const buffer = ctx.createBuffer(1, Math.floor(ctx.sampleRate * duration), ctx.sampleRate);
    const channel = buffer.getChannelData(0);
    let last = 0;
    for (let i = 0; i < channel.length; i += 1) {
      const white = Math.random() * 2 - 1;
      last = (last + 0.04 * white) / 1.04;
      channel[i] = last * 3.2;
    }

    const src = ctx.createBufferSource();
    src.buffer = buffer;

    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(160, now);
    lp.frequency.exponentialRampToValueAtTime(48, now + duration);

    const env = ctx.createGain();
    env.gain.setValueAtTime(0.0001, now);
    env.gain.linearRampToValueAtTime(0.55, now + 0.18);
    env.gain.exponentialRampToValueAtTime(0.0001, now + duration);

    src.connect(lp);
    lp.connect(env);
    env.connect(master);
    src.start(now);
    src.stop(now + duration);
  }
}

export const supernaturalAudio = new SupernaturalAudioEngine();
