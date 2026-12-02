import { AudioSettings, BiomeId, WeatherMode } from '../types/game';

export type MusicTheme = 'menu' | 'exploration' | 'combat' | 'boss' | 'story';
export type SurfaceType = 'concrete' | 'grass' | 'water' | 'metal' | 'cave';

/**
 * Multi-bus Web Audio API Synthesizer for STRAND: New Meridian.
 * Generates 5 dynamic music themes (Menu, Exploration, Combat, Boss, Story),
 * surface-aware footsteps, weather wind/rain/thunder, police sirens, bird chirps,
 * combat impacts, and NPC dialogue chimes with zero external MP3 dependencies.
 */
export class ProceduralAudio {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private sfxGain: GainNode | null = null;
  private musicGain: GainNode | null = null;
  private ambientGain: GainNode | null = null;
  private dialogueGain: GainNode | null = null;
  private noiseBuffer: AudioBuffer | null = null;
  private ambientTimer = 0;
  private stepTimer = 0;
  private musicStep = 0;
  private sirenTimer = 0;
  private settings: AudioSettings;
  private unlocked = false;
  private activeStation = 'City Synthwave';
  private activeTheme: MusicTheme = 'menu';

  constructor(settings: AudioSettings) {
    this.settings = { ...settings };
  }

  public get currentStation(): string {
    if (this.settings.muted) return 'Muted';
    if (!this.settings.musicEnabled) return 'Audio Off';
    if (this.activeTheme === 'boss') return 'Boss Encounter Score';
    if (this.activeTheme === 'combat') return 'Tactical Combat Beat';
    if (this.activeTheme === 'story') return 'Meridian Story Theme';
    if (this.activeTheme === 'menu') return 'Main Menu Overture';
    if (!this.settings.radioEnabled) return 'Heroic Ambient';
    return this.activeStation;
  }

  public setTheme(theme: MusicTheme): void {
    this.activeTheme = theme;
  }

  public unlock(): void {
    if (this.unlocked) {
      if (this.ctx && this.ctx.state === 'suspended') {
        void this.ctx.resume();
      }
      return;
    }
    try {
      const AC = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      this.ctx = new AC();
      this.masterGain = this.ctx.createGain();
      this.sfxGain = this.ctx.createGain();
      this.musicGain = this.ctx.createGain();
      this.ambientGain = this.ctx.createGain();
      this.dialogueGain = this.ctx.createGain();

      this.sfxGain.connect(this.masterGain);
      this.musicGain.connect(this.masterGain);
      this.ambientGain.connect(this.masterGain);
      this.dialogueGain.connect(this.masterGain);
      this.masterGain.connect(this.ctx.destination);

      // Shared 1-second white noise buffer for wind, rain, thunder, punches, and footsteps
      const sr = this.ctx.sampleRate;
      const buf = this.ctx.createBuffer(1, sr, sr);
      const ch = buf.getChannelData(0);
      for (let i = 0; i < sr; i++) ch[i] = Math.random() * 2 - 1;
      this.noiseBuffer = buf;

      this.applySettings(this.settings);
      this.unlocked = true;
    } catch {
      // Web Audio blocked or unavailable
    }
  }

  public applySettings(settings: AudioSettings): void {
    this.settings = { ...settings };
    if (!this.ctx || !this.masterGain || !this.sfxGain || !this.musicGain || !this.ambientGain || !this.dialogueGain) {
      return;
    }
    const t = this.ctx.currentTime;
    const m = settings.muted ? 0 : settings.master;
    this.masterGain.gain.setTargetAtTime(m, t, 0.04);
    this.sfxGain.gain.setTargetAtTime(settings.sfx, t, 0.04);
    this.musicGain.gain.setTargetAtTime(settings.musicEnabled ? settings.music : 0, t, 0.04);
    this.ambientGain.gain.setTargetAtTime(settings.ambient, t, 0.04);
    this.dialogueGain.gain.setTargetAtTime(settings.dialogue, t, 0.04);
  }

