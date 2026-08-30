/**
 * Zero-latency procedural typing audio engine using the Web Audio API.
 * Synthesizes subtle, warm, soothing, ASMR-style tactile keystrokes.
 * Free of harsh high-frequency snaps, metallic clicks, or piercing beeps.
 */

export type TypingSoundStyle = "typewriter" | "mechanical" | "soft";

export interface TypingAudioOptions {
  style?: TypingSoundStyle;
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

/**
 * Play a gentle, subtle keystroke sound based on the key pressed.
 */
export function playKeystrokeSound(key: string, options: TypingAudioOptions = {}): void {
  const ctx = getAudioContext();
  if (!ctx) return;

  const style = options.style ?? "typewriter";
  const masterVolume = Math.max(0, Math.min(1, options.volume ?? 0.25));
  if (masterVolume <= 0) return;

  const now = ctx.currentTime;
  const gainNode = ctx.createGain();
  gainNode.connect(ctx.destination);

  // Organic micro-pitch variation per keystroke (±4%)
  const pitchVar = 0.96 + Math.random() * 0.08;

  if (key === " " || key === "Space") {
    // Spacebar: warm, deep wooden bottom-out
    playSpacebar(ctx, gainNode, now, style, masterVolume, pitchVar);
  } else if (key === "Enter") {
    // Enter / Return: soft resonant keystroke
    playEnter(ctx, gainNode, now, style, masterVolume, pitchVar);
  } else if (key === "Backspace" || key === "Delete") {
    // Backspace: quiet muted keystroke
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
  // Warm low-mid base frequencies (no high-frequency harshness)
  const baseFreq = style === "mechanical" ? 280 : style === "soft" ? 170 : 220;
  const duration = style === "soft" ? 0.018 : 0.024;

  // Warm body resonance (sine wave fast pitch decay)
  const osc = ctx.createOscillator();
  const oscGain = ctx.createGain();
  osc.type = "sine";
  osc.frequency.setValueAtTime(baseFreq * pitch, now);
  osc.frequency.exponentialRampToValueAtTime(65, now + duration);

  const keyVol = volume * (style === "soft" ? 0.18 : 0.28);
  oscGain.gain.setValueAtTime(keyVol, now);
  oscGain.gain.exponentialRampToValueAtTime(0.0001, now + duration);

  osc.connect(oscGain);
  oscGain.connect(dest);

  osc.start(now);
  osc.stop(now + duration);

  // Soft muted acoustic tap (warm low-pass filtered noise)
  if (style !== "soft") {
    const tapFilterFreq = style === "mechanical" ? 850 : 650;
    createMutedTap(ctx, dest, now, volume * 0.14, 0.014, tapFilterFreq);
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
  const duration = 0.035;
  const osc = ctx.createOscillator();
  const oscGain = ctx.createGain();

  // Deep subtle wooden thud
  osc.type = "sine";
  osc.frequency.setValueAtTime(110 * pitch, now);
  osc.frequency.exponentialRampToValueAtTime(45, now + duration);

  const spaceVol = volume * 0.32;
  oscGain.gain.setValueAtTime(spaceVol, now);
  oscGain.gain.exponentialRampToValueAtTime(0.0001, now + duration);

  osc.connect(oscGain);
  oscGain.connect(dest);

  osc.start(now);
  osc.stop(now + duration);

  if (style !== "soft") {
    createMutedTap(ctx, dest, now, volume * 0.12, 0.018, 550);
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
  const duration = 0.032;
  const osc = ctx.createOscillator();
  const oscGain = ctx.createGain();

  // Mellow, gentle return tone
  osc.type = "sine";
  osc.frequency.setValueAtTime(160 * pitch, now);
  osc.frequency.exponentialRampToValueAtTime(55, now + duration);

  const enterVol = volume * 0.3;
  oscGain.gain.setValueAtTime(enterVol, now);
  oscGain.gain.exponentialRampToValueAtTime(0.0001, now + duration);

  osc.connect(oscGain);
  oscGain.connect(dest);

  osc.start(now);
  osc.stop(now + duration);

  if (style !== "soft") {
    createMutedTap(ctx, dest, now, volume * 0.15, 0.016, 680);
  }
}

function playBackspace(
  ctx: AudioContext,
  dest: GainNode,
  now: number,
  volume: number,
  pitch: number,
): void {
  const duration = 0.02;
  const osc = ctx.createOscillator();
  const oscGain = ctx.createGain();

  osc.type = "sine";
  osc.frequency.setValueAtTime(190 * pitch, now);
  osc.frequency.exponentialRampToValueAtTime(70, now + duration);

  const backVol = volume * 0.22;
  oscGain.gain.setValueAtTime(backVol, now);
  oscGain.gain.exponentialRampToValueAtTime(0.0001, now + duration);

  osc.connect(oscGain);
  oscGain.connect(dest);

  osc.start(now);
  osc.stop(now + duration);
}

/**
 * Creates an ultra-soft, lowpass-filtered acoustic tap without high-frequency click.
 */
function createMutedTap(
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
    // Smoothed noise
    data[i] = (Math.random() * 2 - 1) * (1 - i / bufferSize);
  }

  const noise = ctx.createBufferSource();
  noise.buffer = buffer;

  const filter = ctx.createBiquadFilter();
  filter.type = "lowpass";
  filter.frequency.setValueAtTime(filterFreq, now);

  const noiseGain = ctx.createGain();
  noiseGain.gain.setValueAtTime(volume, now);
  noiseGain.gain.exponentialRampToValueAtTime(0.0001, now + duration);

  noise.connect(filter);
  filter.connect(noiseGain);
  noiseGain.connect(dest);

  noise.start(now);
  noise.stop(now + duration);
}
