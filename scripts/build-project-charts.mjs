/* global URL, console */
// Builds the data-backed SVG charts in img/projects/. Run: node scripts/build-project-charts.mjs
//
// Every number below is copied from a cited source file; nothing is estimated.
// If a source changes, update the numbers *and* the citation, then re-run.
// The SVGs are static images (served via <img>), so they carry their own
// palette rather than reading css/tokens.css: the v4 card surface and text
// ramp from css/tokens.css (keep the two in step).

import { writeFileSync, mkdirSync, readFileSync } from 'node:fs';
import { PRESETS, graphicBands, responseDb, logFrequencies } from '../demos/eq/eq-core.js';

const OUT = new URL('../img/projects/', import.meta.url);

// --- sources ---------------------------------------------------------------
const ARIA_SHA = 'dfd3e6345fe3c71fa8946fea42c9b21a59838341';
const MM_SHA = '2c3adf9bd29c201120a56c7c8a95b5764cfe8098';
const SRC = {
  repro: `evince55/aria-llmops docs/REPRODUCTION.md (commit ${ARIA_SHA.slice(0, 7)})`,
  curve: `evince55/aria-llmops evals/results/s10/data_curve.json and docs/research/2026-07-27-data-curve-results.md (commit ${ARIA_SHA.slice(0, 7)})`,
  mm: `evince55/minecraft-monitoring README.md and manifests/ (commit ${MM_SHA.slice(0, 7)})`
};

// REPRODUCTION.md §3, Round 2 table: "wide @ greedy" column, n=61.
const ARMS = [
  { name: 'Gemma-4-E2B + tool adapter', iface: 'prose', gb: 3.2, score: 0.820, hero: true },
  { name: 'Ornith-1.0-9B (tool-tuned)', iface: 'native tools', gb: 9.5, score: 0.623 },
  { name: 'Ornith-1.0-9B (tool-tuned)', iface: 'prose', gb: 9.5, score: 0.574 },
  { name: 'Gemma-4-E2B base', iface: 'prose', gb: 3.2, score: 0.541 }
];

// data_curve.json: sizes.<N>.greedy.mean and sizes.<N>.card.scores (3 runs each).
const CURVE = [
  { n: 460, greedy: 0.8525, card: [0.8361, 0.8197, 0.8361] },
  { n: 1000, greedy: 0.8525, card: [0.8689, 0.8525, 0.8525] },
  { n: 2500, greedy: 0.8852, card: [0.8689, 0.8525, 0.8361] },
  { n: 5000, greedy: 0.8361, card: [0.8033, 0.8033, 0.8033] },
  { n: 10000, greedy: 0.8361, card: [0.8361, 0.7869, 0.8197] }
];
// data_curve.json: verdict.rule 'plateau if gain < 0.05'; disambiguation.epoch_matched_greedy.
const PLATEAU_GAIN = 0.05;
const EPOCH_MATCHED = { n: 2500, greedy: 0.8197 };

// REPRODUCTION.md §1 table, "This repo" column.
const STAGES = [
  { id: 'S1', verb: 'collect', what: 'instrument the agent, log usage', here: '5,692 usage events' },
  { id: 'S2', verb: 'curate', what: 'anonymise, filter', here: 'scrub paths, IPs, emails, tokens' },
  { id: 'S3', verb: 'cluster', what: 'find recurring operations', here: 'evals/task_clusters.py' },
  { id: 'S4', verb: 'select', what: 'choose candidate SLMs', here: 'capability probe + oracle bound' },
  { id: 'S5', verb: 'fine-tune', what: 'distil from a teacher, PEFT', here: 'QLoRA on 4-bit via mlx_lm' },
  { id: 'S6', verb: 'iterate', what: 're-measure, redeploy', here: 'pre-registered promote/reject gate' }
];

// --- palette & helpers -----------------------------------------------------
const C = {
  surface: '#262421',
  panel: '#1c1b19',
  line: '#4a4640',
  text1: '#e6e0d6',
  text2: '#c4bdb3',
  text3: '#a8a199',
  accent: '#e9a65c',
  mute: '#8a847b',
  s1: '#e76624',
  s2: '#338ced'
};
// An SVG inside <img> can't see the page's web fonts, so each file carries its own
// subset (scripts/chart-fonts/, basic Latin plus the punctuation used here).
const SANS = "'Instrument Sans', system-ui, sans-serif";
const DISPLAY = "'Bricolage Grotesque', system-ui, sans-serif";
const face = (family, weight, file) => `@font-face{font-family:'${family}';font-weight:${weight};` +
  `src:url(data:font/woff2;base64,${readFileSync(new URL(`chart-fonts/${file}.woff2`, import.meta.url)).toString('base64')}) format('woff2')}`;
const FONT_CSS = [
  face('Bricolage Grotesque', 700, 'bricolage-grotesque-700'),
  face('Instrument Sans', 400, 'instrument-sans-400'),
  face('Instrument Sans', 700, 'instrument-sans-700')
].join('');

const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const f3 = (v) => v.toFixed(3);

