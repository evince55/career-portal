/* global document, window, requestAnimationFrame, ResizeObserver, getComputedStyle, setTimeout, clearTimeout */
// Aria EQ playground: UI + Web Audio graph. Maths lives in eq-core.js and the
// generated test signals in eq-signals.js, both unit-tested in Node.
//
// Audio graph (built on the first Play, so nothing starts without a gesture):
//   source -> input -+-> preamp -> 10 biquads -> wet -+-> volume -> limiter -> analyser -> out
//                    +-------------------------> dry -+
// The EQ on/off switch crossfades wet/dry, so you can A/B the curve instantly.

import {
  PRESETS, GAIN_MIN, GAIN_MAX, FREQ_MIN, FREQ_MAX, Q_MIN, Q_MAX,
  graphicBands, clamp, clampGain, responseDb, logFrequencies, headroomDb,
  formatFrequency, formatGain, matchPreset, describeCurve
} from './eq-core.js';
import { SIGNALS } from './eq-signals.js';

const $ = (id) => document.getElementById(id);
const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');

const state = {
  bands: graphicBands(PRESETS[0].gains),
  selected: 5,
  signal: SIGNALS[0].id,
  playing: false,
  enabled: true,
  preamp: true,
  volume: 0.35
};

// ---------------------------------------------------------------- audio
const AudioCtx = window.AudioContext || window.webkitAudioContext;
let audio = null;
const buffers = new Map();

function buildAudio() {
  const ctx = new AudioCtx();
  const input = ctx.createGain();
  const preamp = ctx.createGain();
  const wet = ctx.createGain();
  const dry = ctx.createGain();
  const volume = ctx.createGain();
  const limiter = ctx.createDynamicsCompressor();
  const analyser = ctx.createAnalyser();
  limiter.threshold.value = -6;
  limiter.knee.value = 0;
  limiter.ratio.value = 20;
  limiter.attack.value = 0.003;
  limiter.release.value = 0.1;
  analyser.fftSize = 4096;
  analyser.smoothingTimeConstant = 0.8;
  const filters = state.bands.map(() => ctx.createBiquadFilter());
  input.connect(preamp);
  input.connect(dry);
  filters.reduce((prev, f) => { prev.connect(f); return f; }, preamp).connect(wet);
  wet.connect(volume);
  dry.connect(volume);
  volume.connect(limiter).connect(analyser).connect(ctx.destination);
  audio = { ctx, input, preamp, wet, dry, volume, analyser, filters, source: null, spectrum: new Float32Array(analyser.frequencyBinCount) };
  syncAudio(true);
}

function buffer(id) {
  const key = `${id}@${audio.ctx.sampleRate}`;
  if (!buffers.has(key)) {
    const data = SIGNALS.find((s) => s.id === id).make(audio.ctx.sampleRate);
    const buf = audio.ctx.createBuffer(1, data.length, audio.ctx.sampleRate);
    buf.copyToChannel(data, 0);
    buffers.set(key, buf);
  }
  return buffers.get(key);
}

function startSource() {
  stopSource();
  const src = audio.ctx.createBufferSource();
  src.buffer = buffer(state.signal);
  src.loop = true;
  src.connect(audio.input);
  src.start();
  audio.source = src;
}

function stopSource() {
  if (audio && audio.source) {
    try { audio.source.stop(); } catch { /* already stopped */ }
    audio.source.disconnect();
    audio.source = null;
  }
}

const sampleRate = () => (audio ? audio.ctx.sampleRate : 48000);

function syncAudio(immediate = false) {
  if (!audio) return;
  const t = audio.ctx.currentTime;
  const set = (param, v) => (immediate ? param.setValueAtTime(v, t) : param.setTargetAtTime(v, t, 0.015));
  state.bands.forEach((b, i) => {
    const f = audio.filters[i];
    f.type = b.type;
    set(f.frequency, b.frequency);
    set(f.gain, b.gain);
    set(f.Q, b.q);
  });
  const cut = state.preamp ? headroomDb(state.bands, audio.ctx.sampleRate) : 0;
  set(audio.preamp.gain, Math.pow(10, -cut / 20));
  set(audio.wet.gain, state.enabled ? 1 : 0);
  set(audio.dry.gain, state.enabled ? 0 : 1);
  set(audio.volume.gain, state.volume * state.volume);
}

