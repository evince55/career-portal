/* global URL, console */
// Builds the data-backed SVG charts in img/projects/. Run: node scripts/build-project-charts.mjs
//
// Every number below is copied from a cited source file; nothing is estimated.
// If a source changes, update the numbers *and* the citation, then re-run.
// The SVGs are static images (served via <img>), so they carry their own
// palette rather than reading css/tokens.css: a warm dark surface that sits on
// the redesign's dark "desk", validated with the dataviz palette checker
// (two series: #e76624 / #338ced on #15130f, all checks pass).

import { writeFileSync, mkdirSync } from 'node:fs';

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
  surface: '#15130f',
  panel: '#1c1915',
  line: '#2e2a24',
  text1: '#efe9dd',
  text2: '#b3ac9f',
  text3: '#948d80',
  accent: '#e0a526',
  mute: '#5f5a52',
  s1: '#e76624',
  s2: '#338ced'
};
const SANS = '\'Space Grotesk\', system-ui, -apple-system, \'Segoe UI\', sans-serif';
const MONO = '\'JetBrains Mono\', ui-monospace, \'SF Mono\', monospace';

const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const f3 = (v) => v.toFixed(3);

function text(x, y, s, { size = 16, fill = C.text1, weight = 400, anchor = 'start', mono = false } = {}) {
  return `<text x="${x}" y="${y}" font-family="${mono ? MONO : SANS}" font-size="${size}" font-weight="${weight}"` +
    ` fill="${fill}" text-anchor="${anchor}">${esc(s)}</text>`;
}

