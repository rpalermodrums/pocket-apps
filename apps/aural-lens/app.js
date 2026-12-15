/* SPDX-License-Identifier: MIT */
import { ClaspClient } from "/clasp/v1/client.mjs";

const clasp = ClaspClient.fromDocument();

const state = {
  workspace: null,
  files: [],
  currentPath: null,
  matchedAudioPath: null,
  inspect: null,
  validate: null,
  populatedLayers: [],
  signalRows: [],
  loudnessRows: [],
  dropoutRows: [],
  beatRows: [],
  attackRows: [],
  chordRows: [],
  tempo: null,
  grooveFeel: null,
  cues: [],
  contrast: null,
  durationSec: 0,
  sampleRate: 44100,
  totalFrames: 0,
  viewStart: 0,
  viewEnd: 1,
  zoomMode: "full",
  clickMode: "seek",
  splitFrame: null,
  inspectorLayer: null,
  inspectorCursorStack: [null],
  inspectorNextCursor: null,
  inspectorRows: [],
  selectedRecord: null,
  rafId: null,
};

const els = {
  error: document.getElementById("error-banner"),
  wsSelect: document.getElementById("workspace-select"),
  auralSelect: document.getElementById("aural-select"),
  audioSelect: document.getElementById("audio-select"),
  profileSelect: document.getElementById("profile-select"),
  signalVersionSelect: document.getElementById("signal-version-select"),
  bpmHint: document.getElementById("bpm-hint"),
  beatsPerBar: document.getElementById("beats-per-bar"),
  outputName: document.getElementById("output-name"),
  inspectBtn: document.getElementById("inspect-btn"),
  refreshBtn: document.getElementById("refresh-btn"),
  buildBtn: document.getElementById("build-btn"),
  emptyState: document.getElementById("empty-state"),
  editionView: document.getElementById("edition-view"),
  editionTitle: document.getElementById("edition-title"),
  editionSubtitle: document.getElementById("edition-subtitle"),
  editionBadges: document.getElementById("edition-badges"),
  canvas: document.getElementById("timeline-canvas"),
  cursorReadout: document.getElementById("cursor-readout"),
  windowReadout: document.getElementById("window-readout"),
  panLeftBtn: document.getElementById("pan-left-btn"),
  panRightBtn: document.getElementById("pan-right-btn"),
  modeSeekBtn: document.getElementById("mode-seek-btn"),
  modeSplitBtn: document.getElementById("mode-split-btn"),
  toggleBands: document.getElementById("toggle-bands"),
  toggleDropouts: document.getElementById("toggle-dropouts"),
  toggleRhythm: document.getElementById("toggle-rhythm"),
  toggleChords: document.getElementById("toggle-chords"),
  toggleContrast: document.getElementById("toggle-contrast"),
  audioStatus: document.getElementById("audio-status"),
  audioPlayer: document.getElementById("audio-player"),
  splitFrameInput: document.getElementById("split-frame-input"),
  contrastWindowSelect: document.getElementById("contrast-window-select"),
  usePlayheadBtn: document.getElementById("use-playhead-btn"),
  runContrastBtn: document.getElementById("run-contrast-btn"),
  contrastResults: document.getElementById("contrast-results"),
  identityDl: document.getElementById("identity-dl"),
  layersTbody: document.getElementById("layers-tbody"),
  tempoDl: document.getElementById("tempo-dl"),
  groovePanel: document.getElementById("groove-panel"),
  grooveClassPill: document.getElementById("groove-class-pill"),
  meterFotf: document.getElementById("meter-fotf"),
  meterFotfVal: document.getElementById("meter-fotf-val"),
  meterTriplet: document.getElementById("meter-triplet"),
  meterTripletVal: document.getElementById("meter-triplet-val"),
  grooveMetaPills: document.getElementById("groove-meta-pills"),
  cueList: document.getElementById("cue-list"),
  inspectorLayerSelect: document.getElementById("inspector-layer-select"),
  inspectorPrevBtn: document.getElementById("inspector-prev-btn"),
  inspectorNextBtn: document.getElementById("inspector-next-btn"),
  recordsTbody: document.getElementById("records-tbody"),
  detailTitle: document.getElementById("detail-title"),
  detailJumpBtn: document.getElementById("detail-jump-btn"),
  detailPre: document.getElementById("detail-pre"),
  chordsList: document.getElementById("chords-list"),
  passageScoreBox: document.getElementById("passage-score-box"),
  passageSearchRow: document.getElementById("passage-search-row"),
  passageQuery: document.getElementById("passage-query"),
  passageSearchBtn: document.getElementById("passage-search-btn"),
  passageResults: document.getElementById("passage-results"),
  scoreExportRow: document.getElementById("score-export-row"),
  scoreExportDir: document.getElementById("score-export-dir"),
  scoreExportBtn: document.getElementById("score-export-btn"),
  scoreExportStatus: document.getElementById("score-export-status"),
  compareSelect: document.getElementById("compare-select"),
  compareSliceMode: document.getElementById("compare-slice-mode"),
  compareBtn: document.getElementById("compare-btn"),
  compareHarmonic: document.getElementById("compare-harmonic"),
  compareOutput: document.getElementById("compare-output"),
};

function showError(err) {
  els.error.hidden = false;
  els.error.replaceChildren();
  const title = document.createElement("strong");
  title.textContent = err.code ? `${err.code}: ${err.message}` : String(err.message || err);
  els.error.append(title);
  if (err.hint) {
    const hint = document.createElement("span");
    hint.className = "pk-alert-hint";
    hint.textContent = err.hint;
    els.error.append(hint);
  }
}

function clearError() {
  els.error.hidden = true;
}

function pill(text, cls = "") {
  const span = document.createElement("span");
  span.className = cls ? `pk-pill ${cls}` : "pk-pill";
  span.textContent = text;
  return span;
}

function basisPillClass(basis) {
  if (basis === "measurement") return "pk-pill-measurement";
  if (basis === "hypothesis") return "pk-pill-hypothesis";
  if (basis === "authored") return "pk-pill-authored";
  if (basis === "listener") return "pk-pill-listener";
  return "";
}

function setDl(dl, pairs) {
  dl.replaceChildren();
  for (const [label, value] of pairs) {
    const dt = document.createElement("dt");
    dt.textContent = label;
    const dd = document.createElement("dd");
    dd.textContent = value;
    dl.append(dt, dd);
  }
}

function fmtSec(sec) {
  const s = Math.max(0, sec);
  const m = Math.floor(s / 60);
  const rem = (s % 60).toFixed(2).padStart(5, "0");
  return `${m}:${rem}`;
}

function fmtDb(val) {
  if (val === null || val === undefined || Number.isNaN(Number(val))) return "—";
  const n = Number(val);
  return `${n >= 0 ? "+" : ""}${n.toFixed(2)} dB`;
}

