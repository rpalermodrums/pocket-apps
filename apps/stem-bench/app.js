/* SPDX-License-Identifier: MIT */
import { ClaspClient } from "/clasp/v1/client.mjs";

const clasp = ClaspClient.fromDocument();

const EQ_PRESETS = {
  vocal: { hpf: 280, lpf: 6500, side: -24, presHz: 1800, presGain: 2.5, suffix: "vocal-eq" },
  sub: { hpf: 30, lpf: 160, side: -18, presHz: 80, presGain: 0, suffix: "sub-eq" },
  tops: { hpf: 2400, lpf: 16000, side: 0, presHz: 6000, presGain: 1.5, suffix: "tops-eq" },
};

const state = {
  workspace: null,
  sourcePath: null,
  sourceMeta: null,
  dspCaps: null,
  outputs: [],
  runSeq: 1,
};

const els = {
  error: document.getElementById("error-banner"),
  readiness: document.getElementById("dsp-readiness"),
  wsSelect: document.getElementById("workspace-select"),
  sourceSelect: document.getElementById("source-select"),
  refreshBtn: document.getElementById("refresh-btn"),
  sourceMeta: document.getElementById("source-meta"),
  sourcePills: document.getElementById("source-pills"),
  sourceAudio: document.getElementById("source-audio"),
  eqCanvas: document.getElementById("eq-canvas"),
  eqHpf: document.getElementById("eq-hpf"),
  eqLpf: document.getElementById("eq-lpf"),
  eqSide: document.getElementById("eq-side"),
  eqPresHz: document.getElementById("eq-pres-hz"),
  eqPresGain: document.getElementById("eq-pres-gain"),
  eqRms: document.getElementById("eq-rms"),
  eqPeak: document.getElementById("eq-peak"),
  eqSubtype: document.getElementById("eq-subtype"),
  eqZeroPhase: document.getElementById("eq-zerophase"),
  eqOutput: document.getElementById("eq-output"),
  runEqBtn: document.getElementById("run-eq-btn"),
  resSr: document.getElementById("res-sr"),
  resProfile: document.getElementById("res-profile"),
  resOutput: document.getElementById("res-output"),
  runResBtn: document.getElementById("run-res-btn"),
  resStatus: document.getElementById("res-status"),
  warpAvailPill: document.getElementById("warp-avail-pill"),
  warpSrcBpm: document.getElementById("warp-src-bpm"),
  warpTgtBpm: document.getElementById("warp-tgt-bpm"),
  warpOutput: document.getElementById("warp-output"),
  runWarpBtn: document.getElementById("run-warp-btn"),
  warpStatus: document.getElementById("warp-status"),
  samPython: document.getElementById("sam-python"),
  samCkpt: document.getElementById("sam-ckpt"),
  samPrompt: document.getElementById("sam-prompt"),
  samOutdir: document.getElementById("sam-outdir"),
  samPolish: document.getElementById("sam-polish"),
  samInspectBtn: document.getElementById("sam-inspect-btn"),
  samRunBtn: document.getElementById("sam-run-btn"),
  samOutput: document.getElementById("sam-output"),
  outputsCount: document.getElementById("outputs-count"),
  outputsEmpty: document.getElementById("outputs-empty"),
  outputsList: document.getElementById("outputs-list"),
};

function pill(text, cls = "") {
  const span = document.createElement("span");
  span.className = cls ? `pk-pill ${cls}` : "pk-pill";
  span.textContent = text;
  return span;
}

