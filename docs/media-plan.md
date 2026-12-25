# Project media plan

Screenshots, data-backed charts and a live demo for the case studies, plus a shot list for a short
narrated video. Everything here is in **new files only**; nothing is wired into the pages yet. The
redesign (`design/overhaul`) places them. This doc says where each one belongs.

**Rule for every asset:** each number comes from a cited source file. If a source changes, update
`scripts/build-project-charts.mjs` (numbers and citation together) and re-run it. Don't edit the SVGs by hand.

```bash
node scripts/build-project-charts.mjs   # regenerates the 4 SVGs in img/projects/
node --test tests/eq-demo.mjs           # demo maths, signals, asset size/citation checks
```

---

## 1. Screenshots: `img/projects/<slug>/`

The owner supplied these captures. Each one is a metadata-stripped JPEG (`ffmpeg -map_metadata -1 -q:v 4`)
plus a WebP (`cwebp -q 78 -metadata none`). All are at most 1400 px on the long edge and under 80 KB.
Use `<picture>` with the WebP first:

```html
<picture>
  <source srcset="/img/projects/aria/aria-03-eq.webp" type="image/webp">
  <img src="/img/projects/aria/aria-03-eq.jpg" width="644" height="1400" loading="lazy" decoding="async"
       alt="Aria's equalizer: ten vertical faders from 32 Hz to 16 kHz with the Bass Boost preset applied">
</picture>
```

| File | Size (px) | What it shows | Goes on | Suggested alt text |
|---|---|---|---|---|
| `aria/aria-01-library` | 644×1400 | Library tab: offline tracks with format and bitrate badges (MP3 320, FLAC) | `projects/aria.html`, "The problem" (owning your files) | Aria's library listing offline tracks with their file size, length and format |
| `aria/aria-02-player` | 644×1400 | Now Playing: scrubber, transport, EQ and queue buttons | `projects/aria.html`, hero or first visual | Aria's now-playing screen with playback controls |
| `aria/aria-03-eq` | 644×1400 | 10-band graphic EQ, Bass Boost preset, AutoEQ entry point | `projects/aria.html`, "Architecture" (real-time EQ tap). Pair it with the EQ demo (§3) | Aria's equalizer: ten vertical faders from 32 Hz to 16 kHz with the Bass Boost preset applied |
| `aria/aria-04-autoeq` | 644×1400 | AutoEQ catalogue search ("Sennheiser HD"), with measurement sources | `projects/aria.html`, "Key decisions" or "Results" | Searching Aria's AutoEQ headphone catalogue for Sennheiser HD models |
| `homelab/live-dashboard` | 1400×875 | This site's `/dashboard` with live TPS, players, MSPT, JVM heap, GC | `projects/homelab.html`, "The results"; also usable on `dashboard`'s intro | The site's live homelab dashboard showing Minecraft server metrics from Prometheus |
| `minecraft-monitoring/grafana-server` | 1400×771 | Grafana server dashboard: TPS, Paper TPS, play time, score | `projects/minecraft-monitoring.html`, "Architecture" | Grafana panels for server tick rate, play time and score over an hour |
| `minecraft-monitoring/grafana-player` | 1400×566 | Grafana player panels: blocks mined, items crafted | `projects/minecraft-monitoring.html`, "The results" | Grafana panels for blocks mined and items crafted |
| `minecraft-monitoring/discord-bot` | 1400×788 | Discord bot answering `/players` and `/status` | `projects/minecraft-monitoring.html`, "Architecture" (ChatOps) | The Discord bot replying to the players and status slash commands |

Related captures live in `evince55/Aria` `docs/store/screenshots/6.9/` and in `evince55/minecraft-monitoring`
`docs/assets/`. I didn't check that they are byte-identical to the files supplied here.

### Things the owner should look at before these go live

- **`discord-bot`: the status embed reads `TPS 0.0`, `Heap 0.0%`, `Players 0`.** A recruiter could take
  that for a broken bot. Consider recapturing while the server is up and healthy, ideally with a player online.
- **`live-dashboard`: the status pill says `DEGRADED`.** That's honest, and the page explains it, but a
  capture showing healthy status makes a better first impression. Your call.