async function queryLayerPaginated(path, layer, startFrame, endFrame, maxRows = 600) {
  const all = [];
  let cursor = null;
  let pages = 0;
  const maxPages = Math.ceil(maxRows / 100);
  while (pages < maxPages) {
    try {
      const page = await clasp.call(
        "aural_query",
        {
          path,
          layer,
          start_frame: Math.max(0, Math.floor(startFrame)),
          end_frame: Math.max(1, Math.ceil(endFrame)),
          limit: 100,
          cursor,
        },
        { workspace: state.workspace },
      );
      const rows = page.rows || [];
      all.push(...rows);
      if (!page.next_cursor || rows.length < 100 || all.length >= maxRows) break;
      cursor = page.next_cursor;
      pages += 1;
    } catch {
      break;
    }
  }
  return all;
}

async function refreshWorkspaceFiles() {
  clearError();
  const listing = await clasp.listFiles({ workspace: state.workspace, maxDepth: 3, limit: 300 });
  state.files = listing.entries || [];
  const auralFiles = state.files.filter((f) => f.kind === "aural");
  const audioFiles = state.files.filter((f) => f.kind === "audio");

  els.auralSelect.replaceChildren();
  if (auralFiles.length === 0) {
    const opt = document.createElement("option");
    opt.value = "";
    opt.textContent = "No .aural editions in workspace yet";
    els.auralSelect.append(opt);
  } else {
    for (const f of auralFiles) {
      const opt = document.createElement("option");
      opt.value = f.path;
      opt.textContent = f.path;
      els.auralSelect.append(opt);
    }
  }
  if (state.currentPath && auralFiles.some((f) => f.path === state.currentPath)) {
    els.auralSelect.value = state.currentPath;
  }

  els.audioSelect.replaceChildren();
  if (audioFiles.length === 0) {
    const opt = document.createElement("option");
    opt.value = "";
    opt.textContent = "No .wav / .flac recordings found";
    els.audioSelect.append(opt);
  } else {
    for (const f of audioFiles) {
      const opt = document.createElement("option");
      opt.value = f.path;
      opt.textContent = f.path;
      els.audioSelect.append(opt);
    }
    suggestOutputName();
  }

  els.compareSelect.replaceChildren();
  const others = auralFiles.filter((f) => f.path !== state.currentPath);
  if (others.length === 0) {
    const opt = document.createElement("option");
    opt.value = "";
    opt.textContent = "No second .aural edition to compare";
    els.compareSelect.append(opt);
  } else {
    for (const f of others) {
      const opt = document.createElement("option");
      opt.value = f.path;
      opt.textContent = f.path;
      els.compareSelect.append(opt);
    }
  }
}

function suggestOutputName() {
  const src = els.audioSelect.value;
  if (!src) return;
  const stem = src.replace(/\.[^.]+$/, "");
  const profile = els.profileSelect.value || "musical";
  const ver = els.signalVersionSelect.value === "v2" ? "-v2" : "";
  els.outputName.value = `${stem}-${profile}${ver}.aural`;
}

async function findMatchingAudio(inspect) {
  const audioFiles = state.files.filter((f) => f.kind === "audio" && f.playable);
  const targetSha = (inspect.source && inspect.source.sha256) || inspect.source_sha256 || "";
  for (const candidate of audioFiles) {
    try {
      const id = await clasp.call("identify_audio", { path: candidate.path }, { workspace: state.workspace });
      if (id.sha256 === targetSha) return candidate.path;
    } catch {
      // Skip unreadable candidate
    }
  }
  return null;
}

function updateWindowReadout() {
  const s0 = state.viewStart / state.sampleRate;
  const s1 = state.viewEnd / state.sampleRate;
  els.windowReadout.textContent = `${fmtSec(s0)} – ${fmtSec(s1)} · frames [${state.viewStart.toLocaleString()}, ${state.viewEnd.toLocaleString()})`;
  els.panLeftBtn.disabled = state.viewStart <= 0;
  els.panRightBtn.disabled = state.viewEnd >= state.totalFrames;
}

async function reloadViewportLayers() {
  if (!state.currentPath || !state.inspect) return;
  const layerNames = new Set(state.populatedLayers.map((l) => l.name));
  const [signalRows, loudnessRows, dropoutRows, beatRows, attackRows, chordRows] = await Promise.all([
    layerNames.has("signal.window")
      ? queryLayerPaginated(state.currentPath, "signal.window", state.viewStart, state.viewEnd, 600)
      : Promise.resolve([]),
    layerNames.has("signal.loudness")
      ? queryLayerPaginated(state.currentPath, "signal.loudness", state.viewStart, state.viewEnd, 400)
      : Promise.resolve([]),
    layerNames.has("signal.low_end_dropout")
      ? queryLayerPaginated(state.currentPath, "signal.low_end_dropout", state.viewStart, state.viewEnd, 200)
      : Promise.resolve([]),
    layerNames.has("rhythm.beat")
      ? queryLayerPaginated(state.currentPath, "rhythm.beat", state.viewStart, state.viewEnd, 500)
      : Promise.resolve([]),
    layerNames.has("rhythm.attack")
      ? queryLayerPaginated(state.currentPath, "rhythm.attack", state.viewStart, state.viewEnd, 500)
      : Promise.resolve([]),
    layerNames.has("harmony.chord")
      ? queryLayerPaginated(state.currentPath, "harmony.chord", state.viewStart, state.viewEnd, 200)
      : Promise.resolve([]),
  ]);
  state.signalRows = signalRows;
  state.loudnessRows = loudnessRows;
  state.dropoutRows = dropoutRows;
  state.beatRows = beatRows;
  state.attackRows = attackRows;
  state.chordRows = chordRows;
  updateWindowReadout();
  drawTimeline();
  if (state.inspectorLayer) {
    state.inspectorCursorStack = [null];
    await loadInspectorPage();
  }
}

function setZoom(mode) {
  state.zoomMode = mode;
  for (const btn of document.querySelectorAll("[data-zoom]")) {
    btn.setAttribute("aria-pressed", String(btn.dataset.zoom === mode));
  }
  const total = Math.max(1, state.totalFrames);
  if (mode === "full") {
    state.viewStart = 0;
    state.viewEnd = total;
  } else {
    const spanFrames = Math.min(total, Math.round(Number(mode) * state.sampleRate));
    const centerFrame = !els.audioPlayer.hidden && els.audioPlayer.currentTime > 0
      ? Math.round(els.audioPlayer.currentTime * state.sampleRate)
      : Math.round((state.viewStart + state.viewEnd) / 2);
    let start = Math.max(0, centerFrame - Math.floor(spanFrames / 2));
    let end = start + spanFrames;
    if (end > total) {
      end = total;
      start = Math.max(0, end - spanFrames);
    }
    state.viewStart = start;
    state.viewEnd = end;
  }
  reloadViewportLayers().catch(showError);
}

