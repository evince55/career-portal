// Pure EQ maths for the Aria EQ playground. No DOM, no Web Audio: unit-tested
// in Node by tests/eq-demo.mjs, and used by eq.js to draw the response curve.
//
// The band layout, gain range, presets and graphic-mode bandwidth are copied
// from the Aria iOS app (github.com/evince55/Aria):
//   bands        Managers/PlayerManager.swift   eqFrequencies
//   gain range   Managers/EQController.swift    gainRange = -12...12
//   presets      Views/Player/EqualizerView.swift  enum EQPreset
//   bandwidth    Services/AudioEQ.swift         applyGraphic: 0.5 octaves
//   Q <-> BW     Models/ParametricEQPreset.swift   bandwidthOctaves

export const BAND_FREQUENCIES = [32, 64, 125, 250, 500, 1000, 2000, 4000, 8000, 16000];
export const GAIN_MIN = -12;
export const GAIN_MAX = 12;
export const GRAPHIC_BANDWIDTH_OCTAVES = 0.5;

export const PRESETS = [
  { name: 'Flat', gains: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0] },
  { name: 'Bass Boost', gains: [6, 5, 3, 0, 0, 0, 0, 0, 0, 0] },
  { name: 'Treble Boost', gains: [0, 0, 0, 0, 0, 0, 3, 5, 6, 6] },
  { name: 'Vocal', gains: [-3, -2, 0, 2, 4, 3, 0, -1, -2, -3] },
  { name: 'Lounge', gains: [4, 2, 0, 1, 3, 2, 0, 2, 4, 3] },
  { name: 'Rock', gains: [4, 2, -1, -2, 0, 2, 4, 3, 2, 1] },
  { name: 'Pop', gains: [0, 2, 3, 1, -1, -2, 0, 2, 4, 3] },
  { name: 'Classical', gains: [3, 2, 0, -1, -2, 0, 2, 3, 2, 1] }
];

// Filter types use the Web Audio BiquadFilterNode names.
export const FILTER_TYPES = ['peaking', 'lowshelf', 'highshelf'];
export const FREQ_MIN = 20;
export const FREQ_MAX = 20000;
export const Q_MIN = 0.3;
export const Q_MAX = 12;

/** Aria's conversion: BW (octaves) = (2 / ln 2) · asinh(1 / (2Q)). */
export function bandwidthFromQ(q) {
  if (!(q > 0)) return GRAPHIC_BANDWIDTH_OCTAVES;
  return (2 / Math.LN2) * Math.asinh(1 / (2 * q));
}

/** Inverse of bandwidthFromQ: Q = 1 / (2 · sinh(BW · ln 2 / 2)). */
export function qFromBandwidth(octaves) {
  return 1 / (2 * Math.sinh((octaves * Math.LN2) / 2));
}

export const GRAPHIC_Q = qFromBandwidth(GRAPHIC_BANDWIDTH_OCTAVES);

export const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
export const clampGain = (g) => clamp(Number(g) || 0, GAIN_MIN, GAIN_MAX);

/** The graphic-EQ configuration Aria restores: bells at fixed centres, 0.5-octave width. */
export function graphicBands(gains = PRESETS[0].gains) {
  return BAND_FREQUENCIES.map((frequency, i) => ({
    type: 'peaking',
    frequency,
    gain: clampGain(gains[i]),
    q: GRAPHIC_Q
  }));
}

/**
 * Biquad coefficients, normalised so a0 = 1, using the formulas the Web Audio
 * spec defines for BiquadFilterNode (RBJ cookbook). Shelves ignore Q, as Web
 * Audio's do (fixed slope S = 1).
 */
export function biquadCoefficients({ type, frequency, gain, q }, sampleRate) {
  const A = Math.pow(10, gain / 40);
  const w0 = (2 * Math.PI * clamp(frequency, 1, sampleRate / 2 - 1)) / sampleRate;
  const cos = Math.cos(w0);
  const sin = Math.sin(w0);
  let b0, b1, b2, a0, a1, a2;
  if (type === 'lowshelf' || type === 'highshelf') {
    const S = 1; // shelf slope, fixed in Web Audio
    const alpha = (sin / 2) * Math.sqrt((A + 1 / A) * (1 / S - 1) + 2);
    const k = 2 * Math.sqrt(A) * alpha;
    if (type === 'lowshelf') {
      b0 = A * ((A + 1) - (A - 1) * cos + k);
      b1 = 2 * A * ((A - 1) - (A + 1) * cos);
      b2 = A * ((A + 1) - (A - 1) * cos - k);
      a0 = (A + 1) + (A - 1) * cos + k;
      a1 = -2 * ((A - 1) + (A + 1) * cos);
      a2 = (A + 1) + (A - 1) * cos - k;
    } else {
      b0 = A * ((A + 1) + (A - 1) * cos + k);
      b1 = -2 * A * ((A - 1) + (A + 1) * cos);
      b2 = A * ((A + 1) + (A - 1) * cos - k);
      a0 = (A + 1) - (A - 1) * cos + k;
      a1 = 2 * ((A - 1) - (A + 1) * cos);
      a2 = (A + 1) - (A - 1) * cos - k;
    }
  } else {
    const alpha = sin / (2 * q);
    b0 = 1 + alpha * A;
    b1 = -2 * cos;
    b2 = 1 - alpha * A;
    a0 = 1 + alpha / A;
    a1 = -2 * cos;
    a2 = 1 - alpha / A;
  }
  return { b0: b0 / a0, b1: b1 / a0, b2: b2 / a0, a1: a1 / a0, a2: a2 / a0 };
}