- **`grafana-player`: the legend shows a pod address, `10.42.0.177:8080`.** That's a k3s-internal pod
  IP (RFC 1918), not a Tailscale address, and it can't be reached from outside. It's still worth cropping or
  blurring if you'd rather not show any addresses. `grafana-server` already has its player names blurred.
- **`aria-01-library` / `aria-02-player`: commercial album art and track titles** (Breakbot, Empire of
  the Sun, FLOW) are visible. App Store screenshots often look like this, but the cover art is third-party
  copyright. To be safe, recapture with your own or CC0-licensed tracks.

---

## 2. Data-backed charts (SVG)

Static, self-contained SVGs that render the same in an `<img>` or inline. Each has `role="img"` plus a
`<title>` and a `<desc>`. The `<desc>` holds the full data and the source citation, so screen readers
get the numbers and the image carries its own provenance. The palette is a warm dark surface (`#15130f`)
for the redesign's dark "desk". The two-series colours (`#e76624` / `#338ced`) pass the dataviz
palette validator on that surface: lightness band, chroma, CVD separation and 3:1 contrast. Size them
with `width:100%; height:auto`.

| File | Shows | Source | Goes on |
|---|---|---|---|
| `llm-orchestrator/heldout-comparison.svg` | Tuned 3.2 GB Gemma-4-E2B **0.820** vs 9.5 GB Ornith-1.0-9B **0.623** (native tools), plus both prose baselines, with model size beside each bar. Footer: **34%** of the memory, and 0.820 vs 0.563 at each model's card sampling point. | `evince55/aria-llmops` `docs/REPRODUCTION.md` §3, Round 2 table, "wide @ greedy" column (commit `dfd3e63`) | `projects/llm-orchestrator.html`, `#cs-repro` ("Two rounds…") |
| `llm-orchestrator/data-plateau.svg` | Accuracy vs training-set size (460 → 10,000, log x), greedy and card-point (mean of 3, min–max bars). Dashed line at the pre-registered "helps" bar (0.903 = 0.853 + 0.05). Hollow marker for the epoch-matched arm (0.820). Verdict: PLATEAU. | `evince55/aria-llmops` `evals/results/s10/data_curve.json` + `docs/research/2026-07-27-data-curve-results.md` (commit `dfd3e63`) | `projects/llm-orchestrator.html`, `#cs-curve` ("The one thing the paper doesn't tell you") |
| `llm-orchestrator/flywheel-s1-s6.svg` | The S1–S6 loop (collect → curate → cluster → select → fine-tune → iterate), each with what it became in the repo, plus both rounds' headline results in the centre. | `docs/REPRODUCTION.md` §1 pipeline table + summary (commit `dfd3e63`) | `projects/llm-orchestrator.html`, `#cs-research` |
| `homelab/architecture.svg` | Cloudflare → Traefik ingress on single-node k3s v1.34. Argo CD App-of-Apps ← GitHub. External Secrets Operator ← Azure Key Vault. PaperMC → Prometheus (JMX) / Loki (Promtail) → Grafana. Highlighted alert path: AlertManager → incident responder (PromQL + LogQL) → Ollama MiniCPM5-2B → Discord, with AlertManager's raw alert also going to Discord. | `evince55/minecraft-monitoring` README architecture + stack tables; `manifests/alerting/discord-receiver.yaml`, `manifests/discord-bot/incident-responder-deployment.yaml`, `manifests/eso/cluster-secret-store.yaml`, `manifests/ingress/` (commit `2c3adf9`) | `projects/homelab.html`, `#cs-arch-h`. It can replace or sit beside the current `.arch-map` layer list. Also fits `projects/minecraft-monitoring.html` |

### Exact numbers used (so a reviewer can check them without opening the generator)

- **Held-out (n=61, greedy):** E2B + adapter 0.820 · Ornith native 0.623 · Ornith prose 0.574 · E2B base 0.541.
  Card point: E2B + adapter 0.820, Ornith native 0.563. Sizes 3.2 GB / 9.5 GB → 3.2 ÷ 9.5 = 33.7% ≈ **34%**.
