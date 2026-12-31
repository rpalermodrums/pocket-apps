/* SPDX-License-Identifier: MIT */
import { ClaspClient } from "/clasp/v1/client.mjs";
import { parsePadKitQuery } from "./query.mjs";

const clasp = ClaspClient.fromDocument();

const ZONE_COLORS = [
  "rgba(37, 79, 112, 0.28)",
  "rgba(139, 67, 46, 0.28)",
  "rgba(37, 90, 59, 0.28)",
  "rgba(143, 92, 12, 0.28)",
  "rgba(91, 59, 117, 0.28)",
  "rgba(27, 92, 105, 0.28)",
  "rgba(156, 195, 228, 0.28)",
  "rgba(217, 138, 107, 0.28)",
];

const EXTRA_KEYS = ["q", "w", "e", "r", "t", "y", "u", "i"];
const VEL_CYCLE = [0, 96, 120, 60]; // Off -> Normal -> Accent -> Ghost

const state = {
  workspace: null,
  sourcePath: null,
  sourceMeta: null,
  audioCtx: null,
  audioBuffer: null,
  activeChokeNodes: new Map(), // chokeGroup -> Set<AudioBufferSourceNode>
  activePadNodes: new Map(), // zoneIdx -> AudioBufferSourceNode
  zones: [],
  nextZoneNum: 0,
  selectedZoneIdx: 0,
  // Waveform zoom viewport [viewStart, viewEnd)
  waveZoom: 1,
  viewStart: 0,
  viewEnd: 1,
  dragMode: null, // "start" | "end" | null
  // Attack hypotheses from audio_hypotheses (strictly separate from authored zones)
  attacks: [],
  // Sequencer state
  subdiv: 16, // 16 (16th) or 12 (triplet)
  steps: new Map(), // "zoneIdx:stepIdx" -> velocity (60 | 96 | 120)
  loopTimer: null,
  loopStep: -1,
  // Immutable revision store state
  materialHandle: null,
  revisionSha: null,
  parentSha: null,
  history: [], // [{ index, op, handle, sha, parentSha, triggerCount }]
  exportSeq: 1,
};

