/**
 * Zero-latency procedural typing audio engine using the Web Audio API.
 * Generates tactile, acoustic mechanical/typewriter keystroke sounds
 * without external audio sample loading delays or stutter.
 */

export type TypingSoundStyle = "typewriter" | "mechanical" | "soft";

export interface TypingAudioOptions {
  style?: TypingSoundStyle;
  volume?: number;
}

let audioCtx: AudioContext | null = null;

function getAudioContext(): AudioContext | null {
  if (typeof window === "undefined") return null;
  const AudioContextClass = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
  if (!AudioContextClass) return null;
  if (!audioCtx) {
    audioCtx = new AudioContextClass();
  }
  if (audioCtx.state === "suspended") {
    audioCtx.resume().catch(() => {});
  }
  return audioCtx;
}

/**
 * Play a synthesized keystroke sound based on the key pressed.
 */
export function playKeystrokeSound(key: string, options: TypingAudioOptions = {}): void {
  const ctx = getAudioContext();
  if (!ctx) return;

  const style = options.style ?? "typewriter";
  const masterVolume = Math.max(0, Math.min(1, options.volume ?? 0.4));
  if (masterVolume <= 0) return;

  const now = ctx.currentTime;
  const gainNode = ctx.createGain();
  gainNode.connect(ctx.destination);

  // Micro-randomize pitch for authentic mechanical variation
  const pitchVar = 0.94 + Math.random() * 0.12;

  if (key === " " || key === "Space") {
    // Spacebar: deeper, warm resonant thud
    playSpacebar(ctx, gainNode, now, style, masterVolume, pitchVar);
  } else if (key === "Enter") {
    // Enter / Return: crisp click with metallic undertone
    playEnter(ctx, gainNode, now, style, masterVolume, pitchVar);
  } else if (key === "Backspace" || key === "Delete") {
    // Backspace: shorter muted click
    playBackspace(ctx, gainNode, now, masterVolume, pitchVar);
  } else {
    // Regular character key
    playRegularKey(ctx, gainNode, now, style, masterVolume, pitchVar);
  }
}

function playRegularKey(
  ctx: AudioContext,
  dest: GainNode,
  now: number,
  style: TypingSoundStyle,
  volume: number,
  pitch: number,
): void {
  const baseFreq = style === "mechanical" ? 650 : style === "soft" ? 380 : 850;
  const duration = style === "soft" ? 0.03 : 0.04;

  // Transient burst (the click)
  const osc = ctx.createOscillator();
  const oscGain = ctx.createGain();
  osc.type = style === "soft" ? "sine" : "triangle";
  osc.frequency.setValueAtTime(baseFreq * pitch, now);
  osc.frequency.exponentialRampToValueAtTime(150, now + duration);

  oscGain.gain.setValueAtTime(volume * 0.8, now);
  oscGain.gain.exponentialRampToValueAtTime(0.001, now + duration);

  osc.connect(oscGain);
  oscGain.connect(dest);

  osc.start(now);
  osc.stop(now + duration);

  // High-frequency snap noise
  if (style !== "soft") {
    createClickNoise(ctx, dest, now, volume * 0.4, 0.015, style === "typewriter" ? 3200 : 2200);
  }
}

function playSpacebar(
  ctx: AudioContext,
  dest: GainNode,
  now: number,
  style: TypingSoundStyle,
  volume: number,
  pitch: number,
): void {
  const osc = ctx.createOscillator();
  const oscGain = ctx.createGain();
  const duration = 0.06;

  osc.type = "sine";
  osc.frequency.setValueAtTime(180 * pitch, now);
  osc.frequency.exponentialRampToValueAtTime(60, now + duration);

  oscGain.gain.setValueAtTime(volume * 0.9, now);
  oscGain.gain.exponentialRampToValueAtTime(0.001, now + duration);

  osc.connect(oscGain);
  oscGain.connect(dest);

  osc.start(now);
  osc.stop(now + duration);

  if (style !== "soft") {
    createClickNoise(ctx, dest, now, volume * 0.3, 0.02, 1400);
  }
}

function playEnter(
  ctx: AudioContext,
  dest: GainNode,
  now: number,
  style: TypingSoundStyle,
  volume: number,
  pitch: number,
): void {
  const osc = ctx.createOscillator();
  const oscGain = ctx.createGain();
  const duration = 0.08;

  osc.type = "triangle";
  osc.frequency.setValueAtTime(450 * pitch, now);
  osc.frequency.exponentialRampToValueAtTime(120, now + duration);

  oscGain.gain.setValueAtTime(volume * 0.9, now);
  oscGain.gain.exponentialRampToValueAtTime(0.001, now + duration);

  osc.connect(oscGain);
  oscGain.connect(dest);

  osc.start(now);
  osc.stop(now + duration);

  if (style === "typewriter") {
    // Subtle bell ring harmonic for typewriter enter
    createBellChime(ctx, dest, now, volume * 0.15);
  }
}

function playBackspace(
  ctx: AudioContext,
  dest: GainNode,
  now: number,
  volume: number,
  pitch: number,
): void {
  const duration = 0.035;
  const osc = ctx.createOscillator();
  const oscGain = ctx.createGain();

  osc.type = "sine";
  osc.frequency.setValueAtTime(320 * pitch, now);
  osc.frequency.exponentialRampToValueAtTime(100, now + duration);

  oscGain.gain.setValueAtTime(volume * 0.7, now);
  oscGain.gain.exponentialRampToValueAtTime(0.001, now + duration);

  osc.connect(oscGain);
  oscGain.connect(dest);

  osc.start(now);
  osc.stop(now + duration);
}

function createClickNoise(
  ctx: AudioContext,
  dest: GainNode,
  now: number,
  volume: number,
  duration: number,
  filterFreq: number,
): void {
  const bufferSize = Math.floor(ctx.sampleRate * duration);
  const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < bufferSize; i++) {
    data[i] = Math.random() * 2 - 1;
  }

  const noise = ctx.createBufferSource();
  noise.buffer = buffer;

  const filter = ctx.createBiquadFilter();
  filter.type = "bandpass";
  filter.frequency.setValueAtTime(filterFreq, now);
  filter.Q.setValueAtTime(1.5, now);

  const noiseGain = ctx.createGain();
  noiseGain.gain.setValueAtTime(volume, now);
  noiseGain.gain.exponentialRampToValueAtTime(0.001, now + duration);

  noise.connect(filter);
  filter.connect(noiseGain);
  noiseGain.connect(dest);

  noise.start(now);
  noise.stop(now + duration);
}

function createBellChime(ctx: AudioContext, dest: GainNode, now: number, volume: number): void {
  const osc = ctx.createOscillator();
  const oscGain = ctx.createGain();
  const duration = 0.25;

  osc.type = "sine";
  osc.frequency.setValueAtTime(2400, now);

  oscGain.gain.setValueAtTime(volume, now);
  oscGain.gain.exponentialRampToValueAtTime(0.001, now + duration);

  osc.connect(oscGain);
  oscGain.connect(dest);

  osc.start(now);
  osc.stop(now + duration);
}
