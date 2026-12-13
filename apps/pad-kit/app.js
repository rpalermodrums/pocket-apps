/* SPDX-License-Identifier: MIT */
import { ClaspClient } from "/clasp/v1/client.mjs";

const clasp = ClaspClient.fromDocument();

const ZONE_COLORS = [
  "rgba(37, 79, 112, 0.28)",
  "rgba(139, 67, 46, 0.28)",
  "rgba(37, 90, 59, 0.28)",
  "rgba(143, 92, 12, 0.28)",
  "rgba(91, 59, 117, 0.28)",
  "rgba(27, 92, 105, 0.28)",
  "rgba(156, 195, 228, 0.26)",
  "rgba(238, 169, 141, 0.26)",
];

const state = {
  workspace: null,
  sourcePath: null,
  sourceMeta: null,
  audioCtx: null,
  audioBuffer: null,
  zones: [],
  selectedZoneIdx: 0,
  steps: new Set(), // "zoneIdx:stepIdx"
  materialHandle: null,
  revisionSha: null,
  parentSha: null,
  exportSeq: 1,
};

const els = {
  error: document.getElementById("error-banner"),
  wsSelect: document.getElementById("workspace-select"),
  sourceSelect: document.getElementById("source-select"),
  storeRoot: document.getElementById("store-root"),
  refreshBtn: document.getElementById("refresh-btn"),
  sourcePills: document.getElementById("source-pills"),
  waveCanvas: document.getElementById("wave-canvas"),
  waveReadout: document.getElementById("wave-readout"),
  padGrid: document.getElementById("pad-grid"),
  selectedZonePill: document.getElementById("selected-zone-pill"),
  zoneStart: document.getElementById("zone-start"),
  zoneEnd: document.getElementById("zone-end"),
  zoneKey: document.getElementById("zone-key"),
  zonePlayback: document.getElementById("zone-playback"),
  zoneDuration: document.getElementById("zone-duration"),
  auditionZoneBtn: document.getElementById("audition-zone-btn"),
  patternBpm: document.getElementById("pattern-bpm"),
  playPatternBtn: document.getElementById("play-pattern-btn"),
  clearPatternBtn: document.getElementById("clear-pattern-btn"),
  seqGrid: document.getElementById("seq-grid"),
  authorName: document.getElementById("author-name"),
  exportDir: document.getElementById("export-dir"),
  saveMatBtn: document.getElementById("save-mat-btn"),
  shiftBtn: document.getElementById("shift-btn"),
  exportBtn: document.getElementById("export-btn"),
  actionStatus: document.getElementById("action-status"),
  lineageDl: document.getElementById("lineage-dl"),
  exportedZones: document.getElementById("exported-zones"),
};

function gcd(a, b) {
  let x = Math.abs(a);
  let y = Math.abs(b);
  while (y !== 0) {
    const t = x % y;
    x = y;
    y = t;
  }
  return x || 1;
}

function frac(n, d) {
  const g = gcd(n, d);
  return { n: n / g, d: d / g };
}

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

function midiNoteName(key) {
  const names = ["C", "C#", "D", "Eb", "E", "F", "F#", "G", "Ab", "A", "Bb", "B"];
  return `${names[key % 12]}${Math.floor(key / 12) - 1}`;
}

function ensureAudioContext() {
  if (!state.audioCtx) {
    const Ctor = window.AudioContext || window.webkitAudioContext;
    if (Ctor) state.audioCtx = new Ctor();
  }
  if (state.audioCtx && state.audioCtx.state === "suspended") {
    state.audioCtx.resume().catch(() => {});
  }
  return state.audioCtx;
}