  private playTone(
    freqStart: number,
    freqEnd: number,
    duration: number,
    type: OscillatorType,
    bus: GainNode | null,
    volume = 0.25,
    delay = 0,
  ): void {
    if (!this.ctx || !bus || this.settings.muted) return;
    try {
      const now = this.ctx.currentTime + delay;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(Math.max(25, freqStart), now);
      osc.frequency.exponentialRampToValueAtTime(Math.max(25, freqEnd), now + duration);

      gain.gain.setValueAtTime(0.001, now);
      gain.gain.linearRampToValueAtTime(volume, now + Math.min(0.025, duration * 0.2));
      gain.gain.exponentialRampToValueAtTime(0.001, now + duration);

      osc.connect(gain);
      gain.connect(bus);
      osc.start(now);
      osc.stop(now + duration + 0.03);
    } catch {
      // Ignore oscillator errors
    }
  }

  private playNoiseBurst(
    duration: number,
    filterType: BiquadFilterType,
    filterFreq: number,
    bus: GainNode | null,
    volume = 0.12,
  ): void {
    if (!this.ctx || !bus || !this.noiseBuffer || this.settings.muted) return;
    try {
      const now = this.ctx.currentTime;
      const src = this.ctx.createBufferSource();
      src.buffer = this.noiseBuffer;
      const filter = this.ctx.createBiquadFilter();
      filter.type = filterType;
      filter.frequency.setValueAtTime(filterFreq, now);
      const gain = this.ctx.createGain();
      gain.gain.setValueAtTime(0.001, now);
      gain.gain.linearRampToValueAtTime(volume, now + Math.min(0.03, duration * 0.25));
      gain.gain.exponentialRampToValueAtTime(0.001, now + duration);

      src.connect(filter);
      filter.connect(gain);
      gain.connect(bus);
      src.start(now, Math.random() * 0.5, duration);
    } catch {
      // Ignore
    }
  }

  public playWebThwip(): void {
    this.playTone(980, 290, 0.13, 'triangle', this.sfxGain, 0.24);
    this.playNoiseBurst(0.09, 'bandpass', 2400, this.sfxGain, 0.1);
  }

  public playMeleeHit(heavy = false): void {
    this.playTone(heavy ? 145 : 210, heavy ? 42 : 68, heavy ? 0.22 : 0.13, 'sawtooth', this.sfxGain, heavy ? 0.34 : 0.22);
    this.playNoiseBurst(heavy ? 0.14 : 0.08, 'lowpass', heavy ? 700 : 1200, this.sfxGain, heavy ? 0.22 : 0.12);
  }

  public playWebBoom(): void {
    this.playTone(170, 34, 0.38, 'square', this.sfxGain, 0.32);
    this.playNoiseBurst(0.32, 'lowpass', 900, this.sfxGain, 0.24);
  }

  public playStunZap(): void {
    this.playTone(760, 1280, 0.17, 'sawtooth', this.sfxGain, 0.2);
    this.playTone(520, 260, 0.2, 'square', this.sfxGain, 0.14, 0.05);
  }

  public playJump(doubleJump = false): void {
    this.playTone(doubleJump ? 340 : 210, doubleJump ? 660 : 410, 0.15, 'sine', this.sfxGain, 0.16);
  }

  public playLand(heavy = false): void {
    this.playTone(heavy ? 110 : 140, 48, heavy ? 0.18 : 0.09, 'triangle', this.sfxGain, heavy ? 0.22 : 0.12);
    this.playNoiseBurst(0.08, 'lowpass', 500, this.sfxGain, heavy ? 0.16 : 0.08);
  }

  public playFootstep(surface: SurfaceType): void {
    if (surface === 'water') {
      this.playNoiseBurst(0.11, 'bandpass', 1100, this.sfxGain, 0.09);
      this.playTone(320, 180, 0.07, 'sine', this.sfxGain, 0.05);
    } else if (surface === 'grass') {
      this.playNoiseBurst(0.06, 'bandpass', 1800, this.sfxGain, 0.05);
    } else if (surface === 'metal') {
      this.playTone(310, 190, 0.06, 'triangle', this.sfxGain, 0.07);
    } else if (surface === 'cave') {
      this.playTone(155, 85, 0.08, 'sine', this.sfxGain, 0.08);
    } else {
      this.playNoiseBurst(0.045, 'lowpass', 900, this.sfxGain, 0.06);
    }
  }

