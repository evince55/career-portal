/* global URL */
// Tests for the Aria EQ playground (demos/eq/) and the project media assets.
// Pure Node: the demo's maths and signal generators have no DOM dependency.
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, statSync, existsSync } from 'node:fs';

import {
  BAND_FREQUENCIES, PRESETS, GAIN_MIN, GAIN_MAX, GRAPHIC_Q, graphicBands, bandwidthFromQ, qFromBandwidth,
  biquadCoefficients, responseDb, headroomDb, logFrequencies, matchPreset, describeCurve, formatFrequency, formatGain
} from '../demos/eq/eq-core.js';
import { pinkNoise, sineSweep, synthGroove, SIGNALS } from '../demos/eq/eq-signals.js';

const SR = 48000;
const root = new URL('../', import.meta.url);
const read = (p) => readFileSync(new URL(p, root), 'utf8');

describe('EQ demo mirrors Aria', () => {
  it('uses Aria\'s ten band centres and ±12 dB range', () => {
    assert.deepEqual(BAND_FREQUENCIES, [32, 64, 125, 250, 500, 1000, 2000, 4000, 8000, 16000]);
    assert.equal(GAIN_MIN, -12);
    assert.equal(GAIN_MAX, 12);
  });

  it('ships Aria\'s eight presets, each ten gains inside the range', () => {
    assert.deepEqual(PRESETS.map((p) => p.name),
      ['Flat', 'Bass Boost', 'Treble Boost', 'Vocal', 'Lounge', 'Rock', 'Pop', 'Classical']);
    for (const p of PRESETS) {
      assert.equal(p.gains.length, 10, p.name);
      for (const g of p.gains) assert.ok(g >= GAIN_MIN && g <= GAIN_MAX, `${p.name}: ${g}`);
    }
    assert.deepEqual(PRESETS[1].gains, [6, 5, 3, 0, 0, 0, 0, 0, 0, 0]);
  });

  it('converts between Q and octave bandwidth with Aria\'s formula, both ways', () => {
    assert.ok(Math.abs(bandwidthFromQ(GRAPHIC_Q) - 0.5) < 1e-9);
    for (const q of [0.5, 0.707, 1, 2.87, 6]) assert.ok(Math.abs(qFromBandwidth(bandwidthFromQ(q)) - q) < 1e-9, `Q ${q}`);
    assert.ok(Math.abs(GRAPHIC_Q - 2.871) < 0.001);
  });
});

describe('EQ response maths', () => {
  it('a bell reaches its gain at its centre and is ~0 dB two decades away', () => {
    for (const gain of [-12, -3, 4, 12]) {
      const band = { type: 'peaking', frequency: 1000, gain, q: GRAPHIC_Q };
      assert.ok(Math.abs(responseDb([band], 1000, SR) - gain) < 0.01, `gain ${gain}`);
      assert.ok(Math.abs(responseDb([band], 10, SR)) < 0.05);
    }
  });

  it('shelves reach their gain at the far end and half of it at the corner', () => {
    const lo = { type: 'lowshelf', frequency: 200, gain: 6, q: 1 };
    const hi = { type: 'highshelf', frequency: 4000, gain: -6, q: 1 };
    assert.ok(Math.abs(responseDb([lo], 20, SR) - 6) < 0.2);
    assert.ok(Math.abs(responseDb([lo], 200, SR) - 3) < 0.05);
    assert.ok(Math.abs(responseDb([hi], 20000, SR) + 6) < 0.3);
  });

  it('flat preset is 0 dB everywhere; cascaded bands add in dB', () => {
    const flat = graphicBands();
    for (const f of logFrequencies(40)) assert.ok(Math.abs(responseDb(flat, f, SR)) < 1e-9);
    const a = { type: 'peaking', frequency: 500, gain: 3, q: 2 };
    const b = { type: 'peaking', frequency: 500, gain: 4, q: 2 };
    assert.ok(Math.abs(responseDb([a, b], 500, SR) - 7) < 1e-6);
  });

  it('coefficients are finite for every preset band', () => {
    for (const p of PRESETS) {
      for (const band of graphicBands(p.gains)) {
        for (const v of Object.values(biquadCoefficients(band, SR))) assert.ok(Number.isFinite(v));
      }
    }
  });

  it('headroom is the curve\'s biggest boost (what the auto preamp removes)', () => {
    assert.equal(headroomDb(graphicBands(), SR), 0);
    const h = headroomDb(graphicBands(PRESETS[1].gains), SR);
    assert.ok(h > 6 && h < 7, `bass boost headroom ${h}`);
  });

  it('recognises presets and describes the curve in words', () => {
    assert.equal(matchPreset(graphicBands(PRESETS[3].gains)), 'Vocal');
    const custom = graphicBands(PRESETS[3].gains);
    custom[0] = { ...custom[0], frequency: 40 };
    assert.equal(matchPreset(custom), null);
    assert.equal(describeCurve(graphicBands(), SR), 'Flat response: every band at 0 dB.');
    assert.match(describeCurve(graphicBands(PRESETS[1].gains), SR), /^Bass Boost preset: peak \+6\.\d dB near \d+ Hz\.$/);
  });

  it('formats frequencies and gains for labels', () => {
    assert.deepEqual([32, 999.7, 1000, 1600, 7999.99, 16000].map(formatFrequency), ['32', '1k', '1k', '1.6k', '8k', '16k']);
    assert.equal(formatGain(0), '0 dB');
    assert.equal(formatGain(6), '+6 dB');
    assert.equal(formatGain(-2.5), '−2.5 dB');
  });
});