function panViewport(direction) {
  const span = state.viewEnd - state.viewStart;
  const shift = Math.max(1, Math.round(span * 0.5)) * direction;
  let start = state.viewStart + shift;
  let end = state.viewEnd + shift;
  if (start < 0) {
    start = 0;
    end = Math.min(state.totalFrames, span);
  }
  if (end > state.totalFrames) {
    end = state.totalFrames;
    start = Math.max(0, end - span);
  }
  state.viewStart = start;
  state.viewEnd = end;
  reloadViewportLayers().catch(showError);
}

function drawTimeline() {
  const canvas = els.canvas;
  const rect = canvas.getBoundingClientRect();
  const dpr = window.devicePixelRatio || 1;
  const width = Math.max(320, Math.floor(rect.width));
  const height = 248;
  canvas.width = width * dpr;
  canvas.height = height * dpr;
  const ctx = canvas.getContext("2d");
  ctx.scale(dpr, dpr);

  const styles = getComputedStyle(document.documentElement);
  const bg = styles.getPropertyValue("--surface-alt").trim() || "#efe9dc";
  const ink = styles.getPropertyValue("--ink").trim() || "#17364d";
  const muted = styles.getPropertyValue("--muted").trim() || "#4b6476";
  const accent = styles.getPropertyValue("--accent").trim() || "#254f70";
  const clay = styles.getPropertyValue("--clay").trim() || "#8b432e";
  const evMeasure = styles.getPropertyValue("--ev-measurement").trim() || "#255a3b";
  const evHyp = styles.getPropertyValue("--ev-hypothesis").trim() || "#8f5c0c";
  const evAuth = styles.getPropertyValue("--ev-authored").trim() || "#5b3b75";
  const line = styles.getPropertyValue("--line").trim() || "#d6cebe";

  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, width, height);

  const spanFrames = Math.max(1, state.viewEnd - state.viewStart);
  const xForFrame = (f) => ((f - state.viewStart) / spanFrames) * width;

  const bandTop = 18;
  const bandH = 114;
  const rhythmTop = 138;
  const rhythmH = 38;
  const chordTop = 182;
  const chordH = 32;
  const rulerTop = 220;

  // 1. Contrast probe window highlight
  if (els.toggleContrast.checked && state.splitFrame !== null) {
    const winFrames = Math.round(Number(els.contrastWindowSelect.value || 2) * state.sampleRate);
    const xBefore0 = xForFrame(Math.max(0, state.splitFrame - winFrames));
    const xSplit = xForFrame(state.splitFrame);
    const xAfter1 = xForFrame(Math.min(state.totalFrames, state.splitFrame + winFrames));
    ctx.fillStyle = "rgba(37, 79, 112, 0.11)";
    ctx.fillRect(xBefore0, 0, Math.max(0, xSplit - xBefore0), rulerTop);
    ctx.fillStyle = "rgba(139, 67, 46, 0.11)";
    ctx.fillRect(xSplit, 0, Math.max(0, xAfter1 - xSplit), rulerTop);
  }

  // 2. Low-end dropout wash
  if (els.toggleDropouts.checked) {
    ctx.fillStyle = "rgba(139, 67, 46, 0.18)";
    for (const row of state.dropoutRows) {
      const x0 = xForFrame(row.start_frame);
      const x1 = xForFrame(row.end_frame);
      if (x1 < 0 || x0 > width) continue;
      ctx.fillRect(x0, bandTop, Math.max(2, x1 - x0), bandH);
    }
  }

  // 3. Multi-band spectral bars (v1 or v2)
  if (els.toggleBands.checked && state.signalRows.length > 0) {
    let maxPower = 1e-6;
    for (const r of state.signalRows) {
      const p = (r.value && (r.value.mean_square || (r.value.rms ? r.value.rms * r.value.rms : 0))) || 0;
      if (p > maxPower) maxPower = p;
    }
    for (const r of state.signalRows) {
      const v = r.value || {};
      const x0 = xForFrame(r.start_frame);
      const x1 = xForFrame(r.end_frame);
      if (x1 < 0 || x0 > width) continue;
      const w = Math.max(1.2, x1 - x0 - 0.4);
      const totalNorm = Math.sqrt(Math.max(0, v.mean_square || 0) / maxPower);
      const hTotal = Math.min(bandH, Math.max(2, totalNorm * bandH));

      ctx.fillStyle = accent;
      ctx.globalAlpha = 0.65;
      ctx.fillRect(x0, bandTop + bandH - hTotal, w, hTotal);

      const highP = (v.high_power ?? 0) + (v.presence_power ?? 0) + (v.brilliance_power ?? 0);
      const highNorm = Math.sqrt(Math.max(0, highP) / maxPower);
      const hHigh = Math.min(hTotal, highNorm * bandH * 1.4);
      if (hHigh > 1) {
        ctx.fillStyle = evAuth;
        ctx.globalAlpha = 0.72;
        ctx.fillRect(x0, bandTop + bandH - hTotal, w, Math.min(hHigh, hTotal * 0.4));
      }

      const lowP = v.sub_power ?? v.low_power ?? 0;
      const lowNorm = Math.sqrt(Math.max(0, lowP) / maxPower);
      const hLow = Math.min(hTotal, lowNorm * bandH);
      ctx.fillStyle = evMeasure;
      ctx.globalAlpha = 0.88;
      ctx.fillRect(x0, bandTop + bandH - hLow, w, hLow);
    }
    ctx.globalAlpha = 1;
  }

  // Loudness contour sparkline (if dj_prep signal.loudness present)
  if (els.toggleBands.checked && state.loudnessRows.length > 1) {
    ctx.strokeStyle = clay;
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    let started = false;
    for (const r of state.loudnessRows) {
      const lufs = r.value && (r.value.momentary_lufs ?? r.value.short_term_lufs ?? r.value.lufs);
      if (lufs === undefined || lufs === null || !Number.isFinite(lufs)) continue;
      const x = xForFrame((r.start_frame + r.end_frame) / 2);
      const norm = Math.max(0, Math.min(1, (lufs + 48) / 48));
      const y = bandTop + bandH - norm * bandH;
      if (!started) {
        ctx.moveTo(x, y);
        started = true;
      } else {
        ctx.lineTo(x, y);
      }
    }
    ctx.stroke();
  }

  // Lane separators
  ctx.strokeStyle = line;
  ctx.lineWidth = 1;
  for (const y of [rhythmTop - 3, chordTop - 3, rulerTop - 2]) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(width, y);
    ctx.stroke();
  }

  // 4. Rhythm & Attack lane
  if (els.toggleRhythm.checked) {
    ctx.fillStyle = evHyp;
    ctx.globalAlpha = 0.78;
    for (const a of state.attackRows) {
      const x = xForFrame(a.start_frame);
      if (x < 0 || x > width) continue;
      const strength = Math.max(0.15, Math.min(1, Number((a.value && a.value.strength_relative) ?? 0.5)));
      const h = Math.max(4, strength * (rhythmH - 8));
      ctx.fillRect(x - 1, rhythmTop + rhythmH - h - 2, 2, h);
    }
    ctx.globalAlpha = 1;

    ctx.strokeStyle = accent;
    ctx.lineWidth = 1.1;
    for (const b of state.beatRows) {
      const x = xForFrame(b.start_frame);
      if (x < 0 || x > width) continue;
      ctx.beginPath();
      ctx.moveTo(x, rhythmTop + 2);
      ctx.lineTo(x, rhythmTop + rhythmH - 2);
      ctx.stroke();
    }
  }

  // 5. Chord hypothesis ribbon
  ctx.font = "11px PocketText, system-ui, sans-serif";
  if (els.toggleChords.checked) {
    for (const c of state.chordRows) {
      const x0 = Math.max(0, xForFrame(c.start_frame));
      const x1 = Math.min(width, xForFrame(c.end_frame));
      const w = x1 - x0;
      if (w <= 0) continue;
      ctx.strokeStyle = line;
      ctx.strokeRect(x0, chordTop + 1, Math.max(1, w), chordH - 2);
      if (w > 26) {
        const label = (c.value && (c.value.symbol || c.value.chord || c.value.label)) || "?";
        ctx.fillStyle = ink;
        ctx.fillText(String(label), x0 + 5, chordTop + 20, w - 8);
      }
    }
  }

  // 6. Cue markers & Time ruler
  ctx.fillStyle = muted;
  ctx.font = "10.5px ui-monospace, SFMono-Regular, Menlo, monospace";
  const tickCount = Math.min(10, Math.max(4, Math.floor(width / 110)));
  for (let i = 0; i <= tickCount; i += 1) {
    const ratio = i / tickCount;
    const x = ratio * width;
    const frame = state.viewStart + ratio * spanFrames;
    const sec = frame / state.sampleRate;
    ctx.strokeStyle = line;
    ctx.beginPath();
    ctx.moveTo(x, rulerTop - 2);
    ctx.lineTo(x, rulerTop + 5);
    ctx.stroke();
    if (i < tickCount) {
      ctx.fillText(fmtSec(sec), x + 3, height - 6);
    }
  }

  for (const cue of state.cues) {
    const f = cue.start_frame ?? Math.round((cue.start_sec || 0) * state.sampleRate);
    const x = xForFrame(f);
    if (x < 0 || x > width) continue;
    ctx.fillStyle = evHyp;
    ctx.beginPath();
    ctx.moveTo(x, rulerTop - 2);
    ctx.lineTo(x - 5, rulerTop + 7);
    ctx.lineTo(x + 5, rulerTop + 7);
    ctx.closePath();
    ctx.fill();
  }

  // 7. Split frame vertical dashed marker
  if (els.toggleContrast.checked && state.splitFrame !== null) {
    const sx = xForFrame(state.splitFrame);
    if (sx >= 0 && sx <= width) {
      ctx.strokeStyle = clay;
      ctx.lineWidth = 1.8;
      ctx.setLineDash([5, 4]);
      ctx.beginPath();
      ctx.moveTo(sx, 0);
      ctx.lineTo(sx, rulerTop);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.fillStyle = clay;
      ctx.font = "600 10.5px PocketText, system-ui, sans-serif";
      ctx.fillText("A | B", Math.min(width - 34, sx + 4), 12);
    }
  }

  ctx.font = "600 10px PocketText, system-ui, sans-serif";
  ctx.fillStyle = muted;
  ctx.fillText("SPECTRAL (LOW · MID · HIGH)", 6, 12);
  ctx.fillText("RHYTHM & ATTACKS", 6, rhythmTop + 11);
  ctx.fillText("CHORDS", 6, chordTop + 11);

  // 8. Live playhead cursor
  if (state.durationSec > 0 && !els.audioPlayer.hidden) {
    const curFrame = (els.audioPlayer.currentTime || 0) * state.sampleRate;
    const px = xForFrame(curFrame);
    if (px >= 0 && px <= width) {
      ctx.strokeStyle = clay;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(px, 0);
      ctx.lineTo(px, rulerTop);
      ctx.stroke();
    }
    highlightActiveChord(curFrame);
  }
}

