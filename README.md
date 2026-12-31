# Pocket Apps

Focused, local-first musical micro-applications built on top of
[Pocket](https://github.com/rpalermodrums/pocket)'s **Clasp** local gateway
(`pocket.clasp/v1`).

Every app in this repository is plain static HTML, CSS and ES module JavaScript
with **zero build step**, **zero external CDNs** and **zero imports of Pocket's
Python internals**. All musical analysis, synthesis, audio streaming and
evidence storage flow through Clasp on `127.0.0.1`.

## Included micro-apps

| App | What it does | Pocket domains |
|---|---|---|
| [**AURAL Lens**](apps/aural-lens/) | Zoomable multi-lane `.aural` evidence workbench: paginated spectral bands (v1/v2), loudness, dropouts, before/after A/B contrast probes (`aural_contrast`), groove feel & brightness (`aural_groove_feel`), interactive SQLite layer/detail inspector (`aural_query` + `aural_detail`), cue candidates, chords, passages and edition diffs with harmonic compatibility | `audio` |
| [**Harmony & Voicing Bench**](apps/harmony-bench/) | Author rational-time chord progressions, compare all 4 deterministic voicing profiles on a pitch canvas, audition pure NumPy/SciPy reference audio and save attributed `pocket.practice-feedback/v2` human listening reports | `harmony`, `midi`, `practice` |
| [**Jazz Ear Studio**](apps/jazz-ear/) | Progressive 8-module jazz ear-training roadmap with end-of-module capstone exams and cumulative interleaved refreshers, completed-module SM-2 review deck, and 40-skill filterable Core Skills practice catalog grounded in 6th-diminished & functional jazz theory with standard nomenclature, Grand Staff SVG notation, and Clasp reference audition | `harmony`, `midi`, `practice` |
| [**Stem & DSP Workbench**](apps/stem-bench/) | Bounded integer-frame range carving (`stem_extract_eq` with HPF/LPF order, presence Q & attack-snapping), live synced A/B Web Audio audition deck, real Original-vs-Derivative FFT spectrum overlay, versioned resampling, quantized pre-roll slice warping (`warp_slice_with_quantized_preroll`), physical layer audits (`aural_layer_audit`) and offline SAM Audio preflight | `audio`, `dsp` |
| [**Sample Zone & Pad Slicer**](apps/pad-kit/) | Zoomable waveform with draggable integer-frame handles, opt-in deterministic attack hypotheses (`audio_hypotheses`), up to 16 pads with live choke groups, 16th/triplet rational-time groove sequencer with swing & velocity cycling, immutable revision studio (`sample_material_replace_pattern` & `shift`/`duplicate`/`reassign`/`delete` transforms) and bit-exact Drum Rack exports (`playable_export`) | `sample`, `audio` |
| [**Contract Explorer**](apps/explorer/) | Browse every installed Pocket provider by domain, inspect live Draft 2020-12 strict input schemas, run workspace-scoped test calls, inspect `pocket.error/v3` refusals and view the gateway audit log | `capability`, `artifact` |
| [**Audio Identity Checker**](apps/audio-check/) | Minimal ~50-line starter template showing how to list workspace audio, hash exact bytes via `identify_audio` and stream local audio | `audio` |
| [**Set Audit & Seam Workbench**](apps/set-audit/) | 5-axis post-render DJ set triage (`set_render_audit`) with `auto` / `halftime_beat3` / 2-step rhythm profiles: inspect kick/hat 16th-note phase, beat-1 clap parity, transition lags/dips, audition seam windows over Clasp, and export reviewable `phase_trim_ms`/`beat_shift` JSON. Also an **A/B/C/D Station Audition Lab**: time-synced candidate switching (keys `1`–`4`), per-station winners and notes saved in the browser, and one-click structured Markdown decisions to paste back into an agent chat | `set`, `audio` |

## Quick start

With [Pocket](https://github.com/rpalermodrums/pocket) installed (Clasp gateway
support):

```sh
git clone https://github.com/rpalermodrums/pocket-apps.git
pocket clasp --workspace ./my-music --apps-dir ./pocket-apps/apps --port 0
```

Open the printed `http://127.0.0.1:<port>/` URL in your browser to see all eight
apps on the Clasp App Shelf.

You can also mount any single micro-app on its own — every app folder is
self-contained:

```sh
pocket clasp   --workspace ./my-music   --app-dir harmony-bench=./pocket-apps/apps/harmony-bench   --port 0
```

## Build your own micro-app

A Pocket micro-app is a plain folder containing `index.html`, `manifest.json`
and your JS/CSS:

1. Copy [`apps/audio-check/`](apps/audio-check/) into a new folder.
2. Import the Clasp browser SDK served automatically on the same loopback origin:

   ```js
   import { ClaspClient } from "/clasp/v1/client.mjs";

   const clasp = ClaspClient.fromDocument();
   const receipt = await clasp.call("identify_audio", { path: "takes/demo.wav" });
   ```

3. Keep Pocket's four invariants intact in your UI:
   - Identify recordings by SHA-256 bytes, not filenames.
   - Keep clocks explicit (source frames vs. arrangement beats).
   - Keep `measurement`, `hypothesis`, `authored` and `listener` records visually distinct.
   - Never overwrite originals, and never auto-save a listening verdict from playback.
4. Mount it with `pocket clasp --workspace ./my-music --app-dir my-app=./my-app`.

## Development & checks

Edit shared design tokens in [`shared/pocket-ui.css`](shared/pocket-ui.css) and
propagate them to every standalone app folder:

```sh
python3 scripts/sync_shared.py
python3 scripts/sync_shared.py --check
```

With Pocket installed in your environment, run the real Clasp integration tests:

```sh
pytest -q tests/test_apps_integration.py
```

## License

MIT License — see [LICENSE](LICENSE). Fork, copy or adapt any app freely.