function showError(err) {
  els.error.hidden = false;
  els.error.replaceChildren();
  const strong = document.createElement("strong");
  strong.textContent = err.code ? `${err.code}: ${err.message}` : String(err.message || err);
  els.error.append(strong);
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

function baseStem(path) {
  if (!path) return "audio";
  const name = path.split("/").pop() || "audio";
  return name.replace(/\.[^.]+$/, "");
}

function suggestOutputs(eqTag = "carved") {
  const stem = baseStem(state.sourcePath);
  const seq = state.runSeq;
  els.eqOutput.value = `stems/${stem}-${eqTag}-${seq}.wav`;
  els.resOutput.value = `dsp/${stem}-${els.resSr.value}hz-${seq}.wav`;
  els.warpOutput.value = `dsp/${stem}-${Math.round(Number(els.warpTgtBpm.value) || 126)}bpm-${seq}.wav`;
  els.samOutdir.value = `stems/${stem}-sam-${seq}`;
}

function drawEqCurve() {
  const canvas = els.eqCanvas;
  const rect = canvas.getBoundingClientRect();
  const dpr = window.devicePixelRatio || 1;
  const width = Math.max(300, Math.floor(rect.width));
  const height = 140;
  canvas.width = width * dpr;
  canvas.height = height * dpr;
  const ctx = canvas.getContext("2d");
  ctx.scale(dpr, dpr);

  const styles = getComputedStyle(document.documentElement);
  const bg = styles.getPropertyValue("--surface-alt").trim() || "#efe9dc";
  const line = styles.getPropertyValue("--line").trim() || "#d6cebe";
  const ink = styles.getPropertyValue("--ink").trim() || "#17364d";
  const accent = styles.getPropertyValue("--accent").trim() || "#254f70";
  const clay = styles.getPropertyValue("--clay").trim() || "#8b432e";

  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, width, height);

  const fMin = 20;
  const fMax = 20000;
  const logMin = Math.log10(fMin);
  const logMax = Math.log10(fMax);
  const xForHz = (hz) => ((Math.log10(Math.max(fMin, Math.min(fMax, hz))) - logMin) / (logMax - logMin)) * width;
  const yForDb = (db) => height * 0.42 - (db / 36) * (height * 0.72);

  // Frequency gridlines
  ctx.strokeStyle = line;
  ctx.lineWidth = 1;
  ctx.font = "10.5px PocketText, system-ui, sans-serif";
  for (const hz of [50, 100, 250, 500, 1000, 2000, 4000, 8000, 16000]) {
    const x = xForHz(hz);
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, height - 18);
    ctx.stroke();
    ctx.fillStyle = ink;
    ctx.fillText(hz >= 1000 ? `${hz / 1000}k` : String(hz), x + 3, height - 5);
  }
  // 0 dB reference line
  const y0 = yForDb(0);
  ctx.beginPath();
  ctx.moveTo(0, y0);
  ctx.lineTo(width, y0);
  ctx.stroke();

  const hpf = Number(els.eqHpf.value) || 0;
  const lpf = Number(els.eqLpf.value) || 20000;
  const presHz = Number(els.eqPresHz.value) || 1800;
  const presGain = Number(els.eqPresGain.value) || 0;
  const sideDb = Number(els.eqSide.value) || 0;

  // Mid response curve
  ctx.strokeStyle = accent;
  ctx.lineWidth = 2.2;
  ctx.beginPath();
  for (let px = 0; px <= width; px += 2) {
    const hz = 10 ** (logMin + (px / width) * (logMax - logMin));
    let db = 0;
    if (hpf > 10 && hz < hpf) {
      db -= 24 * Math.log2(hpf / hz);
    }
    if (lpf > 50 && hz > lpf) {
      db -= 24 * Math.log2(hz / lpf);
    }
    if (Math.abs(presGain) > 0.01 && presHz > 20) {
      const oct = Math.log2(hz / presHz);
      db += presGain * Math.exp(-(oct * oct) / 0.35);
    }
    const y = Math.max(8, Math.min(height - 20, yForDb(db)));
    if (px === 0) ctx.moveTo(px, y);
    else ctx.lineTo(px, y);
  }
  ctx.stroke();

  // Side attenuation level indicator
  if (sideDb < 0) {
    const ySide = Math.max(8, Math.min(height - 20, yForDb(sideDb)));
    ctx.strokeStyle = clay;
    ctx.setLineDash([5, 4]);
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(0, ySide);
    ctx.lineTo(width, ySide);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.fillStyle = clay;
    ctx.fillText(`Side channel: ${sideDb} dB`, 8, Math.max(14, ySide - 5));
  }
}