function text(x, y, s, { size = 16, fill = C.text1, weight = 400, anchor = 'start' } = {}) {
  const display = size >= 26;
  return `<text x="${x}" y="${y}" font-family="${display ? DISPLAY : SANS}" font-size="${size}" font-weight="${display || weight > 400 ? 700 : 400}"` +
    ` fill="${fill}" text-anchor="${anchor}">${esc(s)}</text>`;
}

function svg({ w, h, id, title, desc, body }) {
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" width="${w}" height="${h}" role="img"` +
    ` aria-labelledby="${id}-t ${id}-d">\n<title id="${id}-t">${esc(title)}</title>\n<desc id="${id}-d">${esc(desc)}</desc>\n` +
    `<style>${FONT_CSS}</style>` +
    '<defs><marker id="arrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">' +
    `<path d="M0 0L10 5L0 10z" fill="${C.text3}"/></marker>` +
    '<marker id="arrow-a" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">' +
    `<path d="M0 0L10 5L0 10z" fill="${C.accent}"/></marker></defs>\n` +
    `<rect width="${w}" height="${h}" rx="6" fill="${C.surface}"/>\n${body}\n</svg>\n`;
}

// Horizontal bar with a 4px rounded data end anchored square at the baseline.
function hbar(x0, y, len, h, fill) {
  if (len <= 4) return `<rect x="${x0}" y="${y}" width="${Math.max(len, 1)}" height="${h}" fill="${fill}"/>`;
  const r = 4;
  return `<path d="M${x0} ${y}H${x0 + len - r}Q${x0 + len} ${y} ${x0 + len} ${y + r}V${y + h - r}` +
    `Q${x0 + len} ${y + h} ${x0 + len - r} ${y + h}H${x0}Z" fill="${fill}"/>`;
}

function write(rel, content) {
  const url = new URL(rel, OUT);
  mkdirSync(new URL('./', url), { recursive: true });
  writeFileSync(url, content);
  console.log('wrote', url.pathname);
}

// --- chart 1: held-out comparison ------------------------------------------
function heldOut() {
  const w = 1200, h = 560;
  const ax0 = 360, ax1 = 860;           // accuracy axis 0..1
  const mx0 = 960, mx1 = 1140;          // memory axis 0..10 GB
  const rowY = [176, 246, 316, 386], bh = 34;
  const sx = (v) => ax0 + v * (ax1 - ax0);
  const smx = (v) => mx0 + (v / 10) * (mx1 - mx0);
  const out = [];
  out.push(text(48, 62, 'A 3.2 GB tuned model beats a 9.5 GB tool-tuned one', { size: 30, weight: 600 }));
  out.push(text(48, 94, 'Tool-call accuracy on the 61-task held-out set (greedy decoding). Higher is better.', { size: 17, fill: C.text2 }));
  out.push(text(ax0, 144, 'Accuracy, 61 tasks', { size: 12, fill: C.text3 }));
  out.push(text(mx0, 144, 'Model size', { size: 12, fill: C.text3 }));
  for (const t of [0, 0.25, 0.5, 0.75, 1]) {
    out.push(`<line x1="${sx(t)}" y1="156" x2="${sx(t)}" y2="430" stroke="${C.line}" stroke-width="1"/>`);
    out.push(text(sx(t), 452, t === 0 ? '0' : t.toFixed(2), { size: 13, fill: C.text3, anchor: 'middle' }));
  }
  for (const t of [0, 5, 10]) {
    out.push(`<line x1="${smx(t)}" y1="156" x2="${smx(t)}" y2="430" stroke="${C.line}" stroke-width="1"/>`);
    out.push(text(smx(t), 452, `${t} GB`, { size: 13, fill: C.text3, anchor: 'middle' }));
  }
  ARMS.forEach((a, i) => {
    const y = rowY[i];
    const fill = a.hero ? C.accent : C.mute;
    out.push(text(48, y + 15, a.name, { size: 16, weight: a.hero ? 600 : 400 }));
    out.push(text(48, y + 34, `${a.iface} interface`, { size: 13, fill: C.text2 }));
    out.push(hbar(ax0, y, sx(a.score) - ax0, bh, fill));
    out.push(text(sx(a.score) + 10, y + 23, f3(a.score), { size: 16, weight: a.hero ? 700 : 400 }));
    out.push(hbar(mx0, y, smx(a.gb) - mx0, bh, fill));
    out.push(text(smx(a.gb) + 8, y + 23, `${a.gb}`, { size: 14, fill: C.text2 }));
  });
  out.push(text(48, 500, '0.820 vs 0.623 at 34% of the memory (3.2 GB ÷ 9.5 GB). At each model\'s own sampling settings: 0.820 vs 0.563.',
    { size: 15, fill: C.text1 }));
  out.push(text(48, 530, `Source: ${SRC.repro}, §3 Round 2 table.`, { size: 12, fill: C.text3 }));
  return svg({
    w, h, id: 'heldout',
    title: 'Held-out tool-call accuracy: tuned 3.2 GB Gemma-4-E2B 0.820 vs 9.5 GB Ornith-1.0-9B 0.623',
    desc: 'Horizontal bars of tool-call accuracy on the 61-task wide held-out set at greedy decoding, with model size alongside. ' +
      ARMS.map((a) => `${a.name}, ${a.iface} interface, ${a.gb} GB: ${f3(a.score)}`).join('; ') +
      '. The tuned model uses 34% of the memory (3.2 / 9.5 GB). ' +
      `Source: ${SRC.repro}, section 3, Round 2 results table, "wide @ greedy" column.`,
    body: out.join('\n')
  });
}