function auditionZone(idx, whenOffsetSec = 0) {
  const z = state.zones[idx];
  const ctx = ensureAudioContext();
  if (!z || !ctx || !state.audioBuffer || !state.sourceMeta) return;
  const sr = state.sourceMeta.sample_rate;
  const startSec = z.start_frame / sr;
  const durSec = Math.max(0.01, (z.end_frame - z.start_frame) / sr);
  const src = ctx.createBufferSource();
  src.buffer = state.audioBuffer;
  src.connect(ctx.destination);
  src.start(ctx.currentTime + whenOffsetSec, startSec, durSec);

  const btn = els.padGrid.querySelector(`[data-pad-idx="${idx}"]`);
  if (btn && whenOffsetSec === 0) {
    btn.classList.add("is-firing");
    setTimeout(() => btn.classList.remove("is-firing"), 130);
  }
}

function buildEqualSlices(count) {
  if (!state.sourceMeta) return;
  const total = state.sourceMeta.frames;
  const sliceLen = Math.max(1, Math.floor(total / count));
  state.zones = [];
  for (let i = 0; i < count; i += 1) {
    const start = i * sliceLen;
    const end = i === count - 1 ? total : Math.min(total, (i + 1) * sliceLen);
    if (end > start) {
      state.zones.push({
        id: `zone-${i}`,
        start_frame: start,
        end_frame: end,
        key: 36 + i,
        playback: "one_shot",
      });
    }
  }
  state.selectedZoneIdx = 0;
  // Seed a clean rhythmic starter pattern across the first 4 pads (step 0, 4, 8, 12)
  state.steps.clear();
  for (let s = 0; s < 16; s += 4) {
    const zIdx = (s / 4) % state.zones.length;
    state.steps.add(`${zIdx}:${s}`);
  }
  renderAll();
}

function drawWaveform() {
  const canvas = els.waveCanvas;
  const rect = canvas.getBoundingClientRect();
  const dpr = window.devicePixelRatio || 1;
  const width = Math.max(300, Math.floor(rect.width));
  const height = 170;
  canvas.width = width * dpr;
  canvas.height = height * dpr;
  const ctx = canvas.getContext("2d");
  ctx.scale(dpr, dpr);

  const styles = getComputedStyle(document.documentElement);
  const bg = styles.getPropertyValue("--surface-alt").trim() || "#efe9dc";
  const ink = styles.getPropertyValue("--ink").trim() || "#17364d";
  const accent = styles.getPropertyValue("--accent").trim() || "#254f70";
  const clay = styles.getPropertyValue("--clay").trim() || "#8b432e";
  const line = styles.getPropertyValue("--line").trim() || "#d6cebe";

  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, width, height);

  if (!state.sourceMeta) return;
  const total = Math.max(1, state.sourceMeta.frames);

  // Draw zone regions
  ctx.font = "11px PocketText, system-ui, sans-serif";
  state.zones.forEach((z, idx) => {
    const x0 = (z.start_frame / total) * width;
    const x1 = (z.end_frame / total) * width;
    ctx.fillStyle = ZONE_COLORS[idx % ZONE_COLORS.length];
    ctx.fillRect(x0, 0, Math.max(2, x1 - x0), height);
    ctx.strokeStyle = idx === state.selectedZoneIdx ? clay : line;
    ctx.lineWidth = idx === state.selectedZoneIdx ? 2 : 1;
    ctx.strokeRect(x0 + 0.5, 0.5, Math.max(1, x1 - x0 - 1), height - 1);
    ctx.fillStyle = ink;
    ctx.fillText(`P${idx + 1}`, x0 + 5, 15);
  });

  // Draw waveform peaks from decoded buffer
  if (state.audioBuffer) {
    const data = state.audioBuffer.getChannelData(0);
    const step = Math.max(1, Math.floor(data.length / width));
    const midY = height * 0.54;
    const amp = height * 0.36;
    ctx.strokeStyle = accent;
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    for (let px = 0; px < width; px += 1) {
      const start = Math.floor((px / width) * data.length);
      let lo = 1.0;
      let hi = -1.0;
      const end = Math.min(data.length, start + step);
      for (let i = start; i < end; i += 1) {
        const v = data[i];
        if (v < lo) lo = v;
        if (v > hi) hi = v;
      }
      ctx.moveTo(px + 0.5, midY - hi * amp);
      ctx.lineTo(px + 0.5, midY - lo * amp);
    }
    ctx.stroke();
  }
}