function renderOutputs() {
  els.outputsCount.textContent = `${state.outputs.length} output${state.outputs.length === 1 ? "" : "s"}`;
  els.outputsEmpty.hidden = state.outputs.length > 0;
  els.outputsList.replaceChildren(
    ...state.outputs.map((item) => {
      const card = document.createElement("div");
      card.className = "stem-output-card";

      const head = document.createElement("div");
      head.className = "pk-between";
      const title = document.createElement("strong");
      title.textContent = item.label;
      head.append(title, pill(item.profile, "pk-pill-measurement"));

      const meta = document.createElement("span");
      meta.className = "pk-muted mono";
      meta.textContent = item.summary;

      const audio = document.createElement("audio");
      audio.controls = true;
      audio.preload = "metadata";
      audio.src = clasp.mediaUrl(item.outputPath, state.workspace);

      card.append(head, meta, audio);
      return card;
    }),
  );
}

async function inspectSource(path) {
  state.sourcePath = path;
  if (!path) {
    els.sourceMeta.hidden = true;
    return;
  }
  clearError();
  try {
    const meta = await clasp.call("identify_audio", { path }, { workspace: state.workspace });
    state.sourceMeta = meta;
    els.sourceMeta.hidden = false;
    const dur = meta.sample_rate ? (meta.frames / meta.sample_rate).toFixed(2) : "?";
    els.sourcePills.replaceChildren(
      pill(`SHA ${meta.sha256.slice(0, 12)}…`, "pk-pill-measurement"),
      pill(`${meta.sample_rate.toLocaleString()} Hz`),
      pill(`${meta.channels} ch`),
      pill(`${meta.frames.toLocaleString()} frames (${dur}s)`),
    );
    els.sourceAudio.src = clasp.mediaUrl(path, state.workspace);
    suggestOutputs();
  } catch (err) {
    showError(err);
  }
}

async function refreshFiles() {
  clearError();
  const listing = await clasp.listFiles({ workspace: state.workspace, kind: "audio", maxDepth: 3, limit: 300 });
  const files = listing.entries || [];
  els.sourceSelect.replaceChildren();
  if (files.length === 0) {
    const opt = document.createElement("option");
    opt.value = "";
    opt.textContent = "Add a .wav or .flac file to your workspace";
    els.sourceSelect.append(opt);
    els.sourceMeta.hidden = true;
    return;
  }
  for (const f of files) {
    const opt = document.createElement("option");
    opt.value = f.path;
    opt.textContent = f.path;
    els.sourceSelect.append(opt);
  }
  const chosen = files.some((f) => f.path === state.sourcePath) ? state.sourcePath : files[0].path;
  els.sourceSelect.value = chosen;
  await inspectSource(chosen);
}

async function loadDspCapabilities() {
  try {
    const caps = await clasp.call("inspect_dsp_capabilities", {}, { workspace: state.workspace });
    state.dspCaps = caps;
    const profiles = caps.profiles || {};
    const pills = [pill("stem_extract_eq: ready", "pk-pill-measurement")];
    for (const [name, info] of Object.entries(profiles)) {
      const short = name.split("/")[0];
      const ok = Boolean(info && info.available);
      pills.push(pill(`${short}: ${ok ? "ready" : "optional"}`, ok ? "pk-pill-measurement" : ""));
    }
    els.readiness.replaceChildren(...pills);

    const rbAvail = Boolean(profiles["librubberband_mixed_formant/v1"] && profiles["librubberband_mixed_formant/v1"].available);
    els.warpAvailPill.textContent = rbAvail ? "librubberband ready" : "ffmpeg librubberband unavailable";
    els.warpAvailPill.className = rbAvail ? "pk-pill pk-pill-measurement" : "pk-pill pk-pill-warn";
    els.runWarpBtn.disabled = !rbAvail;

    const soxrAvail = Boolean(profiles["libsoxr_28bit/v1"] && profiles["libsoxr_28bit/v1"].available);
    const soxrOpt = els.resProfile.querySelector('option[value="libsoxr_28bit/v1"]');
    if (soxrOpt) {
      soxrOpt.disabled = !soxrAvail;
      if (!soxrAvail) els.resProfile.value = "catmull_rom_cubic/v1";
    }
  } catch (err) {
    showError(err);
  }
}