// --- chart 2: the data plateau ---------------------------------------------
function plateau() {
  const w = 1200, h = 640;
  const px0 = 110, px1 = 860, py0 = 160, py1 = 500;
  const lx0 = Math.log10(380), lx1 = Math.log10(12500);
  const y0 = 0.77, y1 = 0.92;
  const sx = (n) => px0 + ((Math.log10(n) - lx0) / (lx1 - lx0)) * (px1 - px0);
  const sy = (v) => py1 - ((v - y0) / (y1 - y0)) * (py1 - py0);
  const base = CURVE[0].greedy;
  const need = base + PLATEAU_GAIN;
  const best = CURVE.reduce((m, p) => (p.greedy > m.greedy ? p : m));
  const mean = (a) => a.reduce((s, v) => s + v, 0) / a.length;
  const out = [];
  out.push(text(48, 62, '21× more training data didn\'t help: the curve plateaus', { size: 30, weight: 600 }));
  out.push(text(48, 94, 'Tool-call accuracy vs. training-set size at fixed compute (400 iters) · 61-task held-out set',
    { size: 17, fill: C.text2 }));
  for (const t of [0.78, 0.82, 0.86, 0.90]) {
    out.push(`<line x1="${px0}" y1="${sy(t)}" x2="${px1}" y2="${sy(t)}" stroke="${C.line}" stroke-width="1"/>`);
    out.push(text(px0 - 12, sy(t) + 5, t.toFixed(2), { size: 13, fill: C.text3, anchor: 'end' }));
  }
  for (const p of CURVE) {
    out.push(text(sx(p.n), py1 + 26, p.n.toLocaleString('en-US'), { size: 13, fill: C.text3, anchor: 'middle' }));
  }
  out.push(text((px0 + px1) / 2, py1 + 54, 'training examples (log scale)', { size: 13, fill: C.text3, anchor: 'middle' }));
  out.push(`<line x1="${px0}" y1="${py1}" x2="${px1}" y2="${py1}" stroke="${C.text3}" stroke-width="1"/>`);
  // pre-registered threshold
  out.push(`<line x1="${px0}" y1="${sy(need)}" x2="${px1}" y2="${sy(need)}" stroke="${C.text2}" stroke-width="1.5" stroke-dasharray="6 6"/>`);
  out.push(text(px0 + 8, sy(need) - 10, `needed to count as "more data helps": ≥ ${need.toFixed(3)} (N=460 + ${PLATEAU_GAIN})`,
    { size: 13, fill: C.text2 }));
  // card series: min–max whiskers + mean line
  const cardPts = CURVE.map((p) => [sx(p.n), sy(mean(p.card))]);
  out.push(`<polyline points="${cardPts.map((q) => q.join(',')).join(' ')}" fill="none" stroke="${C.s2}" stroke-width="2"/>`);
  for (const p of CURVE) {
    const x = sx(p.n);
    const lo = Math.min(...p.card), hi = Math.max(...p.card);
    if (hi > lo) out.push(`<line x1="${x}" y1="${sy(lo)}" x2="${x}" y2="${sy(hi)}" stroke="${C.s2}" stroke-width="2"/>`);
    out.push(`<rect x="${x - 5}" y="${sy(mean(p.card)) - 5}" width="10" height="10" fill="${C.s2}" stroke="${C.surface}" stroke-width="2"/>`);
  }
  // greedy series
  const gPts = CURVE.map((p) => [sx(p.n), sy(p.greedy)]);
  out.push(`<polyline points="${gPts.map((q) => q.join(',')).join(' ')}" fill="none" stroke="${C.s1}" stroke-width="2"/>`);
  for (const [x, y] of gPts) out.push(`<circle cx="${x}" cy="${y}" r="5.5" fill="${C.s1}" stroke="${C.surface}" stroke-width="2"/>`);
  // epoch-matched arm
  const ex = sx(EPOCH_MATCHED.n), ey = sy(EPOCH_MATCHED.greedy);
  out.push(`<circle cx="${ex}" cy="${ey}" r="6" fill="none" stroke="${C.s1}" stroke-width="2"/>`);
  out.push(`<line x1="${ex - 8}" y1="${ey + 6}" x2="${ex - 40}" y2="${ey + 34}" stroke="${C.text3}" stroke-width="1"/>`);
  out.push(text(ex - 44, ey + 40, 'same 2,500 rows at 5.4× compute:', { size: 13, fill: C.text2, anchor: 'end' }));
  out.push(text(ex - 44, ey + 57, `${f3(EPOCH_MATCHED.greedy)} (hollow marker)`, { size: 13, fill: C.text2, anchor: 'end' }));
  // selective direct labels
  out.push(text(sx(best.n), sy(best.greedy) - 14, `best ${f3(best.greedy)}`, { size: 14, anchor: 'middle', weight: 600 }));
  out.push(text(sx(460) + 2, sy(base) - 14, f3(base), { size: 13, anchor: 'middle', fill: C.text2 }));
  const last = CURVE[CURVE.length - 1];
  out.push(text(sx(last.n) + 14, sy(last.greedy) + 5, 'greedy', { size: 14, fill: C.text1, weight: 600 }));
  out.push(text(sx(last.n) + 14, sy(mean(last.card)) + 14, 'sampled', { size: 14, fill: C.text1, weight: 600 }));
  out.push(text(sx(last.n) + 14, sy(mean(last.card)) + 31, 'mean of 3 runs,', { size: 12, fill: C.text2 }));
  out.push(text(sx(last.n) + 14, sy(mean(last.card)) + 46, 'bar = min–max', { size: 12, fill: C.text2 }));
  // verdict block
  const vx = 1010;
  out.push(text(vx, 190, 'Verdict', { size: 12, fill: C.text3 }));
  out.push(text(vx, 222, 'Plateau', { size: 26, weight: 700, fill: C.accent }));
  const lines = ['Best gain over N=460:', `${(best.greedy - base).toFixed(3)}, under the 0.05`, 'rule fixed before any', 'arm was trained.', '',
    'More compute on the', 'same data was worse,', 'so it isn\'t starvation.'];
  lines.forEach((l, i) => out.push(text(vx, 256 + i * 22, l, { size: 14, fill: C.text2 })));
  out.push(text(48, 610, `Source: ${SRC.curve}.`, { size: 12, fill: C.text3 }));
  return svg({
    w, h, id: 'plateau',
    title: 'Data-scale curve: tool-call accuracy plateaus between 460 and 10,000 training examples',
    desc: 'Line chart, accuracy on the 61-task wide held-out set against training-set size (log scale) at fixed compute of 400 iterations. ' +
      'Greedy: ' + CURVE.map((p) => `N=${p.n} ${f3(p.greedy)}`).join(', ') + '. ' +
      'Sampled at the model card point (mean of 3 runs): ' + CURVE.map((p) => `N=${p.n} ${f3(mean(p.card))}`).join(', ') + '. ' +
      `Pre-registered rule: plateau if the gain over N=460 is under ${PLATEAU_GAIN}; best gain ${(best.greedy - base).toFixed(3)}, verdict PLATEAU. ` +
      `An epoch-matched arm (2,500 examples, 2,175 iters) scored ${f3(EPOCH_MATCHED.greedy)}. Source: ${SRC.curve}.`,
    body: out.join('\n')
  });
}