const els = {
  error: document.getElementById("error-banner"),
  wsSelect: document.getElementById("workspace-select"),
  sourceSelect: document.getElementById("source-select"),
  storeRoot: document.getElementById("store-root"),
  refreshBtn: document.getElementById("refresh-btn"),
  sourcePills: document.getElementById("source-pills"),
  addZoneBtn: document.getElementById("add-zone-btn"),
  splitZoneBtn: document.getElementById("split-zone-btn"),
  deleteZoneBtn: document.getElementById("delete-zone-btn"),
  wavePanLeft: document.getElementById("wave-pan-left"),
  wavePanRight: document.getElementById("wave-pan-right"),
  waveCanvas: document.getElementById("wave-canvas"),
  waveReadout: document.getElementById("wave-readout"),
  detectAttacksBtn: document.getElementById("detect-attacks-btn"),
  onsetThreshWrap: document.getElementById("onset-thresh-wrap"),
  onsetThresh: document.getElementById("onset-thresh"),
  onsetThreshVal: document.getElementById("onset-thresh-val"),
  proposeZonesBtn: document.getElementById("propose-zones-btn"),
  onsetStatus: document.getElementById("onset-status"),
  padGrid: document.getElementById("pad-grid"),
  selectedZonePill: document.getElementById("selected-zone-pill"),
  zoneStart: document.getElementById("zone-start"),
  zoneEnd: document.getElementById("zone-end"),
  zoneKey: document.getElementById("zone-key"),
  zonePlayback: document.getElementById("zone-playback"),
  zoneChoke: document.getElementById("zone-choke"),
  zoneVelocity: document.getElementById("zone-velocity"),
  zoneDuration: document.getElementById("zone-duration"),
  auditionZoneBtn: document.getElementById("audition-zone-btn"),
  patternSwing: document.getElementById("pattern-swing"),
  patternBpm: document.getElementById("pattern-bpm"),
  playPatternBtn: document.getElementById("play-pattern-btn"),
  clearPatternBtn: document.getElementById("clear-pattern-btn"),
  seqGrid: document.getElementById("seq-grid"),
  authorName: document.getElementById("author-name"),
  exportDir: document.getElementById("export-dir"),
  saveMatBtn: document.getElementById("save-mat-btn"),
  replacePatBtn: document.getElementById("replace-pat-btn"),
  exportBtn: document.getElementById("export-btn"),
  shiftBtn: document.getElementById("shift-btn"),
  dupBtn: document.getElementById("dup-btn"),
  reassignBtn: document.getElementById("reassign-btn"),
  delTrigBtn: document.getElementById("del-trig-btn"),
  actionStatus: document.getElementById("action-status"),
  historyWrap: document.getElementById("history-wrap"),
  historyList: document.getElementById("history-list"),
  nativeBadge: document.getElementById("native-badge"),
  lineageDl: document.getElementById("lineage-dl"),
  exportManifest: document.getElementById("export-manifest"),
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

function addFrac(a, b) {
  return frac(a.n * b.d + b.n * a.d, a.d * b.d);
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

function nextUnusedMidiKey() {
  const used = new Set(state.zones.map((z) => z.key));
  for (let k = 36; k <= 127; k += 1) {
    if (!used.has(k)) return k;
  }
  for (let k = 0; k < 36; k += 1) {
    if (!used.has(k)) return k;
  }
  return 36;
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

function stopVoiceNode(node) {
  if (!node) return;
  try { node.stop(); } catch { /* already stopped */ }
  try { node.disconnect(); } catch { /* ok */ }
}

function auditionZone(idx, velocity = 96) {
  const z = state.zones[idx];
  const ctx = ensureAudioContext();
  if (!z || !ctx || !state.audioBuffer || !state.sourceMeta) return;

  // Enforce restart retrigger on the same pad
  const prevSame = state.activePadNodes.get(idx);
  if (prevSame) stopVoiceNode(prevSame);

  // Enforce choke group voice stealing live!
  if (z.choke_group) {
    const groupNodes = state.activeChokeNodes.get(z.choke_group);
    if (groupNodes) {
      for (const n of groupNodes) stopVoiceNode(n);
      groupNodes.clear();
    }
  }

  const sr = state.sourceMeta.sample_rate;
  const startSec = z.start_frame / sr;
  const durSec = Math.max(0.01, (z.end_frame - z.start_frame) / sr);

  const gain = ctx.createGain();
  gain.gain.value = z.velocity === "linear" ? Math.max(0.15, velocity / 127) : 0.85;
  gain.connect(ctx.destination);

  const src = ctx.createBufferSource();
  src.buffer = state.audioBuffer;
  src.connect(gain);
  src.start(ctx.currentTime, startSec, durSec);

  state.activePadNodes.set(idx, src);
  if (z.choke_group) {
    if (!state.activeChokeNodes.has(z.choke_group)) {
      state.activeChokeNodes.set(z.choke_group, new Set());
    }
    state.activeChokeNodes.get(z.choke_group).add(src);
  }
  src.onended = () => {
    if (state.activePadNodes.get(idx) === src) state.activePadNodes.delete(idx);
    if (z.choke_group && state.activeChokeNodes.has(z.choke_group)) {
      state.activeChokeNodes.get(z.choke_group).delete(src);
    }
  };

  const btn = els.padGrid.querySelector(`[data-pad-idx="${idx}"]`);
  if (btn) {
    btn.classList.add("is-firing");
    setTimeout(() => btn.classList.remove("is-firing"), 120);
  }
}

function setWaveZoom(zoomFactor) {
  state.waveZoom = zoomFactor;
  for (const btn of document.querySelectorAll("[data-wave-zoom]")) {
    btn.setAttribute("aria-pressed", String(Number(btn.dataset.waveZoom) === zoomFactor));
  }
  if (!state.sourceMeta) return;
  const total = Math.max(1, state.sourceMeta.frames);
  const span = Math.max(256, Math.round(total / zoomFactor));
  const sel = state.zones[state.selectedZoneIdx];
  const center = sel ? Math.round((sel.start_frame + sel.end_frame) / 2) : Math.round((state.viewStart + state.viewEnd) / 2);
  let start = Math.max(0, center - Math.floor(span / 2));
  let end = start + span;
  if (end > total) {
    end = total;
    start = Math.max(0, end - span);
  }
  state.viewStart = start;
  state.viewEnd = end;
  updatePanButtons();
  drawWaveform();
}

function panWave(dir) {
  if (!state.sourceMeta) return;
  const total = state.sourceMeta.frames;
  const span = state.viewEnd - state.viewStart;
  const delta = Math.max(1, Math.round(span * 0.45)) * dir;
  let start = state.viewStart + delta;
  let end = state.viewEnd + delta;
  if (start < 0) {
    start = 0;
    end = Math.min(total, span);
  }
  if (end > total) {
    end = total;
    start = Math.max(0, end - span);
  }
  state.viewStart = start;
  state.viewEnd = end;
  updatePanButtons();
  drawWaveform();
}

function updatePanButtons() {
  if (!state.sourceMeta) return;
  els.wavePanLeft.disabled = state.viewStart <= 0;
  els.wavePanRight.disabled = state.viewEnd >= state.sourceMeta.frames;
}

function buildEqualSlices(count) {
  if (!state.sourceMeta) return;
  stopPatternLoop();
  const total = state.sourceMeta.frames;
  const sliceLen = Math.max(1, Math.floor(total / count));
  state.zones = [];
  state.nextZoneNum = 0;
  for (let i = 0; i < count; i += 1) {
    const start = i * sliceLen;
    const end = i === count - 1 ? total : Math.min(total, (i + 1) * sliceLen);
    if (end > start) {
      state.zones.push({
        id: `zone-${state.nextZoneNum++}`,
        start_frame: start,
        end_frame: end,
        key: 36 + i,
        playback: "one_shot",
        choke_group: null,
        velocity: "fixed",
      });
    }
  }
  state.selectedZoneIdx = 0;
  state.steps.clear();
  const beatStep = state.subdiv === 12 ? 3 : 4;
  for (let s = 0; s < state.subdiv; s += beatStep) {
    const zIdx = Math.floor(s / beatStep) % state.zones.length;
    state.steps.set(`${zIdx}:${s}`, s === 0 ? 120 : 96);
  }
  setWaveZoom(1);
  renderAll();
}

function addZone() {
  if (!state.sourceMeta || state.zones.length >= 16) return;
  const total = state.sourceMeta.frames;
  const sel = state.zones[state.selectedZoneIdx];
  const len = Math.max(256, Math.min(Math.floor(total / 8), sel ? sel.end_frame - sel.start_frame : Math.floor(total / 4)));
  const start = sel ? Math.min(total - len, sel.end_frame) : 0;
  const end = Math.min(total, Math.max(start + 1, start + len));
  state.zones.push({
    id: `zone-${state.nextZoneNum++}`,
    start_frame: Math.max(0, start),
    end_frame: end,
    key: nextUnusedMidiKey(),
    playback: "one_shot",
    choke_group: null,
    velocity: "fixed",
  });
  state.selectedZoneIdx = state.zones.length - 1;
  renderAll();
}

function splitSelectedZone() {
  const z = state.zones[state.selectedZoneIdx];
  if (!z || !state.sourceMeta || state.zones.length >= 16) return;
  const mid = Math.floor((z.start_frame + z.end_frame) / 2);
  if (mid <= z.start_frame || mid >= z.end_frame) return;
  const origEnd = z.end_frame;
  z.end_frame = mid;
  const insertIdx = state.selectedZoneIdx + 1;
  state.zones.splice(insertIdx, 0, {
    id: `zone-${state.nextZoneNum++}`,
    start_frame: mid,
    end_frame: origEnd,
    key: nextUnusedMidiKey(),
    playback: z.playback,
    choke_group: z.choke_group,
    velocity: z.velocity,
  });
  const nextSteps = new Map();
  for (const [k, vel] of state.steps.entries()) {
    const [zi, si] = k.split(":").map(Number);
    if (zi < insertIdx) nextSteps.set(k, vel);
    else nextSteps.set(`${zi + 1}:${si}`, vel);
  }
  state.steps = nextSteps;
  renderAll();
}

function deleteSelectedZone() {
  if (state.zones.length <= 1) return;
  const removedIdx = state.selectedZoneIdx;
  state.zones.splice(removedIdx, 1);
  const nextSteps = new Map();
  for (const [k, vel] of state.steps.entries()) {
    const [zi, si] = k.split(":").map(Number);
    if (zi < removedIdx) nextSteps.set(k, vel);
    else if (zi > removedIdx) nextSteps.set(`${zi - 1}:${si}`, vel);
  }
  state.steps = nextSteps;
  state.selectedZoneIdx = Math.max(0, Math.min(state.zones.length - 1, removedIdx));
  renderAll();
}

function filteredAttacks() {
  const thresh = Number(els.onsetThresh.value) || 0.25;
  return state.attacks.filter((a) => a.strength >= thresh);
}

async function detectAttackHypotheses() {
  clearError();
  if (!state.sourcePath || !state.sourceMeta) return;
  const storeRoot = els.storeRoot.value.trim() || "pad-kit-store";
  const author = els.authorName.value.trim() || "Producer";
  const sr = state.sourceMeta.sample_rate || 44100;
  // Bound analysis to 30 seconds max for fast interactive response
  const framesToAnalyze = Math.min(state.sourceMeta.frames, sr * 30);

  els.detectAttacksBtn.disabled = true;
  els.onsetStatus.textContent = "Running deterministic audio_hypotheses…";
  try {
    const res = await clasp.call(
      "audio_hypotheses",
      {
        store_root: storeRoot,
        request_id: clasp.newRequestId("onsets"),
        source: {
          path: state.sourcePath,
          expected_sha256: state.sourceMeta.sha256,
          start_frame: 0,
          frames: framesToAnalyze,
          source_origin: "user_recording",
        },
        settings: { bpm_hint: Number(els.patternBpm.value) || null, beats_per_bar: 4 },
        attribution: {
          actor: author,
          actor_kind: "human",
          statement: "Transient onset probe for manual zone authoring",
          uncertainty: ["Algorithmic attack timestamps require human verification"],
        },
      },
      { workspace: state.workspace },
    );
    const handle = res.artifacts && res.artifacts.hypotheses;
    const allAttacks = [];
    let cursor = null;
    for (let page = 0; page < 8; page += 1) {
      const q = await clasp.call(
        "audio_hypothesis_query",
        { store_root: storeRoot, hypotheses: handle, view: "annotations", limit: 32, cursor },
        { workspace: state.workspace },
      );
      for (const item of q.items || []) {
        const ann = item.annotation || {};
        if (ann.kind === "attack" && Number.isInteger(ann.source_frame)) {
          allAttacks.push({ frame: ann.source_frame, strength: Number(ann.strength_relative ?? 0.5) });
        }
      }
      if (!q.next_cursor || q.complete) break;
      cursor = q.next_cursor;
    }
    allAttacks.sort((a, b) => a.frame - b.frame);
    state.attacks = allAttacks;
    els.onsetThreshWrap.hidden = allAttacks.length === 0;
    els.proposeZonesBtn.hidden = allAttacks.length === 0;
    updateOnsetStatus();
    drawWaveform();
  } catch (err) {
    showError(err);
    els.onsetStatus.textContent = "Could not run attack detection (check workspace write access).";
  } finally {
    els.detectAttacksBtn.disabled = false;
  }
}

function updateOnsetStatus() {
  const kept = filteredAttacks();
  els.onsetThreshVal.textContent = Number(els.onsetThresh.value).toFixed(2);
  els.onsetStatus.textContent = `${state.attacks.length} detected attack hypotheses (${kept.length} ≥ ${Number(els.onsetThresh.value).toFixed(2)}) — ochre markers are hypotheses, not authored zones.`;
}

function proposeZonesFromAttacks() {
  if (!state.sourceMeta) return;
  const kept = filteredAttacks();
  if (kept.length === 0) return;
  stopPatternLoop();
  // Take up to 12 strongest distinct attacks sorted chronologically
  const top = [...kept]
    .sort((a, b) => b.strength - a.strength)
    .slice(0, 12)
    .sort((a, b) => a.frame - b.frame);
  const total = state.sourceMeta.frames;
  state.zones = [];
  state.nextZoneNum = 0;
  for (let i = 0; i < top.length; i += 1) {
    const start = Math.max(0, top[i].frame);
    const end = i < top.length - 1 ? Math.max(start + 1, top[i + 1].frame) : total;
    if (end > start) {
      state.zones.push({
        id: `zone-${state.nextZoneNum++}`,
        start_frame: start,
        end_frame: end,
        key: 36 + i,
        playback: "one_shot",
        choke_group: null,
        velocity: "fixed",
      });
    }
  }
  state.selectedZoneIdx = 0;
  state.steps.clear();
  for (let i = 0; i < Math.min(4, state.zones.length); i += 1) {
    state.steps.set(`${i}:${i * (state.subdiv === 12 ? 3 : 4)}`, i === 0 ? 120 : 96);
  }
  els.waveReadout.textContent = `Authored ${state.zones.length} zones from top attack hypotheses (editable).`;
  renderAll();
}

function drawWaveform() {
  const canvas = els.waveCanvas;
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
  const evHyp = styles.getPropertyValue("--ev-hypothesis").trim() || "#8f5c0c";
  const line = styles.getPropertyValue("--line").trim() || "#d6cebe";

  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, width, height);
  if (!state.sourceMeta) return;

  const span = Math.max(1, state.viewEnd - state.viewStart);
  const xForFrame = (f) => ((f - state.viewStart) / span) * width;

  // 1. Draw authored zone regions
  ctx.font = "600 11px PocketText, system-ui, sans-serif";
  state.zones.forEach((z, idx) => {
    const x0 = xForFrame(z.start_frame);
    const x1 = xForFrame(z.end_frame);
    if (x1 < 0 || x0 > width) return;
    const cx0 = Math.max(0, x0);
    const cx1 = Math.min(width, x1);
    ctx.fillStyle = ZONE_COLORS[idx % ZONE_COLORS.length];
    ctx.fillRect(cx0, 0, Math.max(2, cx1 - cx0), height);
    ctx.strokeStyle = idx === state.selectedZoneIdx ? clay : line;
    ctx.lineWidth = idx === state.selectedZoneIdx ? 2 : 1;
    ctx.strokeRect(cx0 + 0.5, 0.5, Math.max(1, cx1 - cx0 - 1), height - 1);

    if (idx === state.selectedZoneIdx) {
      // Draggable handle pills at top of selected zone edges
      ctx.fillStyle = clay;
      if (x0 >= 0 && x0 <= width) ctx.fillRect(x0 - 3, 0, 6, 22);
      if (x1 >= 0 && x1 <= width) ctx.fillRect(x1 - 3, 0, 6, 22);
    }
    if (cx1 - cx0 > 20) {
      ctx.fillStyle = ink;
      ctx.fillText(`P${idx + 1}`, cx0 + 6, 15);
    }
  });

  // 2. Waveform peaks inside zoomed viewport
  if (state.audioBuffer) {
    const data = state.audioBuffer.getChannelData(0);
    const totalFrames = state.sourceMeta.frames;
    const dataStart = Math.floor((state.viewStart / totalFrames) * data.length);
    const dataEnd = Math.min(data.length, Math.ceil((state.viewEnd / totalFrames) * data.length));
    const viewLen = Math.max(1, dataEnd - dataStart);
    const step = Math.max(1, Math.floor(viewLen / width));
    const midY = height * 0.55;
    const amp = height * 0.36;
    ctx.strokeStyle = accent;
    ctx.lineWidth = 1.15;
    ctx.beginPath();
    for (let px = 0; px < width; px += 1) {
      const start = dataStart + Math.floor((px / width) * viewLen);
      let lo = 1.0;
      let hi = -1.0;
      const end = Math.min(dataEnd, start + step);
      for (let i = start; i < end; i += 1) {
        const v = data[i];
        if (v < lo) lo = v;
        if (v > hi) hi = v;
      }
      if (lo <= hi) {
        ctx.moveTo(px + 0.5, midY - hi * amp);
        ctx.lineTo(px + 0.5, midY - lo * amp);
      }
    }
    ctx.stroke();
  }

  // 3. Draw ochre attack hypothesis markers (separate from authored zones!)
  if (state.attacks.length > 0) {
    const kept = filteredAttacks();
    ctx.strokeStyle = evHyp;
    ctx.lineWidth = 1.4;
    ctx.setLineDash([3, 3]);
    for (const a of kept) {
      const x = xForFrame(a.frame);
      if (x < 0 || x > width) continue;
      ctx.beginPath();
      ctx.moveTo(x, height - 10 - a.strength * (height * 0.65));
      ctx.lineTo(x, height);
      ctx.stroke();
    }
    ctx.setLineDash([]);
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
      const keyHint = idx < 8 ? String(idx + 1) : (EXTRA_KEYS[idx - 8] || "").toUpperCase();
      const title = document.createElement("strong");
      title.textContent = `P${idx + 1} [${keyHint}] · ${midiNoteName(z.key)}`;
      const frames = document.createElement("span");
      frames.className = "mono";
      frames.textContent = `[${z.start_frame}, ${z.end_frame})`;
      const meta = document.createElement("span");
      meta.textContent = z.choke_group ? `${z.playback} · choke G${z.choke_group}` : `${z.playback} · ${z.velocity}`;
      btn.append(title, frames, meta);
      btn.addEventListener("click", () => {
        state.selectedZoneIdx = idx;
        renderPadBank();
        syncZoneForm();
        drawWaveform();
        auditionZone(idx, 104);
      });
      return btn;
    }),
  );
  els.deleteZoneBtn.disabled = state.zones.length <= 1;
  els.addZoneBtn.disabled = state.zones.length >= 16;
  els.splitZoneBtn.disabled = state.zones.length >= 16;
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
  els.zoneChoke.value = z.choke_group ? String(z.choke_group) : "";
  els.zoneVelocity.value = z.velocity;
  const ms = ((z.end_frame - z.start_frame) / state.sourceMeta.sample_rate) * 1000;
  els.zoneDuration.textContent = `${(z.end_frame - z.start_frame).toLocaleString()} frames (${ms.toFixed(1)} ms)`;
}

