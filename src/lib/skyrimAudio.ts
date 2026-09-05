/**
 * Procedural Skyrim Zen Mode Audio Engine using the Web Audio API.
 * 100% synthesized soundscapes and UI audio accents. Zero external audio dependencies.
 *
 * Soundscape Presets:
 * - "throat-of-the-world": High Hrothgar mountain peaks with howling wind and low resonant atmospheric sweeps.
 * - "sovngarde": Hall of Valor ethereal drone, choral harmonic sine pads, and eternal mystical resonance.
 * - "tavern-hearth": Cozy Nordic inn with soft fire crackle impulses, glowing warmth, and gentle low hum.
 * - "aurora": Shimmering Northern Lights with sweeping high harmonic chorus and crystalline overtone movement.
 *
 * Accents:
 * - playEnterChime: Low Nordic ceremonial war drum transient followed by a warm bronze temple bell resonance.
 * - playExitSwoosh: Crisp ancient parchment and sheathed blade air friction slide.
 */

export type SkyrimSoundscapePreset =
  | "secunda"
  | "streets-of-whiterun"
  | "far-horizons"
  | "throat-of-the-world"
  | "sovngarde"
  | "tavern-hearth"
  | "aurora";

export interface SkyrimAudioOptions {
  preset?: SkyrimSoundscapePreset;
  volume?: number;
}

export const SKYRIM_PRESETS: Array<{
  id: SkyrimSoundscapePreset;
  name: string;
  realm: string;
  description: string;
  audioSrc?: string;
}> = [
  {
    id: "secunda",
    name: "Secunda (OST)",
    realm: "Skyrim Night",
    description: "The iconic nocturnal Skyrim piano & orchestra under the moons",
    audioSrc: "/assets/skyrim/secunda.mp3",
  },
  {
    id: "streets-of-whiterun",
    name: "Streets of Whiterun (OST)",
    realm: "Whiterun Hold",
    description: "Peaceful pastoral strings and flute reflecting the heart of Skyrim",
    audioSrc: "/assets/skyrim/the-streets-of-whiterun.mp3",
  },
  {
    id: "far-horizons",
    name: "Far Horizons (OST)",
    realm: "Skyrim Wilderness",
    description: "Grand sweeping brass and strings across ancient Nordic valleys",
    audioSrc: "/assets/skyrim/far-horizons.mp3",
  },
  {
    id: "throat-of-the-world",
    name: "Throat of the World",
    realm: "High Hrothgar",
    description: "Bitter mountain gusts, howling peaks, and eternal Nordic solitude",
  },
  {
    id: "sovngarde",
    name: "Sovngarde",
    realm: "Hall of Valor",
    description: "Ethereal choral drone, sacred harmonic choir, and misty resonance",
  },
  {
    id: "tavern-hearth",
    name: "The Bannered Mare",
    realm: "Whiterun Hearth",
    description: "Crackling stone fireplace, gentle timber shelter, and cozy warm embers",
  },
  {
    id: "aurora",
    name: "Skyrim Aurora",
    realm: "Tundra Night",
    description: "Luminous boreal overtones, crystalline choir, and shimmering celestial sky",
  },
];

let audioCtx: AudioContext | null = null;

function getAudioContext(): AudioContext | null {
  if (typeof window === "undefined") return null;
  const AudioContextClass =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
  if (!AudioContextClass) return null;
  if (!audioCtx) {
    audioCtx = new AudioContextClass();
  }
  if (audioCtx.state === "suspended") {
    audioCtx.resume().catch(() => {});
  }
  return audioCtx;
}

export class SkyrimAudioEngine {
  private masterGain: GainNode | null = null;
  private isRunning = false;
  private activeNodes: AudioNode[] = [];
  private activeIntervals: Array<ReturnType<typeof setInterval>> = [];
  private crackleTimer: ReturnType<typeof setTimeout> | null = null;
  private audioElement: HTMLAudioElement | null = null;
  private currentPreset: SkyrimSoundscapePreset = "secunda";
  private targetVolume = 0.35;

