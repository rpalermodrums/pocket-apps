/* SPDX-License-Identifier: MIT */
import { ClaspClient } from "/clasp/v1/client.mjs";

const clasp = ClaspClient.fromDocument();

const ROOTS = [
  ["C:0", "C"], ["C:1", "C#"], ["D:-1", "Db"], ["D:0", "D"], ["E:-1", "Eb"], ["E:0", "E"],
  ["F:0", "F"], ["F:1", "F#"], ["G:-1", "Gb"], ["G:0", "G"], ["A:-1", "Ab"], ["A:0", "A"],
  ["B:-1", "Bb"], ["B:0", "B"],
];

const QUALITIES = ["maj7", "m7", "7", "m7b5", "7alt", "dim7", "m6", "maj6", "sus4", "7sus4"];

const PRESETS = {
  "eb-minor-cadence": {
    label: "Eb iiø7 – V7alt – Imaj7",
    tonic: "E:-1",
    mode: "major",
    bpm: 108,
    chords: [
      { root: "F:0", quality: "m7b5", beats: 4, func: "iiø7" },
      { root: "B:-1", quality: "7alt", beats: 4, func: "V7alt" },
      { root: "E:-1", quality: "maj7", beats: 8, func: "Imaj7" },
    ],
  },
  "d-dorian-vamp": {
    label: "D Dorian Modal Sketch",
    tonic: "D:0",
    mode: "dorian",
    bpm: 118,
    chords: [
      { root: "D:0", quality: "m7", beats: 8, func: "i7" },
      { root: "E:0", quality: "m7", beats: 4, func: "ii7" },
      { root: "G:0", quality: "7", beats: 4, func: "IV7" },
    ],
  },
  "c-turnaround": {
    label: "C Major I–vi–ii–V",
    tonic: "C:0",
    mode: "major",
    bpm: 120,
    chords: [
      { root: "C:0", quality: "maj7", beats: 4, func: "Imaj7" },
      { root: "A:0", quality: "m7", beats: 4, func: "vi7" },
      { root: "D:0", quality: "m7", beats: 4, func: "ii7" },
      { root: "G:0", quality: "7", beats: 4, func: "V7" },
    ],
  },
};

const state = {
  workspace: null,
  chords: structuredClone(PRESETS["eb-minor-cadence"].chords),
  storeRoot: "harmony-bench-store",
  comparison: null,
  totalBeats: 16,
  candidates: [],
  selectedIndex: 0,
  reports: [],
};