function applyStepClass(btn, vel, isBeat, isPlayhead) {
  btn.className = "pad-step";
  if (isBeat) btn.classList.add("is-beat");
  if (isPlayhead) btn.classList.add("is-playhead");
  if (vel === 60) {
    btn.classList.add("vel-ghost");
    btn.textContent = "·";
  } else if (vel === 96) {
    btn.classList.add("vel-normal");
    btn.textContent = "●";
  } else if (vel === 120) {
    btn.classList.add("vel-accent");
    btn.textContent = "▲";
  } else {
    btn.textContent = "";
  }
  btn.setAttribute("aria-pressed", String(vel > 0));
}

function renderSequencer() {
  const beatEvery = state.subdiv === 12 ? 3 : 4;
  els.seqGrid.replaceChildren(
    ...state.zones.map((z, zIdx) => {
      const row = document.createElement("div");
      row.className = state.subdiv === 12 ? "pad-seq-row is-triplet" : "pad-seq-row";
      const label = document.createElement("span");
      label.className = "pad-seq-label";
      label.textContent = `P${zIdx + 1} ${midiNoteName(z.key)}${z.choke_group ? ` G${z.choke_group}` : ""}`;
      row.append(label);

      for (let s = 0; s < state.subdiv; s += 1) {
        const key = `${zIdx}:${s}`;
        const vel = state.steps.get(key) || 0;
        const btn = document.createElement("button");
        btn.type = "button";
        btn.dataset.stepCol = String(s);
        applyStepClass(btn, vel, s % beatEvery === 0, s === state.loopStep);
        btn.setAttribute("aria-label", `Pad ${zIdx + 1} step ${s + 1} velocity ${vel}`);
        btn.addEventListener("click", () => {
          const cur = state.steps.get(key) || 0;
          const next = VEL_CYCLE[(VEL_CYCLE.indexOf(cur) + 1) % VEL_CYCLE.length];
          if (next === 0) state.steps.delete(key);
          else state.steps.set(key, next);
          applyStepClass(btn, next, s % beatEvery === 0, s === state.loopStep);
          renderLineage();
        });
        row.append(btn);
      }
      return row;
    }),
  );
}

