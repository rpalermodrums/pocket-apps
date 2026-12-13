/* SPDX-License-Identifier: MIT */
import { ClaspClient } from "/clasp/v1/client.mjs";

const clasp = ClaspClient.fromDocument();

const state = {
  workspace: null,
  files: [],
  currentPath: null,
  inspect: null,
  validate: null,
  signalRows: [],
  dropoutRows: [],
  beatRows: [],
  chordRows: [],
  tempo: null,
  cues: [],
  durationSec: 0,
  sampleRate: 44100,
  totalFrames: 0,
};

const els = {
  error: document.getElementById("error-banner"),
  wsSelect: document.getElementById("workspace-select"),
  auralSelect: document.getElementById("aural-select"),
  audioSelect: document.getElementById("audio-select"),
  profileSelect: document.getElementById("profile-select"),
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
  audioStatus: document.getElementById("audio-status"),
  audioPlayer: document.getElementById("audio-player"),
  identityDl: document.getElementById("identity-dl"),
  layersTbody: document.getElementById("layers-tbody"),
  tempoDl: document.getElementById("tempo-dl"),
  cueList: document.getElementById("cue-list"),
  chordsList: document.getElementById("chords-list"),
  compareSelect: document.getElementById("compare-select"),
  compareBtn: document.getElementById("compare-btn"),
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
  const m = Math.floor(sec / 60);
  const s = (sec % 60).toFixed(2).padStart(5, "0");
  return `${m}:${s}`;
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
  const profile = els.profileSelect.value || "signal";
  els.outputName.value = `${stem}-${profile}.aural`;
}

async function queryLayerSafe(path, layer, limit = 100) {
  try {
    const page = await clasp.call("aural_query", { path, layer, start_frame: 0, end_frame: Math.max(1, state.totalFrames), limit }, { workspace: state.workspace });
    return page.rows || [];
  } catch {
    return [];
  }
}

async function findMatchingAudio(inspect) {
  const audioFiles = state.files.filter((f) => f.kind === "audio" && f.playable);
  const targetSha = (inspect.source && inspect.source.sha256) || inspect.source_sha256 || "";
  for (const candidate of audioFiles) {
    try {
      const id = await clasp.call("identify_audio", { path: candidate.path }, { workspace: state.workspace });
      if (id.sha256 === targetSha) {
        return candidate.path;
      }
    } catch {
      // Skip unreadable file
    }
  }
  return null;
}

function drawTimeline() {
  const canvas = els.canvas;
  const rect = canvas.getBoundingClientRect();
  const dpr = window.devicePixelRatio || 1;
  const width = Math.max(300, Math.floor(rect.width));
  const height = 190;
  canvas.width = width * dpr;
  canvas.height = height * dpr;
  const ctx = canvas.getContext("2d");
  ctx.scale(dpr, dpr);

  const styles = getComputedStyle(document.documentElement);
  const bg = styles.getPropertyValue("--surface-alt").trim() || "#efe9dc";
  const ink = styles.getPropertyValue("--ink").trim() || "#17364d";
  const accent = styles.getPropertyValue("--accent").trim() || "#254f70";
  const clay = styles.getPropertyValue("--clay").trim() || "#8b432e";
  const evMeasure = styles.getPropertyValue("--ev-measurement").trim() || "#255a3b";
  const evHyp = styles.getPropertyValue("--ev-hypothesis").trim() || "#8f5c0c";
  const line = styles.getPropertyValue("--line").trim() || "#d6cebe";

  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, width, height);

  const totalFrames = Math.max(1, state.totalFrames);
  const xForFrame = (f) => (f / totalFrames) * width;

  // Low-end dropout regions (top-to-bottom subtle wash)
  ctx.fillStyle = "rgba(139, 67, 46, 0.16)";
  for (const row of state.dropoutRows) {
    const x0 = xForFrame(row.start_frame);
    const x1 = xForFrame(row.end_frame);
    ctx.fillRect(x0, 0, Math.max(2, x1 - x0), height - 34);
  }

  // Spectral energy bars from signal.window
  const rows = state.signalRows;
  if (rows.length > 0) {
    let maxPower = 1e-6;
    for (const r of rows) {
      const p = (r.value && (r.value.mean_square || r.value.rms * r.value.rms)) || 0;
      if (p > maxPower) maxPower = p;
    }
    const bandTop = 18;
    const bandHeight = 110;
    for (const r of rows) {
      const v = r.value || {};
      const x0 = xForFrame(r.start_frame);
      const x1 = xForFrame(r.end_frame);
      const w = Math.max(1.2, x1 - x0 - 0.5);
      const total = Math.sqrt(Math.max(0, v.mean_square || 0) / maxPower);
      const hTotal = Math.min(bandHeight, Math.max(2, total * bandHeight));
      ctx.fillStyle = accent;
      ctx.globalAlpha = 0.72;
      ctx.fillRect(x0, bandTop + bandHeight - hTotal, w, hTotal);

      const low = Math.sqrt(Math.max(0, v.sub_power ?? v.low_power ?? 0) / maxPower);
      const hLow = Math.min(hTotal, low * bandHeight);
      ctx.fillStyle = evMeasure;
      ctx.globalAlpha = 0.85;
      ctx.fillRect(x0, bandTop + bandHeight - hLow, w, hLow);
    }
    ctx.globalAlpha = 1;
  }

  // Beat/attack ticks along the rhythm strip
  ctx.strokeStyle = evHyp;
  ctx.lineWidth = 1;
  for (const b of state.beatRows) {
    const x = xForFrame(b.start_frame);
    ctx.beginPath();
    ctx.moveTo(x, 132);
    ctx.lineTo(x, 148);
    ctx.stroke();
  }

  // Chord region bar at bottom
  ctx.strokeStyle = line;
  ctx.beginPath();
  ctx.moveTo(0, 154);
  ctx.lineTo(width, 154);
  ctx.stroke();

  ctx.font = "11px PocketText, system-ui, sans-serif";
  for (const c of state.chordRows) {
    const x0 = xForFrame(c.start_frame);
    const x1 = xForFrame(c.end_frame);
    const w = x1 - x0;
    ctx.strokeStyle = line;
    ctx.strokeRect(x0, 156, Math.max(1, w), 28);
    if (w > 28) {
      const label = (c.value && (c.value.symbol || c.value.chord || c.value.label)) || "?";
      ctx.fillStyle = ink;
      ctx.fillText(String(label), x0 + 5, 174, w - 8);
    }
  }

  // Playhead cursor
  if (state.durationSec > 0 && !els.audioPlayer.hidden) {
    const cur = els.audioPlayer.currentTime || 0;
    const px = Math.min(width, Math.max(0, (cur / state.durationSec) * width));
    ctx.strokeStyle = clay;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(px, 0);
    ctx.lineTo(px, height);
    ctx.stroke();
  }
}