async function togglePlay() {
  if (!AudioCtx) return;
  if (!audio) buildAudio();
  if (state.playing) {
    stopSource();
    state.playing = false;
  } else {
    await audio.ctx.resume();
    startSource();
    state.playing = true;
    loop();
  }
  const btn = $('play');
  btn.setAttribute('aria-pressed', String(state.playing));
  btn.querySelector('.btn__label').textContent = state.playing ? 'Stop' : 'Play';
  announce(state.playing ? `Playing ${SIGNALS.find((s) => s.id === state.signal).label.toLowerCase()}` : 'Stopped');
  draw();
}

// ---------------------------------------------------------------- canvas
const canvas = $('curve');
const g = canvas.getContext('2d');
const DB_RANGE = 18;
let dpr = 1, cw = 960, ch = 360;
const PAD = { l: 44, r: 14, t: 14, b: 28 };
const plotW = () => cw - PAD.l - PAD.r;
const plotH = () => ch - PAD.t - PAD.b;
const lmin = Math.log10(FREQ_MIN), lmax = Math.log10(FREQ_MAX);
const xOf = (f) => PAD.l + ((Math.log10(f) - lmin) / (lmax - lmin)) * plotW();
const fOf = (x) => Math.pow(10, lmin + ((x - PAD.l) / plotW()) * (lmax - lmin));
const yOf = (db) => PAD.t + ((DB_RANGE - db) / (2 * DB_RANGE)) * plotH();
const dbOf = (y) => DB_RANGE - ((y - PAD.t) / plotH()) * 2 * DB_RANGE;
const css = (name) => getComputedStyle(document.documentElement).getPropertyValue(name).trim();
const COLORS = {};

function resize() {
  const rect = canvas.getBoundingClientRect();
  dpr = window.devicePixelRatio || 1;
  cw = Math.max(320, rect.width);
  ch = Math.max(160, rect.height);
  canvas.width = Math.round(cw * dpr);
  canvas.height = Math.round(ch * dpr);
  draw();
}