/** |H(e^jw)| of one biquad at frequency f, in dB. */
export function magnitudeDb(c, f, sampleRate) {
  const w = (2 * Math.PI * f) / sampleRate;
  const cos1 = Math.cos(w), sin1 = Math.sin(w);
  const cos2 = Math.cos(2 * w), sin2 = Math.sin(2 * w);
  const nr = c.b0 + c.b1 * cos1 + c.b2 * cos2;
  const ni = -(c.b1 * sin1 + c.b2 * sin2);
  const dr = 1 + c.a1 * cos1 + c.a2 * cos2;
  const di = -(c.a1 * sin1 + c.a2 * sin2);
  const mag2 = (nr * nr + ni * ni) / (dr * dr + di * di);
  return 10 * Math.log10(mag2);
}

/** Combined response of a cascade of bands at frequency f, in dB (cascaded biquads add in dB). */
export function responseDb(bands, f, sampleRate) {
  let total = 0;
  for (const b of bands) total += magnitudeDb(biquadCoefficients(b, sampleRate), f, sampleRate);
  return total;
}

/** Log-spaced frequencies from lo to hi inclusive. */
export function logFrequencies(count, lo = FREQ_MIN, hi = FREQ_MAX) {
  const out = [];
  const l0 = Math.log10(lo), l1 = Math.log10(hi);
  for (let i = 0; i < count; i++) out.push(Math.pow(10, l0 + ((l1 - l0) * i) / (count - 1)));
  return out;
}

/** Peak boost of the whole curve (dB, >= 0): the preamp cut needed to avoid clipping. */
export function headroomDb(bands, sampleRate, points = 256) {
  let max = 0;
  for (const f of logFrequencies(points)) max = Math.max(max, responseDb(bands, f, sampleRate));
  return max;
}

export function formatFrequency(f) {
  if (f >= 999.5) return `${Math.round(f / 100) / 10}k`;
  return `${Math.round(f)}`;
}

export function formatGain(g) {
  const r = Math.round(g * 10) / 10;
  if (r === 0) return '0 dB';
  return `${r > 0 ? '+' : '−'}${Math.abs(r)} dB`;
}

/** Name of the preset these gains match exactly, or null for a custom curve. */
export function matchPreset(bands) {
  const graphic = bands.every((b, i) => b.type === 'peaking' && b.frequency === BAND_FREQUENCIES[i] &&
    Math.abs(b.q - GRAPHIC_Q) < 1e-6);
  if (!graphic) return null;
  const hit = PRESETS.find((p) => p.gains.every((g, i) => Math.abs(g - bands[i].gain) < 0.05));
  return hit ? hit.name : null;
}

/** One-sentence text alternative for the response curve (screen readers). */
export function describeCurve(bands, sampleRate) {
  const preset = matchPreset(bands);
  if (bands.every((b) => Math.abs(b.gain) < 0.05)) return 'Flat response: every band at 0 dB.';
  const pts = logFrequencies(121);
  let hi = { f: 0, db: -Infinity }, lo = { f: 0, db: Infinity };
  for (const f of pts) {
    const db = responseDb(bands, f, sampleRate);
    if (db > hi.db) hi = { f, db };
    if (db < lo.db) lo = { f, db };
  }
  const parts = [];
  if (hi.db > 0.05) parts.push(`peak ${formatGain(hi.db)} near ${formatFrequency(hi.f)} Hz`);
  if (lo.db < -0.05) parts.push(`dip ${formatGain(lo.db)} near ${formatFrequency(lo.f)} Hz`);
  return `${preset ? `${preset} preset` : 'Custom curve'}: ${parts.join(', ')}.`;
}
