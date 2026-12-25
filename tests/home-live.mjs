// Tests for js/home-live.js (formatStats + initHomeLive guards) and the
// static-content contracts of index.html (SKILLS_DATA parity, live hooks,
// lazy-only Three.js).
import { describe, it } from 'node:test';
import assert from 'node:assert';
import { readFileSync } from 'node:fs';
import { formatStats, initHomeLive, isStale, LIVE_FIELDS } from '../js/home-live.js';

const REAL = JSON.parse(
  readFileSync(new URL('../config/minecraft-stats.json', import.meta.url), 'utf8')
);

describe('formatStats', () => {
  it('formats the real minecraft-stats.json shape', () => {
    const now = Date.parse(REAL.lastUpdated) + 5 * 60000;
    const s = formatStats(REAL, now);
    // Assert the rendered SHAPE, not this snapshot's values: config/minecraft-stats.json
    // is the live-feed fallback and gets refreshed, so pinning exact numbers made an
    // unrelated data refresh fail CI and block the deploy.
    assert.match(s.uptime, /^\d{1,3}\.\d%$/, `uptime shape: ${s.uptime}`);
    assert.ok(Number(s.tps) <= 20, 'tps clamped to Minecraft\'s 20 TPS cap');
    assert.match(s.players, /^\d+ \/ \d+$/, `players shape: ${s.players}`);
    assert.match(s.mspt, /^[\d.]+ ms$/, `mspt shape: ${s.mspt}`);
    assert.equal(s.updated, 'updated 5m ago');
  });

  it('returns null for every field on an empty object', () => {
    const s = formatStats({});
    for (const key of LIVE_FIELDS) {
      assert.equal(s[key], null, `${key} should be null`);
    }
  });

  it('returns null fields for null, undefined, and non-object input', () => {
    for (const input of [null, undefined, 'nope', 42, []]) {
      const s = formatStats(input);
      for (const key of LIVE_FIELDS) {
        assert.equal(s[key], null, `${key} should be null for ${JSON.stringify(input)}`);
      }
    }
  });

  it('keeps present fields and nulls the missing ones (partial metrics)', () => {
    const s = formatStats({ metrics: { tps: 18 } });
    assert.equal(s.tps, '18');
    assert.equal(s.uptime, null);
    assert.equal(s.players, null);
    assert.equal(s.mspt, null);
    assert.equal(s.updated, null);
  });

  it('accepts numeric uptime and renders it as a percentage', () => {
    assert.equal(formatStats({ metrics: { uptime: 99.95 } }).uptime, '99.95%');
  });

  it('rejects blank-string and non-numeric metric values', () => {
    const s = formatStats({ metrics: { uptime: '  ', tps: 'twenty', players: '3' } });
    assert.equal(s.uptime, null);
    assert.equal(s.tps, null);
    assert.equal(s.players, null);
  });

  it('renders players without maxPlayers as a bare count', () => {
    assert.equal(formatStats({ metrics: { players: 4 } }).players, '4');
  });

  it('formats MSPT (server tick time) with a ms suffix', () => {
    assert.equal(formatStats({ metrics: { mspt: 3.4 } }).mspt, '3.4 ms');
    assert.equal(formatStats({ metrics: { mspt: 18 } }).mspt, '18 ms');
    assert.equal(formatStats({ metrics: {} }).mspt, null);
    assert.equal(formatStats({ metrics: { mspt: 'x' } }).mspt, null);
  });

  it('formats relative update times (minutes, hours, days, clamped future)', () => {
    const base = Date.parse('2026-07-03T12:00:00Z');
    const at = (iso) => formatStats({ lastUpdated: iso }, base).updated;
    assert.equal(at('2026-07-03T11:59:40Z'), 'updated just now');
    assert.equal(at('2026-07-03T11:35:00Z'), 'updated 25m ago');
    assert.equal(at('2026-07-03T09:00:00Z'), 'updated 3h ago');
    assert.equal(at('2026-06-30T12:00:00Z'), 'updated 3d ago');
    assert.equal(at('2026-07-03T12:30:00Z'), 'updated just now');
  });

  it('nulls updated for malformed timestamps', () => {
    assert.equal(formatStats({ lastUpdated: 'not-a-date' }).updated, null);
    assert.equal(formatStats({ lastUpdated: 12345 }).updated, null);
  });
});

describe('initHomeLive', () => {
  it('no-ops safely without a DOM (Node import)', async () => {
    assert.equal(await initHomeLive(), null);
    assert.equal(await initHomeLive(null), null);
  });
});