function draw() {
  if (!COLORS.accent) {
    for (const k of ['surface', 'line', 'line-strong', 'text-1', 'text-2', 'text-3', 'accent']) COLORS[k] = css(`--${k}`);
  }
  g.setTransform(dpr, 0, 0, dpr, 0, 0);
  g.clearRect(0, 0, cw, ch);
  g.font = `11px ${css('--font-sans') || 'sans-serif'}`;

  // grid
  g.lineWidth = 1;
  g.textBaseline = 'middle';
  g.textAlign = 'right';
  const narrow = cw < 560;
  for (let db = -DB_RANGE; db <= DB_RANGE; db += 6) {
    g.strokeStyle = db === 0 ? COLORS['line-strong'] : COLORS.line;
    g.beginPath(); g.moveTo(PAD.l, yOf(db)); g.lineTo(cw - PAD.r, yOf(db)); g.stroke();
    g.fillStyle = COLORS['text-3'];
    if (!narrow || db % 12 === 0) g.fillText(db > 0 ? `+${db}` : `${db}`, PAD.l - 8, yOf(db));
  }
  g.textAlign = 'center';
  g.textBaseline = 'alphabetic';
  const ticks = narrow ? [20, 100, 1000, 10000] : [20, 50, 100, 200, 500, 1000, 2000, 5000, 10000, 20000];
  for (const f of ticks) {
    g.strokeStyle = COLORS.line;
    g.beginPath(); g.moveTo(xOf(f), PAD.t); g.lineTo(xOf(f), ch - PAD.b); g.stroke();
    g.fillStyle = COLORS['text-3'];
    g.fillText(formatFrequency(f), clamp(xOf(f), PAD.l + 10, cw - PAD.r - 12), ch - 8);
  }

  // live spectrum (behind the curve)
  if (audio && state.playing && !reducedMotion.matches) {
    audio.analyser.getFloatFrequencyData(audio.spectrum);
    const binHz = audio.ctx.sampleRate / audio.analyser.fftSize;
    g.beginPath();
    g.moveTo(PAD.l, ch - PAD.b);
    for (let i = 1; i < audio.spectrum.length; i++) {
      const f = i * binHz;
      if (f < FREQ_MIN || f > FREQ_MAX) continue;
      const v = clamp((audio.spectrum[i] + 110) / 100, 0, 1);
      g.lineTo(xOf(f), ch - PAD.b - v * plotH());
    }
    g.lineTo(cw - PAD.r, ch - PAD.b);
    g.closePath();
    g.fillStyle = 'rgba(196, 189, 179, 0.14)';
    g.fill();
  }

  const freqs = logFrequencies(Math.round(plotW() / 2));
  const sr = sampleRate();

  // selected band's own contribution
  const sel = state.bands[state.selected];
  g.beginPath();
  freqs.forEach((f, i) => {
    const y = yOf(clamp(responseDb([sel], f, sr), -DB_RANGE, DB_RANGE));
    if (i === 0) g.moveTo(xOf(f), y); else g.lineTo(xOf(f), y);
  });
  g.strokeStyle = 'rgba(233, 166, 92, 0.45)';
  g.lineWidth = 1.25;
  g.setLineDash([4, 4]);
  g.stroke();
  g.setLineDash([]);

  // combined curve
  const pts = freqs.map((f) => [xOf(f), yOf(clamp(responseDb(state.bands, f, sr), -DB_RANGE, DB_RANGE))]);
  g.beginPath();
  g.moveTo(pts[0][0], yOf(0));
  for (const [x, y] of pts) g.lineTo(x, y);
  g.lineTo(pts[pts.length - 1][0], yOf(0));
  g.closePath();
  g.fillStyle = state.enabled ? 'rgba(233, 166, 92, 0.12)' : 'rgba(168, 161, 153, 0.08)';
  g.fill();
  g.beginPath();
  pts.forEach(([x, y], i) => (i === 0 ? g.moveTo(x, y) : g.lineTo(x, y)));
  g.strokeStyle = state.enabled ? COLORS.accent : COLORS['text-3'];
  g.lineWidth = 2.5;
  if (!state.enabled) g.setLineDash([6, 6]);
  g.stroke();
  g.setLineDash([]);
  if (!state.enabled) {
    g.fillStyle = COLORS['text-2'];
    g.textAlign = 'left';
    g.fillText('EQ off: you are hearing the dry signal', PAD.l + 10, PAD.t + 16);
  }

  // band handles
  state.bands.forEach((b, i) => {
    const x = xOf(b.frequency), y = yOf(b.gain);
    const on = i === state.selected;
    g.beginPath();
    g.arc(x, y, on ? 9 : 6, 0, Math.PI * 2);
    g.fillStyle = on ? COLORS.accent : COLORS.surface;
    g.fill();
    g.lineWidth = 2;
    g.strokeStyle = on ? COLORS['text-1'] : COLORS.accent;
    g.stroke();
  });
}

function loop() {
  if (!state.playing) return;
  draw();
  if (!reducedMotion.matches) requestAnimationFrame(loop);
}

// ---------------------------------------------------------------- UI
let announceTimer = 0, labelTimer = 0;
function announce(msg) {
  clearTimeout(announceTimer);
  announceTimer = setTimeout(() => { $('status').textContent = msg; }, 60);
}

const freqToSlider = (f) => Math.round(((Math.log10(f) - lmin) / (lmax - lmin)) * 1000);
const sliderToFreq = (v) => Math.pow(10, lmin + (v / 1000) * (lmax - lmin));
const qToSlider = (q) => Math.round(((Math.log(q) - Math.log(Q_MIN)) / (Math.log(Q_MAX) - Math.log(Q_MIN))) * 1000);
const sliderToQ = (v) => Math.exp(Math.log(Q_MIN) + (v / 1000) * (Math.log(Q_MAX) - Math.log(Q_MIN)));
const roundFreq = (f) => (f < 100 ? Math.round(f) : f < 1000 ? Math.round(f / 5) * 5 : Math.round(f / 50) * 50);
const hz = (f) => `${formatFrequency(f)} Hz`;

