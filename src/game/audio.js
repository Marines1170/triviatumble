let ctx = null;
let master = null;
let compressor = null;
let noiseBuffer = null;
let unlocked = false;
let muted = false;
let volume = 0.9;

export const AUDIO_PROFILE = {
  masterGain: 2.55,
  compressor: {
    threshold: -16,
    knee: 12,
    ratio: 6,
    attack: 0.003,
    release: 0.18,
  },
  applauseSeconds: { min: 2.5, max: 3.55 },
};

function applyMasterGain() {
  if (!master) return;
  master.gain.value = muted ? 0 : AUDIO_PROFILE.masterGain * volume;
}

function enablePlaybackSession() {
  try {
    const session = navigator.audioSession;
    if (session && session.type !== "playback") session.type = "playback";
  } catch {
    /* iOS playback session is best-effort */
  }
}

function ensure() {
  if (typeof window === "undefined") return null;
  enablePlaybackSession();
  if (!ctx) {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    ctx = new AC();
    master = ctx.createGain();
    applyMasterGain();
    compressor = ctx.createDynamicsCompressor();
    compressor.threshold.value = AUDIO_PROFILE.compressor.threshold;
    compressor.knee.value = AUDIO_PROFILE.compressor.knee;
    compressor.ratio.value = AUDIO_PROFILE.compressor.ratio;
    compressor.attack.value = AUDIO_PROFILE.compressor.attack;
    compressor.release.value = AUDIO_PROFILE.compressor.release;
    master.connect(compressor);
    compressor.connect(ctx.destination);
  }
  if (ctx.state !== "running") ctx.resume();
  if (!unlocked) {
    const silent = ctx.createBuffer(1, 1, 22050);
    const src = ctx.createBufferSource();
    src.buffer = silent;
    src.connect(ctx.destination);
    src.start(0);
    unlocked = true;
  }
  return ctx;
}

function output() {
  return master;
}

export function setAudio({ muted: nextMuted, volume: nextVolume, sound }) {
  muted = Boolean(nextMuted) || sound === false;
  volume = Math.max(0, Math.min(1, nextVolume ?? volume));
  applyMasterGain();
}

function tone(freq, dur, type = "triangle", gain = 0.08, when = 0, slideTo) {
  const audio = ensure();
  if (!audio || muted) return;
  const start = audio.currentTime + when;
  const env = audio.createGain();
  env.gain.setValueAtTime(0.0001, start);
  env.gain.exponentialRampToValueAtTime(gain, start + 0.008);
  env.gain.exponentialRampToValueAtTime(gain * 0.35, start + dur * 0.45);
  env.gain.exponentialRampToValueAtTime(0.0001, start + dur);
  env.connect(output());

  const osc = audio.createOscillator();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, start);
  if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, start + dur);
  osc.connect(env);
  osc.start(start);
  osc.stop(start + dur + 0.05);

  const harmonic = audio.createOscillator();
  const harmGain = audio.createGain();
  harmonic.type = "sine";
  const multiple = type === "sine" ? 3 : 2;
  harmonic.frequency.setValueAtTime(freq * multiple, start);
  if (slideTo) harmonic.frequency.exponentialRampToValueAtTime(slideTo * multiple, start + dur);
  harmGain.gain.setValueAtTime(0.0001, start);
  harmGain.gain.exponentialRampToValueAtTime(gain * (type === "sine" ? 0.18 : 0.3), start + 0.005);
  harmGain.gain.exponentialRampToValueAtTime(0.0001, start + dur * (type === "sine" ? 0.35 : 0.6));
  harmonic.connect(harmGain);
  harmGain.connect(output());
  harmonic.start(start);
  harmonic.stop(start + dur + 0.05);
}

function noiseBurst(dur, gain, freq, bandpass = false) {
  const audio = ensure();
  if (!audio || muted) return;
  const length = Math.max(1, Math.floor(audio.sampleRate * dur));
  const buffer = audio.createBuffer(1, length, audio.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < length; i += 1) data[i] = (Math.random() * 2 - 1) * (1 - i / length);
  const src = audio.createBufferSource();
  src.buffer = buffer;
  const filter = audio.createBiquadFilter();
  filter.type = bandpass ? "bandpass" : "lowpass";
  filter.frequency.value = freq;
  const env = audio.createGain();
  env.gain.value = gain;
  src.connect(filter);
  filter.connect(env);
  env.connect(output());
  src.start();
}

