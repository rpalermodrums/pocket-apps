# Changelog

All notable changes to **Pocket-Apps** are documented in this file.

## 0.2.0

First tagged release (`v0.2.0`) of the MIT-licensed reference micro-application suite for Pocket's loopback-only **Clasp** (`pocket.clasp/v1`) gateway (`127.0.0.1`). Every app runs with zero build step, zero external CDNs, and zero direct Python imports.

### Micro-applications (`apps/`)

- **`aural-lens` (`0.2.0`):** Multi-lane zoomable `.aural` SQLite evidence workbench with paginated `v1`/`v2` spectral bands, ITU-R BS.1770-4 loudness, low-end dropout flags, live `aural_contrast` before/after cue probes, `aural_groove_feel` readouts, synchronized HTTP `206` byte-range playback, four-basis record inspection, and sibling edition diffs.
- **`stem-bench` (`0.2.0`):** Frame-accurate synchronized A/B Web Audio audition deck with attack-snapped integer-frame bounds (preserving single-frame `< 50 ms` short-crop intersections), zero-phase Butterworth & Mid/Side EQ carving, real-time Original-vs-Derivative FFT overlay, `catmull_rom` / `libsoxr_28bit` resampling, quantized pre-roll `librubberband` slice warping, `aural_layer_audit` checks, and isolated offline SAM Audio separation.
- **`pad-kit` (`0.2.0`):** Zoomable waveform sample-zone slicer (`[start_frame, end_frame)`) with opt-in `audio_hypotheses` transient proposals, split-zone trigger remapping, 16 choke-group Web Audio pads, 16th-note & triplet step sequencing with swing and velocity, full immutable material-state revision history, and bit-exact Drum Rack / SMF `playable_export` kits.
- **`harmony-bench` (`0.2.0`):** Rational-time (`arrangement_qn`) chord progression editor, side-by-side spelled piano-roll comparison across Pocket's four deterministic voicing profiles (`winner_selected: false`), pure NumPy/SciPy reference audio streaming, and attributed human listening feedback (`pocket.practice-feedback/v2`).
- **`explorer` (`0.2.0`):** Live capability and Draft 2020-12 strict input-schema explorer over `GET /clasp/v1/capabilities` with workspace-scoped request execution and copyable `ClaspClient` ES-module snippets.
- **`audio-check` (`0.2.0`):** Minimal ~50-line MIT starter micro-app demonstrating workspace recording discovery, SHA-256 byte-identity inspection (`identify_audio`), and byte-range HTML5 audio streaming.