function buildSignals() {
  const wrap = $('signals');
  for (const s of SIGNALS) {
    const label = document.createElement('label');
    label.innerHTML = `<input type="radio" name="signal" value="${s.id}"><span></span>`;
    label.querySelector('span').textContent = s.label;
    const input = label.querySelector('input');
    input.checked = s.id === state.signal;
    input.addEventListener('change', () => {
      state.signal = s.id;
      if (state.playing) startSource();
      announce(`${s.label} selected`);
    });
    wrap.append(label);
  }
}

function buildPresets() {
  const wrap = $('presets');
  for (const p of PRESETS) {
    const b = document.createElement('button');
    b.type = 'button';
    b.textContent = p.name;
    b.dataset.preset = p.name;
    b.addEventListener('click', () => {
      state.bands = graphicBands(p.gains);
      update();
      announce(`${p.name} preset applied`);
    });
    wrap.append(b);
  }
}

const faderEls = [];
function buildFaders() {
  const wrap = $('faders');
  state.bands.forEach((b, i) => {
    const el = document.createElement('div');
    el.className = 'fader';
    el.innerHTML = '<span class="fader__val" aria-hidden="true"></span>' +
      `<input type="range" min="${GAIN_MIN}" max="${GAIN_MAX}" step="0.5">` +
      '<button type="button" class="fader__freq"></button>';
    const input = el.querySelector('input');
    const btn = el.querySelector('button');
    input.addEventListener('input', () => {
      state.bands[i] = { ...state.bands[i], gain: clampGain(input.value) };
      state.selected = i;
      update();
    });
    input.addEventListener('focus', () => select(i));
    btn.addEventListener('click', () => select(i, true));
    wrap.append(el);
    faderEls.push({ el, input, btn, val: el.querySelector('.fader__val') });
  });
}

function select(i, announceIt = false) {
  if (state.selected === i) return;
  state.selected = i;
  update();
  if (announceIt) announce(`Band ${i + 1}, ${hz(state.bands[i].frequency)} selected`);
}

function bindBandPanel() {
  const edit = (patch) => {
    state.bands[state.selected] = { ...state.bands[state.selected], ...patch };
    update();
  };
  $('b-type').addEventListener('change', (e) => edit({ type: e.target.value }));
  $('b-freq').addEventListener('input', (e) => edit({ frequency: roundFreq(sliderToFreq(Number(e.target.value))) }));
  $('b-gain').addEventListener('input', (e) => edit({ gain: clampGain(e.target.value) }));
  $('b-q').addEventListener('input', (e) => edit({ q: Math.round(sliderToQ(Number(e.target.value)) * 100) / 100 }));
  $('reset').addEventListener('click', () => {
    state.bands = graphicBands(PRESETS[0].gains);
    update();
    announce('Reset to flat');
  });
}

function bindTransport() {
  if (!AudioCtx) {
    $('play').disabled = true;
    $('noaudio').hidden = false;
  }
  $('play').addEventListener('click', togglePlay);
  $('enabled').addEventListener('change', (e) => {
    state.enabled = e.target.checked;
    update();
    announce(state.enabled ? 'EQ on' : 'EQ off, dry signal');
  });
  $('preamp').addEventListener('change', (e) => { state.preamp = e.target.checked; update(); });
  const vol = $('volume');
  vol.addEventListener('input', () => {
    state.volume = Number(vol.value) / 100;
    vol.setAttribute('aria-valuetext', `${vol.value}%`);
    syncAudio();
  });
}