- **Data curve (greedy):** 460 → 0.8525 · 1,000 → 0.8525 · 2,500 → 0.8852 · 5,000 → 0.8361 · 10,000 → 0.8361.
  **Card runs:** 460 [0.8361, 0.8197, 0.8361] · 1,000 [0.8689, 0.8525, 0.8525] · 2,500 [0.8689, 0.8525, 0.8361] ·
  5,000 [0.8033 ×3] · 10,000 [0.8361, 0.7869, 0.8197]. Rule: plateau if gain < 0.05 → best gain 0.0327 → PLATEAU.
  Epoch-matched 2,500 @ 2,175 iters: 0.8197.
- **S1:** 5,692 usage events. **Round 1:** 3.2 GB tuned model matched a 5.8 GB hybrid.

### Caveats on the charts

- **Cloudflare → Traefik hop.** Traefik ingress is in the manifests (`ingressClassName: traefik`).
  Cloudflare in front of it is **not** declared in `minecraft-monitoring`. I took it from this site's own
  homelab case study, and the diagram's source line says so. Confirm how traffic actually reaches the
  cluster (Tunnel? proxied DNS?), and if it's a Tunnel, relabel the box "Cloudflare Tunnel".
- **0.82 vs 0.853.** The data-curve doc retrained the N=460 arm and got 0.853 against the published
  0.820 (drift 0.033, inside its own 0.05 tolerance). The headline chart uses the published 0.820. The
  plateau chart uses the retrained 0.853 as its baseline, as the source does. Both come from the sources;
  they're different runs.
- Fonts: inside an `<img>`, SVGs can't load the site's web fonts, so the generator embeds a small subset
  (`scripts/chart-fonts/`) in each file. Every project also has a picture for its card and case-study
  header: a real screenshot, or `img/projects/<slug>/card.svg` from the same generator.

---

## 3. Live demo: `demos/eq/`: Aria's EQ in the browser

A zero-dependency Web Audio playground that mirrors Aria's EQ:

- **Same bands, range and presets as the app.** The 32 Hz … 16 kHz centres (`Managers/PlayerManager.swift`),
  ±12 dB (`Managers/EQController.swift`), and the eight presets (`Views/Player/EqualizerView.swift`) are
  copied verbatim. Graphic mode uses 0.5-octave bells (`Services/AudioEQ.swift` `applyGraphic`), converted
  to Q with Aria's own formula (`Models/ParametricEQPreset.swift`), so Q ≈ 2.871.
- **Parametric per band** (type, frequency, Q, gain), like Aria's AutoEQ mode.
- **Generated test signals only**: a synthesized groove, pink noise and an exponential sine sweep. No
  audio files and no copyrighted audio (a test enforces this).
- **Frequency-response curve on canvas**, with a live spectrum behind it while playing. The curve is
  computed from the Web Audio spec's biquad formulas. In Chrome it matched `BiquadFilterNode.getFrequencyResponse`
  to within 0.000003 dB across all eight presets and a shelf/bell mix.
- **EQ on/off A/B** (wet/dry crossfade). **Auto preamp** cuts the output by the curve's biggest boost, as
  Aria's preamp does. A limiter guards the output, and the volume starts at 35%.
- **Keyboard and screen readers:** every control is a native input (vertical range faders, radios, buttons,
  select). The canvas has a text alternative that updates with the curve ("Bass Boost preset: peak +6.3 dB
  near 32 Hz."), and preset and transport changes are announced. Honours `prefers-reduced-motion` (no animated
  spectrum) and forced colours. Stops when the tab is hidden.
- **Embeddable:** `/demos/eq/?embed` hides the page chrome for an `<iframe>`.