function getNoiseBuffer(audio) {
  if (noiseBuffer && noiseBuffer.sampleRate === audio.sampleRate) return noiseBuffer;
  const length = Math.floor(audio.sampleRate * 2);
  const buffer = audio.createBuffer(1, length, audio.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < length; i += 1) data[i] = Math.random() * 2 - 1;
  noiseBuffer = buffer;
  return buffer;
}

function applause(intensity = 1, when = 0) {
  const audio = ensure();
  if (!audio || muted) return;
  const buffer = getNoiseBuffer(audio);
  const spectacular = intensity > 1;
  const claps = spectacular ? 58 + Math.floor(Math.random() * 10) : 42 + Math.floor(Math.random() * 16);
  const duration = spectacular ? 3.1 + Math.random() * 0.45 : 2.5 + Math.random() * 0.4;
  const start = audio.currentTime + when;
  for (let i = 0; i < claps; i += 1) {
    const t = Math.random() ** 0.85;
    const at = start + t * duration * 0.92;
    const envelope = t < 0.15 ? 0.55 + (t / 0.15) * 0.45 : Math.max(0.15, 1 - (t - 0.15) / 0.9);
    const clapDur = 0.02 + Math.random() * 0.028;
    const src = audio.createBufferSource();
    src.buffer = buffer;
    const filter = audio.createBiquadFilter();
    filter.type = "bandpass";
    filter.frequency.value = 850 + Math.random() * 1550;
    filter.Q.value = 0.8 + Math.random() * 1.8;
    const env = audio.createGain();
    const peak = (0.7 + Math.random() * 0.5) * envelope * intensity * 1.15;
    env.gain.setValueAtTime(0.0001, at);
    env.gain.exponentialRampToValueAtTime(Math.max(0.001, peak), at + 0.003);
    env.gain.exponentialRampToValueAtTime(0.0001, at + clapDur);
    src.connect(filter);
    filter.connect(env);
    env.connect(output());
    src.start(at, Math.random() * 1.8, clapDur + 0.01);
  }
  const bed = audio.createBufferSource();
  bed.buffer = buffer;
  const bedFilter = audio.createBiquadFilter();
  bedFilter.type = "bandpass";
  bedFilter.frequency.value = 1600;
  bedFilter.Q.value = 0.6;
  const bedGain = audio.createGain();
  bedGain.gain.setValueAtTime(0.0001, start);
  bedGain.gain.exponentialRampToValueAtTime(0.22 * intensity, start + duration * 0.18);
  bedGain.gain.exponentialRampToValueAtTime(0.0001, start + duration);
  bed.connect(bedFilter);
  bedFilter.connect(bedGain);
  bedGain.connect(output());
  bed.start(start, Math.random() * 0.5, duration + 0.05);
}

function whoosh(when = 0, intensity = 1) {
  const audio = ensure();
  if (!audio || muted) return;
  const buffer = getNoiseBuffer(audio);
  const start = audio.currentTime + when;
  const dur = 0.62;
  const src = audio.createBufferSource();
  src.buffer = buffer;
  const filter = audio.createBiquadFilter();
  filter.type = "bandpass";
  filter.Q.value = 1.6;
  filter.frequency.setValueAtTime(280, start);
  filter.frequency.exponentialRampToValueAtTime(3600, start + dur * 0.75);
  filter.frequency.exponentialRampToValueAtTime(900, start + dur);
  const env = audio.createGain();
  env.gain.setValueAtTime(0.0001, start);
  env.gain.exponentialRampToValueAtTime(0.75 * intensity, start + dur * 0.45);
  env.gain.exponentialRampToValueAtTime(0.0001, start + dur);
  src.connect(filter);
  filter.connect(env);
  env.connect(output());
  src.start(start, Math.random() * 1.2, 0.67);

  const rumble = audio.createOscillator();
  rumble.type = "sawtooth";
  rumble.frequency.setValueAtTime(70, start);
  rumble.frequency.exponentialRampToValueAtTime(190, start + dur);
  const low = audio.createBiquadFilter();
  low.type = "lowpass";
  low.frequency.value = 420;
  const rumbleGain = audio.createGain();
  rumbleGain.gain.setValueAtTime(0.0001, start);
  rumbleGain.gain.exponentialRampToValueAtTime(0.22 * intensity, start + 0.1);
  rumbleGain.gain.exponentialRampToValueAtTime(0.0001, start + dur);
  rumble.connect(low);
  low.connect(rumbleGain);
  rumbleGain.connect(output());
  rumble.start(start);
  rumble.stop(start + dur + 0.05);
}