// --- chart 3: the S1–S6 flywheel -------------------------------------------
function flywheel() {
  const w = 1200, h = 760;
  const cx = 600, cy = 410, rx = 390, ry = 235;
  const bw = 300, bh = 104;
  const angles = [-90, -30, 30, 90, 150, 210];
  const pos = angles.map((a) => [cx + rx * Math.cos((a * Math.PI) / 180), cy + ry * Math.sin((a * Math.PI) / 180)]);
  const out = [];
  out.push(text(48, 62, 'The S1–S6 conversion loop, as built', { size: 30, weight: 600 }));
  out.push(text(48, 94, 'NVIDIA\'s SLM-agent pipeline (arXiv 2506.02153), mapped onto this repository. Run twice.',
    { size: 17, fill: C.text2 }));
  out.push(`<ellipse cx="${cx}" cy="${cy}" rx="${rx}" ry="${ry}" fill="none" stroke="${C.line}" stroke-width="2"/>`);
  // arrows along the ring, between consecutive boxes
  for (let i = 0; i < 6; i++) {
    const a0 = angles[i] + 21, a1 = angles[i] + 39;
    const p = (a) => [cx + rx * Math.cos((a * Math.PI) / 180), cy + ry * Math.sin((a * Math.PI) / 180)];
    const [x0, y0] = p(a0), [x1, y1] = p(a1);
    out.push(`<path d="M${x0.toFixed(1)} ${y0.toFixed(1)}A${rx} ${ry} 0 0 1 ${x1.toFixed(1)} ${y1.toFixed(1)}" fill="none"` +
      ` stroke="${i === 5 ? C.accent : C.text3}" stroke-width="2" marker-end="url(#${i === 5 ? 'arrow-a' : 'arrow'})"/>`);
  }
  STAGES.forEach((s, i) => {
    const [x, y] = pos[i];
    const bx = x - bw / 2, by = y - bh / 2;
    out.push(`<rect x="${bx}" y="${by}" width="${bw}" height="${bh}" rx="10" fill="${C.panel}"` +
      ` stroke="${i === 5 ? C.accent : C.line}" stroke-width="${i === 5 ? 2 : 1.5}"/>`);
    out.push(text(bx + 18, by + 32, s.id, { size: 18, weight: 700, fill: C.accent }));
    out.push(text(bx + 60, by + 32, s.verb, { size: 19, weight: 600 }));
    out.push(text(bx + 18, by + 58, s.what, { size: 14, fill: C.text2 }));
    out.push(text(bx + 18, by + 84, s.here, { size: 13, fill: C.text1 }));
  });
  out.push(text(cx, cy - 34, 'Round 1: task-difficulty classifier', { size: 16, anchor: 'middle' }));
  out.push(text(cx, cy - 12, '3.2 GB tuned model matched a 5.8 GB hybrid', { size: 14, anchor: 'middle', fill: C.text2 }));
  out.push(text(cx, cy + 22, 'Round 2: tool-call emission', { size: 16, anchor: 'middle' }));
  out.push(text(cx, cy + 44, '3.2 GB tuned model: 0.82 vs 0.62 for a 9.5 GB one', { size: 14, anchor: 'middle', fill: C.text2 }));
  out.push(text(48, 734, `Source: ${SRC.repro}, §1 pipeline table and summary.`, { size: 12, fill: C.text3 }));
  return svg({
    w, h, id: 'flywheel',
    title: 'The S1–S6 small-language-model conversion loop as implemented in aria-llmops',
    desc: 'A loop of six stages: ' + STAGES.map((s) => `${s.id} ${s.verb} (${s.what}; here: ${s.here})`).join(', then ') +
      ', and back to S1. The loop ran twice: round 1 converted a task-difficulty classifier (a 3.2 GB tuned model matched a 5.8 GB hybrid); ' +
      'round 2 converted tool-call emission (3.2 GB tuned model 0.82 vs 0.62 for a 9.5 GB tool-tuned model). ' +
      `Source: ${SRC.repro}, section 1 pipeline table and the summary.`,
    body: out.join('\n')
  });
}