  public playPickup(major = false): void {
    this.playTone(523, 784, 0.16, 'triangle', this.sfxGain, 0.2);
    if (major) {
      this.playTone(784, 1046, 0.22, 'sine', this.sfxGain, 0.18, 0.08);
    }
  }

  public playEmoteChime(friendly = true): void {
    if (friendly) {
      this.playTone(440, 660, 0.14, 'sine', this.dialogueGain, 0.22);
      this.playTone(660, 880, 0.16, 'triangle', this.dialogueGain, 0.18, 0.09);
    } else {
      this.playTone(320, 175, 0.2, 'sawtooth', this.dialogueGain, 0.18);
    }
  }

  public playEnemyReaction(): void {
    this.playTone(230, 145, 0.14, 'sawtooth', this.dialogueGain, 0.12);
  }

  public playBirdChirp(): void {
    this.playTone(1950, 2550, 0.09, 'sine', this.ambientGain, 0.06);
    this.playTone(2200, 1780, 0.08, 'sine', this.ambientGain, 0.05, 0.1);
  }

  public playThunder(): void {
    this.playTone(72, 28, 0.85, 'sawtooth', this.ambientGain, 0.26);
    this.playNoiseBurst(0.95, 'lowpass', 380, this.ambientGain, 0.28);
  }

  public playSiren(): void {
    this.playTone(640, 920, 0.35, 'triangle', this.ambientGain, 0.09);
    this.playTone(920, 620, 0.35, 'triangle', this.ambientGain, 0.08, 0.36);
  }