const els = {
  error: document.getElementById("error-banner"),
  wsSelect: document.getElementById("workspace-select"),
  storeRoot: document.getElementById("store-root"),
  progLabel: document.getElementById("prog-label"),
  tempoBpm: document.getElementById("tempo-bpm"),
  keyTonic: document.getElementById("key-tonic"),
  keyMode: document.getElementById("key-mode"),
  altRule: document.getElementById("alt-rule"),
  authorName: document.getElementById("author-name"),
  chordsEditor: document.getElementById("chords-editor"),
  addChordBtn: document.getElementById("add-chord-btn"),
  proposeBtn: document.getElementById("propose-btn"),
  runStatus: document.getElementById("run-status"),
  resultsArea: document.getElementById("results-area"),
  proposalSummary: document.getElementById("proposal-summary"),
  candidatesGrid: document.getElementById("candidates-grid"),
  selectedTitle: document.getElementById("selected-title"),
  selectedMetrics: document.getElementById("selected-metrics"),
  rollCanvas: document.getElementById("roll-canvas"),
  previewAudio: document.getElementById("preview-audio"),
  fbActor: document.getElementById("fb-actor"),
  fbDecision: document.getElementById("fb-decision"),
  fbNote: document.getElementById("fb-note"),
  fbConfirmed: document.getElementById("fb-confirmed"),
  saveFbBtn: document.getElementById("save-fb-btn"),
  fbStatus: document.getElementById("fb-status"),
  reportsCount: document.getElementById("reports-count"),
  reportsList: document.getElementById("reports-list"),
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

function parseRoot(code) {
  const [step, alterStr] = code.split(":");
  return { step, alter: Number(alterStr) };
}

function midiName(midi) {
  const names = ["C", "Db", "D", "Eb", "E", "F", "Gb", "G", "Ab", "A", "Bb", "B"];
  return `${names[midi % 12]}${Math.floor(midi / 12) - 1}`;
}

function renderChordEditor() {
  els.chordsEditor.replaceChildren();
  state.chords.forEach((chord, idx) => {
    const row = document.createElement("div");
    row.className = "bench-chord-row";

    const rootSel = document.createElement("select");
    rootSel.className = "pk-select";
    rootSel.name = `chord-root-${idx}`;
    for (const [val, label] of ROOTS) {
      const opt = document.createElement("option");
      opt.value = val;
      opt.textContent = label;
      if (val === chord.root) opt.selected = true;
      rootSel.append(opt);
    }
    rootSel.addEventListener("change", () => {
      state.chords[idx].root = rootSel.value;
    });

    const qualSel = document.createElement("select");
    qualSel.className = "pk-select";
    qualSel.name = `chord-quality-${idx}`;
    for (const q of QUALITIES) {
      const opt = document.createElement("option");
      opt.value = q;
      opt.textContent = q;
      if (q === chord.quality) opt.selected = true;
      qualSel.append(opt);
    }
    qualSel.addEventListener("change", () => {
      state.chords[idx].quality = qualSel.value;
    });

    const beatsInput = document.createElement("input");
    beatsInput.type = "number";
    beatsInput.className = "pk-input";
    beatsInput.name = `chord-beats-${idx}`;
    beatsInput.min = "1";
    beatsInput.max = "32";
    beatsInput.step = "1";
    beatsInput.value = String(chord.beats);
    beatsInput.title = "Duration in quarter notes";
    beatsInput.addEventListener("change", () => {
      state.chords[idx].beats = Math.max(1, Math.min(32, Math.round(Number(beatsInput.value) || 4)));
    });

    const funcInput = document.createElement("input");
    funcInput.type = "text";
    funcInput.className = "pk-input";
    funcInput.name = `chord-func-${idx}`;
    funcInput.placeholder = "Function label (e.g. ii7)";
    funcInput.value = chord.func || "";
    funcInput.addEventListener("input", () => {
      state.chords[idx].func = funcInput.value;
    });

    const removeBtn = document.createElement("button");
    removeBtn.type = "button";
    removeBtn.className = "pk-btn pk-btn-ghost pk-btn-sm";
    removeBtn.textContent = "Remove";
    removeBtn.disabled = state.chords.length <= 1;
    removeBtn.addEventListener("click", () => {
      if (state.chords.length > 1) {
        state.chords.splice(idx, 1);
        renderChordEditor();
      }
    });

    row.append(rootSel, qualSel, beatsInput, funcInput, removeBtn);
    els.chordsEditor.append(row);
  });
}

function drawRoll(candidate) {
  const canvas = els.rollCanvas;
  const rect = canvas.getBoundingClientRect();
  const dpr = window.devicePixelRatio || 1;
  const width = Math.max(300, Math.floor(rect.width));
  const height = 220;
  canvas.width = width * dpr;
  canvas.height = height * dpr;
  const ctx = canvas.getContext("2d");
  ctx.scale(dpr, dpr);

  const styles = getComputedStyle(document.documentElement);
  const bg = styles.getPropertyValue("--surface-alt").trim() || "#efe9dc";
  const ink = styles.getPropertyValue("--ink").trim() || "#17364d";
  const accent = styles.getPropertyValue("--accent").trim() || "#254f70";
  const clay = styles.getPropertyValue("--clay").trim() || "#8b432e";
  const accentInk = styles.getPropertyValue("--accent-ink").trim() || "#0d1d29";
  const line = styles.getPropertyValue("--line").trim() || "#d6cebe";

  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, width, height);

  const notes = candidate.notes || [];
  if (notes.length === 0) {
    ctx.fillStyle = ink;
    ctx.font = "13px PocketText, system-ui, sans-serif";
    ctx.fillText("No notes generated for this candidate.", 16, 40);
    return;
  }

  let minPitch = 127;
  let maxPitch = 0;
  for (const n of notes) {
    const p = n.pitch.midi_note;
    if (p < minPitch) minPitch = p;
    if (p > maxPitch) maxPitch = p;
  }
  minPitch = Math.max(24, minPitch - 3);
  maxPitch = Math.min(108, maxPitch + 3);
  const spanPitch = Math.max(12, maxPitch - minPitch);
  const totalBeats = Math.max(1, state.totalBeats);
  const padLeft = 42;
  const padRight = 14;
  const padTop = 18;
  const padBottom = 24;
  const plotW = width - padLeft - padRight;
  const plotH = height - padTop - padBottom;

  // Beat gridlines
  ctx.strokeStyle = line;
  ctx.lineWidth = 1;
  ctx.font = "11px PocketText, system-ui, sans-serif";
  for (let b = 0; b <= totalBeats; b += 4) {
    const x = padLeft + (b / totalBeats) * plotW;
    ctx.beginPath();
    ctx.moveTo(x, padTop);
    ctx.lineTo(x, padTop + plotH);
    ctx.stroke();
    ctx.fillStyle = ink;
    if (b < totalBeats) ctx.fillText(`Bar ${Math.floor(b / 4) + 1}`, x + 3, height - 6);
  }

  // Octave markers on left
  for (let p = Math.ceil(minPitch / 12) * 12; p <= maxPitch; p += 12) {
    const y = padTop + plotH - ((p - minPitch) / spanPitch) * plotH;
    ctx.strokeStyle = line;
    ctx.beginPath();
    ctx.moveTo(padLeft, y);
    ctx.lineTo(padLeft + plotW, y);
    ctx.stroke();
    ctx.fillStyle = ink;
    ctx.fillText(midiName(p), 6, y + 4);
  }

  // Draw notes
  const noteH = Math.max(6, Math.min(13, plotH / spanPitch));
  for (const n of notes) {
    const onset = n.onset.n / n.onset.d;
    const dur = n.duration_qn.n / n.duration_qn.d;
    const p = n.pitch.midi_note;
    const x = padLeft + (onset / totalBeats) * plotW;
    const w = Math.max(4, (dur / totalBeats) * plotW - 2);
    const y = padTop + plotH - ((p - minPitch) / spanPitch) * plotH - noteH / 2;
    const isBass = n.role_ref === "bass";
    ctx.fillStyle = isBass ? clay : accent;
    ctx.fillRect(x, y, w, noteH);

    const wp = n.written_pitch;
    const label = wp
      ? `${wp.step}${wp.alter === 1 ? "#" : wp.alter === -1 ? "b" : ""}${wp.octave}`
      : midiName(p);
    if (w > 28) {
      ctx.fillStyle = accentInk;
      ctx.font = "10px PocketText, system-ui, sans-serif";
      ctx.fillText(label, x + 4, y + noteH - 2, w - 6);
    }
  }
}