// --- chart 4: homelab architecture -----------------------------------------
function architecture() {
  const w = 1200, h = 800;
  const out = [];
  const box = (x, y, bw, bh, title, sub, { accent = false, dashed = false } = {}) => {
    out.push(`<rect x="${x}" y="${y}" width="${bw}" height="${bh}" rx="9" fill="${C.panel}" stroke="${accent ? C.accent : C.line}"` +
      ` stroke-width="${accent ? 2 : 1.5}"${dashed ? ' stroke-dasharray="5 5"' : ''}/>`);
    out.push(text(x + 14, y + 26, title, { size: 16, weight: 600 }));
    if (sub) out.push(text(x + 14, y + 47, sub, { size: 12.5, fill: C.text2 }));
  };
  const arrow = (d, { accent = false, label, lx, ly, anchor = 'start' } = {}) => {
    out.push(`<path d="${d}" fill="none" stroke="${accent ? C.accent : C.text3}" stroke-width="${accent ? 2 : 1.5}"` +
      ` marker-end="url(#${accent ? 'arrow-a' : 'arrow'})"/>`);
    if (label) out.push(text(lx, ly, label, { size: 12, fill: C.text2, anchor }));
  };
  out.push(text(48, 62, 'Homelab: one k3s node, run like a platform', { size: 30, weight: 600 }));
  out.push(text(48, 94, 'Everything inside the cluster is declared in Git and reconciled by Argo CD. Highlighted: the alert path.',
    { size: 17, fill: C.text2 }));

  // outside the cluster
  box(40, 140, 220, 62, 'Cloudflare', 'edge in front of the cluster');
  box(40, 300, 220, 62, 'GitHub', 'minecraft-monitoring repo');
  box(40, 470, 220, 62, 'Azure Key Vault', 'secrets source of truth');
  box(940, 650, 220, 62, 'Discord', 'alerts + 12 slash commands', { accent: true });

  // cluster frame
  out.push(`<rect x="300" y="120" width="860" height="500" rx="14" fill="none" stroke="${C.line}" stroke-width="1.5" stroke-dasharray="2 6"/>`);
  out.push(text(318, 146, 'k3s v1.34 · single node', { size: 12, fill: C.text3 }));

  box(330, 160, 250, 62, 'Traefik ingress', 'sub-path routing + middlewares');
  box(330, 300, 250, 62, 'Argo CD', 'App-of-Apps, reconciles all');
  box(330, 470, 250, 62, 'External Secrets Operator', 'syncs secrets into the cluster');

  box(640, 160, 230, 62, 'Grafana', '3 dashboards');
  box(900, 160, 230, 62, 'PaperMC server', 'JMX metrics · RCON');
  box(640, 300, 230, 62, 'Prometheus', '+ AlertManager');
  box(900, 300, 230, 62, 'Loki + Promtail', 'logs, 7-day retention');
  box(640, 470, 230, 62, 'Incident responder', 'PromQL + LogQL diagnostics', { accent: true });
  box(900, 470, 230, 62, 'Ollama · MiniCPM5-2B', 'local LLM, root-cause summary', { accent: true });

  arrow('M260 171H322', { label: 'HTTPS', lx: 291, ly: 163, anchor: 'middle' });
  arrow('M580 191H632');
  arrow('M260 331H322', { label: 'git pull', lx: 291, ly: 323, anchor: 'middle' });
  arrow('M260 501H322');
  arrow('M1015 222V292', { label: 'logs', lx: 1025, ly: 262 });
  arrow('M900 205C860 240 820 260 790 294', { label: 'metrics', lx: 842, ly: 246 });
  arrow('M755 300V230', { label: 'query', lx: 765, ly: 268 });
  arrow('M705 362V462', { accent: true, label: 'webhook', lx: 715, ly: 418 });
  arrow('M870 501H892', { accent: true });
  arrow('M805 470V370', { label: 'PromQL', lx: 815, ly: 418 });
  arrow('M870 478C905 450 930 410 960 370', { label: 'LogQL', lx: 925, ly: 440 });
  arrow('M755 532V681H932', { accent: true, label: 'enriched alert', lx: 765, ly: 670 });
  arrow('M640 345H612V700H932', { label: 'raw alert (also)', lx: 600, ly: 600, anchor: 'end' });

  out.push(text(48, 770, `Source: ${SRC.mm}. Cloudflare hop: this site's homelab case study.`, { size: 12, fill: C.text3 }));
  return svg({
    w, h, id: 'homelab-arch',
    title: 'Homelab architecture: Cloudflare to Traefik on k3s, Argo CD GitOps, Prometheus and Loki, AI-enriched alerts to Discord',
    desc: 'Cloudflare sits at the edge in front of a single-node k3s v1.34 cluster, whose Traefik ingress routes by sub-path to Grafana. ' +
      'Argo CD (App-of-Apps) pulls the minecraft-monitoring repo from GitHub and reconciles every workload. ' +
      'The External Secrets Operator syncs secrets from Azure Key Vault. The PaperMC server exposes JMX metrics to Prometheus and logs to Loki via Promtail; ' +
      'Grafana queries both. On an alert, AlertManager sends to Discord directly and to the incident responder by webhook; ' +
      'the responder gathers PromQL and LogQL diagnostics, asks Ollama running MiniCPM5-2B for a root-cause summary, and posts the enriched alert to Discord. ' +
      `Source: ${SRC.mm} (README architecture and stack tables; manifests/alerting/discord-receiver.yaml; ` +
      'manifests/discord-bot/incident-responder-deployment.yaml; manifests/eso/cluster-secret-store.yaml; manifests/ingress/). ' +
      'The Cloudflare edge is taken from this site\'s homelab case study; the minecraft-monitoring manifests do not declare it.',
    body: out.join('\n')
  });
}