function highlightPlayheadCol(stepIdx) {
  state.loopStep = stepIdx;
  for (const btn of els.seqGrid.querySelectorAll(".pad-step")) {
    btn.classList.toggle("is-playhead", Number(btn.dataset.stepCol) === stepIdx);
  }
}

function stopPatternLoop() {
  if (state.loopTimer) {
    clearTimeout(state.loopTimer);
    state.loopTimer = null;
  }
  highlightPlayheadCol(-1);
  els.playPatternBtn.textContent = "▶ Play Loop";
}

function startPatternLoop() {
  stopPatternLoop();
  ensureAudioContext();
  els.playPatternBtn.textContent = "■ Stop Loop";
  let step = 0;

  const scheduleNext = () => {
    highlightPlayheadCol(step);
    for (let zIdx = 0; zIdx < state.zones.length; zIdx += 1) {
      const vel = state.steps.get(`${zIdx}:${step}`) || 0;
      if (vel > 0) auditionZone(zIdx, vel);
    }
    const bpm = Math.max(40, Math.min(240, Number(els.patternBpm.value) || 120));
    const qnMs = 60000 / bpm;
    const baseStepQn = 4 / state.subdiv;
    const swingDenom = Number(els.patternSwing.value) || 0;
    let deltaQn = baseStepQn;
    if (swingDenom > 0 && state.subdiv === 16) {
      deltaQn = step % 2 === 0 ? baseStepQn + 1 / swingDenom : baseStepQn - 1 / swingDenom;
    }
    step = (step + 1) % state.subdiv;
    state.loopTimer = setTimeout(scheduleNext, Math.max(30, deltaQn * qnMs));
  };

  scheduleNext();
}

function renderHistory() {
  els.historyWrap.hidden = state.history.length === 0;
  els.historyList.replaceChildren(
    ...[...state.history].reverse().map((entry) => {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "pad-history-btn";
      btn.setAttribute("aria-current", String(entry.sha === state.revisionSha));
      const left = document.createElement("span");
      left.textContent = `#${entry.index} ${entry.op} (${entry.triggerCount} triggers)`;
      const right = document.createElement("span");
      right.className = "mono pk-muted";
      right.textContent = entry.sha.slice(0, 12) + "…";
      btn.append(left, right);
      btn.addEventListener("click", () => loadRevisionFromStore(entry));
      return btn;
    }),
  );
}