function bindCanvas() {
  let drag = -1;
  const local = (e) => {
    const r = canvas.getBoundingClientRect();
    return [((e.clientX - r.left) / r.width) * cw, ((e.clientY - r.top) / r.height) * ch];
  };
  const nearest = (x, y) => {
    let best = -1, bestD = 22;
    state.bands.forEach((b, i) => {
      const d = Math.hypot(xOf(b.frequency) - x, yOf(b.gain) - y);
      if (d < bestD) { best = i; bestD = d; }
    });
    return best;
  };
  canvas.addEventListener('pointerdown', (e) => {
    const [x, y] = local(e);
    const i = nearest(x, y);
    if (i < 0) return;
    drag = i;
    state.selected = i;
    canvas.setPointerCapture(e.pointerId);
    update();
  });
  canvas.addEventListener('pointermove', (e) => {
    const [x, y] = local(e);
    const f = clamp(fOf(x), FREQ_MIN, FREQ_MAX);
    canvas.style.cursor = drag >= 0 || nearest(x, y) >= 0 ? 'grab' : 'crosshair';
    if (drag >= 0) {
      state.bands[drag] = {
        ...state.bands[drag],
        frequency: roundFreq(f),
        gain: clampGain(Math.round(dbOf(y) * 2) / 2)
      };
      update();
    }
    $('readout').textContent = x >= PAD.l && x <= cw - PAD.r
      ? `${hz(f)} · ${formatGain(responseDb(state.bands, f, sampleRate()))}` : '';
  });
  const end = () => { drag = -1; };
  canvas.addEventListener('pointerup', end);
  canvas.addEventListener('pointercancel', end);
  canvas.addEventListener('pointerleave', () => { $('readout').textContent = ''; });
}

function update() {
  const preset = matchPreset(state.bands);
  for (const b of $('presets').children) b.setAttribute('aria-pressed', String(b.dataset.preset === preset));

  state.bands.forEach((b, i) => {
    const f = faderEls[i];
    f.el.classList.toggle('is-selected', i === state.selected);
    f.input.value = String(b.gain);
    f.input.setAttribute('aria-label', `Band ${i + 1} gain, ${hz(b.frequency)}`);
    f.input.setAttribute('aria-valuetext', `${formatGain(b.gain)} at ${hz(b.frequency)}`);
    f.val.textContent = formatGain(b.gain).replace(' dB', '');
    f.btn.textContent = formatFrequency(b.frequency);
    f.btn.setAttribute('aria-label', `Edit band ${i + 1}, ${hz(b.frequency)}`);
    f.btn.setAttribute('aria-pressed', String(i === state.selected));
  });

  const b = state.bands[state.selected];
  $('band-name').textContent = `${state.selected + 1} · ${hz(b.frequency)}`;
  $('b-type').value = b.type;
  $('b-freq').value = String(freqToSlider(b.frequency));
  $('b-freq').setAttribute('aria-valuetext', hz(b.frequency));
  $('b-freq-out').textContent = hz(b.frequency);
  $('b-gain').value = String(b.gain);
  $('b-gain').setAttribute('aria-valuetext', formatGain(b.gain));
  $('b-gain-out').textContent = formatGain(b.gain);
  $('b-q').value = String(qToSlider(b.q));
  $('b-q').disabled = b.type !== 'peaking';
  $('b-q').setAttribute('aria-valuetext', b.type === 'peaking' ? b.q.toFixed(2) : 'not used by shelves');
  $('b-q-out').textContent = b.type === 'peaking' ? b.q.toFixed(2) : 'n/a for shelves';

  syncAudio();
  if (!state.playing || reducedMotion.matches) draw();
  clearTimeout(labelTimer);
  labelTimer = setTimeout(() => {
    canvas.setAttribute('aria-label', `Frequency response. ${state.enabled ? '' : 'EQ is off. '}${describeCurve(state.bands, sampleRate())}`);
  }, 250);
}

buildSignals();
buildPresets();
buildFaders();
bindBandPanel();
bindTransport();
bindCanvas();
new ResizeObserver(resize).observe(canvas);
update();
document.addEventListener('visibilitychange', () => {
  if (document.hidden && state.playing) togglePlay();
});