function chord(notes, dur, gain, when = 0) {
  notes.forEach((note, i) => tone(note, dur, "sine", gain, when + i * 0.015));
}

export const sfx = {
  unlock() {
    ensure();
  },
  pickup() {
    tone(784, 0.16, "triangle", 0.26);
    noiseBurst(0.025, 0.13, 2400, true);
    tone(1174.66, 0.1, "sine", 0.1, 0.03);
  },
  snap() {
    tone(980, 0.07, "triangle", 0.16);
    noiseBurst(0.02, 0.1, 2800, true);
  },
  place() {
    tone(392, 0.2, "triangle", 0.3, 0, 330);
    tone(587.33, 0.16, "sine", 0.16, 0.01);
    tone(783.99, 0.12, "sine", 0.08, 0.03);
    noiseBurst(0.03, 0.16, 1800, true);
  },
  miss() {
    tone(140, 0.14, "sawtooth", 0.16);
    noiseBurst(0.05, 0.12, 700);
  },
  rotate() {
    tone(1250, 0.05, "square", 0.08, 0, 900);
    noiseBurst(0.035, 0.22, 3800, true);
    tone(620, 0.07, "triangle", 0.16, 0.025, 480);
  },
  clear(lines = 1, combo = 1) {
    const pitch = 2 ** (Math.min(Math.max(0, combo - 1), 6) * 2 / 12);
    const notes = [523.25, 659.25, 783.99].map((n) => n * pitch);
    notes.forEach((note, i) => tone(note, 0.32, "sine", 0.26, i * 0.07));
    tone(notes[0] * 2, 0.4, "sine", 0.16, 0.21);
    if (lines > 1 || combo >= 3) {
      chord([notes[0], notes[1], notes[2], notes[0] * 2], 0.6, 0.16, 0.3);
      [1567.98, 2093, 2637.02, 3135.96].forEach((note, i) => tone(note * pitch, 0.14, "sine", 0.1, 0.36 + i * 0.05));
    }
    whoosh(0, lines > 1 ? 1.45 : 1.15);
    applause(lines > 1 ? 1.85 : combo >= 3 ? 1.55 : 1.2, 0.04);
  },
  wrong() {
    tone(180, 0.18, "sawtooth", 0.18);
    tone(140, 0.22, "triangle", 0.12, 0.08);
  },
  trivia() {
    [659.25, 783.99, 1046.5].forEach((note, i) => tone(note, 0.3, "sine", 0.26, i * 0.08));
    chord([523.25, 659.25, 783.99, 1046.5], 0.8, 0.14, 0.26);
    [2093, 2637, 3136].forEach((note, i) => tone(note, 0.12, "sine", 0.09, 0.4 + i * 0.05));
    applause(1.9, 0.1);
  },
  celebrate(spectacular = false) {
    if (muted) return;
    if (!spectacular) {
      [523.25, 659.25, 783.99].forEach((note, i) => tone(note, 0.28, "sine", 0.24, i * 0.08));
      applause(1.35, 0.08);
      return;
    }
    [523.25, 659.25, 783.99, 1046.5, 1318.51].forEach((note, i) => tone(note, 0.38, "sine", 0.34, i * 0.1));
    chord([523.25, 659.25, 783.99, 1046.5, 1318.51], 1.15, 0.2, 0.48);
    whoosh(0, 1.45);
    applause(2.05, 0.12);
  },
  win() {
    [523.25, 659.25, 783.99, 1046.5, 1318.51, 1567.98, 2093].forEach((note, i) => tone(note, 0.4, "sine", 0.34, i * 0.09));
    chord([523.25, 659.25, 783.99, 1046.5, 1318.51, 1567.98], 1.35, 0.22, 0.62);
    whoosh(0, 1.55);
    applause(2.2, 0.16);
  },
};