function highlightActiveChord(curFrame) {
  for (const btn of els.chordsList.querySelectorAll(".lens-chord-chip")) {
    const s = Number(btn.dataset.startFrame);
    const e = Number(btn.dataset.endFrame);
    btn.classList.toggle("is-active", curFrame >= s && curFrame < e);
  }
}

function seekToFrame(frame) {
  const clamped = Math.max(0, Math.min(state.totalFrames, Math.round(frame)));
  const sec = clamped / state.sampleRate;
  if (!els.audioPlayer.hidden) {
    els.audioPlayer.currentTime = Math.max(0, Math.min(state.durationSec || sec, sec));
  }
  els.cursorReadout.textContent = `${fmtSec(sec)} · frame ${clamped.toLocaleString()}`;
  drawTimeline();
}

async function runContrastProbe(splitFrameOverride = null) {
  if (!state.currentPath || !state.totalFrames) return;
  clearError();
  const split = splitFrameOverride !== null
    ? Math.max(1, Math.min(state.totalFrames - 1, Math.round(splitFrameOverride)))
    : Math.max(1, Math.min(state.totalFrames - 1, Math.round(Number(els.splitFrameInput.value) || Math.floor(state.totalFrames / 2))));
  const winFrames = Math.max(1, Math.round(Number(els.contrastWindowSelect.value || 2) * state.sampleRate));

  state.splitFrame = split;
  els.splitFrameInput.value = String(split);
  els.runContrastBtn.disabled = true;
  try {
    const res = await clasp.call(
      "aural_contrast",
      { path: state.currentPath, split_frame: split, window_frames: winFrames },
      { workspace: state.workspace },
    );
    state.contrast = res;
    renderContrastResults(res);
    drawTimeline();
  } catch (err) {
    showError(err);
  } finally {
    els.runContrastBtn.disabled = false;
  }
}