// --- card graphics: one per project, 720x480 --------------------------------
// Used on projects.html and in each case study's header. They render at about
// half size, so nothing here is set below 24px. Colour follows the train map.
const LINE = { aria: '#e27ea6', repro: '#29abe2', homelab: '#e0344f', web: C.accent };
const card = (id, title, desc, body) => svg({ w: 720, h: 480, id, title, desc, body: body.join('\n') });
const bar = (x, y, w, h, fill) => `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="4" fill="${fill}"/>`;

function cardReproduction() {
  const [tuned, native, , base] = ARMS;
  const X = 48, W = 624, y = (v) => v * W;
  return card('card-repro', 'Correct tool calls: tuned 3.2 GB model 0.82, purpose-built 9.5 GB model 0.62',
    `Two bars. The small model scored ${f3(base.score)} before tuning and ${f3(tuned.score)} after; the 9.5 GB tool model scored ${f3(native.score)}. Source: ${SRC.repro}, section 3.`, [
      text(X, 70, 'Correct tool calls, 61 unseen tasks', { size: 24, fill: C.text3 }),
      text(X, 140, 'My tuned model, 3.2 GB', { size: 25 }), text(X + W, 140, tuned.score.toFixed(2), { size: 44, anchor: 'end' }),
      bar(X, 160, W, 34, C.line), bar(X, 160, y(tuned.score), 34, LINE.repro), `<rect x="${X}" y="160" width="${y(base.score)}" height="34" rx="4" fill="#3f6b80"/>`,
      text(X, 228, `${base.score.toFixed(2)} before tuning`, { size: 24, fill: C.text3 }),
      text(X, 320, 'Purpose-built model, 9.5 GB', { size: 25 }), text(X + W, 320, native.score.toFixed(2), { size: 44, anchor: 'end' }),
      bar(X, 340, W, 34, C.line), bar(X, 340, y(native.score), 34, C.mute),
      text(X, 430, 'A third of the memory, 0.20 more accurate', { size: 24, fill: C.text2 })
    ]);
}