async function runEqCarve() {
  clearError();
  if (!state.sourcePath) return;
  const outputPath = els.eqOutput.value.trim();
  if (!outputPath) {
    showError({ code: "invalid_arguments", message: "Enter a new output WAV path." });
    return;
  }
  const args = {
    source_path: state.sourcePath,
    output_path: outputPath,
    hpf_hz: Number(els.eqHpf.value) > 0 ? Number(els.eqHpf.value) : null,
    lpf_hz: Number(els.eqLpf.value) > 0 ? Number(els.eqLpf.value) : null,
    side_attenuation_db: Number(els.eqSide.value),
    presence_hz: Number(els.eqPresGain.value) !== 0 ? Number(els.eqPresHz.value) : null,
    presence_gain_db: Number(els.eqPresGain.value),
    zero_phase: els.eqZeroPhase.checked,
    target_rms_dbfs: els.eqRms.value.trim() === "" ? null : Number(els.eqRms.value),
    peak_ceiling_dbfs: Number(els.eqPeak.value),
    subtype: els.eqSubtype.value,
  };
  els.runEqBtn.disabled = true;
  els.runEqBtn.textContent = "Carving…";
  try {
    const rec = await clasp.call("stem_extract_eq", args, { workspace: state.workspace });
    const m = rec.measurements || {};
    state.outputs.unshift({
      label: outputPath,
      outputPath,
      profile: "stem_extract_eq",
      summary: `peak ${Number(m.peak_dbfs ?? 0).toFixed(2)} dBFS · RMS ${Number(m.rms_dbfs ?? 0).toFixed(2)} dBFS · corr ${Number(m.stereo_correlation ?? 0).toFixed(2)}`,
    });
    state.runSeq += 1;
    suggestOutputs();
    renderOutputs();
  } catch (err) {
    showError(err);
  } finally {
    els.runEqBtn.disabled = false;
    els.runEqBtn.textContent = "Extract Carved Stem";
  }
}

async function runResample() {
  clearError();
  if (!state.sourcePath) return;
  const outputPath = els.resOutput.value.trim();
  const targetSr = Number(els.resSr.value);
  const profile = els.resProfile.value;
  els.runResBtn.disabled = true;
  els.resStatus.textContent = "Resampling…";
  try {
    const rec = await clasp.call(
      "resample_audio",
      { input_path: state.sourcePath, output_path: outputPath, target_sr: targetSr, profile },
      { workspace: state.workspace },
    );
    state.outputs.unshift({
      label: outputPath,
      outputPath,
      profile,
      summary: `${rec.sample_rate_in} → ${rec.sample_rate_out} Hz · ${Number(rec.frames_out || 0).toLocaleString()} frames`,
    });
    state.runSeq += 1;
    suggestOutputs();
    renderOutputs();
    els.resStatus.textContent = "Done.";
  } catch (err) {
    showError(err);
    els.resStatus.textContent = "Refused.";
  } finally {
    els.runResBtn.disabled = false;
  }
}

async function runWarp() {
  clearError();
  if (!state.sourcePath) return;
  const outputPath = els.warpOutput.value.trim();
  const srcBpm = Number(els.warpSrcBpm.value);
  const targetBpm = Number(els.warpTgtBpm.value);
  els.runWarpBtn.disabled = true;
  els.warpStatus.textContent = "Warping…";
  try {
    const rec = await clasp.call(
      "warp_audio",
      {
        input_path: state.sourcePath,
        output_path: outputPath,
        src_bpm: srcBpm,
        target_bpm: targetBpm,
        profile: "librubberband_mixed_formant/v1",
      },
      { workspace: state.workspace },
    );
    state.outputs.unshift({
      label: outputPath,
      outputPath,
      profile: "librubberband_mixed_formant/v1",
      summary: `${srcBpm} → ${targetBpm} BPM (ratio ${Number(rec.tempo_ratio ?? targetBpm / srcBpm).toFixed(3)})`,
    });
    state.runSeq += 1;
    suggestOutputs();
    renderOutputs();
    els.warpStatus.textContent = "Done.";
  } catch (err) {
    showError(err);
    els.warpStatus.textContent = "Refused.";
  } finally {
    els.runWarpBtn.disabled = false;
  }
}