function svg({ w, h, id, title, desc, body }) {
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" width="${w}" height="${h}" role="img"` +
    ` aria-labelledby="${id}-t ${id}-d">\n<title id="${id}-t">${esc(title)}</title>\n<desc id="${id}-d">${esc(desc)}</desc>\n` +
    '<defs><marker id="arrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">' +
    `<path d="M0 0L10 5L0 10z" fill="${C.text3}"/></marker>` +
    '<marker id="arrow-a" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">' +
    `<path d="M0 0L10 5L0 10z" fill="${C.accent}"/></marker></defs>\n` +
    `<rect width="${w}" height="${h}" rx="18" fill="${C.surface}"/>\n${body}\n</svg>\n`;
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
  out.push(text(ax0, 144, 'ACCURACY · WIDE SET, n=61', { size: 12, fill: C.text3, mono: true }));
  out.push(text(mx0, 144, 'MODEL SIZE', { size: 12, fill: C.text3, mono: true }));
  for (const t of [0, 0.25, 0.5, 0.75, 1]) {
    out.push(`<line x1="${sx(t)}" y1="156" x2="${sx(t)}" y2="430" stroke="${C.line}" stroke-width="1"/>`);
    out.push(text(sx(t), 452, t === 0 ? '0' : t.toFixed(2), { size: 13, fill: C.text3, anchor: 'middle', mono: true }));
  }
  for (const t of [0, 5, 10]) {
    out.push(`<line x1="${smx(t)}" y1="156" x2="${smx(t)}" y2="430" stroke="${C.line}" stroke-width="1"/>`);
    out.push(text(smx(t), 452, `${t} GB`, { size: 13, fill: C.text3, anchor: 'middle', mono: true }));
  }
  ARMS.forEach((a, i) => {
    const y = rowY[i];
    const fill = a.hero ? C.accent : C.mute;
    out.push(text(48, y + 15, a.name, { size: 16, weight: a.hero ? 600 : 400 }));
    out.push(text(48, y + 34, `${a.iface} interface`, { size: 13, fill: C.text2 }));
    out.push(hbar(ax0, y, sx(a.score) - ax0, bh, fill));
    out.push(text(sx(a.score) + 10, y + 23, f3(a.score), { size: 16, weight: a.hero ? 700 : 400, mono: true }));
    out.push(hbar(mx0, y, smx(a.gb) - mx0, bh, fill));
    out.push(text(smx(a.gb) + 8, y + 23, `${a.gb}`, { size: 14, fill: C.text2, mono: true }));
  });
  out.push(text(48, 500, '0.820 vs 0.623 at 34% of the memory (3.2 GB ÷ 9.5 GB). At each model\'s own sampling settings: 0.820 vs 0.563.',
    { size: 15, fill: C.text1 }));
  out.push(text(48, 530, `Source: ${SRC.repro}, §3 Round 2 table.`, { size: 12, fill: C.text3, mono: true }));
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
    out.push(text(px0 - 12, sy(t) + 5, t.toFixed(2), { size: 13, fill: C.text3, anchor: 'end', mono: true }));
  }
  for (const p of CURVE) {
    out.push(text(sx(p.n), py1 + 26, p.n.toLocaleString('en-US'), { size: 13, fill: C.text3, anchor: 'middle', mono: true }));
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
  out.push(text(sx(best.n), sy(best.greedy) - 14, `best ${f3(best.greedy)}`, { size: 14, anchor: 'middle', mono: true, weight: 600 }));
  out.push(text(sx(460) + 2, sy(base) - 14, f3(base), { size: 13, anchor: 'middle', mono: true, fill: C.text2 }));
  const last = CURVE[CURVE.length - 1];
  out.push(text(sx(last.n) + 14, sy(last.greedy) + 5, 'greedy', { size: 14, fill: C.text1, weight: 600 }));
  out.push(text(sx(last.n) + 14, sy(mean(last.card)) + 14, 'sampled', { size: 14, fill: C.text1, weight: 600 }));
  out.push(text(sx(last.n) + 14, sy(mean(last.card)) + 31, 'mean of 3 runs,', { size: 12, fill: C.text2 }));
  out.push(text(sx(last.n) + 14, sy(mean(last.card)) + 46, 'bar = min–max', { size: 12, fill: C.text2 }));
  // verdict block
  const vx = 1010;
  out.push(text(vx, 190, 'VERDICT', { size: 12, fill: C.text3, mono: true }));
  out.push(text(vx, 222, 'PLATEAU', { size: 26, weight: 700, fill: C.accent, mono: true }));
  const lines = ['Best gain over N=460:', `${(best.greedy - base).toFixed(3)}, under the 0.05`, 'rule fixed before any', 'arm was trained.', '',
    'More compute on the', 'same data was worse,', 'so it isn\'t starvation.'];
  lines.forEach((l, i) => out.push(text(vx, 256 + i * 22, l, { size: 14, fill: C.text2 })));
  out.push(text(48, 610, `Source: ${SRC.curve}.`, { size: 12, fill: C.text3, mono: true }));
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
    out.push(text(bx + 18, by + 32, s.id, { size: 18, weight: 700, mono: true, fill: C.accent }));
    out.push(text(bx + 60, by + 32, s.verb, { size: 19, weight: 600 }));
    out.push(text(bx + 18, by + 58, s.what, { size: 14, fill: C.text2 }));
    out.push(text(bx + 18, by + 84, s.here, { size: 13, fill: C.text1, mono: true }));
  });
  out.push(text(cx, cy - 34, 'Round 1: task-difficulty classifier', { size: 16, anchor: 'middle' }));
  out.push(text(cx, cy - 12, '3.2 GB tuned model matched a 5.8 GB hybrid', { size: 14, anchor: 'middle', fill: C.text2 }));
  out.push(text(cx, cy + 22, 'Round 2: tool-call emission', { size: 16, anchor: 'middle' }));
  out.push(text(cx, cy + 44, '3.2 GB tuned model: 0.82 vs 0.62 for a 9.5 GB one', { size: 14, anchor: 'middle', fill: C.text2 }));
  out.push(text(48, 734, `Source: ${SRC.repro}, §1 pipeline table and summary.`, { size: 12, fill: C.text3, mono: true }));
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
    if (label) out.push(text(lx, ly, label, { size: 12, fill: C.text2, anchor, mono: true }));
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
  out.push(text(318, 146, 'k3s v1.34 · single node', { size: 12, fill: C.text3, mono: true }));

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

  out.push(text(48, 770, `Source: ${SRC.mm}. Cloudflare hop: this site's homelab case study.`, { size: 12, fill: C.text3, mono: true }));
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

write('llm-orchestrator/heldout-comparison.svg', heldOut());
write('llm-orchestrator/data-plateau.svg', plateau());
write('llm-orchestrator/flywheel-s1-s6.svg', flywheel());
write('homelab/architecture.svg', architecture());
