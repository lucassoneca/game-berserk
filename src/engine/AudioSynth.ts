/**
 * Procedural Web Audio synthesizer for Berserk 2.5D Safe Zone (Godo's Forge).
 * Generates dark-fantasy SFX and subtle hearth/mountain wind ambience with zero external files.
 */
export class AudioSynth {
  private ctx: AudioContext | null = null;
  private muted = false;
  private ambienceStarted = false;
  private ambienceGain: GainNode | null = null;

  unlock(): void {
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return;
      this.ctx = new AudioCtx();
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    if (!this.ambienceStarted && this.ctx) {
      this.startAmbience();
    }
  }

  isMuted(): boolean {
    return this.muted;
  }

  toggleMute(): boolean {
    this.muted = !this.muted;
    if (this.ambienceGain && this.ctx) {
      this.ambienceGain.gain.setTargetAtTime(this.muted ? 0 : 0.05, this.ctx.currentTime, 0.15);
    }
    return this.muted;
  }

  private startAmbience(): void {
    if (!this.ctx) return;
    this.ambienceStarted = true;

    // Gentle low mountain wind / forge rumble using filtered brown-ish noise
    const bufLen = this.ctx.sampleRate * 3;
    const buffer = this.ctx.createBuffer(1, bufLen, this.ctx.sampleRate);
    const data = buffer.getChannelData(0);
    let last = 0;
    for (let i = 0; i < bufLen; i++) {
      const white = Math.random() * 2 - 1;
      last = (last + 0.025 * white) / 1.025;
      data[i] = last * 2.5;
    }

    const src = this.ctx.createBufferSource();
    src.buffer = buffer;
    src.loop = true;

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 260;

    const gain = this.ctx.createGain();
    gain.gain.value = this.muted ? 0 : 0.05;
    this.ambienceGain = gain;

    src.connect(filter);
    filter.connect(gain);
    gain.connect(this.ctx.destination);
    src.start();
  }

  private createNoiseBurst(duration: number): AudioBufferSourceNode | null {
    if (!this.ctx) return null;
    const len = Math.max(1, Math.floor(this.ctx.sampleRate * duration));
    const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    const src = this.ctx.createBufferSource();
    src.buffer = buf;
    return src;
  }

  playSwordSwing(heavy = false): void {
    if (this.muted || !this.ctx) return;
    const t = this.ctx.currentTime;

    // Heavy iron air whoosh
    const noise = this.createNoiseBurst(heavy ? 0.24 : 0.18);
    if (noise) {
      const filter = this.ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.setValueAtTime(heavy ? 480 : 680, t);
      filter.frequency.exponentialRampToValueAtTime(140, t + (heavy ? 0.22 : 0.16));
      filter.Q.value = 1.8;

      const gain = this.ctx.createGain();
      gain.gain.setValueAtTime(0.001, t);
      gain.gain.linearRampToValueAtTime(heavy ? 0.28 : 0.2, t + 0.03);
      gain.gain.exponentialRampToValueAtTime(0.001, t + (heavy ? 0.24 : 0.18));

      noise.connect(filter);
      filter.connect(gain);
      gain.connect(this.ctx.destination);
      noise.start(t);
    }

    // Metallic resonance undertone (Dragon Slayer iron slab)
    const osc = this.ctx.createOscillator();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(heavy ? 120 : 160, t);
    osc.frequency.exponentialRampToValueAtTime(55, t + 0.16);
    const g2 = this.ctx.createGain();
    g2.gain.setValueAtTime(heavy ? 0.12 : 0.07, t);
    g2.gain.exponentialRampToValueAtTime(0.001, t + 0.16);
    osc.connect(g2);
    g2.connect(this.ctx.destination);
    osc.start(t);
    osc.stop(t + 0.17);
  }

  playHitClang(crit = false): void {
    if (this.muted || !this.ctx) return;
    const t = this.ctx.currentTime;
    const freqs = crit ? [310, 620, 990] : [220, 440];
    for (const f of freqs) {
      const osc = this.ctx.createOscillator();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(f + Math.random() * 25, t);
      osc.frequency.exponentialRampToValueAtTime(f * 0.65, t + (crit ? 0.28 : 0.14));
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(crit ? 0.16 : 0.1, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + (crit ? 0.28 : 0.14));
      osc.connect(g);
      g.connect(this.ctx.destination);
      osc.start(t);
      osc.stop(t + 0.3);
    }
  }

  playCannonBlast(): void {
    if (this.muted || !this.ctx) return;
    const t = this.ctx.currentTime;

    // Deep sub-bass boom
    const osc = this.ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(140, t);
    osc.frequency.exponentialRampToValueAtTime(32, t + 0.36);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.36, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.38);
    osc.connect(g);
    g.connect(this.ctx.destination);
    osc.start(t);
    osc.stop(t + 0.4);