function renderLineage() {
  els.lineageDl.replaceChildren();
  const pairs = [
    ["Material revision", state.revisionSha ? state.revisionSha.slice(0, 16) + "…" : "Not saved yet"],
    ["Parent revision", state.parentSha ? state.parentSha.slice(0, 16) + "…" : "None (root revision)"],
    ["Store root", els.storeRoot.value.trim() || "pad-kit-store"],
    ["Zones / Triggers", `${state.zones.length} zones · ${state.steps.size} active steps`],
    ["Grid & Swing", `${state.subdiv === 12 ? "Triplet (12)" : "16th (16)"} · ${els.patternSwing.value === "0" ? "Straight" : `+1/${els.patternSwing.value} QN`}`],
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

function setRevisionControlsEnabled(enabled) {
  els.replacePatBtn.disabled = !enabled;
  els.exportBtn.disabled = !enabled;
  els.shiftBtn.disabled = !enabled;
  els.dupBtn.disabled = !enabled;
  els.reassignBtn.disabled = !enabled;
  els.delTrigBtn.disabled = !enabled;
}

function renderAll() {
  drawWaveform();
  renderPadBank();
  syncZoneForm();
  renderSequencer();
  renderLineage();
  renderHistory();
}

function buildPatternPayload() {
  const bpm = Math.max(40, Math.min(240, Math.round(Number(els.patternBpm.value) || 120)));
  const swingDenom = Number(els.patternSwing.value) || 0;
  const triggers = [];
  const sorted = Array.from(state.steps.entries())
    .map(([k, vel]) => [...k.split(":").map(Number), vel])
    .sort((a, b) => a[1] - b[1] || a[0] - b[0]);

  sorted.forEach(([zIdx, stepIdx, vel], idx) => {
    const z = state.zones[zIdx];
    if (!z) return;
    let onset = state.subdiv === 12 ? frac(stepIdx, 3) : frac(stepIdx, 4);
    if (swingDenom > 0 && state.subdiv === 16 && stepIdx % 2 === 1) {
      onset = addFrac(onset, frac(1, swingDenom));
    }
    // Use short non-overlapping rational gate (1/8 QN) so swung triggers never collide or exceed 4 QN
    const dur = state.subdiv === 12 ? frac(1, 6) : frac(1, 8);
    if (onset.n / onset.d + dur.n / dur.d <= 4.00001) {
      triggers.push({
        id: `t-${idx}`,
        zone_id: z.id,
        onset_qn: onset,
        duration_qn: dur,
        velocity: vel,
      });
    }
  });
  return { length_qn: 4, tempo_bpm: bpm, triggers };
}

function syncMaterialRecordToState(rec) {
  const recZones = Array.isArray(rec.zones) ? rec.zones : [];
  const recBindings = Array.isArray(rec.bindings) ? rec.bindings : [];
  if (recZones.length > 0) {
    const bindingByZoneId = new Map(recBindings.map((b) => [b.zone_id, b]));
    let maxZoneNum = state.nextZoneNum;
    state.zones = recZones.map((z, idx) => {
      const b = bindingByZoneId.get(z.id) || {};
      const m = /^zone-(\d+)$/.exec(String(z.id || ""));
      if (m) maxZoneNum = Math.max(maxZoneNum, Number(m[1]) + 1);
      return {
        id: z.id || `zone-${idx}`,
        start_frame: Number(z.start_frame) || 0,
        end_frame: Number(z.end_frame) || 0,
        key: Number.isFinite(Number(b.key)) ? Number(b.key) : 36 + idx,
        playback: b.playback || "one_shot",
        choke_group: b.choke_group ?? null,
        velocity: b.velocity || "dynamic",
      };
    });
    state.nextZoneNum = Math.max(maxZoneNum, state.zones.length);
    state.selectedZoneIdx = Math.max(0, Math.min(state.zones.length - 1, state.selectedZoneIdx));
  }

  const pat = rec.pattern || {};
  const triggers = pat.triggers || [];
  if (Number.isFinite(Number(pat.tempo_bpm)) && Number(pat.tempo_bpm) > 0) {
    els.patternBpm.value = String(Math.max(40, Math.min(240, Math.round(Number(pat.tempo_bpm)))));
  }

  // Infer triplet (12) vs 16th (16) subdivision and swing denominator from stored rational triggers
  const isTriplet = triggers.some((t) => {
    const durD = t.duration_qn && typeof t.duration_qn === "object" ? Number(t.duration_qn.d) : 0;
    const onD = t.onset_qn && typeof t.onset_qn === "object" ? Number(t.onset_qn.d) : 0;
    return durD === 6 || (onD > 0 && onD % 3 === 0 && durD !== 8);
  });
  const targetSubdiv = isTriplet ? 12 : 16;
  if (state.subdiv !== targetSubdiv) {
    state.subdiv = targetSubdiv;
    for (const b of document.querySelectorAll("[data-subdiv]")) {
      b.setAttribute("aria-pressed", String(Number(b.dataset.subdiv) === targetSubdiv));
    }
  }

  let inferredSwing = "0";
  if (targetSubdiv === 16) {
    for (const t of triggers) {
      const onsetVal = typeof t.onset_qn === "number" ? t.onset_qn : (t.onset_qn.n / t.onset_qn.d);
      const baseStep = Math.floor(onsetVal * 4 + 1e-6);
      const rem = onsetVal - baseStep * 0.25;
      if (baseStep % 2 === 1 && rem > 0.01) {
        const denom = Math.round(1 / rem);
        if (denom === 12 || denom === 24) {
          inferredSwing = String(denom);
          break;
        }
      }
    }
  }
  els.patternSwing.value = inferredSwing;

  const zoneIdxById = new Map(state.zones.map((z, idx) => [z.id, idx]));
  state.steps.clear();
  for (const t of triggers) {
    const zIdx = zoneIdxById.get(t.zone_id);
    if (zIdx === undefined) continue;
    const onsetVal = typeof t.onset_qn === "number" ? t.onset_qn : (t.onset_qn.n / t.onset_qn.d);
    const rawStep = state.subdiv === 16
      ? Math.floor(onsetVal * 4 + 1e-6)
      : Math.round((onsetVal / 4) * state.subdiv);
    const stepIdx = Math.max(0, Math.min(state.subdiv - 1, rawStep));
    const vel = t.velocity >= 110 ? 120 : t.velocity <= 72 ? 60 : 96;
    state.steps.set(`${zIdx}:${stepIdx}`, vel);
  }
}

async function recordRevisionAndSync(handle, opLabel) {
  const storeRoot = els.storeRoot.value.trim() || "pad-kit-store";
  const queried = await clasp.call(
    "sample_material_query",
    { material: handle, store_root: storeRoot },
    { workspace: state.workspace },
  );
  const rec = queried.sample_material || {};
  state.materialHandle = handle;
  state.revisionSha = rec.revision_sha256 || handle.sha256;
  state.parentSha = rec.parent_revision || null;
  const triggers = (rec.pattern && rec.pattern.triggers) || [];
  if (!state.history.some((h) => h.sha === state.revisionSha)) {
    state.history.push({
      index: state.history.length,
      op: opLabel,
      handle,
      sha: state.revisionSha,
      parentSha: state.parentSha,
      triggerCount: triggers.length,
    });
  }
  syncMaterialRecordToState(rec);
  setRevisionControlsEnabled(true);
  renderAll();
  return rec;
}

async function loadRevisionFromStore(entry) {
  clearError();
  try {
    await recordRevisionAndSync(entry.handle, entry.op);
    els.actionStatus.textContent = `Loaded revision #${entry.index} (${entry.sha.slice(0, 12)}…) from immutable store.`;
  } catch (err) {
    showError(err);
  }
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
          choke_group: z.choke_group,
          retrigger: "restart",
          velocity: z.velocity,
        })),
        pattern,
        attribution: { actor: author },
      },
      { workspace: state.workspace },
    );
    await recordRevisionAndSync(res.artifacts.material, "create");
    els.actionStatus.textContent = `Saved immutable root revision ${state.revisionSha.slice(0, 12)}…`;
  } catch (err) {
    showError(err);
    els.actionStatus.textContent = "Refused — inspect error above.";
  } finally {
    els.saveMatBtn.disabled = false;
  }
}

