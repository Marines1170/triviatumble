let ctx = null;
let master = null;
let muted = false;
let volume = 0.9;

function ensure() {
  if (typeof window === "undefined") return null;
  if (!ctx) {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    ctx = new AC();
    master = ctx.createGain();
    master.gain.value = muted ? 0 : volume;
    master.connect(ctx.destination);
  }
  if (ctx.state === "suspended") ctx.resume();
  return ctx;
}

export function setAudio({ muted: nextMuted, volume: nextVolume, sound }) {
  muted = Boolean(nextMuted) || sound === false;
  volume = Math.max(0, Math.min(1, nextVolume ?? volume));
  if (master) master.gain.value = muted ? 0 : volume;
}

function tone(freq, dur, type = "triangle", gain = 0.08, when = 0) {
  const audio = ensure();
  if (!audio || muted) return;
  const osc = audio.createOscillator();
  const g = audio.createGain();
  osc.type = type;
  osc.frequency.value = freq;
  g.gain.setValueAtTime(0.0001, audio.currentTime + when);
  g.gain.exponentialRampToValueAtTime(gain, audio.currentTime + when + 0.02);
  g.gain.exponentialRampToValueAtTime(0.0001, audio.currentTime + when + dur);
  osc.connect(g);
  g.connect(master);
  osc.start(audio.currentTime + when);
  osc.stop(audio.currentTime + when + dur + 0.02);
}

function noiseBurst(when, dur, gain, freq) {
  const audio = ensure();
  if (!audio || muted) return;
  const buffer = audio.createBuffer(1, Math.floor(audio.sampleRate * dur), audio.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < data.length; i += 1) data[i] = Math.random() * 2 - 1;
  const src = audio.createBufferSource();
  src.buffer = buffer;
  const filter = audio.createBiquadFilter();
  filter.type = "bandpass";
  filter.frequency.value = freq;
  filter.Q.value = 0.8;
  const g = audio.createGain();
  g.gain.setValueAtTime(gain, audio.currentTime + when);
  g.gain.exponentialRampToValueAtTime(0.0001, audio.currentTime + when + dur);
  src.connect(filter);
  filter.connect(g);
  g.connect(master);
  src.start(audio.currentTime + when);
}

export const sfx = {
  unlock() {
    ensure();
  },
  place() {
    tone(320, 0.08, "square", 0.05);
  },
  miss() {
    tone(140, 0.12, "sawtooth", 0.04);
  },
  clear() {
    tone(520, 0.1, "triangle", 0.08);
    tone(780, 0.14, "triangle", 0.07, 0.06);
  },
  wrong() {
    tone(180, 0.18, "sawtooth", 0.06);
  },
  trivia() {
    tone(660, 0.12, "triangle", 0.08);
    tone(880, 0.16, "triangle", 0.07, 0.08);
  },
  celebrate(spectacular = false) {
    if (muted) return;
    const boost = spectacular ? 1.55 : 1;
    const notes = spectacular ? [523, 659, 784, 1046, 1318] : [523, 659, 784];
    notes.forEach((n, i) => tone(n, 0.22, "triangle", 0.11 * boost, i * 0.07));
    if (!spectacular) return;
    tone(1568, 0.35, "sine", 0.1 * boost, 0.32);
    const start = 0.08;
    for (let i = 0; i < 28; i += 1) {
      const when = start + i * 0.07 + Math.random() * 0.03;
      noiseBurst(when, 0.07, 0.16 * boost, 900 + Math.random() * 1400);
      noiseBurst(when + 0.015, 0.05, 0.1 * boost, 1800 + Math.random() * 800);
    }
  },
};
