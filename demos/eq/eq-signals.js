// Test signals for the EQ playground, generated sample by sample so the demo
// ships no audio files and no third-party recordings. Each function returns a
// mono Float32Array that loops seamlessly at its length. Pure and Node-testable.

const TAU = 2 * Math.PI;

// Small deterministic PRNG (mulberry32), so the "noise" is identical every load.
function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return (((t ^ (t >>> 14)) >>> 0) / 4294967296) * 2 - 1;
  };
}

function normalise(buf, peak = 0.8) {
  let max = 0;
  for (let i = 0; i < buf.length; i++) max = Math.max(max, Math.abs(buf[i]));
  if (max > 0) for (let i = 0; i < buf.length; i++) buf[i] = (buf[i] / max) * peak;
  return buf;
}

// Short linear fades at both ends so a loop boundary never clicks.
function fadeEdges(buf, sampleRate, seconds = 0.02) {
  const n = Math.min(Math.floor(sampleRate * seconds), buf.length >> 1);
  for (let i = 0; i < n; i++) {
    const g = i / n;
    buf[i] *= g;
    buf[buf.length - 1 - i] *= g;
  }
  return buf;
}

/** Pink noise (Paul Kellet's refined filter): equal energy per octave, so every band is audible. */
export function pinkNoise(sampleRate, seconds = 4) {
  const out = new Float32Array(Math.round(sampleRate * seconds));
  const rand = rng(0xa51a);
  let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0;
  for (let i = 0; i < out.length; i++) {
    const w = rand();
    b0 = 0.99886 * b0 + w * 0.0555179;
    b1 = 0.99332 * b1 + w * 0.0750759;
    b2 = 0.969 * b2 + w * 0.153852;
    b3 = 0.8665 * b3 + w * 0.3104856;
    b4 = 0.55 * b4 + w * 0.5329522;
    b5 = -0.7616 * b5 - w * 0.016898;
    out[i] = b0 + b1 + b2 + b3 + b4 + b5 + b6 + w * 0.5362;
    b6 = w * 0.115926;
  }
  return fadeEdges(normalise(out, 0.6), sampleRate);
}

/** Exponential sine sweep 20 Hz to 20 kHz: hear each band light up as the tone passes it. */
export function sineSweep(sampleRate, seconds = 8, f0 = 20, f1 = 20000) {
  const out = new Float32Array(Math.round(sampleRate * seconds));
  const k = Math.log(f1 / f0);
  for (let i = 0; i < out.length; i++) {
    const t = i / sampleRate;
    // phase of an exponential chirp: 2π f0 T / ln(f1/f0) · (e^(t/T · ln(f1/f0)) − 1)
    out[i] = Math.sin(((TAU * f0 * seconds) / k) * (Math.exp((t / seconds) * k) - 1));
  }
  return fadeEdges(normalise(out, 0.5), sampleRate, 0.05);
}

/**
 * A two-bar synthesised groove (kick, snare, hats, bass, pad) at 100 bpm. Every
 * voice is synthesised here; note tails wrap around the loop point, so it
 * repeats without a gap.
 */
export function synthGroove(sampleRate) {
  const step = 60 / 100 / 4; // sixteenth note, seconds
  const steps = 32;
  const out = new Float32Array(Math.round(sampleRate * step * steps));
  const len = out.length;
  const rand = rng(0x5eed);
  const add = (startSec, durSec, fn) => {
    const s0 = Math.round(startSec * sampleRate);
    const n = Math.round(durSec * sampleRate);
    for (let i = 0; i < n; i++) out[(s0 + i) % len] += fn(i / sampleRate);
  };

  // kick: sine with a falling pitch envelope
  for (const s of [0, 10, 16, 26]) {
    let phase = 0;
    add(s * step, 0.45, (t) => {
      phase += (TAU * (48 + 90 * Math.exp(-t * 28))) / sampleRate;
      return Math.sin(phase) * Math.exp(-t * 7) * 0.9;
    });
  }
  // snare: tone + noise
  for (const s of [8, 24]) {
    add(s * step, 0.3, (t) => (Math.sin(TAU * 185 * t) * Math.exp(-t * 22) * 0.35) + rand() * Math.exp(-t * 16) * 0.35);
  }
  // hats: high-passed noise bursts on the off-beats
  for (let s = 2; s < steps; s += 4) {
    let px = 0, py = 0;
    add(s * step, 0.06, (t) => {
      const x = rand();
      py = 0.92 * (py + x - px);
      px = x;
      return py * Math.exp(-t * 70) * 0.25;
    });
  }
  // bass: odd harmonics (square-ish), A minor line
  const bass = [[0, 55], [3, 55], [6, 65.41], [10, 49], [12, 55], [16, 43.65], [19, 43.65], [22, 49], [26, 55], [28, 65.41]];
  for (const [s, f] of bass) {
    add(s * step, step * 2.6, (t) => {
      let v = 0;
      for (let h = 1; h <= 7; h += 2) v += Math.sin(TAU * f * h * t) / h;
      return v * Math.min(1, t * 200) * Math.exp(-t * 3) * 0.32;
    });
  }
  // pad: Am7 then Fmaj7, soft attack and release across each bar
  const bar = step * 16;
  const chords = [[220, 261.63, 329.63, 392], [174.61, 220, 261.63, 329.63]];
  chords.forEach((notes, b) => {
    add(b * bar, bar, (t) => {
      const env = Math.min(1, t / 0.4) * Math.min(1, (bar - t) / 0.4);
      let v = 0;
      for (const f of notes) v += Math.sin(TAU * f * t) + 0.3 * Math.sin(TAU * f * 2 * t + 0.5);
      return v * env * 0.05;
    });
  });
  return normalise(out, 0.8);
}

export const SIGNALS = [
  { id: 'groove', label: 'Synth groove', make: synthGroove },
  { id: 'pink', label: 'Pink noise', make: pinkNoise },
  { id: 'sweep', label: 'Sine sweep', make: sineSweep }
];