function renderContrastResults(res) {
  const changeDb = res.change_db || {};
  const beforeBounds = (res.before && res.before.measured_bounds) || [0, 0];
  const afterBounds = (res.after && res.after.measured_bounds) || [0, 0];

  const meta = document.createElement("p");
  meta.className = "pk-muted mono pk-no-margin";
  meta.textContent = `Split @ ${fmtSec(res.split_frame / state.sampleRate)} (frame ${res.split_frame.toLocaleString()}) · Before [${beforeBounds[0].toLocaleString()}, ${beforeBounds[1].toLocaleString()}) vs After [${afterBounds[0].toLocaleString()}, ${afterBounds[1].toLocaleString()}) · producer ${res.producer}`;

  const grid = document.createElement("div");
  grid.className = "pk-stat-grid";
  const labelMap = {
    mean_square: "Overall Energy",
    low_power: "Low Band",
    sub_power: "Sub Band",
    low_mid_power: "Low-Mid",
    mid_power: "Mid Band",
    high_mid_power: "High-Mid",
    presence_power: "Presence",
    high_power: "High Band",
    brilliance_power: "Brilliance",
  };
  for (const [key, val] of Object.entries(changeDb)) {
    const tile = document.createElement("div");
    tile.className = "pk-stat-tile";
    const lbl = document.createElement("span");
    lbl.className = "pk-stat-label";
    lbl.textContent = labelMap[key] || key;
    const vEl = document.createElement("span");
    const num = Number(val);
    vEl.className = `pk-stat-val mono ${num > 0.35 ? "pk-delta-pos" : num < -0.35 ? "pk-delta-neg" : ""}`;
    vEl.textContent = fmtDb(val);
    tile.append(lbl, vEl);
    grid.append(tile);
  }
  els.contrastResults.replaceChildren(meta, grid);
}

function renderGrooveFeel(gf) {
  if (!gf) {
    els.groovePanel.hidden = true;
    return;
  }
  els.groovePanel.hidden = false;
  const fotf = Math.max(0, Math.min(1, Number(gf.four_on_floor_score ?? 0)));
  const trip = Math.max(0, Math.min(1, Number(gf.triplet_ratio ?? 0)));
  els.grooveClassPill.textContent = `${gf.feel_class || "measured"} · ${gf.subdivision_class || "neutral"}`;
  els.meterFotf.value = Math.round(fotf * 100);
  els.meterFotfVal.textContent = `${(fotf * 100).toFixed(1)}%`;
  els.meterTriplet.value = Math.round(trip * 100);
  els.meterTripletVal.textContent = `${(trip * 100).toFixed(1)}%`;
  els.grooveMetaPills.replaceChildren(
    pill(`Brightness: ${Number(gf.brightness_db ?? 0).toFixed(1)} dB`, "pk-pill-measurement"),
    pill(`Measured BPM: ${Number(gf.native_bpm ?? 0).toFixed(2)}`),
    pill(`Span: ${Number(gf.duration_sec ?? 0).toFixed(1)}s`),
  );
}

function summarizeRecord(row) {
  const v = row.value || {};
  if (row.layer === "signal.window") {
    const db = v.mean_square > 0 ? (10 * Math.log10(v.mean_square)).toFixed(1) : "-∞";
    const cent = v.centroid_hz ? `${Math.round(v.centroid_hz)} Hz` : "—";
    return `power ${db} dB · centroid ${cent} · corr ${Number(v.stereo_correlation ?? 0).toFixed(2)}`;
  }
  if (row.layer === "harmony.chord") {
    return `${v.symbol || v.chord || "?"} (conf ${Number(v.confidence ?? v.score ?? 0).toFixed(2)})`;
  }
  if (row.layer === "rhythm.attack") {
    return `strength ${Number(v.strength_relative ?? 0).toFixed(2)} @ ${Number(v.source_seconds ?? 0).toFixed(3)}s`;
  }
  if (row.layer === "rhythm.beat") {
    return `beat ${v.beat_in_bar ?? "?"} · bar ${v.bar_index ?? "?"}`;
  }
  const keys = Object.keys(v).slice(0, 3);
  return keys.map((k) => `${k}=${JSON.stringify(v[k])}`).join(" · ") || "—";
}

async function loadInspectorPage() {
  if (!state.currentPath || !state.inspectorLayer) return;
  const cursor = state.inspectorCursorStack[state.inspectorCursorStack.length - 1] || null;
  try {
    const page = await clasp.call(
      "aural_query",
      {
        path: state.currentPath,
        layer: state.inspectorLayer,
        start_frame: state.viewStart,
        end_frame: Math.max(state.viewStart + 1, state.viewEnd),
        limit: 24,
        cursor,
      },
      { workspace: state.workspace },
    );
    state.inspectorRows = page.rows || [];
    state.inspectorNextCursor = page.next_cursor || null;
    els.inspectorPrevBtn.disabled = state.inspectorCursorStack.length <= 1;
    els.inspectorNextBtn.disabled = !state.inspectorNextCursor;

    els.recordsTbody.replaceChildren();
    if (state.inspectorRows.length === 0) {
      const tr = document.createElement("tr");
      const td = document.createElement("td");
      td.colSpan = 4;
      td.className = "pk-muted";
      td.textContent = "No records for this layer in the current zoom window.";
      tr.append(td);
      els.recordsTbody.append(tr);
      return;
    }
    for (const row of state.inspectorRows) {
      const tr = document.createElement("tr");
      tr.className = "pk-table-row-interactive";
      tr.setAttribute("aria-selected", String(Boolean(state.selectedRecord && state.selectedRecord.id === row.id)));
      const tdId = document.createElement("td");
      tdId.className = "mono";
      tdId.textContent = String(row.id);
      const tdBasis = document.createElement("td");
      tdBasis.append(pill(row.basis || "—", basisPillClass(row.basis)));
      const tdFrames = document.createElement("td");
      tdFrames.className = "mono";
      tdFrames.textContent = `[${row.start_frame}, ${row.end_frame})`;
      const tdSum = document.createElement("td");
      tdSum.textContent = summarizeRecord(row);
      tr.append(tdId, tdBasis, tdFrames, tdSum);
      tr.addEventListener("click", () => inspectRecordDetail(row));
      els.recordsTbody.append(tr);
    }
  } catch (err) {
    showError(err);
  }
}

async function inspectRecordDetail(row) {
  state.selectedRecord = row;
  for (const tr of els.recordsTbody.querySelectorAll("tr")) {
    const idText = tr.firstChild && tr.firstChild.textContent;
    tr.setAttribute("aria-selected", String(idText === String(row.id)));
  }
  els.detailTitle.textContent = `${row.layer} · record #${row.id} (${row.basis})`;
  els.detailJumpBtn.hidden = false;
  els.detailPre.textContent = "Loading aural_detail…";
  try {
    const det = await clasp.call(
      "aural_detail",
      { path: state.currentPath, record_id: row.id },
      { workspace: state.workspace },
    );
    els.detailPre.textContent = JSON.stringify({
      record_id: row.id,
      layer: row.layer,
      producer: row.producer,
      basis: row.basis,
      start_frame: row.start_frame,
      end_frame: row.end_frame,
      start_sec: Number((row.start_frame / state.sampleRate).toFixed(4)),
      detail: det.value ?? det,
    }, null, 2);
  } catch {
    els.detailPre.textContent = JSON.stringify(row, null, 2);
  }
}