**Where it goes:** link it from `projects/aria.html`, next to the EQ screenshot ("Try the EQ in your
browser →"), or embed it with `<iframe src="/demos/eq/?embed" title="Aria EQ playground" loading="lazy"
style="width:100%;height:1180px;border:0"></iframe>`.

**Not done here (needs edits to existing files, so left to the redesign):**
- `sitemap.xml`: add `https://chai-homelab.com/demos/eq/` if it should be indexed.
- `service-worker.js`: add `demos/eq/*` and the `img/projects/**` files to `ASSETS_TO_CACHE` and bump the
  cache name (`career-portal-v23`), if they should work offline.
- `eslint.config.js`: the demo files declare their browser globals with a `/* global */` comment, so they
  lint clean under the current config. A `files: ['demos/**/*.js']` block with `globals.browser` would be tidier.

Verified in the browser pane (Chrome): playback of all three signals, preset switching, EQ on/off changing
the live spectrum, dragging a band handle, keyboard fader control (arrow keys), and the 375 px mobile layout
with no horizontal overflow.

---

## 4. Shot list: a ~90-second narrated video (owner records; no paid generation)

**Tools:** the iPhone's built-in screen recording for Aria, QuickTime (File → New Screen Recording) for
the Mac. Record the voice-over separately in QuickTime (File → New Audio Recording) and cut both in
iMovie or similar. **Do not** use Higgsfield or any other paid generator.

**Before recording:** turn on Do Not Disturb on both devices. Close Messages, Mail and anything else
showing personal info. Don't show a phone number, email, or any `100.x.x.x` Tailscale address (the
Tailscale menu bar icon and `kubectl get nodes -o wide` both reveal one). For audio, play your own or
CC0-licensed tracks, or the EQ demo's generated groove. **Don't** put commercial songs in the
soundtrack: they'll get the video muted or flagged.

| # | Time | On screen | Narration (draft. Every claim checks against the source in brackets) |
|---|---|---|---|
| 1 | 0:00–0:08 | Aria now-playing screen, then tap the EQ button | "This is Aria, an iPhone music player I built for music I actually own." [Aria README] |
| 2 | 0:08–0:22 | Flat → Bass Boost → Vocal presets. Then drag one fader while a track plays | "It has a real-time ten-band EQ. It runs inside the audio pipeline, so you hear changes as you drag." [`Services/AudioEQ.swift`, `AudioEQTap.swift`] |
| 3 | 0:22–0:32 | AutoEQ search: type a headphone model, apply a profile | "AutoEQ loads a correction curve measured for your headphones and turns the EQ fully parametric." [`AutoEQParser.swift`, `ParametricEQPreset.swift`] |
| 4 | 0:32–0:40 | Mac browser: `chai-homelab.com/demos/eq/`, toggle EQ on/off with pink noise | "The same EQ runs in the browser on my portfolio. Same bands, same presets, rebuilt on Web Audio." [`demos/eq/`] |
| 5 | 0:40–0:52 | Terminal: `kubectl get pods -A` (crop out node IPs), then Argo CD showing apps Synced/Healthy | "Under my desk is a single-node k3s cluster. Everything on it is declared in Git and reconciled by Argo CD." [minecraft-monitoring README] |
| 6 | 0:52–1:05 | Grafana server dashboard, then this site's `/dashboard` | "It runs a Minecraft server with Prometheus metrics, Loki logs and Grafana dashboards. My site reads the live numbers from it." [README; `AGENTS.md` stats pipeline] |
| 7 | 1:05–1:20 | Trigger the test alert (`manifests/alerting/discord-test-alert.yaml`) → Discord shows the raw alert, then the enriched one | "When something breaks, an incident responder pulls live diagnostics and asks a small local model, MiniCPM5-2B, for a root-cause summary before it reaches Discord. That takes about 14 seconds at the median." [README: ~14 s median / ~18 s p95] |
| 8 | 1:20–1:30 | `img/projects/llm-orchestrator/heldout-comparison.svg` full screen, then the GitHub repo list | "The router behind my AI tooling uses a 3.2 GB fine-tuned model that beats a 9.5 GB one, 0.82 to 0.62. Everything's on GitHub." [REPRODUCTION.md §3] |

**Export:** 1080p H.264 for upload. For the site, also make a muted 720p WebM loop of shots 2 and 7
(under ~2 MB) with a poster frame. It can drop into the hero slot that `AGENTS.md` describes
(`.hero__media` + `data-hero-media`) or sit on a case study, with captions burned in or as a `.vtt`.