function renderPadBank() {
  els.padGrid.replaceChildren(
    ...state.zones.map((z, idx) => {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "pad-tile";
      btn.dataset.padIdx = String(idx);
      btn.setAttribute("aria-pressed", String(idx === state.selectedZoneIdx));
      const title = document.createElement("strong");
      title.textContent = `Pad ${idx + 1} · ${midiNoteName(z.key)}`;
      const frames = document.createElement("span");
      frames.className = "mono";
      frames.textContent = `[${z.start_frame}, ${z.end_frame})`;
      btn.append(title, frames);
      btn.addEventListener("click", () => {
        state.selectedZoneIdx = idx;
        renderPadBank();
        syncZoneForm();
        drawWaveform();
        auditionZone(idx);
      });
      return btn;
    }),
  );
}

function syncZoneForm() {
  const z = state.zones[state.selectedZoneIdx];
  if (!z || !state.sourceMeta) return;
  els.selectedZonePill.textContent = `${z.id} (Pad ${state.selectedZoneIdx + 1})`;
  els.zoneStart.max = String(state.sourceMeta.frames - 1);
  els.zoneEnd.max = String(state.sourceMeta.frames);
  els.zoneStart.value = String(z.start_frame);
  els.zoneEnd.value = String(z.end_frame);
  els.zoneKey.value = String(z.key);
  els.zonePlayback.value = z.playback;
  const ms = ((z.end_frame - z.start_frame) / state.sourceMeta.sample_rate) * 1000;
  els.zoneDuration.textContent = `${(z.end_frame - z.start_frame).toLocaleString()} frames (${ms.toFixed(1)} ms)`;
}

function renderSequencer() {
  els.seqGrid.replaceChildren(
    ...state.zones.map((z, zIdx) => {
      const row = document.createElement("div");
      row.className = "pad-seq-row";
      const label = document.createElement("span");
      label.className = "pad-seq-label";
      label.textContent = `Pad ${zIdx + 1} (${midiNoteName(z.key)})`;
      row.append(label);

      for (let s = 0; s < 16; s += 1) {
        const key = `${zIdx}:${s}`;
        const btn = document.createElement("button");
        btn.type = "button";
        btn.className = s % 4 === 0 ? "pad-step is-beat" : "pad-step";
        btn.setAttribute("aria-pressed", String(state.steps.has(key)));
        btn.setAttribute("aria-label", `Pad ${zIdx + 1} step ${s + 1}`);
        btn.addEventListener("click", () => {
          if (state.steps.has(key)) state.steps.delete(key);
          else state.steps.add(key);
          btn.setAttribute("aria-pressed", String(state.steps.has(key)));
        });
        row.append(btn);
      }
      return row;
    }),
  );
}

function renderLineage() {
  els.lineageDl.replaceChildren();
  const pairs = [
    ["Material revision", state.revisionSha ? state.revisionSha.slice(0, 16) + "…" : "Not saved yet"],
    ["Parent revision", state.parentSha ? state.parentSha.slice(0, 16) + "…" : "None (root revision)"],
    ["Store root", els.storeRoot.value.trim() || "pad-kit-store"],
    ["Active triggers", String(state.steps.size)],
  ];
  for (const [k, v] of pairs) {
    const dt = document.createElement("dt");
    dt.textContent = k;
    const dd = document.createElement("dd");
    dd.className = "mono";
    dd.textContent = v;
    els.lineageDl.append(dt, dd);
  }
}

function renderAll() {
  drawWaveform();
  renderPadBank();
  syncZoneForm();
  renderSequencer();
  renderLineage();
}