  public update(
    dt: number,
    biome: BiomeId,
    weather: WeatherMode,
    inCombat: boolean,
    isSwinging: boolean,
    speed: number,
    inVehicle = false,
    options?: {
      inBoss?: boolean;
      inStory?: boolean;
      inTitle?: boolean;
      wantedLevel?: number;
      insideInterior?: boolean;
    },
  ): void {
    if (!this.unlocked || !this.ctx || this.settings.muted) return;

    if (options?.inTitle) this.activeTheme = 'menu';
    else if (options?.inBoss) this.activeTheme = 'boss';
    else if (options?.inStory) this.activeTheme = 'story';
    else if (inCombat) this.activeTheme = 'combat';
    else this.activeTheme = 'exploration';

    // Station label by biome / vehicle
    if (inVehicle) this.activeStation = 'Turbo Drive FM';
    else if (biome === 'jungle' || biome === 'forest') this.activeStation = 'Emerald Canopy Pulse';
    else if (biome === 'chinatown') this.activeStation = 'Lantern Silk Pentatonic';
    else if (biome === 'desert') this.activeStation = 'Sunstone Canyon Drift';
    else if (biome === 'ocean' || biome === 'beach' || biome === 'island' || biome === 'waterfront') {
      this.activeStation = 'Coral Tide Waves';
    } else if (biome === 'caves' || biome === 'subway') {
      this.activeStation = 'Abyssal Echoes';
    } else {
      this.activeStation = 'City Synthwave';
    }

    // Dynamic ambient wind, rain, snow chill, ocean & bird ambience
    this.ambientTimer += dt;
    if (this.ambientTimer >= 0.48) {
      this.ambientTimer = 0;
      if (!options?.insideInterior) {
        if (weather === 'rain' || weather === 'storm') {
          this.playNoiseBurst(0.45, 'bandpass', 1550, this.ambientGain, weather === 'storm' ? 0.14 : 0.09);
        } else if (weather === 'snow' || weather === 'fog') {
          this.playNoiseBurst(0.48, 'lowpass', 620, this.ambientGain, 0.07);
        } else if (isSwinging || speed > 14) {
          this.playNoiseBurst(0.24, 'bandpass', 720, this.ambientGain, 0.08);
        } else if (biome === 'ocean' || biome === 'beach' || biome === 'waterfront') {
          this.playNoiseBurst(0.5, 'lowpass', 420, this.ambientGain, 0.07);
        } else if ((biome === 'park' || biome === 'jungle' || biome === 'forest') && Math.random() < 0.28) {
          this.playBirdChirp();
        }
      }
    }

    // Police sirens when wanted >= 1
    if ((options?.wantedLevel ?? 0) > 0 && !options?.inTitle) {
      this.sirenTimer += dt;
      if (this.sirenTimer >= 1.55) {
        this.sirenTimer = 0;
        this.playSiren();
      }
    }

    // Multi-theme rhythmic music sequencer
    const musicAllowed =
      this.settings.musicEnabled &&
      (this.activeTheme !== 'exploration' || this.settings.radioEnabled);
    if (!musicAllowed) return;

    const beatInterval =
      this.activeTheme === 'boss'
        ? 0.25
        : this.activeTheme === 'combat'
          ? 0.3
          : this.activeTheme === 'story'
            ? 0.65
            : this.activeTheme === 'menu'
              ? 0.56
              : inVehicle
                ? 0.34
                : 0.44;

    this.stepTimer += dt;
    if (this.stepTimer >= beatInterval) {
      this.stepTimer = 0;
      const s = this.musicStep++;

      if (this.activeTheme === 'boss') {
        const bass = [98, 98, 116.5, 98, 130.8, 123.5, 110, 92.5];
        const lead = [196, 233.1, 261.6, 293.7, 311.1, 293.7, 233.1, 196];
        this.playTone(bass[s % bass.length], bass[s % bass.length] * 0.96, 0.21, 'sawtooth', this.musicGain, 0.14);
        if (s % 2 === 0) {
          this.playTone(lead[s % lead.length], lead[s % lead.length], 0.18, 'square', this.musicGain, 0.08);
        }
        if (s % 2 === 1) this.playNoiseBurst(0.05, 'highpass', 3200, this.musicGain, 0.06);
      } else if (this.activeTheme === 'combat') {
        const notes = [110, 110, 130.8, 146.8, 110, 164.8, 146.8, 130.8];
        this.playTone(notes[s % notes.length], notes[s % notes.length] * 0.98, 0.22, 'sawtooth', this.musicGain, 0.12);
        if (s % 2 === 0) this.playNoiseBurst(0.04, 'highpass', 3800, this.musicGain, 0.04);
      } else if (this.activeTheme === 'story') {
        const pad = [220, 261.6, 329.6, 293.7, 246.9, 196];
        this.playTone(pad[s % pad.length], pad[s % pad.length], 0.58, 'sine', this.musicGain, 0.1);
        this.playTone(pad[s % pad.length] * 1.5, pad[s % pad.length] * 1.5, 0.5, 'triangle', this.musicGain, 0.05);
      } else if (this.activeTheme === 'menu') {
        const arp = [196, 246.9, 293.7, 392, 329.6, 293.7, 246.9, 196];
        this.playTone(arp[s % arp.length], arp[s % arp.length], 0.45, 'triangle', this.musicGain, 0.09);
        if (s % 4 === 0) this.playTone(98, 98, 0.9, 'sine', this.musicGain, 0.1);
      } else if (biome === 'chinatown') {
        // Pentatonic scale
        const penta = [261.6, 293.7, 329.6, 392, 440, 392, 329.6, 293.7];
        this.playTone(penta[s % penta.length], penta[s % penta.length], 0.34, 'triangle', this.musicGain, 0.08);
      } else if (biome === 'jungle' || biome === 'forest') {
        const notes = [146.8, 174.6, 196, 220, 174.6, 146.8, 261.6, 220];
        this.playTone(notes[s % notes.length], notes[s % notes.length], 0.3, 'triangle', this.musicGain, 0.08);
      } else if (biome === 'desert') {
        const notes = [164.8, 196, 220, 246.9, 220, 196, 174.6, 164.8];
        this.playTone(notes[s % notes.length], notes[s % notes.length], 0.36, 'sine', this.musicGain, 0.08);
      } else if (biome === 'caves' || biome === 'subway') {
        const notes = [110, 123.5, 130.8, 110, 98, 110];
        this.playTone(notes[s % notes.length], notes[s % notes.length], 0.44, 'sine', this.musicGain, 0.08);
      } else {
        const notes = inVehicle ? [130.8, 164.8, 196, 220, 261.6, 220, 196, 164.8] : [130.8, 196, 246.9, 220];
        this.playTone(notes[s % notes.length], notes[s % notes.length], 0.32, inVehicle ? 'sawtooth' : 'triangle', this.musicGain, 0.075);
      }
    }
  }

  public dispose(): void {
    if (this.ctx) {
      void this.ctx.close();
      this.ctx = null;
    }
  }
}