  public start(options: SkyrimAudioOptions = {}): void {
    this.currentPreset = options.preset || "secunda";
    this.targetVolume = Math.max(0, Math.min(1, options.volume ?? 0.35));

    if (this.isRunning) {
      this.setVolume(this.targetVolume);
      return;
    }

    const presetDef = SKYRIM_PRESETS.find((p) => p.id === this.currentPreset);
    if (presetDef?.audioSrc && typeof Audio !== "undefined") {
      this.isRunning = true;
      try {
        if (!this.audioElement) {
          this.audioElement = new Audio();
          this.audioElement.loop = true;
        }
        this.audioElement.src = presetDef.audioSrc;
        this.audioElement.volume = this.targetVolume;
        this.audioElement.play().catch(() => {});
      } catch {}
      return;
    }

    const ctx = getAudioContext();
    if (!ctx) return;

    this.masterGain = ctx.createGain();
    this.masterGain.gain.setValueAtTime(0.001, ctx.currentTime);
    this.masterGain.gain.linearRampToValueAtTime(this.targetVolume, ctx.currentTime + 1.5);
    this.masterGain.connect(ctx.destination);

    this.isRunning = true;
    this.buildPreset(ctx, this.masterGain, this.currentPreset);
  }

  public stop(): void {
    if (!this.isRunning) return;

    if (this.audioElement) {
      try {
        this.audioElement.pause();
        this.audioElement.currentTime = 0;
      } catch {}
    }

    const ctx = getAudioContext();
    if (ctx && this.masterGain) {
      const now = ctx.currentTime;
      this.masterGain.gain.cancelScheduledValues(now);
      this.masterGain.gain.setValueAtTime(this.masterGain.gain.value, now);
      this.masterGain.gain.linearRampToValueAtTime(0.001, now + 0.8);
    }

    this.clearIntervals();

    setTimeout(() => {
      this.cleanup();
    }, 850);
  }

  public setVolume(volume: number): void {
    this.targetVolume = Math.max(0, Math.min(1, volume));
    if (this.audioElement) {
      this.audioElement.volume = this.targetVolume;
    }
    const ctx = getAudioContext();
    if (this.masterGain && ctx) {
      this.masterGain.gain.linearRampToValueAtTime(this.targetVolume, ctx.currentTime + 0.3);
    }
  }

  public setPreset(preset: SkyrimSoundscapePreset): void {
    if (this.currentPreset === preset) return;
    this.currentPreset = preset;
    if (this.isRunning) {
      this.stop();
      setTimeout(() => {
        this.start({ preset, volume: this.targetVolume });
      }, 900);
    }
  }

  /**
   * Accent: Nordic Drum + Bronze Bell chime when entering Zen mode
   */
  public playEnterChime(volume = 0.5): void {
    const ctx = getAudioContext();
    if (!ctx) return;

    const vol = Math.max(0, Math.min(1, volume));
    const now = ctx.currentTime;

    // 1. Deep Nordic ceremonial drum (thump + pitch drop)
    const drumOsc = ctx.createOscillator();
    const drumGain = ctx.createGain();
    drumOsc.type = "triangle";
    drumOsc.frequency.setValueAtTime(110, now);
    drumOsc.frequency.exponentialRampToValueAtTime(32, now + 0.6);

    drumGain.gain.setValueAtTime(vol * 0.7, now);
    drumGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.9);

    drumOsc.connect(drumGain);
    drumGain.connect(ctx.destination);
    drumOsc.start(now);
    drumOsc.stop(now + 0.9);

