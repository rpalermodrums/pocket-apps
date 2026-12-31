# Changelog

All notable changes to **Pocket-Apps** are documented in this file.

## Unreleased

### Micro-applications (`apps/`)

- **`set-audit`:** New **A/B/C/D Station Audition Lab**. Load an audition manifest (`{ set_title, overall_prompt?, stations: [{ id, title, time_range, context_note?, recommended_option?, options: [{ key, label, description?, audio_path }] }] }`) by pasting JSON, picking a file, or opening `?audition_lab=<same-origin path>`. Switching candidates with the `A`–`D` buttons or keys `1`–`4` keeps the exact playhead position and play/pause state. Winners, per-station notes and overall notes persist in `localStorage`, and **Copy Decisions Markdown** exports a deterministic summary. Standard flagged-transition reviews gain a per-seam listener verdict/notes column and the same Markdown export. Deep links gain `audition_lab` (alias `audition_plan`), `station`/`option` (`A`–`D`, first candidate to hear) and `mode=abx` (blind compare: labels hidden until a winner is picked); `?transition=` row focus now works.
- **`pad-kit`:** Deep-link parsing (`workspace`, `source`, `store_root`, `slices`, `detect`) moved into the DOM-free `query.mjs` so it can be unit tested.
- **Tests:** Headless Node tests under `tests/js/` (run with `node --test tests/js/`, also wrapped by pytest).

## 0.3.0

Adds two new zero-build MIT studio workbenches over [Pocket](https://github.com/rpalermodrums/pocket)'s loopback **Clasp** (`pocket.clasp/v1`) gateway and aligns all eight app manifests to `0.3.0`.

### Micro-applications (`apps/`)

- **`jazz-ear` (`0.3.0`, #3):** Progressive 8-module jazz ear-training studio with end-of-module capstone exams, cumulative interleaved refreshers, SM-2 spaced-repetition review deck, 40-skill filterable Core Skills catalog grounded in sixth-diminished & functional harmony, Grand Staff SVG notation, and Clasp reference synthesis audition.
- **`set-audit` (`0.3.0`, #4):** Five-axis post-render DJ set triage and seam workbench (`set_render_audit`, `check_seam_energy`) with `four_on_floor` / `auto` / `halftime_beat3` / `broken_2step` / `amen_jungle` / `ambient_beatless` rhythm profiles, 16-step kick/hat phase polar views, Beat-1 clap parity diagnostics, synced Clasp seam audition, and reviewable `phase_trim_ms` / `beat_shift` JSON export.
- **`aural-lens`, `stem-bench`, `pad-kit`, `harmony-bench`, `explorer`, `audio-check` (`0.3.0`):** Shared `pocket-ui.css` archival tokens and manifest alignment across all eight micro-applications.

## 0.2.0

First tagged release (`v0.2.0`) of the MIT-licensed reference micro-application suite for Pocket's loopback-only **Clasp** (`pocket.clasp/v1`) gateway (`127.0.0.1`). Every app runs with zero build step, zero external CDNs, and zero direct Python imports.

### Micro-applications (`apps/`)

- **`aural-lens` (`0.2.0`):** Multi-lane zoomable `.aural` SQLite evidence workbench with paginated `v1`/`v2` spectral bands, ITU-R BS.1770-4 loudness, low-end dropout flags, live `aural_contrast` before/after cue probes, `aural_groove_feel` readouts, synchronized HTTP `206` byte-range playback, four-basis record inspection, and sibling edition diffs.
- **`stem-bench` (`0.2.0`):** Frame-accurate synchronized A/B Web Audio audition deck with attack-snapped integer-frame bounds (preserving single-frame `< 50 ms` short-crop intersections), zero-phase Butterworth & Mid/Side EQ carving, real-time Original-vs-Derivative FFT overlay, `catmull_rom` / `libsoxr_28bit` resampling, quantized pre-roll `librubberband` slice warping, `aural_layer_audit` checks, and isolated offline SAM Audio separation.
- **`pad-kit` (`0.2.0`):** Zoomable waveform sample-zone slicer (`[start_frame, end_frame)`) with opt-in `audio_hypotheses` transient proposals, split-zone trigger remapping, 16 choke-group Web Audio pads, 16th-note & triplet step sequencing with swing and velocity, full immutable material-state revision history, and bit-exact Drum Rack / SMF `playable_export` kits.
- **`harmony-bench` (`0.2.0`):** Rational-time (`arrangement_qn`) chord progression editor, side-by-side spelled piano-roll comparison across Pocket's four deterministic voicing profiles (`winner_selected: false`), pure NumPy/SciPy reference audio streaming, and attributed human listening feedback (`pocket.practice-feedback/v2`).
- **`explorer` (`0.2.0`):** Live capability and Draft 2020-12 strict input-schema explorer over `GET /clasp/v1/capabilities` with workspace-scoped request execution and copyable `ClaspClient` ES-module snippets.
- **`audio-check` (`0.2.0`):** Minimal ~50-line MIT starter micro-app demonstrating workspace recording discovery, SHA-256 byte-identity inspection (`identify_audio`), and byte-range HTML5 audio streaming.