function selectCandidate(index) {
  state.selectedIndex = index;
  const cand = state.candidates[index];
  if (!cand) return;

  for (const btn of els.candidatesGrid.querySelectorAll("button")) {
    btn.setAttribute("aria-pressed", String(Number(btn.dataset.index) === index));
  }
  els.selectedTitle.textContent = `${cand.variant_label} (${cand.voicing_profile})`;
  const m = cand.measurements || {};
  els.selectedMetrics.textContent = `${cand.generated_note_count} notes · L1 voice-leading ${m.total_l1_semitones ?? "—"} st · ${cand.previewFrames.toLocaleString()} frames @ ${cand.sampleRate} Hz`;
  els.previewAudio.src = clasp.mediaUrl(cand.previewAudioRelPath, state.workspace);
  els.fbStatus.textContent = "";
  drawRoll(cand);
}

function renderReports() {
  els.reportsCount.textContent = `${state.reports.length} saved`;
  els.reportsList.replaceChildren();
  if (state.reports.length === 0) {
    const li = document.createElement("li");
    li.className = "pk-muted";
    li.textContent = "No listening reports recorded in this session yet.";
    els.reportsList.append(li);
    return;
  }
  for (const rep of state.reports) {
    const li = document.createElement("li");
    const head = document.createElement("div");
    head.className = "pk-between";
    const who = document.createElement("strong");
    who.textContent = `${rep.actor} · ${rep.variantLabel}`;
    const badge = document.createElement("span");
    badge.className = "pk-pill pk-pill-listener";
    badge.textContent = rep.decision || "observation";
    head.append(who, badge);

    const body = document.createElement("p");
    body.className = "pk-no-margin";
    body.textContent = rep.note;

    const meta = document.createElement("span");
    meta.className = "pk-muted mono";
    meta.textContent = `actor_kind: human · frames [0, ${rep.frames}) · sha ${rep.sha.slice(0, 12)}…`;

    li.append(head, body, meta);
    els.reportsList.append(li);
  }
}