async function replacePatternRevision() {
  clearError();
  if (!state.materialHandle) return;
  const storeRoot = els.storeRoot.value.trim() || "pad-kit-store";
  const author = els.authorName.value.trim() || "Producer";
  const pattern = buildPatternPayload();
  if (pattern.triggers.length === 0) {
    showError({ code: "invalid_arguments", message: "Toggle at least one step before replacing the pattern." });
    return;
  }
  els.replacePatBtn.disabled = true;
  try {
    const res = await clasp.call(
      "sample_material_replace_pattern",
      {
        material: state.materialHandle,
        store_root: storeRoot,
        request_id: clasp.newRequestId("pat"),
        pattern,
        attribution: { actor: author },
      },
      { workspace: state.workspace },
    );
    await recordRevisionAndSync(res.artifacts.material, "replace_pattern");
    els.actionStatus.textContent = `Published child pattern revision ${state.revisionSha.slice(0, 12)}… (zones untouched).`;
  } catch (err) {
    showError(err);
  } finally {
    els.replacePatBtn.disabled = false;
  }
}

async function runTransform(mode) {
  clearError();
  if (!state.materialHandle || !state.revisionSha) return;
  const storeRoot = els.storeRoot.value.trim() || "pad-kit-store";
  const author = els.authorName.value.trim() || "Producer";
  const selZone = state.zones[state.selectedZoneIdx];
  try {
    const queried = await clasp.call(
      "sample_material_query",
      { material: state.materialHandle, store_root: storeRoot },
      { workspace: state.workspace },
    );
    const triggers = (queried.sample_material.pattern && queried.sample_material.pattern.triggers) || [];
    let operation = null;
    let opLabel = mode;

    if (mode === "shift") {
      const shiftable = triggers.filter((t) => {
        const o = t.onset_qn.n / t.onset_qn.d;
        const d = t.duration_qn.n / t.duration_qn.d;
        return o + 0.25 + d <= 4.00001;
      }).map((t) => t.id);
      if (shiftable.length === 0) {
        showError({ code: "invalid_request", message: "No triggers have room to shift +1/16 QN inside the 4-beat bar." });
        return;
      }
      operation = { kind: "shift", trigger_ids: shiftable, amount_qn: { n: 1, d: 4 } };
      opLabel = "shift +1/16";
    } else if (mode === "duplicate") {
      const sameZone = triggers.filter((t) => selZone && t.zone_id === selZone.id);
      const intervals = sameZone.map((t) => [t.onset_qn.n / t.onset_qn.d, (t.onset_qn.n / t.onset_qn.d) + (t.duration_qn.n / t.duration_qn.d)]);
      const selTriggers = sameZone.filter((t) => {
        const o = t.onset_qn.n / t.onset_qn.d + 0.5;
        const e = o + (t.duration_qn.n / t.duration_qn.d);
        if (e > 4.00001) return false;
        return !intervals.some(([a, b]) => o < b - 1e-6 && e > a + 1e-6);
      }).map((t) => t.id);
      if (selTriggers.length === 0) {
        showError({ code: "invalid_request", message: `Selected pad (${selZone ? selZone.id : "?"}) has no non-overlapping triggers with room to duplicate +1/8 QN.` });
        return;
      }
      operation = { kind: "duplicate", trigger_ids: selTriggers, amount_qn: { n: 1, d: 2 } };
      opLabel = `duplicate ${selZone.id}`;
    } else if (mode === "reassign") {
      if (state.zones.length < 2 || !selZone) return;
      const nextZone = state.zones[(state.selectedZoneIdx + 1) % state.zones.length];
      const selTriggers = triggers.filter((t) => t.zone_id === selZone.id).map((t) => t.id);
      if (selTriggers.length === 0) {
        showError({ code: "invalid_request", message: `Selected pad (${selZone.id}) has no saved triggers to reassign.` });
        return;
      }
      operation = { kind: "reassign", trigger_ids: selTriggers, zone_id: nextZone.id };
      opLabel = `reassign → ${nextZone.id}`;
    } else if (mode === "delete") {
      if (!selZone) return;
      const selTriggers = triggers.filter((t) => t.zone_id === selZone.id).map((t) => t.id);
      if (selTriggers.length === 0) {
        showError({ code: "invalid_request", message: `Selected pad (${selZone.id}) has no saved triggers to delete.` });
        return;
      }
      operation = { kind: "delete", trigger_ids: selTriggers };
      opLabel = `delete ${selZone.id}`;
    }

    const res = await clasp.call(
      "sample_material_transform",
      {
        material: state.materialHandle,
        store_root: storeRoot,
        request_id: clasp.newRequestId(mode),
        expected_revision: state.revisionSha,
        operations: [operation],
        attribution: { actor: author },
      },
      { workspace: state.workspace },
    );
    await recordRevisionAndSync(res.artifacts.material, opLabel);
    els.actionStatus.textContent = `Applied ${opLabel} → child revision ${state.revisionSha.slice(0, 12)}… (parent preserved).`;
  } catch (err) {
    showError(err);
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

    if (res.coverage && res.coverage.native_playability) {
      els.nativeBadge.textContent = `native_playability: ${res.coverage.native_playability}`;
    }

    // Rich manifest & Ableton Drum Rack manual loading checklist
    const cleanOut = outDir.replace(/\/+$/, "");
    els.exportManifest.hidden = false;
    const mBox = document.createElement("div");
    mBox.className = "pad-manifest-box pk-stack";
    const mHead = document.createElement("div");
    mHead.className = "pk-between";
    const mTitle = document.createElement("strong");
    mTitle.textContent = `Export Package: ${cleanOut}/`;
    mHead.append(mTitle, pill("audio_sample_changes: false", "pk-pill-measurement"));
    const mDesc = document.createElement("p");
    mDesc.className = "pk-muted pk-no-margin";
    mDesc.textContent = "Contains triggers.mid, mapping.json, loss-report.json, and bit-exact media/zone-*.wav slices. Drop each WAV onto its matching Ableton Drum Rack pad (Ch 10) and drag triggers.mid onto the MIDI track.";
    mBox.append(mHead, mDesc);
    els.exportManifest.replaceChildren(mBox);

    els.exportedZones.replaceChildren(
      ...state.zones.map((z, idx) => {
        const div = document.createElement("div");
        div.className = "pad-exported-item";
        const label = document.createElement("span");
        label.className = "mono pk-muted";
        const chokeStr = z.choke_group ? ` · choke G${z.choke_group}` : "";
        label.textContent = `${cleanOut}/media/zone-${idx + 1}.wav · key ${z.key} (${midiNoteName(z.key)}) · [${z.start_frame}, ${z.end_frame})${chokeStr}`;
        const audio = document.createElement("audio");
        audio.controls = true;
        audio.preload = "metadata";
        audio.src = clasp.mediaUrl(`${cleanOut}/media/zone-${idx + 1}.wav`, state.workspace);
        div.append(label, audio);
        return div;
      }),
    );
  } catch (err) {
    showError(err);
  } finally {
    els.exportBtn.disabled = false;
  }
}

