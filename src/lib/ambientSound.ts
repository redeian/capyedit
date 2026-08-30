/**
 * Subtle procedural ambient nature soundscape engine using the Web Audio API.
 * Synthesizes 4 organic, infinite, non-repeating, gentle natural atmospheres:
 * - "forest": Soft canopy breeze with rare, gentle distant birdsong
 * - "wind": Deep, calming slow-swelling mountain breeze
 * - "rain": Gentle, warm, soothing steady rainfall
 * - "snow": Ultra-subtle, quiet whispering winter stillness
 */

export type AmbientSoundPreset = "forest" | "wind" | "rain" | "snow";

export interface AmbientSoundOptions {
  preset?: AmbientSoundPreset;
  volume?: number;
}

export const AMBIENT_PRESETS: Array<{ id: AmbientSoundPreset; name: string; description: string }> = [
  { id: "forest", name: "Forest", description: "Gentle canopy breeze & distant birds" },
  { id: "wind", name: "Wind", description: "Deep calming mountain breeze" },
  { id: "rain", name: "Rain", description: "Soothing steady rainfall" },
  { id: "snow", name: "Snow", description: "Quiet whispering winter stillness" },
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

class AmbientEngine {
  private masterGain: GainNode | null = null;
  private isRunning = false;
  private birdTimer: ReturnType<typeof setTimeout> | null = null;
  private noiseNodes: AudioNode[] = [];
  private currentPreset: AmbientSoundPreset = "forest";
  private targetVolume = 0.22;

  public start(options: AmbientSoundOptions = {}): void {
    const ctx = getAudioContext();
    if (!ctx) return;

    this.currentPreset = options.preset || "forest";
    this.targetVolume = Math.max(0, Math.min(1, options.volume ?? 0.22));

    if (this.isRunning) {
      this.setVolume(this.targetVolume);
      return;
    }

    this.masterGain = ctx.createGain();
    this.masterGain.gain.setValueAtTime(0.001, ctx.currentTime);
    this.masterGain.gain.linearRampToValueAtTime(this.targetVolume, ctx.currentTime + 1.2);
    this.masterGain.connect(ctx.destination);

    this.isRunning = true;
    this.buildPreset(ctx, this.masterGain, this.currentPreset);
  }

  public stop(): void {
    if (!this.isRunning || !this.masterGain) return;
    const ctx = getAudioContext();
    if (ctx) {
      const now = ctx.currentTime;
      this.masterGain.gain.cancelScheduledValues(now);
      this.masterGain.gain.setValueAtTime(this.masterGain.gain.value, now);
      this.masterGain.gain.linearRampToValueAtTime(0.001, now + 0.8);
    }

    if (this.birdTimer) {
      clearTimeout(this.birdTimer);
      this.birdTimer = null;
    }

    setTimeout(() => {
      this.cleanup();
    }, 850);
  }

  public setVolume(volume: number): void {
    this.targetVolume = Math.max(0, Math.min(1, volume));
    if (this.masterGain && audioCtx) {
      this.masterGain.gain.linearRampToValueAtTime(this.targetVolume, audioCtx.currentTime + 0.3);
    }
  }

  public setPreset(preset: AmbientSoundPreset): void {
    if (this.currentPreset === preset) return;
    this.currentPreset = preset;
    if (this.isRunning) {
      this.stop();
      setTimeout(() => {
        this.start({ preset, volume: this.targetVolume });
      }, 900);
    }
  }

  private cleanup(): void {
    this.isRunning = false;
    for (const node of this.noiseNodes) {
      try {
        if ("stop" in node && typeof (node as AudioScheduledSourceNode).stop === "function") {
          (node as AudioScheduledSourceNode).stop();
        }
        node.disconnect();
      } catch {}
    }
    this.noiseNodes = [];
    if (this.masterGain) {
      try {
        this.masterGain.disconnect();
      } catch {}
      this.masterGain = null;
    }
  }

  private buildPreset(ctx: AudioContext, dest: GainNode, preset: AmbientSoundPreset): void {
    switch (preset) {
      case "forest":
        this.setupForest(ctx, dest);
        break;
      case "wind":
        this.setupWind(ctx, dest);
        break;
      case "rain":
        this.setupRain(ctx, dest);
        break;
      case "snow":
        this.setupSnow(ctx, dest);
        break;
    }
  }

  /**
   * Forest: Soft breeze with rare, distant quiet bird chirps
   */
  private setupForest(ctx: AudioContext, dest: GainNode): void {
    this.setupNoise(ctx, dest, {
      lowpassFreq: 340,
      lfoFreq: 0.16,
      lfoGain: 120,
      volume: 0.45,
    });
    this.scheduleNextBird(ctx);
  }

  /**
   * Wind: Deep, soothing slow mountain breeze
   */
  private setupWind(ctx: AudioContext, dest: GainNode): void {
    this.setupNoise(ctx, dest, {
      lowpassFreq: 260,
      lfoFreq: 0.12,
      lfoGain: 160,
      volume: 0.55,
    });
  }

  /**
   * Rain: Gentle, warm steady rainfall
   */
  private setupRain(ctx: AudioContext, dest: GainNode): void {
    // Generate pink noise for soft rain hiss
    const bufferSize = ctx.sampleRate * 3;
    const buffer = ctx.createBuffer(2, bufferSize, ctx.sampleRate);
    for (let channel = 0; channel < 2; channel++) {
      const data = buffer.getChannelData(channel);
      let b0 = 0, b1 = 0, b2 = 0;
      for (let i = 0; i < bufferSize; i++) {
        const white = Math.random() * 2 - 1;
        b0 = 0.99 * b0 + white * 0.05;
        b1 = 0.96 * b1 + white * 0.11;
        b2 = 0.86 * b2 + white * 0.25;
        data[i] = (b0 + b1 + b2) * 0.18;
      }
    }

    const noise = ctx.createBufferSource();
    noise.buffer = buffer;
    noise.loop = true;

    // Bandpass + Lowpass for warm rain texture
    const lowpass = ctx.createBiquadFilter();
    lowpass.type = "lowpass";
    lowpass.frequency.setValueAtTime(1100, ctx.currentTime);

    const highpass = ctx.createBiquadFilter();
    highpass.type = "highpass";
    highpass.frequency.setValueAtTime(250, ctx.currentTime);

    const rainGain = ctx.createGain();
    rainGain.gain.setValueAtTime(0.48, ctx.currentTime);

    noise.connect(highpass);
    highpass.connect(lowpass);
    lowpass.connect(rainGain);
    rainGain.connect(dest);

    noise.start();
    this.noiseNodes.push(noise, highpass, lowpass, rainGain);
  }

  /**
   * Snow: Ultra-quiet, whispering frosty stillness
   */
  private setupSnow(ctx: AudioContext, dest: GainNode): void {
    this.setupNoise(ctx, dest, {
      lowpassFreq: 220,
      highpassFreq: 120,
      lfoFreq: 0.08,
      lfoGain: 60,
      volume: 0.35,
    });
  }

  private setupNoise(
    ctx: AudioContext,
    dest: GainNode,
    options: {
      lowpassFreq: number;
      highpassFreq?: number;
      lfoFreq: number;
      lfoGain: number;
      volume: number;
    },
  ): void {
    const bufferSize = ctx.sampleRate * 4;
    const buffer = ctx.createBuffer(2, bufferSize, ctx.sampleRate);
    for (let channel = 0; channel < 2; channel++) {
      const data = buffer.getChannelData(channel);
      let b0 = 0, b1 = 0, b2 = 0;
      for (let i = 0; i < bufferSize; i++) {
        const white = Math.random() * 2 - 1;
        b0 = 0.99 * b0 + white * 0.05;
        b1 = 0.96 * b1 + white * 0.11;
        b2 = 0.86 * b2 + white * 0.25;
        data[i] = (b0 + b1 + b2) * 0.2;
      }
    }

    const noise = ctx.createBufferSource();
    noise.buffer = buffer;
    noise.loop = true;

    const filter = ctx.createBiquadFilter();
    filter.type = "lowpass";
    filter.frequency.setValueAtTime(options.lowpassFreq, ctx.currentTime);

    const lfo = ctx.createOscillator();
    const lfoGainNode = ctx.createGain();
    lfo.frequency.setValueAtTime(options.lfoFreq, ctx.currentTime);
    lfoGainNode.gain.setValueAtTime(options.lfoGain, ctx.currentTime);

    lfo.connect(lfoGainNode);
    lfoGainNode.connect(filter.frequency);

    const gainNode = ctx.createGain();
    gainNode.gain.setValueAtTime(options.volume, ctx.currentTime);

    if (options.highpassFreq) {
      const hp = ctx.createBiquadFilter();
      hp.type = "highpass";
      hp.frequency.setValueAtTime(options.highpassFreq, ctx.currentTime);

      noise.connect(hp);
      hp.connect(filter);
      this.noiseNodes.push(hp);
    } else {
      noise.connect(filter);
    }

    filter.connect(gainNode);
    gainNode.connect(dest);

    noise.start();
    lfo.start();

    this.noiseNodes.push(noise, filter, lfo, lfoGainNode, gainNode);
  }

  private scheduleNextBird(ctx: AudioContext): void {
    if (!this.isRunning || !this.masterGain) return;

    // Rare, distant bird chirp every 6 to 14 seconds
    const delay = 6000 + Math.random() * 8000;
    this.birdTimer = setTimeout(() => {
      if (!this.isRunning || !this.masterGain) return;
      this.playBirdChirp(ctx, this.masterGain);
      this.scheduleNextBird(ctx);
    }, delay);
  }

  private playBirdChirp(ctx: AudioContext, dest: GainNode): void {
    const now = ctx.currentTime;
    const notesCount = Math.floor(1 + Math.random() * 2);
    let noteTime = now;

    const birdBaseFreq = 2400 + Math.random() * 600;

    for (let i = 0; i < notesCount; i++) {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      const noteDuration = 0.06 + Math.random() * 0.03;

      osc.type = "sine";
      const startFreq = birdBaseFreq + (Math.random() - 0.5) * 300;
      const endFreq = startFreq + (Math.random() > 0.5 ? 350 : -250);

      osc.frequency.setValueAtTime(startFreq, noteTime);
      osc.frequency.exponentialRampToValueAtTime(endFreq, noteTime + noteDuration);

      // Very soft, distant volume
      gain.gain.setValueAtTime(0.001, noteTime);
      gain.gain.linearRampToValueAtTime(0.06, noteTime + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.001, noteTime + noteDuration);

      osc.connect(gain);
      gain.connect(dest);

      osc.start(noteTime);
      osc.stop(noteTime + noteDuration);

      noteTime += noteDuration + 0.05 + Math.random() * 0.06;
    }
  }
}

export const ambientEngine = new AmbientEngine();