async function runProposalAndRender() {
  clearError();
  const selectedProfiles = Array.from(document.querySelectorAll('input[name="profile"]:checked')).map((i) => i.value);
  if (selectedProfiles.length === 0) {
    showError({ code: "invalid_arguments", message: "Select at least one voicing profile." });
    return;
  }

  const storeRoot = els.storeRoot.value.trim() || "harmony-bench-store";
  const label = els.progLabel.value.trim() || "Progression Sketch";
  const bpm = Math.max(40, Math.min(240, Math.round(Number(els.tempoBpm.value) || 112)));
  const author = els.authorName.value.trim() || "Musician";
  const tonic = parseRoot(els.keyTonic.value);
  const mode = els.keyMode.value;
  const altRule = els.altRule.value;

  let cursor = 0;
  const attr = { actor: author, actor_kind: "human", statement: label, uncertainty: [] };
  const spans = state.chords.map((c, idx) => {
    const start = cursor;
    cursor += c.beats;
    const sp = {
      span_id: `ch-${idx + 1}`,
      start_qn: { n: start, d: 1 },
      end_qn: { n: cursor, d: 1 },
      chord: { kind: "chord", root: parseRoot(c.root), quality: c.quality },
      basis: "authored",
      attribution: attr,
    };
    if (c.func && c.func.trim()) sp.function_label = c.func.trim();
    return sp;
  });
  state.totalBeats = cursor;
  state.storeRoot = storeRoot;

  els.proposeBtn.disabled = true;
  els.runStatus.textContent = "Creating progression, proposing voicings and synthesizing reference audio…";

  try {
    const progRes = await clasp.call(
      "harmony_progression_create",
      {
        store_root: storeRoot,
        request_id: clasp.newRequestId("prog"),
        definition: {
          label,
          clock: { space: "arrangement_qn", length_qn: { n: cursor, d: 1 }, pickup_qn: { n: 0, d: 1 } },
          key_regions: [
            {
              id: "kr-1",
              span_qn: [{ n: 0, d: 1 }, { n: cursor, d: 1 }],
              key: { tonic, mode },
              basis: "authored",
              attribution: attr,
            },
          ],
          spans,
        },
      },
      { workspace: state.workspace, actorKind: "human" },
    );
    const progHandle = progRes.artifacts.progression;

    const propRes = await clasp.call(
      "harmony_voicing_propose",
      {
        store_root: storeRoot,
        request_id: clasp.newRequestId("voicing"),
        definition: {
          label: `${label} voicings`,
          progression: progHandle,
          voicing_profiles: selectedProfiles,
          alt_voicing_rule: altRule,
          register_bounds: { bass_midi: [36, 55], comp_midi: [48, 74] },
        },
      },
      { workspace: state.workspace },
    );

    const tmRes = await clasp.call(
      "musical_time",
      {
        operation: "create",
        store_root: storeRoot,
        request_id: clasp.newRequestId("tmap"),
        definition: {
          source_context: {
            schema: "pocket.time-context/v1",
            context_id: `bench-clock-${bpm}`,
            attribution: `Harmony Bench ${bpm} BPM`,
          },
          domain_qn: { start: { n: 0, d: 1 }, end: { n: cursor, d: 1 } },
          tempo: [{ at_qn: { n: 0, d: 1 }, bpm: { n: bpm, d: 1 }, interpolation: "step" }],
          host_origin: { arrangement_qn: { n: 0, d: 1 }, host_seconds: { n: 0, d: 1 } },
        },
      },
      { workspace: state.workspace },
    );
    const timeMapHandle = tmRes.artifacts.time_map;

    const builtCandidates = [];
    for (const cand of propRes.candidates) {
      const [notesRes, renderRes] = await Promise.all([
        clasp.call(
          "material_query",
          { material: cand.material, store_root: storeRoot, query: "events", limit: 400 },
          { workspace: state.workspace },
        ),
        clasp.call(
          "midi_reference_render",
          {
            store_root: storeRoot,
            request_id: clasp.newRequestId("render"),
            material: cand.material,
            time_map: timeMapHandle,
            sample_rate: 44100,
            channels: 2,
            label: cand.variant_label,
          },
          { workspace: state.workspace },
        ),
      ]);
      const prevRes = await clasp.call(
        "practice_preview",
        {
          store_root: storeRoot,
          request_id: clasp.newRequestId("prev"),
          render: renderRes.artifacts.render,
          profile: "browser-pcm16-original-rate/v1",
        },
        { workspace: state.workspace },
      );
      const cleanStore = storeRoot.replace(/\/+$/, "");
      builtCandidates.push({
        ...cand,
        notes: (notesRes.records || []).filter((r) => r.pitch),
        renderHandle: renderRes.artifacts.render,
        previewHandle: prevRes.artifacts.preview,
        previewAudioRelPath: `${cleanStore}/${prevRes.artifacts.audio.artifact_uri}`,
        previewFrames: prevRes.change_summary.frames,
        sampleRate: prevRes.change_summary.sample_rate,
      });
    }

    let comparisonHandle = null;
    if (builtCandidates.length >= 2) {
      const compRes = await clasp.call(
        "midi_reference_compare",
        {
          store_root: storeRoot,
          request_id: clasp.newRequestId("compare"),
          question: `Compare voicings for ${label}`,
          baseline_render: builtCandidates[0].renderHandle,
          candidate_renders: builtCandidates.slice(1).map((c) => c.renderHandle),
          attribution: { actor: author, actor_kind: "human", statement: `Voicing comparison for ${label}`, uncertainty: [] },
        },
        { workspace: state.workspace, actorKind: "human" },
      );
      comparisonHandle = compRes.artifacts.comparison;
    }

    state.comparison = comparisonHandle;
    state.candidates = builtCandidates;

    els.resultsArea.hidden = false;
    els.proposalSummary.textContent = `${builtCandidates.length} deterministic voicing candidates rendered at ${bpm} BPM (44.1 kHz PCM16 reference preview).`;

    els.candidatesGrid.replaceChildren(
      ...builtCandidates.map((cand, idx) => {
        const btn = document.createElement("button");
        btn.type = "button";
        btn.className = "bench-cand-btn";
        btn.dataset.index = String(idx);
        btn.setAttribute("aria-pressed", String(idx === 0));

        const title = document.createElement("strong");
        title.textContent = cand.voicing_profile;
        const m = cand.measurements || {};
        const stats = document.createElement("span");
        stats.className = "pk-muted";
        stats.textContent = `${cand.generated_note_count} notes · L1 motion ${m.total_l1_semitones ?? "—"} st`;
        const lowInt = document.createElement("span");
        lowInt.className = "pk-pill";
        lowInt.textContent = `low-interval notes: ${m.low_interval_observation_count ?? 0}`;

        btn.append(title, stats, lowInt);
        btn.addEventListener("click", () => selectCandidate(idx));
        return btn;
      }),
    );

    els.fbActor.value = author;
    selectCandidate(0);
    renderReports();
    els.runStatus.textContent = `Ready — ${builtCandidates.length} voicings synthesized.`;
  } catch (err) {
    showError(err);
    els.runStatus.textContent = "Refused — inspect the structured error above.";
  } finally {
    els.proposeBtn.disabled = false;
  }
}