    // Explosive crackle
    const noise = this.createNoiseBurst(0.35);
    if (noise) {
      const filter = this.ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(1400, t);
      filter.frequency.exponentialRampToValueAtTime(180, t + 0.34);
      const ng = this.ctx.createGain();
      ng.gain.setValueAtTime(0.28, t);
      ng.gain.exponentialRampToValueAtTime(0.001, t + 0.34);
      noise.connect(filter);
      filter.connect(ng);
      ng.connect(this.ctx.destination);
      noise.start(t);
    }
  }

  playCrossbowShot(): void {
    if (this.muted || !this.ctx) return;
    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    osc.type = 'square';
    osc.frequency.setValueAtTime(520, t);
    osc.frequency.exponentialRampToValueAtTime(160, t + 0.08);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.08, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.09);
    osc.connect(g);
    g.connect(this.ctx.destination);
    osc.start(t);
    osc.stop(t + 0.1);
  }

  playAnvilHammer(): void {
    if (this.muted || !this.ctx) return;
    const t = this.ctx.currentTime;
    for (const [f, amp] of [[880, 0.14], [1340, 0.09], [2180, 0.05]] as const) {
      const osc = this.ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(f, t);
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(amp, t);
      g.gain.exponentialRampToValueAtTime(0.0008, t + 0.55);
      osc.connect(g);
      g.connect(this.ctx.destination);
      osc.start(t);
      osc.stop(t + 0.56);
    }
  }

  playChestOpen(): void {
    if (this.muted || !this.ctx) return;
    const t = this.ctx.currentTime;
    const notes = [330, 440, 554.37, 659.25];
    notes.forEach((n, idx) => {
      if (!this.ctx) return;
      const osc = this.ctx.createOscillator();
      osc.type = 'triangle';
      const st = t + idx * 0.07;
      osc.frequency.setValueAtTime(n, st);
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.11, st);
      g.gain.exponentialRampToValueAtTime(0.001, st + 0.42);
      osc.connect(g);
      g.connect(this.ctx.destination);
      osc.start(st);
      osc.stop(st + 0.45);
    });
  }

  playHealShimmer(): void {
    if (this.muted || !this.ctx) return;
    const t = this.ctx.currentTime;
    const notes = [523.25, 659.25, 783.99, 1046.5];
    notes.forEach((n, idx) => {
      if (!this.ctx) return;
      const osc = this.ctx.createOscillator();
      osc.type = 'sine';
      const st = t + idx * 0.06;
      osc.frequency.setValueAtTime(n, st);
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.08, st);
      g.gain.exponentialRampToValueAtTime(0.001, st + 0.35);
      osc.connect(g);
      g.connect(this.ctx.destination);
      osc.start(st);
      osc.stop(st + 0.36);
    });
  }

  playRageRoar(): void {
    if (this.muted || !this.ctx) return;
    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(95, t);
    osc.frequency.linearRampToValueAtTime(160, t + 0.18);
    osc.frequency.exponentialRampToValueAtTime(48, t + 0.65);

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 500;

    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.24, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.68);
    osc.connect(filter);
    filter.connect(g);
    g.connect(this.ctx.destination);
    osc.start(t);
    osc.stop(t + 0.7);
  }

  playDodgeRoll(): void {
    if (this.muted || !this.ctx) return;
    const t = this.ctx.currentTime;
    // Fast cloak whoosh + gravel skid
    const noise = this.createNoiseBurst(0.22);
    if (noise) {
      const filter = this.ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.setValueAtTime(520, t);
      filter.frequency.exponentialRampToValueAtTime(190, t + 0.21);
      filter.Q.value = 1.4;

      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.001, t);
      g.gain.linearRampToValueAtTime(0.22, t + 0.04);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.22);

      noise.connect(filter);
      filter.connect(g);
      g.connect(this.ctx.destination);
      noise.start(t);
    }

    // Subtle heavy boot/armor thud on takeoff
    const osc = this.ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(110, t);
    osc.frequency.exponentialRampToValueAtTime(42, t + 0.12);
    const g2 = this.ctx.createGain();
    g2.gain.setValueAtTime(0.14, t);
    g2.gain.exponentialRampToValueAtTime(0.001, t + 0.13);
    osc.connect(g2);
    g2.connect(this.ctx.destination);
    osc.start(t);
    osc.stop(t + 0.14);
  }

  playUiClick(): void {
    if (this.muted || !this.ctx) return;
    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(340, t);
    osc.frequency.exponentialRampToValueAtTime(180, t + 0.05);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.07, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.06);
    osc.connect(g);
    g.connect(this.ctx.destination);
    osc.start(t);
    osc.stop(t + 0.065);
  }
}