function cardMeshwatch() {
  // projects/meshwatch.html: $5.12/month, 60% under serverless.
  const cost = 5.12, under = 0.6, X = 48, W = 624, own = W * (1 - under);
  const sig = ['Metrics', 'Logs', 'Traces'].map((t, i) => {
    const x = X + i * 216;
    return `<circle cx="${x + 9}" cy="411" r="9" fill="none" stroke="${LINE.homelab}" stroke-width="5"/>` + text(x + 30, 420, t, { size: 25 });
  });
  return card('card-mesh', 'MeshWatch costs $5.12 a month, 60% less than serverless',
    'Two bars comparing monthly cost: MeshWatch at $5.12 is 40% of the serverless equivalent. It covers metrics, logs and traces. Source: evince55/career-portal projects/meshwatch.html.', [
      text(X, 70, 'Monthly cost', { size: 24, fill: C.text3 }),
      text(X, 156, `$${cost}`, { size: 84 }),
      bar(X, 184, own, 34, LINE.homelab), text(X + own + 18, 210, 'MeshWatch', { size: 25 }),
      bar(X, 238, W, 34, C.mute), text(X, 306, 'The serverless equivalent', { size: 25, fill: C.text2 }),
      ...sig
    ]);
}

function cardMonitoring() {
  // projects/monitoring-stack.html: 20 Grafana panels, 7 alert rules, 5 services.
  const out = [text(48, 70, 'All of it declared in one Git repo', { size: 24, fill: C.text3 })];
  for (let i = 0; i < 20; i++) {
    const x = 48 + (i % 5) * 84, y = 104 + Math.floor(i / 5) * 66;
    out.push(`<rect x="${x}" y="${y}" width="74" height="56" rx="4" fill="${C.panel}" stroke="${C.line}" stroke-width="2"/>`);
    out.push(`<path d="M${x + 12} ${y + 40}l16 -${8 + (i * 7) % 14}l16 ${4 + (i * 5) % 8}l18 -${8 + (i * 3) % 12}" fill="none" stroke="${C.text3}" stroke-width="3" stroke-linejoin="round" stroke-linecap="round"/>`);
  }
  for (let i = 0; i < 7; i++) out.push(`<circle cx="${522 + (i % 4) * 44}" cy="${126 + Math.floor(i / 4) * 44}" r="13" fill="${LINE.homelab}"/>`);
  out.push(text(48, 430, '20 panels', { size: 40 }), text(508, 430, '7 alerts', { size: 40 }));
  out.push(text(508, 250, 'watching', { size: 24, fill: C.text3 }), text(508, 284, '5 services', { size: 25 }));
  return card('card-monitoring', '20 Grafana panels and 7 alert rules, declared in Git',
    'A pictogram: twenty dashboard panels and seven alert rules covering five services. Panel lines are decorative. Source: evince55/career-portal projects/monitoring-stack.html.', out);
}

function cardMinecraft() {
  // README.md "Discord bot — 12 slash commands". The three that ask the local model are filled.
  const cmds = ['/status', '/players', '/tps', '/uptime', '/session', '/top-players', '/whitelist', '/backup', '/help', '/ai-status', '/analyze-lag', '/summarize'];
  const out = [text(48, 70, 'Run the server from Discord', { size: 24, fill: C.text3 })];
  cmds.forEach((c, i) => {
    const x = 48 + (i % 3) * 212, y = 100 + Math.floor(i / 3) * 66, ai = i > 8;
    out.push(`<rect x="${x}" y="${y}" width="200" height="54" rx="6" fill="${ai ? LINE.homelab : C.panel}" stroke="${ai ? LINE.homelab : C.line}" stroke-width="2"/>`);
    out.push(text(x + 18, y + 36, c, { size: 25, weight: ai ? 700 : 400, fill: ai ? '#ffffff' : C.text1 }));
  });
  out.push(text(48, 424, '12 commands', { size: 40 }), text(672, 424, 'red ones ask a local model', { size: 24, fill: C.text2, anchor: 'end' }));
  return card('card-minecraft', 'Twelve Discord slash commands run the Minecraft server',
    `The commands: ${cmds.join(', ')}. The last three ask a local language model. Source: ${SRC.mm}, Discord bot table.`, out);
}

function cardAzure() {
  // projects/azure-functions.html: check every 15 min, 5-minute dedup window.
  const X = 60, W = 600, at = (m) => X + (m / 60) * W;
  const out = [text(48, 70, 'Checks from outside, every 15 minutes', { size: 24, fill: C.text3 }),
    `<path d="M${X} 138H${X + W}" stroke="${LINE.homelab}" stroke-width="8" stroke-linecap="round"/>`];
  for (const m of [0, 15, 30, 45, 60]) {
    out.push(`<circle cx="${at(m)}" cy="138" r="13" fill="${C.surface}" stroke="${C.text1}" stroke-width="6"/>`);
    out.push(text(at(m), 188, `:${String(m % 60).padStart(2, '0')}`, { size: 24, fill: C.text2, anchor: 'middle' }));
  }
  out.push(`<rect x="48" y="246" width="330" height="110" rx="6" fill="${C.panel}" stroke="${C.line}" stroke-width="2" stroke-dasharray="6 6"/>`);
  for (let i = 0; i < 7; i++) out.push(`<circle cx="${84 + i * 43}" cy="301" r="12" fill="${LINE.homelab}"${i ? ' opacity="0.45"' : ''}/>`);
  out.push(`<path d="M396 301H500" fill="none" stroke="${C.text3}" stroke-width="4" marker-end="url(#arrow)"/>`);
  out.push(`<rect x="520" y="246" width="152" height="110" rx="6" fill="${LINE.homelab}"/>`, text(596, 316, '1 alert', { size: 34, anchor: 'middle', fill: '#ffffff' }));
  out.push(text(48, 412, 'Repeats inside 5 minutes', { size: 25 }), text(48, 444, 'become one Discord message', { size: 24, fill: C.text2 }));
  return card('card-azure', 'Health checks every 15 minutes; repeats inside 5 minutes become one alert',
    'A one-hour timeline with a check at each quarter hour, above a five-minute window that folds repeated alerts into one. The number of repeats is illustrative. Source: evince55/career-portal projects/azure-functions.html.', out);
}