async function openEdition(path) {
  if (!path) return;
  clearError();
  els.inspectBtn.disabled = true;
  try {
    const [inspect, validate] = await Promise.all([
      clasp.call("aural_inspect", { path }, { workspace: state.workspace }),
      clasp.call("aural_validate", { path }, { workspace: state.workspace }),
    ]);
    state.currentPath = path;
    state.inspect = inspect;
    state.validate = validate;
    const srcMeta = inspect.source || {};
    state.sampleRate = srcMeta.sample_rate || inspect.sample_rate || 44100;
    state.totalFrames = srcMeta.frames || inspect.frames || inspect.total_frames || 0;
    state.durationSec = state.sampleRate ? state.totalFrames / state.sampleRate : 0;
    state.viewStart = 0;
    state.viewEnd = Math.max(1, state.totalFrames);
    state.zoomMode = "full";
    for (const btn of document.querySelectorAll("[data-zoom]")) {
      btn.setAttribute("aria-pressed", String(btn.dataset.zoom === "full"));
    }

    state.populatedLayers = (inspect.layers || []).filter((l) => (l.count || 0) > 0);
    const layerNames = new Set(state.populatedLayers.map((l) => l.name));

    const [tempo, cuesRes, matchedAudio] = await Promise.all([
      clasp.call("aural_tempo_summary", { path }, { workspace: state.workspace }).catch(() => null),
      state.durationSec >= 16 && layerNames.has("rhythm.phrase")
        ? clasp.call("aural_cue_candidates", { path, duration_beats: 32, max_candidates: 6 }, { workspace: state.workspace }).catch(() => null)
        : Promise.resolve(null),
      findMatchingAudio(inspect),
    ]);

    state.tempo = tempo;
    state.cues = (cuesRes && cuesRes.candidates) || [];
    state.matchedAudioPath = matchedAudio;

    let grooveFeel = null;
    if (matchedAudio) {
      const gfArgs = { audio_path: matchedAudio, aural_path: path };
      const inferredBpm = tempo && (tempo.recommended_bpm ?? (tempo.grid_hypotheses && tempo.grid_hypotheses[0] && tempo.grid_hypotheses[0].bpm));
      if (inferredBpm) gfArgs.native_bpm = Number(inferredBpm);
      grooveFeel = await clasp.call(
        "aural_groove_feel",
        gfArgs,
        { workspace: state.workspace },
      ).catch(() => null);
    }
    state.grooveFeel = grooveFeel;

    els.emptyState.hidden = true;
    els.editionView.hidden = false;
    els.editionTitle.textContent = path;
    els.editionSubtitle.textContent = `${fmtSec(state.durationSec)} · ${state.sampleRate.toLocaleString()} Hz · ${srcMeta.channels || "?"} ch · ${state.totalFrames.toLocaleString()} frames`;

    els.editionBadges.replaceChildren(
      pill(validate.valid ? "Validated .aural" : "Validation issue", validate.valid ? "pk-pill-measurement" : "pk-pill-warn"),
      pill(`${state.populatedLayers.length} populated layers`),
    );

    const sha = srcMeta.sha256 || "";
    setDl(els.identityDl, [
      ["Source SHA-256", sha ? sha.slice(0, 16) + "…" : "unknown"],
      ["Recording ID", inspect.recording_id || "—"],
      ["Sample rate", `${state.sampleRate.toLocaleString()} Hz`],
      ["Total frames", state.totalFrames.toLocaleString()],
      ["Channels & format", `${srcMeta.channels ?? "?"} ch · ${srcMeta.format || "?"} (${srcMeta.subtype || "?"})`],
      ["AURAL schema", inspect.format || "pocket.aural/v1"],
    ]);

    const displayLayers = state.populatedLayers.length ? state.populatedLayers : (inspect.layers || []);
    els.inspectorLayerSelect.replaceChildren();
    for (const layer of state.populatedLayers) {
      const opt = document.createElement("option");
      opt.value = layer.name;
      opt.textContent = `${layer.name} (${layer.count})`;
      els.inspectorLayerSelect.append(opt);
    }
    state.inspectorLayer = state.populatedLayers[0] ? state.populatedLayers[0].name : null;
    if (state.inspectorLayer) els.inspectorLayerSelect.value = state.inspectorLayer;
    state.inspectorCursorStack = [null];
    state.selectedRecord = null;
    els.detailTitle.textContent = "Select a record to inspect";
    els.detailJumpBtn.hidden = true;
    els.detailPre.textContent = "Click any row on the left to fetch its full aural_detail record.";

    els.layersTbody.replaceChildren(
      ...displayLayers.map((layer) => {
        const tr = document.createElement("tr");
        if ((layer.count || 0) > 0) {
          tr.className = "pk-table-row-interactive";
          tr.addEventListener("click", () => {
            state.inspectorLayer = layer.name;
            els.inspectorLayerSelect.value = layer.name;
            state.inspectorCursorStack = [null];
            loadInspectorPage().catch(showError);
            document.getElementById("inspector-heading").scrollIntoView({ behavior: "smooth", block: "nearest" });
          });
        }
        const tdName = document.createElement("td");
        const code = document.createElement("code");
        code.textContent = layer.name;
        tdName.append(code);
        const tdCount = document.createElement("td");
        tdCount.textContent = String(layer.count ?? 0);
        const tdCov = document.createElement("td");
        const cov = (layer.coverage || [])[0];
        tdCov.className = "mono";
        tdCov.textContent = cov ? `[${cov.start_frame}, ${cov.end_frame})` : "—";
        tr.append(tdName, tdCount, tdCov);
        return tr;
      }),
    );

    if (matchedAudio) {
      els.audioStatus.textContent = `Exact byte-matched source audio: ${matchedAudio}`;
      els.audioPlayer.src = clasp.mediaUrl(matchedAudio, state.workspace);
      els.audioPlayer.hidden = false;
    } else {
      els.audioStatus.textContent = "Source audio with matching SHA-256 is not in this workspace.";
      els.audioPlayer.removeAttribute("src");
      els.audioPlayer.hidden = true;
    }

    await reloadViewportLayers();

    if (tempo) {
      const top = (tempo.grid_hypotheses && tempo.grid_hypotheses[0]) || {};
      const bpm = tempo.recommended_bpm ?? top.bpm;
      const warnings = tempo.tempo_fold_warnings || [];
      setDl(els.tempoDl, [
        ["Recommended BPM", bpm ? `${Number(bpm).toFixed(2)} BPM (hypothesis)` : "Not measured in this profile"],
        ["Drift class", String(top.drift_class || tempo.drift_class || "—")],
        ["Fold warnings", warnings.length ? warnings.join("; ") : "0 warnings"],
        ["Dropouts detected", String(state.dropoutRows.length)],
      ]);
    } else {
      setDl(els.tempoDl, [
        ["Rhythm analysis", "Not present in this edition (rebuild with 'musical' or 'dj_prep' profile)."],
      ]);
    }
    renderGrooveFeel(grooveFeel);

    els.cueList.replaceChildren();
    if (state.cues.length === 0) {
      const p = document.createElement("p");
      p.className = "pk-muted pk-no-margin";
      p.textContent = "No phrase cue candidates available for this recording/profile (requires ≥16s recording with rhythm.phrase).";
      els.cueList.append(p);
    } else {
      for (const cue of state.cues) {
        const btn = document.createElement("button");
        btn.type = "button";
        btn.className = "lens-cue-btn";
        const frame = cue.start_frame ?? Math.round((cue.start_sec || 0) * state.sampleRate);
        const sec = frame / state.sampleRate;
        const strong = document.createElement("strong");
        strong.textContent = `Cue @ ${fmtSec(sec)}`;
        const sub = document.createElement("span");
        sub.className = "pk-muted";
        sub.textContent = `score ${Number(cue.score ?? 0).toFixed(2)} · frame ${frame.toLocaleString()}`;
        btn.append(strong, sub);
        btn.addEventListener("click", () => seekToFrame(frame));
        els.cueList.append(btn);
      }
    }

    els.chordsList.replaceChildren();
    if (state.chordRows.length === 0) {
      const p = document.createElement("p");
      p.className = "pk-muted pk-no-margin";
      p.textContent = "No chord hypotheses stored in this edition (build with the 'musical' profile).";
      els.chordsList.append(p);
    } else {
      for (const row of state.chordRows.slice(0, 96)) {
        const btn = document.createElement("button");
        btn.type = "button";
        btn.className = "lens-chord-chip";
        btn.dataset.startFrame = String(row.start_frame);
        btn.dataset.endFrame = String(row.end_frame);
        const sec = row.start_frame / state.sampleRate;
        const sym = document.createElement("strong");
        sym.textContent = (row.value && (row.value.symbol || row.value.chord || row.value.label)) || "?";
        const time = document.createElement("span");
        time.className = "pk-muted";
        time.textContent = fmtSec(sec);
        btn.append(sym, time);
        btn.addEventListener("click", () => seekToFrame(row.start_frame));
        els.chordsList.append(btn);
      }
    }

    const hasPassages = layerNames.has("text.passage");
    const hasScore = Array.from(layerNames).some((n) => n.startsWith("score."));
    els.passageScoreBox.hidden = !(hasPassages || hasScore);
    els.passageSearchRow.hidden = !hasPassages;
    els.scoreExportRow.hidden = !hasScore;
    els.passageResults.replaceChildren();
    els.scoreExportStatus.textContent = "";

    const midFrame = Math.floor(state.totalFrames / 2);
    els.splitFrameInput.max = String(Math.max(1, state.totalFrames - 1));
    els.splitFrameInput.value = String(midFrame);
    if (layerNames.has("signal.window") && state.totalFrames > 4) {
      await runContrastProbe(midFrame);
    } else {
      state.splitFrame = null;
      state.contrast = null;
    }

    await refreshWorkspaceFiles();
  } catch (err) {
    showError(err);
  } finally {
    els.inspectBtn.disabled = false;
  }
}