describe('EQ test signals are generated, bounded and loop-safe', () => {
  for (const [name, make, peak] of [['pink noise', pinkNoise, 0.6], ['sine sweep', sineSweep, 0.5], ['synth groove', synthGroove, 0.8]]) {
    it(name, () => {
      const buf = make(8000);
      assert.ok(buf instanceof Float32Array && buf.length > 8000);
      let max = 0;
      for (const v of buf) {
        assert.ok(Number.isFinite(v));
        max = Math.max(max, Math.abs(v));
      }
      assert.ok(Math.abs(max - peak) < 1e-6, `${name} peak ${max}`);
    });
  }

  it('is deterministic (same samples every load)', () => {
    assert.deepEqual(pinkNoise(4000, 1), pinkNoise(4000, 1));
    assert.equal(SIGNALS.length, 3);
  });

  it('the demo ships no audio files', () => {
    const files = readdirSync(new URL('demos/eq/', root));
    assert.deepEqual(files.filter((f) => /\.(mp3|wav|ogg|flac|m4a|aac|webm)$/i.test(f)), []);
  });
});

describe('project media assets', () => {
  const IMG = ['aria', 'homelab', 'minecraft-monitoring'];
  const rasters = IMG.flatMap((d) => readdirSync(new URL(`img/projects/${d}/`, root))
    .filter((f) => /\.(jpe?g|webp)$/.test(f)).map((f) => `img/projects/${d}/${f}`));

  it('every screenshot is under 150 KB and has a jpg + webp pair', () => {
    assert.ok(rasters.length >= 16);
    for (const p of rasters) {
      assert.ok(statSync(new URL(p, root)).size < 150 * 1024, `${p} is over 150 KB`);
      const twin = p.endsWith('.webp') ? p.replace(/\.webp$/, '.jpg') : p.replace(/\.jpe?g$/, '.webp');
      assert.ok(existsSync(new URL(twin, root)), `${p} has no ${twin}`);
    }
  });

  it('every chart SVG has a title and a desc that cites its source', () => {
    for (const p of ['img/projects/llm-orchestrator/heldout-comparison.svg', 'img/projects/llm-orchestrator/data-plateau.svg',
      'img/projects/llm-orchestrator/flywheel-s1-s6.svg', 'img/projects/homelab/architecture.svg']) {
      const svg = read(p);
      assert.match(svg, /role="img"/, p);
      assert.match(svg, /<title id="[^"]+">[^<]+<\/title>/, p);
      const desc = svg.match(/<desc id="[^"]+">([^<]+)<\/desc>/);
      assert.ok(desc, `${p} has no <desc>`);
      assert.match(desc[1], /Source: evince55\//, `${p} <desc> does not cite a source`);
    }
  });

  it('the architecture diagram says Traefik, not Istio', () => {
    const svg = read('img/projects/homelab/architecture.svg');
    assert.match(svg, /Traefik/);
    assert.doesNotMatch(svg, /Istio/i);
  });

  it('no new asset leaks a Tailscale address', () => {
    const texts = ['img/projects/llm-orchestrator/heldout-comparison.svg', 'img/projects/llm-orchestrator/data-plateau.svg',
      'img/projects/llm-orchestrator/flywheel-s1-s6.svg', 'img/projects/homelab/architecture.svg', 'docs/media-plan.md',
      'demos/eq/index.html', 'demos/eq/eq.js', 'demos/eq/eq-core.js', 'demos/eq/eq-signals.js'];
    for (const p of texts) assert.doesNotMatch(read(p), /\b100\.(6[4-9]|[7-9]\d|1[01]\d|12[0-7])\.\d{1,3}\.\d{1,3}\b/, p);
  });
});