function cardAudio() {
  // The real response of Aria's Bass Boost preset, from the same maths as demos/eq/.
  const preset = PRESETS.find((p) => p.name === 'Bass Boost');
  const bands = graphicBands(preset.gains), X0 = 48, X1 = 672, Y0 = 300, k = 26;
  const fs = logFrequencies(200), x = (f) => X0 + (Math.log(f / 20) / Math.log(1000)) * (X1 - X0);
  const pts = fs.map((f) => `${x(f).toFixed(1)} ${(Y0 - responseDb(bands, f, 48000) * k).toFixed(1)}`);
  const out = [text(48, 70, 'Bass Boost, as Aria’s EQ shapes it', { size: 24, fill: C.text3 })];
  for (const db of [0, 3, 6]) out.push(`<path d="M${X0} ${Y0 - db * k}H${X1}" stroke="${C.line}" stroke-width="2"/>`, text(X1, Y0 - db * k - 8, db ? `+${db} dB` : '0 dB', { size: 24, fill: C.text3, anchor: 'end' }));
  out.push(`<path d="M${X0} ${Y0}L${pts.join('L')}L${X1} ${Y0}Z" fill="${LINE.aria}" opacity="0.18"/>`, `<path d="M${pts.join('L')}" fill="none" stroke="${LINE.aria}" stroke-width="6" stroke-linejoin="round"/>`);
  for (const [f, l] of [[32, '32 Hz'], [250, '250'], [1000, '1k'], [4000, '4k'], [16000, '16k']]) out.push(text(x(f), 344, l, { size: 24, fill: C.text2, anchor: 'middle' }));
  out.push(text(48, 430, 'Measure, correct, verify', { size: 40 }));
  return card('card-audio', 'Frequency response of Aria’s Bass Boost preset',
    `The computed response of the ten-band preset (gains ${preset.gains.join(', ')} dB). Source: evince55/Aria Views/Player/EqualizerView.swift, evaluated with demos/eq/eq-core.js.`, out);
}

function cardPortal() {
  // Real contrast ratios, computed from css/tokens.css the way tests/design-tokens.mjs does.
  const css = readFileSync(new URL('../css/tokens.css', import.meta.url), 'utf8');
  const tok = (n) => css.match(new RegExp(`--${n}:\\s*(#[0-9a-f]{6})`, 'i'))[1];
  const lum = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255).map((c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4)).reduce((s, c, i) => s + c * [0.2126, 0.7152, 0.0722][i], 0);
  const bg = tok('bg-0'), ratio = (h) => { const [a, b] = [lum(h), lum(bg)].sort((p, q) => q - p); return (a + 0.05) / (b + 0.05); };
  const rows = [['Headings', 'text-1'], ['Body text', 'text-2'], ['Captions', 'text-3'], ['Links', 'accent-home']];
  const out = [text(48, 70, 'A test fails the build under 4.5 : 1', { size: 24, fill: C.text3 }), `<rect x="48" y="98" width="624" height="280" rx="6" fill="${bg}"/>`];
  const list = rows.map(([label, n], i) => {
    const v = ratio(tok(n)).toFixed(1), y = 150 + i * 64;
    out.push(`<circle cx="86" cy="${y - 10}" r="13" fill="${tok(n)}"/>`, text(118, y, label, { size: 25, fill: tok(n) }), text(640, y + 2, `${v} : 1`, { size: 32, fill: tok(n), anchor: 'end' }));
    return `${label} ${v}:1`;
  });
  out.push(text(48, 440, 'No framework, no build step', { size: 40 }));
  return card('card-portal', 'Contrast ratios of this site’s text colours, checked by a test',
    `${list.join('; ')}, each against the page background. Source: evince55/career-portal css/tokens.css.`, out);
}

write('llm-orchestrator/heldout-comparison.svg', heldOut());
write('llm-orchestrator/data-plateau.svg', plateau());
write('llm-orchestrator/flywheel-s1-s6.svg', flywheel());
write('homelab/architecture.svg', architecture());
write('llm-orchestrator/card.svg', cardReproduction());
write('meshwatch/card.svg', cardMeshwatch());
write('monitoring-stack/card.svg', cardMonitoring());
write('azure-functions/card.svg', cardAzure());
write('audio/card.svg', cardAudio());
write('career-portal/card.svg', cardPortal());
write('minecraft-monitoring/card.svg', cardMinecraft());
