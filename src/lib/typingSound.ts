/**
 * Zero-latency procedural typing audio engine using the Web Audio API.
 * Synthesizes subtle, warm, soothing, ASMR-style tactile keystrokes.
 * Free of harsh high-frequency snaps, metallic clicks, or piercing beeps.
 */

export type TypingSoundStyle = "typewriter" | "mechanical" | "soft" | "quill";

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

  if (style === "quill") {
    if (key === " " || key === "Space") {
      // Spacebar: sweeping ink stroke / nib drag on parchment
      playQuillSpacebar(ctx, gainNode, now, masterVolume, pitchVar);
    } else if (key === "Enter") {
      // Enter / Return: quick flourish line flick on parchment
      playQuillEnter(ctx, gainNode, now, masterVolume, pitchVar);
    } else if (key === "Backspace" || key === "Delete") {
      // Backspace: quick light scratch
      playQuillBackspace(ctx, gainNode, now, masterVolume, pitchVar);
    } else {
      // Regular character key: textured parchment nib scratch
      playQuillKey(ctx, gainNode, now, masterVolume, pitchVar);
    }
    return;
  }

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

/**
 * Procedural Quill Pen & Parchment Synthesis
 * Generates tactile nib scratches on organic parchment fiber,
 * fluid ink drag for spacebar, and calligraphic flourish for enter.
 */

function playQuillKey(
  ctx: AudioContext,
  dest: GainNode,
  now: number,
  volume: number,
  pitch: number,
): void {
  // Random scratch duration between 20ms and 38ms
  const duration = 0.022 + Math.random() * 0.016;

  // 1. Organic parchment fiber friction (bandpass filtered noise)
  // Characteristic scratch band between 1800Hz and 3200Hz
  const centerFreq = (2400 + Math.random() * 800) * pitch;
  createParchmentFriction(ctx, dest, now, volume * 0.38, duration, centerFreq, 2.5);

  // 2. Subtle low feather quill hollow body resonance (130Hz - 190Hz)
  const osc = ctx.createOscillator();
  const oscGain = ctx.createGain();
  osc.type = "triangle";
  osc.frequency.setValueAtTime(160 * pitch, now);
  osc.frequency.exponentialRampToValueAtTime(70, now + duration);

  const featherVol = volume * 0.08;
  oscGain.gain.setValueAtTime(featherVol, now);
  oscGain.gain.exponentialRampToValueAtTime(0.0001, now + duration);

  osc.connect(oscGain);
  oscGain.connect(dest);

  osc.start(now);
  osc.stop(now + duration);
}

function playQuillSpacebar(
  ctx: AudioContext,
  dest: GainNode,
  now: number,
  volume: number,
  pitch: number,
): void {
  // Longer fluid nib drag across parchment fiber (45ms - 65ms)
  const duration = 0.052;
  const startFreq = 2100 * pitch;
  const endFreq = 1400 * pitch;

  // Sweeping friction filter simulating continuous stroke
  createSweptParchmentFriction(ctx, dest, now, volume * 0.42, duration, startFreq, endFreq, 2.0);

  // Soft parchment pad thud
  const osc = ctx.createOscillator();
  const oscGain = ctx.createGain();
  osc.type = "sine";
  osc.frequency.setValueAtTime(120 * pitch, now);
  osc.frequency.exponentialRampToValueAtTime(50, now + duration);

  const thudVol = volume * 0.12;
  oscGain.gain.setValueAtTime(thudVol, now);
  oscGain.gain.exponentialRampToValueAtTime(0.0001, now + duration);

  osc.connect(oscGain);
  oscGain.connect(dest);

  osc.start(now);
  osc.stop(now + duration);
}

function playQuillEnter(
  ctx: AudioContext,
  dest: GainNode,
  now: number,
  volume: number,
  pitch: number,
): void {
  // Calligraphic line flourish stroke (quick ascending sweep then release)
  const duration = 0.048;
  const startFreq = 1600 * pitch;
  const endFreq = 2800 * pitch;

  createSweptParchmentFriction(ctx, dest, now, volume * 0.45, duration, startFreq, endFreq, 2.8);

  // Quill shaft subtle resonance
  const osc = ctx.createOscillator();
  const oscGain = ctx.createGain();
  osc.type = "triangle";
  osc.frequency.setValueAtTime(210 * pitch, now);
  osc.frequency.exponentialRampToValueAtTime(90, now + duration);

  const shaftVol = volume * 0.1;
  oscGain.gain.setValueAtTime(shaftVol, now);
  oscGain.gain.exponentialRampToValueAtTime(0.0001, now + duration);

  osc.connect(oscGain);
  oscGain.connect(dest);

  osc.start(now);
  osc.stop(now + duration);
}

function playQuillBackspace(
  ctx: AudioContext,
  dest: GainNode,
  now: number,
  volume: number,
  pitch: number,
): void {
  // Quick, shorter scrape
  const duration = 0.02;
  const centerFreq = 2000 * pitch;
  createParchmentFriction(ctx, dest, now, volume * 0.32, duration, centerFreq, 3.0);
}

/**
 * Creates parchment paper surface friction using bandpass-filtered noise.
 */
function createParchmentFriction(
  ctx: AudioContext,
  dest: GainNode,
  now: number,
  volume: number,
  duration: number,
  filterFreq: number,
  q: number,
): void {
  const bufferSize = Math.floor(ctx.sampleRate * duration);
  const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < bufferSize; i++) {
    // Textured fiber noise with random grain
    data[i] = (Math.random() * 2 - 1) * (1 - (i / bufferSize) * 0.7);
  }

  const noise = ctx.createBufferSource();
  noise.buffer = buffer;

  const filter = ctx.createBiquadFilter();
  filter.type = "bandpass";
  filter.frequency.setValueAtTime(filterFreq, now);
  filter.Q.setValueAtTime(q, now);

  const gain = ctx.createGain();
  gain.gain.setValueAtTime(0.0001, now);
  gain.gain.linearRampToValueAtTime(volume, now + 0.004);
  gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);

  noise.connect(filter);
  filter.connect(gain);
  gain.connect(dest);

  noise.start(now);
  noise.stop(now + duration);
}

/**
 * Creates frequency-swept parchment friction (ink strokes, drags, flourishes).
 */
function createSweptParchmentFriction(
  ctx: AudioContext,
  dest: GainNode,
  now: number,
  volume: number,
  duration: number,
  startFreq: number,
  endFreq: number,
  q: number,
): void {
  const bufferSize = Math.floor(ctx.sampleRate * duration);
  const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < bufferSize; i++) {
    data[i] = (Math.random() * 2 - 1) * (1 - (i / bufferSize) * 0.5);
  }

  const noise = ctx.createBufferSource();
  noise.buffer = buffer;

  const filter = ctx.createBiquadFilter();
  filter.type = "bandpass";
  filter.frequency.setValueAtTime(startFreq, now);
  filter.frequency.exponentialRampToValueAtTime(Math.max(100, endFreq), now + duration);
  filter.Q.setValueAtTime(q, now);

  const gain = ctx.createGain();
  gain.gain.setValueAtTime(0.0001, now);
  gain.gain.linearRampToValueAtTime(volume, now + 0.006);
  gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);

  noise.connect(filter);
  filter.connect(gain);
  gain.connect(dest);

  noise.start(now);
  noise.stop(now + duration);
}