function buildPatternPayload() {
  const bpm = Math.max(40, Math.min(240, Math.round(Number(els.patternBpm.value) || 120)));
  const triggers = [];
  const sorted = Array.from(state.steps)
    .map((k) => k.split(":").map(Number))
    .sort((a, b) => a[1] - b[1] || a[0] - b[0]);
  sorted.forEach(([zIdx, stepIdx], idx) => {
    const z = state.zones[zIdx];
    if (!z) return;
    triggers.push({
      id: `t-${idx}`,
      zone_id: z.id,
      onset_qn: frac(stepIdx, 4),
      duration_qn: frac(1, 4),
      velocity: stepIdx % 4 === 0 ? 104 : 84,
    });
  });
  return { length_qn: 4, tempo_bpm: bpm, triggers };
}

async function saveMaterialRevision() {
  clearError();
  if (!state.sourcePath || !state.sourceMeta || state.zones.length === 0) return;
  const storeRoot = els.storeRoot.value.trim() || "pad-kit-store";
  const author = els.authorName.value.trim() || "Producer";
  const pattern = buildPatternPayload();
  if (pattern.triggers.length === 0) {
    showError({ code: "invalid_arguments", message: "Toggle at least one step in the trigger pattern before saving." });
    return;
  }

  els.saveMatBtn.disabled = true;
  els.actionStatus.textContent = "Writing immutable sample-material revision…";
  try {
    const res = await clasp.call(
      "sample_material_create",
      {
        store_root: storeRoot,
        request_id: clasp.newRequestId("kit"),
        sources: [{ id: "source", path: state.sourcePath, sha256: state.sourceMeta.sha256 }],
        zones: state.zones.map((z) => ({
          id: z.id,
          source_id: "source",
          start_frame: z.start_frame,
          end_frame: z.end_frame,
        })),
        bindings: state.zones.map((z) => ({
          zone_id: z.id,
          key: z.key,
          channel: 10,
          playback: z.playback,
          choke_group: null,
          retrigger: "restart",
          velocity: "fixed",
        })),
        pattern,
        attribution: { actor: author },
      },
      { workspace: state.workspace },
    );
    state.materialHandle = res.artifacts.material;
    const queried = await clasp.call(
      "sample_material_query",
      { material: state.materialHandle, store_root: storeRoot },
      { workspace: state.workspace },
    );
    const rec = queried.sample_material || {};
    state.revisionSha = rec.revision_sha256 || state.materialHandle.sha256;
    state.parentSha = rec.parent_revision || null;
    els.shiftBtn.disabled = false;
    els.exportBtn.disabled = false;
    els.actionStatus.textContent = `Saved immutable revision ${state.revisionSha.slice(0, 12)}…`;
    renderLineage();
  } catch (err) {
    showError(err);
    els.actionStatus.textContent = "Refused — inspect error above.";
  } finally {
    els.saveMatBtn.disabled = false;
  }
}

async function shiftPatternRight() {
  clearError();
  if (!state.materialHandle || !state.revisionSha) return;
  const storeRoot = els.storeRoot.value.trim() || "pad-kit-store";
  const author = els.authorName.value.trim() || "Producer";
  els.shiftBtn.disabled = true;
  try {
    const queried = await clasp.call(
      "sample_material_query",
      { material: state.materialHandle, store_root: storeRoot },
      { workspace: state.workspace },
    );
    const triggers = (queried.sample_material.pattern && queried.sample_material.pattern.triggers) || [];
    const shiftable = triggers.filter((t) => t.onset_qn.n / t.onset_qn.d + 0.25 <= 3.75).map((t) => t.id);
    if (shiftable.length === 0) {
      showError({ code: "invalid_request", message: "No triggers have room to shift +1/16 QN without exceeding bar length." });
      return;
    }
    const res = await clasp.call(
      "sample_material_transform",
      {
        material: state.materialHandle,
        store_root: storeRoot,
        request_id: clasp.newRequestId("shift"),
        expected_revision: state.revisionSha,
        operations: [{ kind: "shift", trigger_ids: shiftable, amount_qn: { n: 1, d: 4 } }],
        attribution: { actor: author },
      },
      { workspace: state.workspace },
    );
    state.materialHandle = res.artifacts.material;
    const after = await clasp.call(
      "sample_material_query",
      { material: state.materialHandle, store_root: storeRoot },
      { workspace: state.workspace },
    );
    state.parentSha = after.sample_material.parent_revision;
    state.revisionSha = after.sample_material.revision_sha256;
    els.actionStatus.textContent = `Transformed into child revision ${state.revisionSha.slice(0, 12)}… (parent preserved).`;
    renderLineage();
  } catch (err) {
    showError(err);
  } finally {
    els.shiftBtn.disabled = false;
  }
}