function seekToSeconds(sec) {
  if (!els.audioPlayer.hidden) {
    els.audioPlayer.currentTime = Math.max(0, Math.min(state.durationSec || sec, sec));
  }
  const frame = Math.round(sec * state.sampleRate);
  els.cursorReadout.textContent = `${fmtSec(sec)} · frame ${frame.toLocaleString()}`;
  drawTimeline();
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

    const populatedLayers = (inspect.layers || []).filter((l) => (l.count || 0) > 0);
    const layerNames = new Set(populatedLayers.map((l) => l.name));
    const [signalRows, dropoutRows, beatRows, chordRows, tempo, cuesRes, matchedAudio] = await Promise.all([
      layerNames.has("signal.window") ? queryLayerSafe(path, "signal.window", 100) : Promise.resolve([]),
      layerNames.has("signal.low_end_dropout") ? queryLayerSafe(path, "signal.low_end_dropout", 100) : Promise.resolve([]),
      layerNames.has("rhythm.beat")
        ? queryLayerSafe(path, "rhythm.beat", 100)
        : layerNames.has("rhythm.attack")
          ? queryLayerSafe(path, "rhythm.attack", 100)
          : Promise.resolve([]),
      layerNames.has("harmony.chord") ? queryLayerSafe(path, "harmony.chord", 100) : Promise.resolve([]),
      clasp.call("aural_tempo_summary", { path }, { workspace: state.workspace }).catch(() => null),
      (state.durationSec >= 16 && layerNames.has("rhythm.phrase") ? clasp.call("aural_cue_candidates", { path, duration_beats: 32, max_candidates: 6 }, { workspace: state.workspace }).catch(() => null) : Promise.resolve(null)),
      findMatchingAudio(inspect),
    ]);

    state.signalRows = signalRows;
    state.dropoutRows = dropoutRows;
    state.beatRows = beatRows;
    state.chordRows = chordRows;
    state.tempo = tempo;
    state.cues = (cuesRes && cuesRes.candidates) || [];

    els.emptyState.hidden = true;
    els.editionView.hidden = false;
    els.editionTitle.textContent = path;
    els.editionSubtitle.textContent = `${fmtSec(state.durationSec)} · ${state.sampleRate.toLocaleString()} Hz · ${srcMeta.channels || "?"} ch · ${state.totalFrames.toLocaleString()} frames`;

    els.editionBadges.replaceChildren(
      pill(validate.valid ? "Validated .aural" : "Validation issue", validate.valid ? "pk-pill-measurement" : "pk-pill-warn"),
      pill(`${populatedLayers.length} populated layers`),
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

    els.layersTbody.replaceChildren(
      ...(populatedLayers.length ? populatedLayers : (inspect.layers || [])).map((layer) => {
        const tr = document.createElement("tr");
        const tdName = document.createElement("td");
        const code = document.createElement("code");
        code.textContent = layer.name;
        tdName.append(code);
        const tdCount = document.createElement("td");
        tdCount.textContent = String(layer.count ?? 0);
        const tdCov = document.createElement("td");
        const cov = (layer.coverage || [])[0];
        tdCov.textContent = cov ? `[${cov.start_frame}, ${cov.end_frame})` : "—";
        tr.append(tdName, tdCount, tdCov);
        return tr;
      }),
    );

    if (tempo) {
      const top = (tempo.grid_hypotheses && tempo.grid_hypotheses[0]) || {};
      const bpm = tempo.recommended_bpm ?? top.bpm;
      setDl(els.tempoDl, [
        ["Recommended BPM", bpm ? `${Number(bpm).toFixed(2)} BPM (hypothesis)` : "Not measured in this profile"],
        ["Drift class", String(top.drift_class || tempo.drift_class || "—")],
        ["Fold warnings", String((tempo.tempo_fold_warnings || []).length)],
        ["Dropouts detected", String(dropoutRows.length)],
      ]);
    } else {
      setDl(els.tempoDl, [
        ["Rhythm analysis", "Not present in this edition (rebuild with 'musical' or 'dj_prep' profile)."],
      ]);
    }

    els.cueList.replaceChildren();
    if (state.cues.length === 0) {
      const p = document.createElement("p");
      p.className = "pk-muted";
      p.textContent = "No cue candidates available for this profile.";
      els.cueList.append(p);
    } else {
      for (const cue of state.cues) {
        const btn = document.createElement("button");
        btn.type = "button";
        btn.className = "lens-cue-btn";
        const sec = cue.start_sec ?? (cue.start_frame ? cue.start_frame / state.sampleRate : 0);
        const strong = document.createElement("strong");
        strong.textContent = `Cue @ ${fmtSec(sec)}`;
        const sub = document.createElement("span");
        sub.className = "pk-muted";
        sub.textContent = `score ${Number(cue.score ?? 0).toFixed(2)}`;
        btn.append(strong, sub);
        btn.addEventListener("click", () => seekToSeconds(sec));
        els.cueList.append(btn);
      }
    }

    els.chordsList.replaceChildren();
    if (chordRows.length === 0) {
      const p = document.createElement("p");
      p.className = "pk-muted";
      p.textContent = "No chord hypotheses stored in this edition (build with the 'musical' profile).";
      els.chordsList.append(p);
    } else {
      for (const row of chordRows.slice(0, 64)) {
        const btn = document.createElement("button");
        btn.type = "button";
        btn.className = "lens-chord-chip";
        const sec = row.start_frame / state.sampleRate;
        const sym = document.createElement("strong");
        sym.textContent = (row.value && (row.value.symbol || row.value.chord || row.value.label)) || "?";
        const time = document.createElement("span");
        time.className = "pk-muted";
        time.textContent = fmtSec(sec);
        btn.append(sym, time);
        btn.addEventListener("click", () => seekToSeconds(sec));
        els.chordsList.append(btn);
      }
    }

    if (matchedAudio) {
      els.audioStatus.textContent = `Exact byte-matched source audio: ${matchedAudio}`;
      els.audioPlayer.src = clasp.mediaUrl(matchedAudio, state.workspace);
      els.audioPlayer.hidden = false;
    } else {
      els.audioStatus.textContent = "Source audio with matching SHA-256 is not in this workspace.";
      els.audioPlayer.removeAttribute("src");
      els.audioPlayer.hidden = true;
    }

    await refreshWorkspaceFiles();
    drawTimeline();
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
  els.buildBtn.disabled = true;
  els.buildBtn.textContent = "Building…";
  try {
    await clasp.call("aural_build", { path: audioPath, output_path: outputPath, profile }, { workspace: state.workspace });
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
  try {
    const diff = await clasp.call(
      "aural_compare_editions",
      { baseline_path: state.currentPath, candidate_path: other, limit: 24 },
      { workspace: state.workspace },
    );
    const pre = document.createElement("pre");
    pre.textContent = JSON.stringify(diff.summary || diff, null, 2);
    els.compareOutput.replaceChildren(pre);
  } catch (err) {
    showError(err);
  } finally {
    els.compareBtn.disabled = false;
  }
}

els.canvas.addEventListener("click", (evt) => {
  if (!state.durationSec) return;
  const rect = els.canvas.getBoundingClientRect();
  const ratio = Math.max(0, Math.min(1, (evt.clientX - rect.left) / rect.width));
  seekToSeconds(ratio * state.durationSec);
});

els.audioPlayer.addEventListener("timeupdate", drawTimeline);
els.audioSelect.addEventListener("change", suggestOutputName);
els.profileSelect.addEventListener("change", suggestOutputName);
els.inspectBtn.addEventListener("click", () => openEdition(els.auralSelect.value));
els.refreshBtn.addEventListener("click", () => refreshWorkspaceFiles().catch(showError));
els.buildBtn.addEventListener("click", buildEdition);
els.compareBtn.addEventListener("click", compareEditions);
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