async function runSamInspect() {
  clearError();
  els.samInspectBtn.disabled = true;
  try {
    const res = await clasp.call(
      "stem_model_inspect",
      { executable_path: els.samPython.value.trim(), checkpoint_path: els.samCkpt.value.trim() },
      { workspace: state.workspace },
    );
    els.samOutput.hidden = false;
    els.samOutput.textContent = JSON.stringify(res, null, 2);
  } catch (err) {
    showError(err);
  } finally {
    els.samInspectBtn.disabled = false;
  }
}

async function runSamSeparate() {
  clearError();
  if (!state.sourcePath) return;
  els.samRunBtn.disabled = true;
  try {
    const res = await clasp.call(
      "stem_separate_sam",
      {
        source_path: state.sourcePath,
        output_dir: els.samOutdir.value.trim(),
        prompt: els.samPrompt.value.trim(),
        executable_path: els.samPython.value.trim(),
        checkpoint_path: els.samCkpt.value.trim(),
        trim_and_polish: els.samPolish.checked,
      },
      { workspace: state.workspace },
    );
    els.samOutput.hidden = false;
    els.samOutput.textContent = JSON.stringify(res, null, 2);
  } catch (err) {
    showError(err);
  } finally {
    els.samRunBtn.disabled = false;
  }
}

// Tabs
for (const tab of document.querySelectorAll(".stem-tab")) {
  tab.addEventListener("click", () => {
    for (const t of document.querySelectorAll(".stem-tab")) {
      t.setAttribute("aria-selected", String(t === tab));
    }
    for (const panel of document.querySelectorAll(".stem-tabpanel")) {
      panel.hidden = panel.id !== tab.dataset.panel;
    }
    if (tab.dataset.panel === "panel-eq") drawEqCurve();
  });
}

// Presets
for (const btn of document.querySelectorAll("[data-eq-preset]")) {
  btn.addEventListener("click", () => {
    const p = EQ_PRESETS[btn.dataset.eqPreset];
    if (!p) return;
    els.eqHpf.value = String(p.hpf);
    els.eqLpf.value = String(p.lpf);
    els.eqSide.value = String(p.side);
    els.eqPresHz.value = String(p.presHz);
    els.eqPresGain.value = String(p.presGain);
    suggestOutputs(p.suffix);
    drawEqCurve();
  });
}

for (const input of [els.eqHpf, els.eqLpf, els.eqSide, els.eqPresHz, els.eqPresGain]) {
  input.addEventListener("input", drawEqCurve);
}

els.sourceSelect.addEventListener("change", () => inspectSource(els.sourceSelect.value));
els.resSr.addEventListener("change", () => suggestOutputs());
els.warpTgtBpm.addEventListener("input", () => suggestOutputs());
els.refreshBtn.addEventListener("click", () => refreshFiles().catch(showError));
els.runEqBtn.addEventListener("click", runEqCarve);
els.runResBtn.addEventListener("click", runResample);
els.runWarpBtn.addEventListener("click", runWarp);
els.samInspectBtn.addEventListener("click", runSamInspect);
els.samRunBtn.addEventListener("click", runSamSeparate);
els.wsSelect.addEventListener("change", () => {
  state.workspace = els.wsSelect.value;
  refreshFiles().catch(showError);
});
window.addEventListener("resize", drawEqCurve);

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
    await Promise.all([loadDspCapabilities(), refreshFiles()]);
    drawEqCurve();
  } catch (err) {
    showError(err);
  }
}

init();