async function buildEdition() {
  clearError();
  const audioPath = els.audioSelect.value;
  const outputPath = els.outputName.value.trim();
  const profile = els.profileSelect.value;
  if (!audioPath || !outputPath) {
    showError({ code: "invalid_arguments", message: "Choose a source audio file and a new .aural filename." });
    return;
  }
  const args = {
    path: audioPath,
    output_path: outputPath,
    profile,
    signal_version: els.signalVersionSelect.value || "v1",
    beats_per_bar: Math.max(1, Math.min(12, Math.round(Number(els.beatsPerBar.value) || 4))),
  };
  if (els.bpmHint.value.trim() !== "") {
    args.bpm_hint = Number(els.bpmHint.value);
  }
  els.buildBtn.disabled = true;
  els.buildBtn.textContent = "Building…";
  try {
    await clasp.call("aural_build", args, { workspace: state.workspace });
    await refreshWorkspaceFiles();
    els.auralSelect.value = outputPath;
    await openEdition(outputPath);
  } catch (err) {
    showError(err);
  } finally {
    els.buildBtn.disabled = false;
    els.buildBtn.textContent = "Build .aural";
  }
}

async function compareEditions() {
  clearError();
  const other = els.compareSelect.value;
  if (!state.currentPath || !other) return;
  els.compareBtn.disabled = true;
  els.compareHarmonic.hidden = true;
  els.compareOutput.textContent = "Comparing editions…";
  try {
    const [diff, harmonic] = await Promise.all([
      clasp.call(
        "aural_compare_editions",
        {
          baseline_path: state.currentPath,
          candidate_path: other,
          slice_source: els.compareSliceMode.value,
          limit: 24,
        },
        { workspace: state.workspace },
      ),
      clasp.call(
        "aural_harmonic_compatibility",
        { aural_path_a: state.currentPath, aural_path_b: other },
        { workspace: state.workspace },
      ).catch((e) => ({ _unavailable: e.message || "Requires dj_prep chroma profiles on both editions." })),
    ]);

    els.compareHarmonic.hidden = false;
    if (harmonic._unavailable) {
      const note = document.createElement("div");
      note.className = "pk-notice";
      note.textContent = `Harmonic compatibility (aural_harmonic_compatibility): ${harmonic._unavailable}`;
      els.compareHarmonic.replaceChildren(note);
    } else {
      const card = document.createElement("div");
      card.className = "lens-compare-card pk-stack";
      const head = document.createElement("div");
      head.className = "pk-between";
      const t = document.createElement("strong");
      t.textContent = "Harmonic Compatibility";
      head.append(t, pill(harmonic.friction_level || harmonic.relation || "measured", "pk-pill-measurement"));
      const dl = document.createElement("dl");
      dl.className = "pk-dl";
      setDl(dl, [
        ["Key A → Key B", `${harmonic.key_a || "?"} → ${harmonic.key_b || "?"}`],
        ["Relation", String(harmonic.relation || "—")],
        ["Semitone / CoF distance", `${harmonic.semitone_distance ?? "—"} st · CoF ${harmonic.cof_distance ?? "—"}`],
        ["Compatibility score", harmonic.compatibility_score !== undefined ? Number(harmonic.compatibility_score).toFixed(3) : "—"],
      ]);
      card.append(head, dl);
      els.compareHarmonic.replaceChildren(card);
    }

    const summary = diff.summary || {};
    const statGrid = document.createElement("div");
    statGrid.className = "pk-stat-grid";
    for (const [k, v] of Object.entries(summary).slice(0, 6)) {
      const tile = document.createElement("div");
      tile.className = "pk-stat-tile";
      const lbl = document.createElement("span");
      lbl.className = "pk-stat-label";
      lbl.textContent = k.replace(/_/g, " ");
      const val = document.createElement("span");
      val.className = "pk-stat-val mono";
      val.textContent = typeof v === "number" ? Number(v).toFixed(2) : String(v ?? "—");
      tile.append(lbl, val);
      statGrid.append(tile);
    }
    const details = document.createElement("details");
    const sum = document.createElement("summary");
    sum.textContent = `Inspect full diff payload (${(diff.slices || []).length} slices)`;
    const pre = document.createElement("pre");
    pre.textContent = JSON.stringify(diff, null, 2);
    details.append(sum, pre);
    els.compareOutput.replaceChildren(statGrid, details);
  } catch (err) {
    showError(err);
  } finally {
    els.compareBtn.disabled = false;
  }
}

