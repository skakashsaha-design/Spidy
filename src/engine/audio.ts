import { AudioSettings, BiomeId, RadioStation, WeatherMode } from '../types/game';

export class ProceduralAudio {
  private ctx: AudioContext | null = null;
  private settings: AudioSettings;
  private masterGain: GainNode | null = null;
  private sfxGain: GainNode | null = null;
  private musicGain: GainNode | null = null;
  private ambientGain: GainNode | null = null;
  private ambientNoiseNode: AudioBufferSourceNode | null = null;
  private ambientFilter: BiquadFilterNode | null = null;
  private musicTimer = 0;
  private musicStep = 0;
  private initialized = false;
  public currentStation: RadioStation = 'City Synthwave';

  constructor(settings: AudioSettings) {
    this.settings = { ...settings };
  }

  public unlock(): void {
    if (this.initialized) {
      if (this.ctx && this.ctx.state === 'suspended') {
        void this.ctx.resume();
      }
      return;
    }
    try {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext })
          .webkitAudioContext;
      if (!AudioCtx) return;
      this.ctx = new AudioCtx();
      this.masterGain = this.ctx.createGain();
      this.sfxGain = this.ctx.createGain();
      this.musicGain = this.ctx.createGain();
      this.ambientGain = this.ctx.createGain();

      this.sfxGain.connect(this.masterGain);
      this.musicGain.connect(this.masterGain);
      this.ambientGain.connect(this.masterGain);
      this.masterGain.connect(this.ctx.destination);