async function loadSource(path) {
  stopPatternLoop();
  state.sourcePath = path;
  state.materialHandle = null;
  state.revisionSha = null;
  state.parentSha = null;
  state.history = [];
  state.attacks = [];
  els.onsetThreshWrap.hidden = true;
  els.proposeZonesBtn.hidden = true;
  els.onsetStatus.textContent = "Optional: detect deterministic attack coordinates as inspectable hypotheses before authoring zones.";
  setRevisionControlsEnabled(false);
  els.exportManifest.hidden = true;
  els.exportedZones.replaceChildren();
  if (!path) return;

  clearError();
  try {
    const meta = await clasp.call("identify_audio", { path }, { workspace: state.workspace });
    state.sourceMeta = meta;
    state.viewStart = 0;
    state.viewEnd = meta.frames;
    const dur = meta.sample_rate ? (meta.frames / meta.sample_rate).toFixed(2) : "?";
    els.sourcePills.replaceChildren(
      pill(`SHA ${meta.sha256.slice(0, 12)}…`, "pk-pill-measurement"),
      pill(`${meta.sample_rate.toLocaleString()} Hz`),
      pill(`${meta.channels} ch`),
      pill(`${meta.frames.toLocaleString()} frames (${dur}s)`),
    );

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

async function refreshFiles(preferredSource = null) {
  clearError();
  const listing = await clasp.listFiles({ workspace: state.workspace, kind: "audio", maxDepth: 3, limit: 300 });
  const files = (listing.entries || []).filter((f) => /\.wav$/i.test(f.path));
  els.sourceSelect.replaceChildren();
  if (files.length === 0) {
    const opt = document.createElement("option");
    opt.value = "";
    opt.textContent = "Add a lossless .wav recording to your workspace";
    els.sourceSelect.append(opt);
    return;
  }
  for (const f of files) {
    const opt = document.createElement("option");
    opt.value = f.path;
    opt.textContent = f.path;
    els.sourceSelect.append(opt);
  }
  let chosen = null;
  if (preferredSource) {
    const clean = String(preferredSource).replace(/^\/+/, "");
    chosen =
      files.find((f) => f.path === clean)?.path ||
      files.find((f) => f.path.endsWith(`/${clean}`) || f.path.endsWith(clean))?.path ||
      null;
  }
  if (!chosen) {
    chosen = files.some((f) => f.path === state.sourcePath) ? state.sourcePath : files[0].path;
  }
  els.sourceSelect.value = chosen;
  await loadSource(chosen);
}

// Direct boundary handle dragging + click-to-select on zoomed waveform
function frameAtClientX(clientX) {
  const rect = els.waveCanvas.getBoundingClientRect();
  const ratio = Math.max(0, Math.min(1, (clientX - rect.left) / rect.width));
  return Math.round(state.viewStart + ratio * (state.viewEnd - state.viewStart));
}

function edgeHitTest(clientX) {
  const z = state.zones[state.selectedZoneIdx];
  if (!z) return null;
  const rect = els.waveCanvas.getBoundingClientRect();
  const px = clientX - rect.left;
  const span = Math.max(1, state.viewEnd - state.viewStart);
  const x0 = ((z.start_frame - state.viewStart) / span) * rect.width;
  const x1 = ((z.end_frame - state.viewStart) / span) * rect.width;
  if (Math.abs(px - x0) <= 10) return "start";
  if (Math.abs(px - x1) <= 10) return "end";
  return null;
}

els.waveCanvas.addEventListener("pointerdown", (evt) => {
  if (!state.sourceMeta || state.zones.length === 0) return;
  const hit = edgeHitTest(evt.clientX);
  if (hit) {
    state.dragMode = hit;
    els.waveCanvas.setPointerCapture(evt.pointerId);
    return;
  }
  const frame = frameAtClientX(evt.clientX);
  if (evt.shiftKey) {
    const z = state.zones[state.selectedZoneIdx];
    if (z && frame > z.start_frame) {
      z.end_frame = Math.min(state.sourceMeta.frames, frame);
      renderPadBank();
      syncZoneForm();
      drawWaveform();
    }
    return;
  }
  const hitIdx = state.zones.findIndex((z) => frame >= z.start_frame && frame <= z.end_frame);
  if (hitIdx >= 0) {
    state.selectedZoneIdx = hitIdx;
    renderPadBank();
    syncZoneForm();
    drawWaveform();
    auditionZone(hitIdx, 104);
  } else {
    const z = state.zones[state.selectedZoneIdx];
    if (z && frame < z.end_frame) {
      z.start_frame = Math.max(0, frame);
      renderPadBank();
      syncZoneForm();
      drawWaveform();
    }
  }
});

els.waveCanvas.addEventListener("pointermove", (evt) => {
  if (!state.sourceMeta) return;
  if (!state.dragMode) {
    els.waveCanvas.classList.toggle("is-resize-cursor", Boolean(edgeHitTest(evt.clientX)));
    return;
  }
  const z = state.zones[state.selectedZoneIdx];
  if (!z) return;
  const frame = frameAtClientX(evt.clientX);
  if (state.dragMode === "start") {
    z.start_frame = Math.max(0, Math.min(z.end_frame - 1, frame));
  } else if (state.dragMode === "end") {
    z.end_frame = Math.min(state.sourceMeta.frames, Math.max(z.start_frame + 1, frame));
  }
  const ms = ((z.end_frame - z.start_frame) / state.sourceMeta.sample_rate) * 1000;
  els.waveReadout.textContent = `${z.id}: [${z.start_frame.toLocaleString()}, ${z.end_frame.toLocaleString()}) (${ms.toFixed(1)} ms)`;
  syncZoneForm();
  drawWaveform();
});

els.waveCanvas.addEventListener("pointerup", () => {
  if (state.dragMode) {
    state.dragMode = null;
    renderPadBank();
    syncZoneForm();
    drawWaveform();
  }
});

for (const input of [els.zoneStart, els.zoneEnd, els.zoneKey, els.zonePlayback, els.zoneChoke, els.zoneVelocity]) {
  input.addEventListener("change", () => {
    const z = state.zones[state.selectedZoneIdx];
    if (!z || !state.sourceMeta) return;
    const start = Math.max(0, Math.min(state.sourceMeta.frames - 1, Math.round(Number(els.zoneStart.value) || 0)));
    const end = Math.max(start + 1, Math.min(state.sourceMeta.frames, Math.round(Number(els.zoneEnd.value) || start + 1)));
    z.start_frame = start;
    z.end_frame = end;
    z.key = Math.max(0, Math.min(127, Math.round(Number(els.zoneKey.value) || 36)));
    z.playback = els.zonePlayback.value;
    z.choke_group = els.zoneChoke.value === "" ? null : Number(els.zoneChoke.value);
    z.velocity = els.zoneVelocity.value;
    renderAll();
  });
}

for (const btn of document.querySelectorAll("[data-slice-count]")) {
  btn.addEventListener("click", () => buildEqualSlices(Number(btn.dataset.sliceCount)));
}

for (const btn of document.querySelectorAll("[data-wave-zoom]")) {
  btn.addEventListener("click", () => setWaveZoom(Number(btn.dataset.waveZoom)));
}

for (const btn of document.querySelectorAll("[data-subdiv]")) {
  btn.addEventListener("click", () => {
    const nextSub = Number(btn.dataset.subdiv);
    if (nextSub === state.subdiv) return;
    stopPatternLoop();
    state.subdiv = nextSub;
    for (const b of document.querySelectorAll("[data-subdiv]")) {
      b.setAttribute("aria-pressed", String(Number(b.dataset.subdiv) === nextSub));
    }
    state.steps.clear();
    const beatStep = nextSub === 12 ? 3 : 4;
    for (let s = 0; s < nextSub; s += beatStep) {
      const zIdx = Math.floor(s / beatStep) % Math.max(1, state.zones.length);
      state.steps.set(`${zIdx}:${s}`, s === 0 ? 120 : 96);
    }
    renderSequencer();
    renderLineage();
  });
}

els.wavePanLeft.addEventListener("click", () => panWave(-1));
els.wavePanRight.addEventListener("click", () => panWave(1));
els.addZoneBtn.addEventListener("click", addZone);
els.splitZoneBtn.addEventListener("click", splitSelectedZone);
els.deleteZoneBtn.addEventListener("click", deleteSelectedZone);
els.detectAttacksBtn.addEventListener("click", detectAttackHypotheses);
els.onsetThresh.addEventListener("input", () => {
  updateOnsetStatus();
  drawWaveform();
});
els.proposeZonesBtn.addEventListener("click", proposeZonesFromAttacks);
els.auditionZoneBtn.addEventListener("click", () => auditionZone(state.selectedZoneIdx, 104));
els.patternSwing.addEventListener("change", renderLineage);

els.playPatternBtn.addEventListener("click", () => {
  if (state.loopTimer) stopPatternLoop();
  else startPatternLoop();
});

els.clearPatternBtn.addEventListener("click", () => {
  state.steps.clear();
  renderSequencer();
  renderLineage();
});

els.saveMatBtn.addEventListener("click", saveMaterialRevision);
els.replacePatBtn.addEventListener("click", replacePatternRevision);
els.exportBtn.addEventListener("click", exportPlayablePackage);
els.shiftBtn.addEventListener("click", () => runTransform("shift"));
els.dupBtn.addEventListener("click", () => runTransform("duplicate"));
els.reassignBtn.addEventListener("click", () => runTransform("reassign"));
els.delTrigBtn.addEventListener("click", () => runTransform("delete"));
els.sourceSelect.addEventListener("change", () => loadSource(els.sourceSelect.value));
els.refreshBtn.addEventListener("click", () => refreshFiles().catch(showError));
els.wsSelect.addEventListener("change", () => {
  state.workspace = els.wsSelect.value;
  refreshFiles().catch(showError);
});

window.addEventListener("keydown", (evt) => {
  if (evt.target && ["INPUT", "TEXTAREA", "SELECT"].includes(evt.target.tagName)) return;
  if (evt.code === "Space") {
    evt.preventDefault();
    if (state.loopTimer) stopPatternLoop();
    else startPatternLoop();
    return;
  }
  let idx = -1;
  const num = Number(evt.key);
  if (num >= 1 && num <= 8) idx = num - 1;
  else {
    const extra = EXTRA_KEYS.indexOf(evt.key.toLowerCase());
    if (extra >= 0) idx = 8 + extra;
  }
  if (idx >= 0 && idx < state.zones.length) {
    state.selectedZoneIdx = idx;
    renderPadBank();
    syncZoneForm();
    drawWaveform();
    auditionZone(idx, 104);
  }
});

window.addEventListener("resize", () => {
  if (state.sourceMeta) drawWaveform();
});

async function init() {
  try {
    const deepLink = parsePadKitQuery(window.location.search);
    if (deepLink.store_root) {
      els.storeRoot.value = deepLink.store_root;
    }
    const info = await clasp.info();
    const matchedWs = deepLink.workspace && info.workspaces.find((ws) => ws.alias === deepLink.workspace);
    state.workspace = matchedWs ? matchedWs.alias : info.default_workspace;
    els.wsSelect.replaceChildren(
      ...info.workspaces.map((ws) => {
        const opt = document.createElement("option");
        opt.value = ws.alias;
        opt.textContent = ws.read_only ? `${ws.alias} (read-only)` : ws.alias;
        return opt;
      }),
    );
    els.wsSelect.value = state.workspace;
    await refreshFiles(deepLink.source || null);
    if (deepLink.slices && state.sourceMeta) {
      buildEqualSlices(deepLink.slices);
    }
    if (deepLink.detect && state.sourceMeta) {
      await detectAttackHypotheses();
    }
  } catch (err) {
    showError(err);
  }
}

init();