async function searchPassages() {
  clearError();
  const q = els.passageQuery.value.trim();
  if (!state.currentPath || !q) return;
  try {
    const res = await clasp.call(
      "aural_passage_search",
      { path: state.currentPath, query: q, limit: 15 },
      { workspace: state.workspace },
    );
    const rows = res.rows || [];
    els.passageResults.replaceChildren();
    if (rows.length === 0) {
      const p = document.createElement("p");
      p.className = "pk-muted pk-no-margin";
      p.textContent = `No passages matching "${q}".`;
      els.passageResults.append(p);
      return;
    }
    for (const row of rows) {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "lens-cue-btn";
      const text = (row.value && (row.value.text || row.value.lyric)) || JSON.stringify(row.value);
      btn.textContent = `${fmtSec(row.start_frame / state.sampleRate)} — ${text}`;
      btn.addEventListener("click", () => seekToFrame(row.start_frame));
      els.passageResults.append(btn);
    }
  } catch (err) {
    showError(err);
  }
}

async function exportAttachedScore() {
  clearError();
  const outDir = els.scoreExportDir.value.trim();
  if (!state.currentPath || !outDir) return;
  els.scoreExportBtn.disabled = true;
  try {
    const res = await clasp.call(
      "aural_score_export",
      { path: state.currentPath, output_dir: outDir },
      { workspace: state.workspace },
    );
    els.scoreExportStatus.textContent = `Exported score bundle to ${outDir} (${Object.keys(res.files || res).join(", ")})`;
  } catch (err) {
    showError(err);
  } finally {
    els.scoreExportBtn.disabled = false;
  }
}

function startPlayheadLoop() {
  if (state.rafId) return;
  const tick = () => {
    drawTimeline();
    if (!els.audioPlayer.paused && !els.audioPlayer.ended) {
      state.rafId = requestAnimationFrame(tick);
    } else {
      state.rafId = null;
    }
  };
  state.rafId = requestAnimationFrame(tick);
}

els.canvas.addEventListener("click", (evt) => {
  if (!state.totalFrames) return;
  const rect = els.canvas.getBoundingClientRect();
  const ratio = Math.max(0, Math.min(1, (evt.clientX - rect.left) / rect.width));
  const frame = Math.round(state.viewStart + ratio * (state.viewEnd - state.viewStart));
  if (evt.shiftKey || state.clickMode === "split") {
    runContrastProbe(frame).catch(showError);
  } else {
    seekToFrame(frame);
  }
});

for (const btn of document.querySelectorAll("[data-zoom]")) {
  btn.addEventListener("click", () => setZoom(btn.dataset.zoom));
}
els.panLeftBtn.addEventListener("click", () => panViewport(-1));
els.panRightBtn.addEventListener("click", () => panViewport(1));

els.modeSeekBtn.addEventListener("click", () => {
  state.clickMode = "seek";
  els.modeSeekBtn.setAttribute("aria-pressed", "true");
  els.modeSplitBtn.setAttribute("aria-pressed", "false");
});
els.modeSplitBtn.addEventListener("click", () => {
  state.clickMode = "split";
  els.modeSeekBtn.setAttribute("aria-pressed", "false");
  els.modeSplitBtn.setAttribute("aria-pressed", "true");
});

for (const cb of [els.toggleBands, els.toggleDropouts, els.toggleRhythm, els.toggleChords, els.toggleContrast]) {
  cb.addEventListener("change", drawTimeline);
}

els.usePlayheadBtn.addEventListener("click", () => {
  const frame = Math.round((els.audioPlayer.currentTime || 0) * state.sampleRate);
  if (frame > 0 && frame < state.totalFrames) {
    runContrastProbe(frame).catch(showError);
  } else {
    runContrastProbe(Math.floor(state.totalFrames / 2)).catch(showError);
  }
});
els.runContrastBtn.addEventListener("click", () => runContrastProbe());
els.contrastWindowSelect.addEventListener("change", () => {
  if (state.splitFrame !== null) runContrastProbe(state.splitFrame);
});

els.inspectorLayerSelect.addEventListener("change", () => {
  state.inspectorLayer = els.inspectorLayerSelect.value;
  state.inspectorCursorStack = [null];
  loadInspectorPage().catch(showError);
});
els.inspectorNextBtn.addEventListener("click", () => {
  if (!state.inspectorNextCursor) return;
  state.inspectorCursorStack.push(state.inspectorNextCursor);
  loadInspectorPage().catch(showError);
});
els.inspectorPrevBtn.addEventListener("click", () => {
  if (state.inspectorCursorStack.length <= 1) return;
  state.inspectorCursorStack.pop();
  loadInspectorPage().catch(showError);
});
els.detailJumpBtn.addEventListener("click", () => {
  if (state.selectedRecord) seekToFrame(state.selectedRecord.start_frame);
});

els.audioPlayer.addEventListener("play", startPlayheadLoop);
els.audioPlayer.addEventListener("timeupdate", drawTimeline);
els.audioSelect.addEventListener("change", suggestOutputName);
els.profileSelect.addEventListener("change", suggestOutputName);
els.signalVersionSelect.addEventListener("change", suggestOutputName);
els.inspectBtn.addEventListener("click", () => openEdition(els.auralSelect.value));
els.refreshBtn.addEventListener("click", () => refreshWorkspaceFiles().catch(showError));
els.buildBtn.addEventListener("click", buildEdition);
els.compareBtn.addEventListener("click", compareEditions);
els.passageSearchBtn.addEventListener("click", searchPassages);
els.scoreExportBtn.addEventListener("click", exportAttachedScore);
els.wsSelect.addEventListener("change", () => {
  state.workspace = els.wsSelect.value;
  refreshWorkspaceFiles().catch(showError);
});
window.addEventListener("resize", () => {
  if (state.inspect) drawTimeline();
});

async function init() {
  try {
    const info = await clasp.info();
    state.workspace = info.default_workspace;
    els.wsSelect.replaceChildren(
      ...info.workspaces.map((ws) => {
        const opt = document.createElement("option");
        opt.value = ws.alias;
        opt.textContent = ws.read_only ? `${ws.alias} (read-only)` : ws.alias;
        return opt;
      }),
    );
    els.wsSelect.value = state.workspace;
    await refreshWorkspaceFiles();
    if (els.auralSelect.value) {
      await openEdition(els.auralSelect.value);
    }
  } catch (err) {
    showError(err);
  }
}

init();