describe('index.html static content', () => {
  const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');

  it('leads with the real screenshots, each with alt text', () => {
    // v4: the hero is a collage of real work (Grafana, the Discord bot, Aria),
    // not a generated animation. Every image must describe itself.
    const collage = html.match(/<figure class="h-collage"[\s\S]*?<\/figure>/)?.[0];
    assert.ok(collage, 'hero collage missing');
    const imgs = [...collage.matchAll(/<img [^>]*>/g)].map((m) => m[0]);
    assert.equal(imgs.length, 3, 'expected three screenshots in the collage');
    for (const img of imgs) assert.match(img, /alt="[^"]{12,}"/, `screenshot without real alt text: ${img}`);
  });

  it('shows the three project cards, each linking somewhere real', () => {
    for (const href of ['projects/llm-orchestrator.html', 'demos/eq/', 'dashboard.html']) {
      assert.ok(html.includes(`href="${href}"`), `missing card link to ${href}`);
    }
    assert.equal([...html.matchAll(/<article class="h-card"/g)].length, 3, 'expected three project cards');
  });

  it('wires a live hook for every home stat it surfaces', () => {
    // The home strip surfaces these fields; mspt lives on the dashboard, not home.
    for (const key of ['uptime', 'tps', 'players', 'heap', 'updated']) {
      assert.ok(html.includes(`data-live-${key}`), `missing data-live-${key}`);
    }
    // Live affordances toggled by the honesty contract in home-live.js.
    assert.ok(html.includes('data-live-badge'), 'missing data-live-badge');
    assert.ok(html.includes('data-live-note'), 'missing data-live-note');
  });

  it('every data-live hook maps to a real field or affordance', () => {
    const allowed = new Set([...LIVE_FIELDS, 'badge', 'note']);
    for (const m of html.matchAll(/data-live-([a-z]+)/g)) {
      assert.ok(allowed.has(m[1]), `unknown live hook data-live-${m[1]}`);
    }
  });

  it('no longer ships Three.js (removed in the v3 overhaul)', () => {
    // Match the library, not the word: the train map says "all three lines".
    assert.ok(!/three(\.module|\.min)?\.js|from ['"]three['"]/i.test(html), 'index.html still references three.js');
    assert.ok(!html.includes('three-hero'), 'index.html still references three-hero');
  });

  it('draws the year as a train map with an accessible stop list', () => {
    // The SVG drawings are decoration; the <ol> is what screen readers get.
    assert.ok(/<ol class="h-stops"/.test(html), 'stop list missing');
    assert.ok(!/<svg viewBox="0 0 640 420"(?![^>]*aria-hidden="true")/.test(html), 'map drawing must be aria-hidden');
    // The phone map draws one dot per listed stop, plus the "now" interchange.
    const stops = html.match(/<ol class="h-stops"[\s\S]*?<\/ol>/)[0].match(/<li /g).length;
    const phoneMap = html.match(/<svg viewBox="0 0 92 [\s\S]*?<\/svg>/)[0];
    assert.equal(phoneMap.match(/<circle /g).length, stops - 1, 'phone map dots must match the stop list');
  });

  it('ships no unfilled copy placeholders', () => {
    assert.ok(!/✎|Your words|goes here/i.test(html), 'a placeholder is still on the homepage');
  });
});

describe('isStale', () => {
  const NOW = Date.parse('2026-07-03T12:00:00Z');
  it('fresh payloads are not stale', () => {
    assert.equal(isStale({ lastUpdated: '2026-07-03T11:55:00Z' }, NOW), false);
  });
  it('payloads older than the threshold are stale', () => {
    assert.equal(isStale({ lastUpdated: '2026-07-01T12:00:00Z' }, NOW), true);
  });
  it('missing or malformed timestamps are stale', () => {
    assert.equal(isStale({}, NOW), true);
    assert.equal(isStale({ lastUpdated: 'not-a-date' }, NOW), true);
    assert.equal(isStale(null, NOW), true);
  });
  it('threshold is configurable', () => {
    assert.equal(isStale({ lastUpdated: '2026-07-03T11:00:00Z' }, NOW, 30 * 60000), true);
    assert.equal(isStale({ lastUpdated: '2026-07-03T11:00:00Z' }, NOW, 2 * 3600000), false);
  });
});

describe('TPS clamping', () => {
  it('over-reported TPS clamps to the 20 cap', () => {
    assert.equal(formatStats({ metrics: { tps: 21 } }).tps, '20');
  });
  it('normal TPS passes through', () => {
    assert.equal(formatStats({ metrics: { tps: 19.8 } }).tps, '19.8');
  });
});