      this.applySettings(this.settings);
      this.startAmbientLoop();
      this.initialized = true;
    } catch {
      // Audio unavailable
    }
  }

  public applySettings(settings: AudioSettings): void {
    this.settings = { ...settings };
    if (!this.ctx || !this.masterGain || !this.sfxGain || !this.musicGain || !this.ambientGain) {
      return;
    }
    const now = this.ctx.currentTime;
    const radioActive = settings.musicEnabled && settings.radioEnabled;
    this.masterGain.gain.setTargetAtTime(settings.master, now, 0.05);
    this.sfxGain.gain.setTargetAtTime(settings.sfx, now, 0.05);
    this.musicGain.gain.setTargetAtTime(
      radioActive ? settings.music * 0.3 : 0,
      now,
      0.08,
    );
    this.ambientGain.gain.setTargetAtTime(settings.ambient * 0.18, now, 0.08);
  }

  private startAmbientLoop(): void {
    if (!this.ctx || !this.ambientGain) return;
    const bufferSize = this.ctx.sampleRate * 2;
    const buffer = this.ctx.createBuffer(1, bufferSize, this.ctx.sampleRate);
    const data = buffer.getChannelData(0);
    let lastOut = 0;
    for (let i = 0; i < bufferSize; i++) {
      const white = Math.random() * 2 - 1;
      data[i] = (lastOut + 0.03 * white) / 1.03;
      lastOut = data[i];
    }
    const src = this.ctx.createBufferSource();
    src.buffer = buffer;
    src.loop = true;

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 320;

    src.connect(filter);
    filter.connect(this.ambientGain);
    src.start();

    this.ambientNoiseNode = src;
    this.ambientFilter = filter;
  }

  public resolveRadioStation(biome: BiomeId, inVehicle: boolean): RadioStation {
    if (!this.settings.musicEnabled || !this.settings.radioEnabled) return 'Radio Off';
    if (inVehicle) return 'Turbo Drive FM';
    if (biome === 'jungle') return 'Jungle Pulse';
    if (biome === 'desert') return 'Sunstone Acoustic';
    if (biome === 'beach' || biome === 'ocean' || biome === 'island') return 'Coral Horizon';
    if (biome === 'caves') return 'Abyssal Echo';
    return 'City Synthwave';
  }

  public update(
    dt: number,
    biome: BiomeId,
    weather: WeatherMode,
    inCombat: boolean,
    isSwinging: boolean,
    speed: number,
    inVehicle = false,
  ): void {
    this.currentStation = this.resolveRadioStation(biome, inVehicle);
    if (!this.initialized || !this.ctx) return;

    // Shape ambient filter frequency by biome/weather/speed
    if (this.ambientFilter && this.ambientGain) {
      let targetFreq = 260;
      let targetVol = this.settings.ambient * 0.14;
      if (biome === 'ocean' || biome === 'beach' || biome === 'island') {
        targetFreq = 440;
        targetVol *= 1.3;
      } else if (biome === 'jungle') {
        targetFreq = 580;
      } else if (biome === 'caves') {
        targetFreq = 160;
        targetVol *= 1.1;
      } else if (biome === 'desert') {
        targetFreq = 350;
      }
      if (weather === 'rain' || weather === 'storm') {
        targetFreq = Math.max(targetFreq, 920);
        targetVol *= 1.35;
      }
      if (isSwinging || speed > 18) {
        targetFreq = Math.max(targetFreq, 750 + Math.min(speed * 14, 600));
      }
      const now = this.ctx.currentTime;
      this.ambientFilter.frequency.setTargetAtTime(targetFreq, now, 0.25);
      this.ambientGain.gain.setTargetAtTime(targetVol, now, 0.25);
    }

    // Dynamic In-Game Radio Genre Sequencer
    if (!this.settings.musicEnabled || !this.settings.radioEnabled || this.settings.music <= 0.01) {
      return;
    }

    this.musicTimer += dt;
    const stepInterval =
      this.currentStation === 'Turbo Drive FM'
        ? 0.16
        : inCombat
          ? 0.2
          : this.currentStation === 'Jungle Pulse'
            ? 0.24
            : 0.36;

    if (this.musicTimer >= stepInterval) {
      this.musicTimer = 0;
      this.playRadioTrackStep(this.currentStation, inCombat);
      this.musicStep = (this.musicStep + 1) % 16;
    }
  }

  private playRadioTrackStep(station: RadioStation, inCombat: boolean): void {
    if (!this.ctx || !this.musicGain || station === 'Radio Off') return;
    const now = this.ctx.currentTime;

    let scale = [130.8, 155.6, 174.6, 196, 233.1];
    let wave: OscillatorType = 'triangle';
    let filterHz = 720;
    let octMult = 2;

    if (station === 'Turbo Drive FM') {
      // High-tempo driving synth-rock bass & arpeggio
      scale = [110, 130.8, 146.8, 164.8, 196, 220];
      wave = this.musicStep % 2 === 0 ? 'sawtooth' : 'square';
      filterHz = 1350;
      octMult = this.musicStep % 4 === 0 ? 1 : 2;
    } else if (station === 'Jungle Pulse') {
      // Percussive marimba-like pentatonic groove
      scale = [196, 220, 261.6, 293.7, 329.6];
      wave = 'sine';
      filterHz = 950;
      octMult = 1;
    } else if (station === 'Sunstone Acoustic') {
      // Phrygian desert guitar-like plucks
      scale = [146.8, 155.6, 196, 220, 233.1];
      wave = 'triangle';
      filterHz = 640;
      octMult = 1.5;
    } else if (station === 'Coral Horizon') {
      // Breezy coastal chord chimes
      scale = [174.6, 220, 261.6, 329.6, 392];
      wave = 'sine';
      filterHz = 820;
      octMult = 1;
    } else if (station === 'Abyssal Echo') {
      // Deep resonant cavern pulses
      scale = [82.4, 98, 110, 130.8, 146.8];
      wave = 'triangle';
      filterHz = 360;
      octMult = 1;
      if (this.musicStep % 3 !== 0) return;
    } else if (inCombat) {
      wave = 'sawtooth';
      filterHz = 1100;
    }

    if (station === 'City Synthwave' && !inCombat && this.musicStep % 2 === 1) return;

    const idx = (this.musicStep * 3 + (this.musicStep % 5)) % scale.length;
    const freq = scale[idx] * octMult;

    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = wave;
    osc.frequency.setValueAtTime(freq, now);

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(filterHz, now);

    const dur = station === 'Turbo Drive FM' ? 0.14 : station === 'Jungle Pulse' ? 0.16 : 0.34;
    g.gain.setValueAtTime(0.001, now);
    g.gain.linearRampToValueAtTime(station === 'Turbo Drive FM' || inCombat ? 0.16 : 0.11, now + 0.015);
    g.gain.exponentialRampToValueAtTime(0.001, now + dur);

    osc.connect(filter);
    filter.connect(g);
    g.connect(this.musicGain);
    osc.start(now);
    osc.stop(now + dur + 0.03);
  }

  public playWebThwip(): void {
    if (!this.ctx || !this.sfxGain) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(680, now);
    osc.frequency.exponentialRampToValueAtTime(190, now + 0.11);
    g.gain.setValueAtTime(0.28, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.12);
    osc.connect(g);
    g.connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + 0.13);
  }

  public playMeleeHit(heavy = false): void {
    if (!this.ctx || !this.sfxGain) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = heavy ? 'sawtooth' : 'sine';
    osc.frequency.setValueAtTime(heavy ? 180 : 240, now);
    osc.frequency.exponentialRampToValueAtTime(42, now + (heavy ? 0.18 : 0.1));
    g.gain.setValueAtTime(heavy ? 0.42 : 0.28, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + (heavy ? 0.2 : 0.11));
    osc.connect(g);
    g.connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + 0.22);
  }

  public playStunZap(): void {
    if (!this.ctx || !this.sfxGain) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'square';
    osc.frequency.setValueAtTime(920, now);
    osc.frequency.linearRampToValueAtTime(360, now + 0.15);
    g.gain.setValueAtTime(0.22, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.16);
    osc.connect(g);
    g.connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + 0.17);
  }

  public playJump(doubleJump = false): void {
    if (!this.ctx || !this.sfxGain) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(doubleJump ? 320 : 210, now);
    osc.frequency.exponentialRampToValueAtTime(doubleJump ? 620 : 420, now + 0.12);
    g.gain.setValueAtTime(0.18, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.13);
    osc.connect(g);
    g.connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + 0.14);
  }

  public playEmoteChime(friendly = true): void {
    if (!this.ctx || !this.sfxGain) return;
    const now = this.ctx.currentTime;
    const notes = friendly ? [440, 554.37, 659.25] : [330, 293.66];
    notes.forEach((n, i) => {
      if (!this.ctx || !this.sfxGain) return;
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = 'triangle';
      const t = now + i * 0.07;
      osc.frequency.setValueAtTime(n, t);
      g.gain.setValueAtTime(0.18, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.15);
      osc.connect(g);
      g.connect(this.sfxGain);
      osc.start(t);
      osc.stop(t + 0.16);
    });
  }

  public playPickup(rare = false): void {
    if (!this.ctx || !this.sfxGain) return;
    const now = this.ctx.currentTime;
    const notes = rare ? [523.25, 659.25, 783.99, 1046.5] : [587.3, 880];
    notes.forEach((n, idx) => {
      if (!this.ctx || !this.sfxGain) return;
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = 'triangle';
      const t = now + idx * 0.06;
      osc.frequency.setValueAtTime(n, t);
      g.gain.setValueAtTime(0.2, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.16);
      osc.connect(g);
      g.connect(this.sfxGain);
      osc.start(t);
      osc.stop(t + 0.18);
    });
  }

  public playWebBoom(): void {
    if (!this.ctx || !this.sfxGain) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(140, now);
    osc.frequency.exponentialRampToValueAtTime(28, now + 0.35);
    g.gain.setValueAtTime(0.45, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.38);
    osc.connect(g);
    g.connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + 0.4);
  }

  public speakLine(text: string): void {
    if (this.settings.dialogue <= 0.05) return;
    if (!this.ctx || !this.sfxGain) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(740, now);
    osc.frequency.setValueAtTime(880, now + 0.05);
    g.gain.setValueAtTime(0.1 * this.settings.dialogue, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.12);
    osc.connect(g);
    g.connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + 0.13);
    void text;
  }

  public dispose(): void {
    try {
      this.ambientNoiseNode?.stop();
      void this.ctx?.close();
    } catch {
      // ignore
    }
  }
}