async function exportPlayablePackage() {
  clearError();
  if (!state.materialHandle) return;
  const storeRoot = els.storeRoot.value.trim() || "pad-kit-store";
  const outDir = els.exportDir.value.trim() || `exports/pad-kit-${state.exportSeq}`;
  els.exportBtn.disabled = true;
  els.actionStatus.textContent = "Exporting bit-exact sample zones & triggers.mid…";
  try {
    const res = await clasp.call(
      "playable_export",
      {
        material: state.materialHandle,
        store_root: storeRoot,
        request_id: clasp.newRequestId("export"),
        output_dir: outDir,
        receiver_profile: { kind: "ableton_drum_rack_manual", host_version: "12.4.7" },
      },
      { workspace: state.workspace },
    );
    state.exportSeq += 1;
    els.exportDir.value = `exports/pad-kit-${state.exportSeq}`;
    els.actionStatus.textContent = `Exported self-contained package to ${outDir} (audio_sample_changes: false).`;

    const cleanOut = outDir.replace(/\/+$/, "");
    els.exportedZones.replaceChildren(
      ...state.zones.map((z, idx) => {
        const div = document.createElement("div");
        div.className = "pad-exported-item";
        const label = document.createElement("span");
        label.className = "mono pk-muted";
        label.textContent = `${cleanOut}/media/zone-${idx + 1}.wav · key ${z.key} (${midiNoteName(z.key)})`;
        const audio = document.createElement("audio");
        audio.controls = true;
        audio.preload = "metadata";
        audio.src = clasp.mediaUrl(`${cleanOut}/media/zone-${idx + 1}.wav`, state.workspace);
        div.append(label, audio);
        return div;
      }),
    );
    if (res.coverage && res.coverage.native_playability) {
      document.getElementById("native-badge").textContent = `native_playability: ${res.coverage.native_playability}`;
    }
  } catch (err) {
    showError(err);
  } finally {
    els.exportBtn.disabled = false;
  }
}