    // 2. High bronze bell resonance with rich overtones (G4 & D5 harmonics)
    const bellFrequencies = [392.0, 587.33, 783.99, 1174.66];
    bellFrequencies.forEach((freq, index) => {
      const bellOsc = ctx.createOscillator();
      const bellGain = ctx.createGain();
      bellOsc.type = "sine";
      bellOsc.frequency.setValueAtTime(freq, now + 0.05);

      const decayTime = 2.4 - index * 0.3;
      const initialAmp = (vol * 0.25) / (index + 1);

      bellGain.gain.setValueAtTime(0.0001, now);
      bellGain.gain.linearRampToValueAtTime(initialAmp, now + 0.08);
      bellGain.gain.exponentialRampToValueAtTime(0.0001, now + decayTime);

      bellOsc.connect(bellGain);
      bellGain.connect(ctx.destination);
      bellOsc.start(now + 0.05);
      bellOsc.stop(now + decayTime);
    });
  }

  /**
   * Accent: Blade sheathe & parchment swoosh when exiting Zen mode
   */
  public playExitSwoosh(volume = 0.4): void {
    const ctx = getAudioContext();
    if (!ctx) return;

    const vol = Math.max(0, Math.min(1, volume));
    const now = ctx.currentTime;

    // Filtered noise swoosh with dynamic sweep
    const bufferSize = Math.floor(ctx.sampleRate * 0.6);
    const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) {
      data[i] = (Math.random() * 2 - 1) * 0.4;
    }

    const noise = ctx.createBufferSource();
    noise.buffer = buffer;

    const filter = ctx.createBiquadFilter();
    filter.type = "bandpass";
    filter.frequency.setValueAtTime(2200, now);
    filter.frequency.exponentialRampToValueAtTime(450, now + 0.45);
    filter.Q.setValueAtTime(3.5, now);

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(vol * 0.6, now + 0.08);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.5);

    noise.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);

    noise.start(now);
    noise.stop(now + 0.5);
  }

  private clearIntervals(): void {
    if (this.crackleTimer !== null) {
      clearTimeout(this.crackleTimer);
      this.crackleTimer = null;
    }
    for (const item of this.activeIntervals) {
      clearInterval(item);
    }
    this.activeIntervals = [];
  }

  private cleanup(): void {
    this.isRunning = false;
    this.clearIntervals();

    for (const node of this.activeNodes) {
      try {
        if ("stop" in node && typeof (node as AudioScheduledSourceNode).stop === "function") {
          (node as AudioScheduledSourceNode).stop();
        }
        node.disconnect();
      } catch {}
    }
    this.activeNodes = [];

    if (this.masterGain) {
      try {
        this.masterGain.disconnect();
      } catch {}
      this.masterGain = null;
    }
  }

  private buildPreset(ctx: AudioContext, dest: GainNode, preset: SkyrimSoundscapePreset): void {
    switch (preset) {
      case "throat-of-the-world":
        this.setupThroatOfTheWorld(ctx, dest);
        break;
      case "sovngarde":
        this.setupSovngarde(ctx, dest);
        break;
      case "tavern-hearth":
        this.setupTavernHearth(ctx, dest);
        break;
      case "aurora":
        this.setupAurora(ctx, dest);
        break;
    }
  }

  /**
   * Throat of the World:
   * Layered howling pink/brown noise, low whistling mountain gusts, deep resonant peak hum.
   */
  private setupThroatOfTheWorld(ctx: AudioContext, dest: GainNode): void {
    // 1. Brown noise base for howling mountain wind
    const bufferSize = ctx.sampleRate * 4;
    const buffer = ctx.createBuffer(2, bufferSize, ctx.sampleRate);
    for (let c = 0; c < 2; c++) {
      const ch = buffer.getChannelData(c);
      let lastOut = 0.0;
      for (let i = 0; i < bufferSize; i++) {
        const white = Math.random() * 2 - 1;
        lastOut = (lastOut + 0.02 * white) / 1.02;
        ch[i] = lastOut * 3.5;
      }
    }

    const windSource = ctx.createBufferSource();
    windSource.buffer = buffer;
    windSource.loop = true;

    // Sweeping bandpass for gusting mountain peaks
    const filter = ctx.createBiquadFilter();
    filter.type = "bandpass";
    filter.frequency.setValueAtTime(320, ctx.currentTime);
    filter.Q.setValueAtTime(2.0, ctx.currentTime);

    const lfo = ctx.createOscillator();
    lfo.type = "sine";
    lfo.frequency.setValueAtTime(0.08, ctx.currentTime);

    const lfoGain = ctx.createGain();
    lfoGain.gain.setValueAtTime(180, ctx.currentTime);

    lfo.connect(lfoGain);
    lfoGain.connect(filter.frequency);

    const windGain = ctx.createGain();
    windGain.gain.setValueAtTime(0.45, ctx.currentTime);

    windSource.connect(filter);
    filter.connect(windGain);
    windGain.connect(dest);

    windSource.start();
    lfo.start();
    this.activeNodes.push(windSource, filter, lfo, lfoGain, windGain);

    // 2. Low drone (Throat of the World mountain altitude resonance at 65Hz / 98Hz)
    const droneOsc = ctx.createOscillator();
    droneOsc.type = "sine";
    droneOsc.frequency.setValueAtTime(65.4, ctx.currentTime); // C2

    const droneGain = ctx.createGain();
    droneGain.gain.setValueAtTime(0.2, ctx.currentTime);

    droneOsc.connect(droneGain);
    droneGain.connect(dest);
    droneOsc.start();
    this.activeNodes.push(droneOsc, droneGain);
  }

  /**
   * Sovngarde:
   * Choral drone, fifth/octave harmonic sine choir (D2, A2, D3, F#3),
   * low rolling resonance and mystical presence.
   */
  private setupSovngarde(ctx: AudioContext, dest: GainNode): void {
    // Ancient Nordic choir chords: D2 (73.4), A2 (110.0), D3 (146.8), F#3 (185.0), A3 (220.0)
    const choirNotes = [73.42, 110.0, 146.83, 185.0, 220.0];

    choirNotes.forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      osc.type = idx % 2 === 0 ? "sine" : "triangle";
      osc.frequency.setValueAtTime(freq, ctx.currentTime);

      // Gentle detune drift
      const lfo = ctx.createOscillator();
      lfo.type = "sine";
      lfo.frequency.setValueAtTime(0.05 + idx * 0.02, ctx.currentTime);

      const lfoGain = ctx.createGain();
      lfoGain.gain.setValueAtTime(1.5 + idx * 0.5, ctx.currentTime);

      lfo.connect(lfoGain);
      lfoGain.connect(osc.frequency);

      const noteGain = ctx.createGain();
      noteGain.gain.setValueAtTime(0.08 / (idx + 1), ctx.currentTime);

      // Lowpass to give warm vocal choir body
      const filter = ctx.createBiquadFilter();
      filter.type = "lowpass";
      filter.frequency.setValueAtTime(450 + idx * 100, ctx.currentTime);

      osc.connect(filter);
      filter.connect(noteGain);
      noteGain.connect(dest);

      osc.start();
      lfo.start();
      this.activeNodes.push(osc, lfo, lfoGain, filter, noteGain);
    });

    // Sub drone rumble
    const subOsc = ctx.createOscillator();
    subOsc.type = "sine";
    subOsc.frequency.setValueAtTime(36.71, ctx.currentTime); // D1
    const subGain = ctx.createGain();
    subGain.gain.setValueAtTime(0.18, ctx.currentTime);

    subOsc.connect(subGain);
    subGain.connect(dest);
    subOsc.start();
    this.activeNodes.push(subOsc, subGain);
  }

  /**
   * Tavern Hearth (The Bannered Mare):
   * Soft pink noise base, warm room resonance, and procedural wood crackle impulses.
   */
  private setupTavernHearth(ctx: AudioContext, dest: GainNode): void {
    // 1. Warm fire bed roar (lowpass pink noise)
    const bufferSize = ctx.sampleRate * 3;
    const buffer = ctx.createBuffer(2, bufferSize, ctx.sampleRate);
    for (let c = 0; c < 2; c++) {
      const ch = buffer.getChannelData(c);
      let b0 = 0, b1 = 0, b2 = 0;
      for (let i = 0; i < bufferSize; i++) {
        const white = Math.random() * 2 - 1;
        b0 = 0.99 * b0 + white * 0.05;
        b1 = 0.96 * b1 + white * 0.11;
        b2 = 0.86 * b2 + white * 0.25;
        ch[i] = (b0 + b1 + b2) * 0.22;
      }
    }

    const fireSource = ctx.createBufferSource();
    fireSource.buffer = buffer;
    fireSource.loop = true;

    const fireFilter = ctx.createBiquadFilter();
    fireFilter.type = "lowpass";
    fireFilter.frequency.setValueAtTime(260, ctx.currentTime);

    const fireGain = ctx.createGain();
    fireGain.gain.setValueAtTime(0.35, ctx.currentTime);

    fireSource.connect(fireFilter);
    fireFilter.connect(fireGain);
    fireGain.connect(dest);

    fireSource.start();
    this.activeNodes.push(fireSource, fireFilter, fireGain);

    // 2. Procedural wooden fire crackle impulses
    const triggerCrackle = () => {
      if (!this.isRunning) return;
      const now = ctx.currentTime;
      const crackleOsc = ctx.createOscillator();
      crackleOsc.type = "sine";
      crackleOsc.frequency.setValueAtTime(900 + Math.random() * 1800, now);

      const crackleGain = ctx.createGain();
      crackleGain.gain.setValueAtTime(0.001, now);
      crackleGain.gain.linearRampToValueAtTime(0.07 + Math.random() * 0.08, now + 0.005);
      crackleGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.03 + Math.random() * 0.04);

      crackleOsc.connect(crackleGain);
      crackleGain.connect(dest);

      crackleOsc.start(now);
      crackleOsc.stop(now + 0.08);

      const nextDelay = 120 + Math.random() * 450;
      this.crackleTimer = setTimeout(triggerCrackle, nextDelay);
    };

    triggerCrackle();
  }

  /**
   * Aurora:
   * Shimmering boreal chorus, sweeping high sine harmonics, ethereal glass-like presence.
   */
  private setupAurora(ctx: AudioContext, dest: GainNode): void {
    // Ethereal harmonics: 432Hz tuning (A=432, E=648, B=972, F#=1296)
    const auroraFreqs = [432.0, 648.0, 972.0, 1296.0];

    auroraFreqs.forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      osc.type = "sine";
      osc.frequency.setValueAtTime(freq, ctx.currentTime);

      // Shimmer LFO for gentle celestial breathing
      const lfo = ctx.createOscillator();
      lfo.type = "sine";
      lfo.frequency.setValueAtTime(0.1 + idx * 0.05, ctx.currentTime);

      const lfoGain = ctx.createGain();
      lfoGain.gain.setValueAtTime(3.0 + idx * 2.0, ctx.currentTime);

      lfo.connect(lfoGain);
      lfoGain.connect(osc.frequency);

      const noteGain = ctx.createGain();
      noteGain.gain.setValueAtTime(0.045 / (idx + 1), ctx.currentTime);

      // High gentle bandpass
      const bp = ctx.createBiquadFilter();
      bp.type = "bandpass";
      bp.frequency.setValueAtTime(freq, ctx.currentTime);
      bp.Q.setValueAtTime(1.5, ctx.currentTime);

      osc.connect(bp);
      bp.connect(noteGain);
      noteGain.connect(dest);

      osc.start();
      lfo.start();
      this.activeNodes.push(osc, lfo, lfoGain, bp, noteGain);
    });

    // Quiet highpass background whisper
    const bufferSize = ctx.sampleRate * 2;
    const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) {
      data[i] = (Math.random() * 2 - 1) * 0.05;
    }

    const whisper = ctx.createBufferSource();
    whisper.buffer = buffer;
    whisper.loop = true;

    const hp = ctx.createBiquadFilter();
    hp.type = "highpass";
    hp.frequency.setValueAtTime(3200, ctx.currentTime);

    const whisperGain = ctx.createGain();
    whisperGain.gain.setValueAtTime(0.08, ctx.currentTime);

    whisper.connect(hp);
    hp.connect(whisperGain);
    whisperGain.connect(dest);

    whisper.start();
    this.activeNodes.push(whisper, hp, whisperGain);
  }
}

export const skyrimAudioEngine = new SkyrimAudioEngine();