async function saveFeedback() {
  clearError();
  const cand = state.candidates[state.selectedIndex];
  if (!cand || !state.comparison) {
    showError({
      code: "invalid_request",
      message: "Select at least two voicing profiles so Pocket creates a comparison before saving listening feedback.",
    });
    return;
  }
  const actor = els.fbActor.value.trim();
  const note = els.fbNote.value.trim();
  if (!actor || !note) {
    showError({ code: "invalid_arguments", message: "Enter both your reviewer name and listening observation." });
    return;
  }
  if (!els.fbConfirmed.checked) {
    showError({
      code: "invalid_request",
      message: "Confirm that you listened to this reference preview before saving a human listening report.",
    });
    return;
  }

  els.saveFbBtn.disabled = true;
  try {
    const decision = els.fbDecision.value || null;
    const res = await clasp.call(
      "practice_feedback",
      {
        store_root: state.storeRoot,
        request_id: clasp.newRequestId("feedback"),
        comparison: state.comparison,
        render: cand.renderHandle,
        interval_frames: [0, cand.previewFrames],
        actor,
        actor_kind: "human",
        note,
        decision,
        preview: cand.previewHandle,
      },
      { workspace: state.workspace, actorKind: "human" },
    );
    state.reports.unshift({
      actor,
      note,
      decision,
      variantLabel: cand.voicing_profile,
      frames: cand.previewFrames,
      sha: res.artifacts.feedback.sha256,
    });
    els.fbNote.value = "";
    els.fbConfirmed.checked = false;
    els.fbStatus.textContent = `Saved pocket.practice-feedback/v2 (${res.artifacts.feedback.sha256.slice(0, 12)}…)`;
    renderReports();
  } catch (err) {
    showError(err);
  } finally {
    els.saveFbBtn.disabled = false;
  }
}

for (const btn of document.querySelectorAll("[data-preset]")) {
  btn.addEventListener("click", () => {
    const preset = PRESETS[btn.dataset.preset];
    if (!preset) return;
    els.progLabel.value = preset.label;
    els.keyTonic.value = preset.tonic;
    els.keyMode.value = preset.mode;
    els.tempoBpm.value = String(preset.bpm);
    state.chords = structuredClone(preset.chords);
    renderChordEditor();
  });
}

els.addChordBtn.addEventListener("click", () => {
  state.chords.push({ root: "C:0", quality: "maj7", beats: 4, func: "" });
  renderChordEditor();
});
els.proposeBtn.addEventListener("click", runProposalAndRender);
els.saveFbBtn.addEventListener("click", saveFeedback);
els.wsSelect.addEventListener("change", () => {
  state.workspace = els.wsSelect.value;
});
window.addEventListener("resize", () => {
  if (state.candidates[state.selectedIndex]) drawRoll(state.candidates[state.selectedIndex]);
});

async function init() {
  renderChordEditor();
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
  } catch (err) {
    showError(err);
  }
}

init();
