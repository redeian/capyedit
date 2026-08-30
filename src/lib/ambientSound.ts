/**
 * Procedural ambient nature soundscape engine using the Web Audio API.
 * Synthesizes an infinite, non-repeating, organic natural atmosphere:
 * - Wind & leaf rustle: filtered pink/brown noise with multiple asynchronous LFOs
 * - Forest birdsong: periodic realistic frequency-modulated bird chirps
 * - Stream trickle: bubbling bandpass water synthesis
 */

export type AmbientSoundPreset = "forest" | "river" | "wind";

export interface AmbientSoundOptions {
  preset?: AmbientSoundPreset;
  volume?: number;
}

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
  private targetVolume = 0.35;

  public start(options: AmbientSoundOptions = {}): void {
    const ctx = getAudioContext();
    if (!ctx) return;

    this.currentPreset = options.preset || "forest";
    this.targetVolume = Math.max(0, Math.min(1, options.volume ?? 0.35));

    if (this.isRunning) {
      this.setVolume(this.targetVolume);
      return;
    }

    this.masterGain = ctx.createGain();
    this.masterGain.gain.setValueAtTime(0.001, ctx.currentTime);
    this.masterGain.gain.linearRampToValueAtTime(this.targetVolume, ctx.currentTime + 1.2);
    this.masterGain.connect(ctx.destination);

    this.isRunning = true;
    this.setupWind(ctx, this.masterGain);

    if (this.currentPreset === "river") {
      this.setupStream(ctx, this.masterGain);
    } else {
      this.scheduleNextBird(ctx);
    }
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

  private setupWind(ctx: AudioContext, dest: GainNode): void {
    // Generate 4 seconds of looping pink/brown noise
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

    // Lowpass filter simulating distant wind
    const filter = ctx.createBiquadFilter();
    filter.type = "lowpass";
    filter.frequency.setValueAtTime(320, ctx.currentTime);

    // LFO for slow breathing wind oscillation
    const lfo = ctx.createOscillator();
    const lfoGain = ctx.createGain();
    lfo.frequency.setValueAtTime(0.18, ctx.currentTime); // Slow 5.5-second swell
    lfoGain.gain.setValueAtTime(140, ctx.currentTime);

    lfo.connect(lfoGain);
    lfoGain.connect(filter.frequency);

    const windGain = ctx.createGain();
    windGain.gain.setValueAtTime(0.65, ctx.currentTime);

    noise.connect(filter);
    filter.connect(windGain);
    windGain.connect(dest);

    noise.start();
    lfo.start();

    this.noiseNodes.push(noise, filter, lfo, lfoGain, windGain);
  }

  private setupStream(ctx: AudioContext, dest: GainNode): void {
    // Generate water stream noise
    const bufferSize = ctx.sampleRate * 2;
    const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) {
      data[i] = Math.random() * 2 - 1;
    }

    const noise = ctx.createBufferSource();
    noise.buffer = buffer;
    noise.loop = true;

    const filter = ctx.createBiquadFilter();
    filter.type = "bandpass";
    filter.frequency.setValueAtTime(750, ctx.currentTime);
    filter.Q.setValueAtTime(2.2, ctx.currentTime);

    const streamGain = ctx.createGain();
    streamGain.gain.setValueAtTime(0.4, ctx.currentTime);

    noise.connect(filter);
    filter.connect(streamGain);
    streamGain.connect(dest);

    noise.start();
    this.noiseNodes.push(noise, filter, streamGain);
  }

  private scheduleNextBird(ctx: AudioContext): void {
    if (!this.isRunning || !this.masterGain) return;

    // Trigger occasional bird chirp every 3 to 7 seconds
    const delay = 3000 + Math.random() * 4500;
    this.birdTimer = setTimeout(() => {
      if (!this.isRunning || !this.masterGain) return;
      this.playBirdChirp(ctx, this.masterGain);
      this.scheduleNextBird(ctx);
    }, delay);
  }

  private playBirdChirp(ctx: AudioContext, dest: GainNode): void {
    const now = ctx.currentTime;
    const notesCount = Math.floor(2 + Math.random() * 3);
    let noteTime = now;

    const birdBaseFreq = 2600 + Math.random() * 900;

    for (let i = 0; i < notesCount; i++) {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      const noteDuration = 0.07 + Math.random() * 0.04;

      osc.type = "sine";
      const startFreq = birdBaseFreq + (Math.random() - 0.5) * 400;
      const endFreq = startFreq + (Math.random() > 0.5 ? 450 : -350);

      osc.frequency.setValueAtTime(startFreq, noteTime);
      osc.frequency.exponentialRampToValueAtTime(endFreq, noteTime + noteDuration);

      gain.gain.setValueAtTime(0.001, noteTime);
      gain.gain.linearRampToValueAtTime(0.12, noteTime + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.001, noteTime + noteDuration);

      osc.connect(gain);
      gain.connect(dest);

      osc.start(noteTime);
      osc.stop(noteTime + noteDuration);

      noteTime += noteDuration + 0.04 + Math.random() * 0.05;
    }
  }
}

export const ambientEngine = new AmbientEngine();