async function loadSource(path) {
  state.sourcePath = path;
  state.materialHandle = null;
  state.revisionSha = null;
  state.parentSha = null;
  els.shiftBtn.disabled = true;
  els.exportBtn.disabled = true;
  els.exportedZones.replaceChildren();
  if (!path) return;

  clearError();
  try {
    const meta = await clasp.call("identify_audio", { path }, { workspace: state.workspace });
    state.sourceMeta = meta;
    const dur = meta.sample_rate ? (meta.frames / meta.sample_rate).toFixed(2) : "?";
    els.sourcePills.replaceChildren(
      pill(`SHA ${meta.sha256.slice(0, 12)}…`, "pk-pill-measurement"),
      pill(`${meta.sample_rate.toLocaleString()} Hz`),
      pill(`${meta.channels} ch`),
      pill(`${meta.frames.toLocaleString()} frames (${dur}s)`),
    );

    // Fetch exact WAV bytes for waveform visualization & instant browser pad auditioning
    const resp = await fetch(clasp.mediaUrl(path, state.workspace), { cache: "no-store", credentials: "same-origin" });
    if (resp.ok) {
      const arrayBuf = await resp.arrayBuffer();
      const ctx = ensureAudioContext();
      if (ctx) {
        state.audioBuffer = await ctx.decodeAudioData(arrayBuf.slice(0));
      }
    }
    buildEqualSlices(4);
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
    opt.textContent = "Add a .wav or .flac recording to your workspace";
    els.sourceSelect.append(opt);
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
  await loadSource(chosen);
}

// Waveform click: set selected zone start_frame (or Shift+Click for end_frame)
els.waveCanvas.addEventListener("click", (evt) => {
  const z = state.zones[state.selectedZoneIdx];
  if (!z || !state.sourceMeta) return;
  const rect = els.waveCanvas.getBoundingClientRect();
  const ratio = Math.max(0, Math.min(1, (evt.clientX - rect.left) / rect.width));
  const frame = Math.round(ratio * state.sourceMeta.frames);
  if (evt.shiftKey) {
    if (frame > z.start_frame) z.end_frame = Math.min(state.sourceMeta.frames, frame);
  } else {
    if (frame < z.end_frame) z.start_frame = Math.max(0, frame);
  }
  els.waveReadout.textContent = `${z.id}: [${z.start_frame.toLocaleString()}, ${z.end_frame.toLocaleString()})`;
  renderPadBank();
  syncZoneForm();
  drawWaveform();
});

for (const input of [els.zoneStart, els.zoneEnd, els.zoneKey, els.zonePlayback]) {
  input.addEventListener("change", () => {
    const z = state.zones[state.selectedZoneIdx];
    if (!z || !state.sourceMeta) return;
    const start = Math.max(0, Math.min(state.sourceMeta.frames - 1, Math.round(Number(els.zoneStart.value) || 0)));
    const end = Math.max(start + 1, Math.min(state.sourceMeta.frames, Math.round(Number(els.zoneEnd.value) || start + 1)));
    z.start_frame = start;
    z.end_frame = end;
    z.key = Math.max(0, Math.min(127, Math.round(Number(els.zoneKey.value) || 36)));
    z.playback = els.zonePlayback.value;
    renderAll();
  });
}

for (const btn of document.querySelectorAll("[data-slice-count]")) {
  btn.addEventListener("click", () => buildEqualSlices(Number(btn.dataset.sliceCount)));
}

els.auditionZoneBtn.addEventListener("click", () => auditionZone(state.selectedZoneIdx));

els.playPatternBtn.addEventListener("click", () => {
  const bpm = Math.max(40, Math.min(240, Number(els.patternBpm.value) || 120));
  const stepSec = 60 / bpm / 4;
  for (const key of state.steps) {
    const [zIdx, stepIdx] = key.split(":").map(Number);
    auditionZone(zIdx, stepIdx * stepSec);
  }
});

els.clearPatternBtn.addEventListener("click", () => {
  state.steps.clear();
  renderSequencer();
  renderLineage();
});

els.saveMatBtn.addEventListener("click", saveMaterialRevision);
els.shiftBtn.addEventListener("click", shiftPatternRight);
els.exportBtn.addEventListener("click", exportPlayablePackage);
els.sourceSelect.addEventListener("change", () => loadSource(els.sourceSelect.value));
els.refreshBtn.addEventListener("click", () => refreshFiles().catch(showError));
els.wsSelect.addEventListener("change", () => {
  state.workspace = els.wsSelect.value;
  refreshFiles().catch(showError);
});

window.addEventListener("keydown", (evt) => {
  if (evt.target && ["INPUT", "TEXTAREA", "SELECT"].includes(evt.target.tagName)) return;
  const num = Number(evt.key);
  if (num >= 1 && num <= state.zones.length) {
    state.selectedZoneIdx = num - 1;
    renderPadBank();
    syncZoneForm();
    drawWaveform();
    auditionZone(num - 1);
  }
});

window.addEventListener("resize", () => {
  if (state.sourceMeta) drawWaveform();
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
    await refreshFiles();
  } catch (err) {
    showError(err);
  }
}

init();
