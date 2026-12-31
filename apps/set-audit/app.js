/* SPDX-License-Identifier: MIT */
import { ClaspClient } from "/clasp/v1/client.mjs";
import {
  SEAM_VERDICTS,
  formatSeamReviewMarkdown,
  isAuditionManifest,
  readStoredJson,
  sanitizeSeamReviewState,
  seamReviewStorageKey,
  updateSeamReview,
  writeStoredJson,
} from "./audition.mjs";
import { initAuditionLab } from "./audition-lab.mjs";

export {
  AUDITION_OPTION_KEYS,
  auditionStorageKey,
  computeOptionSwitch,
  formatAuditionDecisionsMarkdown,
  formatSeamReviewMarkdown,
  isAuditionManifest,
  normalizeAuditionManifest,
  optionKeyForShortcut,
  resolveAuditionLabUrl,
} from "./audition.mjs";

export const RHYTHM_PROFILES = Object.freeze([
  Object.freeze({ value: "auto", label: "auto (Auto 16-Step 4/4 + 2-Step + Half-Time)" }),
  Object.freeze({ value: "four_on_floor", label: "four_on_floor (4/4 Kick & 2/4 Backbeat)" }),
  Object.freeze({ value: "dnb_twostep", label: "dnb_twostep (2-Step / Jungle / DnB)" }),
  Object.freeze({ value: "broken_beat", label: "broken_beat (Syncopated / Broken Beat)" }),
  Object.freeze({ value: "halftime_beat3", label: "halftime_beat3 (Half-Time Beat-3 Backbeat)" }),
  Object.freeze({ value: "ambient_coda", label: "ambient_coda (Beatless / Ambient Coda)" }),
]);

const VALID_RHYTHM_PROFILE_SET = new Set(RHYTHM_PROFILES.map((p) => p.value));

export function parseSetAuditQuery(search = "") {
  const qs = new URLSearchParams(typeof search === "string" ? search : "");
  const rawProfile = (qs.get("rhythm_profile") || "").trim();
  const rawAuto = (qs.get("autorun") || "").trim().toLowerCase();
  return {
    build_dir: (qs.get("build_dir") || "").trim(),
    audition_dir: (qs.get("audition_dir") || "").trim(),
    wav: (qs.get("wav") || qs.get("wav_path") || "").trim(),
    rhythm_profile: VALID_RHYTHM_PROFILE_SET.has(rawProfile) ? rawProfile : "",
    transition: (qs.get("transition") || "").trim(),
    audition_lab: (qs.get("audition_lab") || qs.get("audition_plan") || "").trim(),
    audition_option: /^[A-D]$/i.test((qs.get("option") || qs.get("station") || "").trim())
      ? (qs.get("option") || qs.get("station")).trim().toUpperCase()
      : "",
    audition_mode: ["ab", "abx"].includes((qs.get("mode") || "").trim().toLowerCase())
      ? qs.get("mode").trim().toLowerCase()
      : "",
    autorun: rawAuto === "1" || rawAuto === "true" || rawAuto === "yes",
  };
}

function finiteOrNull(value) {
  if (value === null || value === undefined || value === "") return null;
  const n = Number(value);
  return Number.isFinite(n) ? n : null;
}

function pad2(n) {
  const num = finiteOrNull(n);
  return num === null ? "??" : String(Math.trunc(num)).padStart(2, "0");
}

export function makeBeatToSec(raw) {
  if (!raw || typeof raw !== "object") return null;
  const curveRaw = Array.isArray(raw.tempo_curve) ? raw.tempo_curve : [];
  const pts = [];
  for (const pt of curveRaw) {
    if (Array.isArray(pt) && pt.length >= 2) {
      const b = finiteOrNull(pt[0]);
      const bpm = finiteOrNull(pt[1]);
      if (b !== null && bpm !== null && bpm > 0) pts.push([b, bpm]);
    } else if (pt && typeof pt === "object") {
      const b = finiteOrNull(pt.beat);
      const bpm = finiteOrNull(pt.bpm);
      if (b !== null && bpm !== null && bpm > 0) pts.push([b, bpm]);
    }
  }
  pts.sort((a, b) => a[0] - b[0]);

  const baseBpm = finiteOrNull(raw.tempo_bpm);
  if (pts.length === 0 && (baseBpm === null || baseBpm <= 0)) {
    return null;
  }
  const tcPts = pts.length > 0 ? pts : [[0.0, baseBpm]];

  return function beatToSec(beat) {
    const b = finiteOrNull(beat);
    if (b === null) return null;
    if (b <= tcPts[0][0]) {
      return (b * 60.0) / tcPts[0][1];
    }
    let t = (tcPts[0][0] * 60.0) / tcPts[0][1];
    for (let i = 0; i < tcPts.length - 1; i += 1) {
      const [b0, r0] = tcPts[i];
      const [b1, r1] = tcPts[i + 1];
      if (b <= b1) {
        const db = b - b0;
        if (Math.abs(r1 - r0) < 1e-6 || b1 <= b0) {
          t += (db * 60.0) / r0;
        } else {
          const rmid = r0 + (r1 - r0) * (db / (b1 - b0));
          t += ((60.0 * (b1 - b0)) / (r1 - r0)) * Math.log(rmid / r0);
        }
        return t;
      }
      if (Math.abs(r1 - r0) < 1e-6 || b1 <= b0) {
        t += ((b1 - b0) * 60.0) / r0;
      } else {
        t += ((60.0 * (b1 - b0)) / (r1 - r0)) * Math.log(r1 / r0);
      }
    }
    const [lastB, lastR] = tcPts[tcPts.length - 1];
    return t + ((b - lastB) * 60.0) / lastR;
  };
}

function normalizeSlotIndex(oneBasedVal, zeroBasedVal, fallbackOneBased = null) {
  const oneBased = finiteOrNull(oneBasedVal);
  if (oneBased !== null) return Math.trunc(oneBased);
  const zeroBased = finiteOrNull(zeroBasedVal);
  if (zeroBased !== null) return Math.trunc(zeroBased) + 1;
  return fallbackOneBased;
}

export function classifyTrackSeverity(track, reportHardFlags = null) {
  const flags = Array.isArray(track?.flags) ? track.flags.map(String) : [];
  if (flags.length === 0) return "sa-ok";
  const slotPrefix = `S${pad2(track.index)} `;
  if (Array.isArray(reportHardFlags)) {
    return reportHardFlags.some((hf) => String(hf).startsWith(slotPrefix)) ? "sa-hard" : "sa-warn";
  }
  const prof = String(track?.rhythm_profile || "four_on_floor");
  const g = track?.grid && typeof track.grid === "object" ? track.grid : {};
  const isAutoTwostep = prof === "auto" && Boolean(g.twostep_bar1_locked);
  const isHalftimeOk =
    prof === "halftime_beat3" ||
    prof === "dnb_twostep" ||
    prof === "broken_beat" ||
    (prof === "auto" && Boolean(g.halftime_beat3_backbeat));
  const kickMed = Math.abs(finiteOrNull(g.kick_med_ms) ?? 0);

  for (const f of flags) {
    if (/^(START_DRIFT=|KICK_EARLY_LATE=|KICK_OFFSET=|BPM_DRIFT=|ARR_MOD16=|PEAK_HOT=)/.test(f)) {
      return "sa-hard";
    }
    if (f.startsWith("PUNCH_BIN=")) {
      if (prof === "four_on_floor" || (!isAutoTwostep && prof !== "dnb_twostep" && prof !== "broken_beat" && kickMed > 22.0)) {
        return "sa-hard";
      }
    }
    if (f.startsWith("CLAP_FLIP") && !isHalftimeOk) {
      return "sa-hard";
    }
  }
  return "sa-warn";
}

export function classifyTransitionSeverity(tx, trackBySlot, reportHardFlags = null) {
  const flags = Array.isArray(tx?.flags) ? tx.flags.map(String) : [];
  if (flags.length === 0) return "sa-ok";
  const txPrefix = `${String(tx?.id || "")}:`;
  if (Array.isArray(reportHardFlags) && tx?.id) {
    return reportHardFlags.some((hf) => String(hf).startsWith(txPrefix)) ? "sa-hard" : "sa-warn";
  }
  const outTrack = trackBySlot.get(tx.outgoing_slot_index) || {};
  const inTrack = trackBySlot.get(tx.incoming_slot_index) || {};
  const syncopatedHandoff =
    outTrack.rhythm_profile === "dnb_twostep" ||
    outTrack.rhythm_profile === "broken_beat" ||
    inTrack.rhythm_profile === "dnb_twostep" ||
    inTrack.rhythm_profile === "broken_beat" ||
    (outTrack.rhythm_profile === "auto" && Boolean(outTrack.grid?.twostep_bar1_locked)) ||
    (inTrack.rhythm_profile === "auto" && Boolean(inTrack.grid?.twostep_bar1_locked));

  for (const f of flags) {
    if (/^(PUNCH_LAG=|OV_NON16=|RAMP_IN_OV=|PEAK_HOT=)/.test(f)) {
      return "sa-hard";
    }
    if (f.startsWith("HALFBEAT_TENSION") && !syncopatedHandoff) {
      return "sa-hard";
    }
  }
  return "sa-warn";
}

export function normalizeReport(raw) {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
    throw new Error("Expected a JSON object containing an audit report, audition plan, or build manifest.");
  }

  const globalProfile = VALID_RHYTHM_PROFILE_SET.has(String(raw.rhythm_profile))
    ? String(raw.rhythm_profile)
    : "four_on_floor";
  const beatToSec = makeBeatToSec(raw);

  const rawTracks = Array.isArray(raw.tracks)
    ? raw.tracks
    : (Array.isArray(raw.slots) ? raw.slots : []);
  const tracksZeroBased =
    rawTracks.length > 0 &&
    rawTracks.every((t, idx) => finiteOrNull(t?.index) === idx);

  const tracks = rawTracks.map((t, pos) => {
    const rawIdx = finiteOrNull(t?.index);
    const slotIndex =
      rawIdx !== null
        ? (tracksZeroBased ? Math.trunc(rawIdx) + 1 : Math.trunc(rawIdx))
        : pos + 1;
    const prof = VALID_RHYTHM_PROFILE_SET.has(String(t?.rhythm_profile || t?.groove_profile))
      ? String(t.rhythm_profile || t.groove_profile)
      : globalProfile;
    return {
      ...t,
      index: slotIndex,
      label: String(t?.label ?? ""),
      rhythm_profile: prof,
      grid: t?.grid && typeof t.grid === "object" ? t.grid : {},
      flags: Array.isArray(t?.flags) ? t.flags.map(String) : [],
    };
  });

  const trackBySlot = new Map();
  for (const t of tracks) {
    trackBySlot.set(t.index, t);
  }

  let rawTransitions = Array.isArray(raw.transitions) ? raw.transitions : [];
  let synthesizedFromManifest = false;

  // Fallback when audition_plan.json is missing: synthesize transition seams from consecutive slots/tracks.
  if (rawTransitions.length === 0 && tracks.length >= 2) {
    const hasArrangementBeats = tracks.some(
      (t) => finiteOrNull(t.arr_start_beat) !== null || finiteOrNull(t.arr_end_beat) !== null
    );
    if (hasArrangementBeats) {
      synthesizedFromManifest = true;
      rawTransitions = [];
      for (let i = 0; i < tracks.length - 1; i += 1) {
        const outT = tracks[i];
        const inT = tracks[i + 1];
        const ovStartB = finiteOrNull(inT.arr_start_beat);
        const ovEndRaw = finiteOrNull(outT.arr_end_beat);
        const ovPrev = finiteOrNull(inT.overlap_from_prev);
        const ovEndB =
          ovEndRaw !== null && ovStartB !== null
            ? Math.max(ovEndRaw, ovStartB)
            : (ovStartB !== null && ovPrev !== null ? ovStartB + Math.max(0, ovPrev) : ovStartB);
        const mode = String(inT.transition_mode || inT.mode || "seam");
        let swapBeat = ovStartB;
        if (ovStartB !== null && ovEndB !== null) {
          const explicitSwap = finiteOrNull(inT.swap_arr_beat);
          if (mode === "hardcut" || mode === "stark" || mode === "chapter_breath") {
            swapBeat = ovStartB;
          } else if (explicitSwap !== null && explicitSwap > ovStartB) {
            swapBeat = explicitSwap;
          } else {
            swapBeat = 0.5 * (ovStartB + ovEndB);
          }
        }
        rawTransitions.push({
          transition_id: `T${pad2(i + 1)}`,
          outgoing_slot_index: outT.index,
          incoming_slot_index: inT.index,
          transition_mode: mode,
          overlap_beats: ovStartB !== null && ovEndB !== null ? [ovStartB, ovEndB] : null,
          swap_beat: swapBeat,
          flags: [],
        });
      }
    }
  }

  const transitionsZeroBasedSlotIdx =
    rawTransitions.length > 0 &&
    rawTransitions.some(
      (tx) => finiteOrNull(tx?.outgoing_slot_index) === 0 || finiteOrNull(tx?.incoming_slot_index) === 0
    );

  const transitions = rawTransitions.map((tx, pos) => {
    const rawOutOne = finiteOrNull(tx?.outgoing_slot_index);
    const rawInOne = finiteOrNull(tx?.incoming_slot_index);
    const outSlot = normalizeSlotIndex(
      rawOutOne !== null && transitionsZeroBasedSlotIdx ? rawOutOne + 1 : rawOutOne,
      tx?.outgoing_index,
      tracks[pos]?.index ?? null
    );
    const inSlot = normalizeSlotIndex(
      rawInOne !== null && transitionsZeroBasedSlotIdx ? rawInOne + 1 : rawInOne,
      tx?.incoming_index,
      outSlot !== null && trackBySlot.has(outSlot + 1) ? outSlot + 1 : (tracks[pos + 1]?.index ?? null)
    );
    const outTrack = outSlot !== null ? trackBySlot.get(outSlot) : null;
    const inTrack = inSlot !== null ? trackBySlot.get(inSlot) : null;

    let ovB = finiteOrNull(tx?.ov_b);
    let ovStartBeat = finiteOrNull(tx?.overlap_start_beat);
    let ovEndBeat = finiteOrNull(tx?.overlap_end_beat);
    if (Array.isArray(tx?.overlap_beats) && tx.overlap_beats.length >= 2) {
      const b0 = finiteOrNull(tx.overlap_beats[0]);
      const b1 = finiteOrNull(tx.overlap_beats[1]);
      if (b0 !== null && ovStartBeat === null) ovStartBeat = b0;
      if (b1 !== null && ovEndBeat === null) ovEndBeat = b1;
      if (ovB === null && b0 !== null && b1 !== null) ovB = Math.max(0, b1 - b0);
    } else if (ovB === null && finiteOrNull(tx?.overlap_beats) !== null) {
      ovB = Math.max(0, finiteOrNull(tx.overlap_beats));
    }
    if (ovStartBeat === null && inTrack && finiteOrNull(inTrack.arr_start_beat) !== null) {
      ovStartBeat = finiteOrNull(inTrack.arr_start_beat);
    }
    if (ovEndBeat === null && outTrack && finiteOrNull(outTrack.arr_end_beat) !== null) {
      ovEndBeat = finiteOrNull(outTrack.arr_end_beat);
    }
    if (ovB === null) {
      if (inTrack && finiteOrNull(inTrack.overlap_from_prev) !== null) {
        ovB = Math.max(0, finiteOrNull(inTrack.overlap_from_prev));
      } else if (ovStartBeat !== null && ovEndBeat !== null) {
        ovB = Math.max(0, ovEndBeat - ovStartBeat);
      } else {
        ovB = 0;
      }
    }

    const overlapStartSec =
      finiteOrNull(tx?.overlap_start_sec) ??
      (ovStartBeat !== null && beatToSec ? beatToSec(ovStartBeat) : null) ??
      (ovEndBeat !== null && beatToSec ? beatToSec(Math.max(0, ovEndBeat - ovB)) : null);

    const swapBeat =
      finiteOrNull(tx?.swap_beat) ??
      (inTrack ? finiteOrNull(inTrack.swap_arr_beat) : null);
    const swapSec =
      finiteOrNull(tx?.swap_sec) ??
      (swapBeat !== null && beatToSec ? beatToSec(swapBeat) : null);

    const winStartBeat =
      Array.isArray(tx?.window_beats) && tx.window_beats.length >= 1
        ? finiteOrNull(tx.window_beats[0])
        : null;
    const windowStartSec =
      finiteOrNull(tx?.window_start_sec) ??
      (winStartBeat !== null && beatToSec ? beatToSec(winStartBeat) : null);

    const seamSec = overlapStartSec ?? swapSec ?? windowStartSec ?? finiteOrNull(tx?.start_sec);

    return {
      ...tx,
      id: String(tx?.id ?? tx?.transition_id ?? `T${pad2(pos + 1)}`),
      outgoing_slot_index: outSlot,
      incoming_slot_index: inSlot,
      mode: String(tx?.mode ?? tx?.transition_mode ?? ""),
      ov_b: ovB,
      overlap_start_sec: overlapStartSec,
      swap_sec: swapSec,
      window_start_sec: windowStartSec,
      seam_sec: seamSec,
      flags: Array.isArray(tx?.flags) ? tx.flags.map(String) : [],
    };
  });

  const rawAux = Array.isArray(raw.aux)
    ? raw.aux
    : (Array.isArray(raw.aux_clips) ? raw.aux_clips : []);
  const aux = rawAux.map((a, pos) => {
    const startSec =
      finiteOrNull(a?.start_sec) ??
      (finiteOrNull(a?.arr_start_beat) !== null && beatToSec ? beatToSec(a.arr_start_beat) : null);
    return {
      ...a,
      index: finiteOrNull(a?.index) !== null ? Math.trunc(Number(a.index)) : pos + 1,
      label: String(a?.label ?? ""),
      lane: String(a?.lane ?? "aux"),
      start_sec: startSec,
      flags: Array.isArray(a?.flags) ? a.flags.map(String) : [],
    };
  });

  const wavPath = String(raw.wav_path ?? raw.full_set_render_path ?? raw.master_render_path ?? "");
  const proposedTrims = Array.isArray(raw.proposed_trims)
    ? raw.proposed_trims.map((p) => ({
        slot_index: Math.trunc(Number(p?.slot_index ?? 0)),
        label: String(p?.label ?? ""),
        phase_trim_ms: Number(p?.phase_trim_ms ?? 0),
        beat_shift: Math.trunc(Number(p?.beat_shift ?? 0)),
        reasons: Array.isArray(p?.reasons) ? p.reasons.map(String) : [],
      }))
    : [];

  return {
    ...raw,
    rhythm_profile: globalProfile,
    wav_path: wavPath,
    opener_ok: raw.opener_ok === undefined ? null : Boolean(raw.opener_ok),
    hard_flags: Array.isArray(raw.hard_flags) ? raw.hard_flags.map(String) : null,
    advisory_flags: Array.isArray(raw.advisory_flags) ? raw.advisory_flags.map(String) : null,
    tracks,
    trackBySlot,
    transitions,
    synthesized_transitions: synthesizedFromManifest,
    aux,
    proposed_trims: proposedTrims,
  };
}

function makeEl(doc, tag, { className = "", text = null, dataset = null } = {}, ...children) {
  const node = doc.createElement(tag);
  if (className) node.className = className;
  if (text !== null && text !== undefined) node.textContent = String(text);
  for (const [name, value] of Object.entries(dataset || {})) {
    node.setAttribute(`data-${name.replace(/[A-Z]/g, (c) => `-${c.toLowerCase()}`)}`, String(value));
  }
  for (const child of children) {
    if (child !== null && child !== undefined) {
      node.append(child);
    }
  }
  return node;
}

export function initSetAuditApp(doc = document, client = null) {
  const clasp = client || ClaspClient.fromDocument(doc);
  const errorBox = doc.getElementById("error");
  const buildDirInput = doc.getElementById("build-dir");
  const auditionDirInput = doc.getElementById("audition-dir");
  const rhythmProfileSelect = doc.getElementById("rhythm-profile");
  const runAuditBtn = doc.getElementById("run-audit-btn");
  const jsonFileInput = doc.getElementById("json-file");
  const wavSelect = doc.getElementById("wav-select");
  const reportMeta = doc.getElementById("report-meta");
  const summarySection = doc.getElementById("summary-section");
  const playerSection = doc.getElementById("player-section");
  const tracksSection = doc.getElementById("tracks-section");
  const transitionsSection = doc.getElementById("transitions-section");
  const auxSection = doc.getElementById("aux-section");
  const trimsSection = doc.getElementById("trims-section");
  const player = doc.getElementById("player");
  const nowPlaying = doc.getElementById("now-playing");
  const tracksTbody = doc.getElementById("tracks-tbody");
  const transitionsTbody = doc.getElementById("transitions-tbody");
  const auxTbody = doc.getElementById("aux-tbody");
  const trimsOutput = doc.getElementById("trims-output");
  const copyTrimsBtn = doc.getElementById("copy-trims-btn");
  const reviewSection = doc.getElementById("review-section");
  const reviewOverallInput = doc.getElementById("review-overall-notes");
  const reviewCopyBtn = doc.getElementById("review-copy-btn");
  const reviewToast = doc.getElementById("review-toast");
  const reviewOutput = doc.getElementById("review-output");
  const storage = (() => {
    try {
      return typeof localStorage !== "undefined" ? localStorage : null;
    } catch {
      return null;
    }
  })();

  let currentReport = null;
  let seamState = null;
  let seamStorageKey = "";
  let reviewToastTimer = null;
  let workspaceAudioPaths = [];
  const trimState = new Map();
  const slotProfileOverrides = new Map();

  // Generation counters guarding against stale async Clasp responses and overlapping loads.
  let loadGeneration = 0;
  let inFlightRunGeneration = 0;
  let cachedAuditRequiredFields = null;
  let pendingSeekCleanup = null;

  function showError(msg) {
    errorBox.hidden = false;
    errorBox.textContent = String(msg || "Unexpected error");
  }

  function clearError() {
    errorBox.hidden = true;
    errorBox.textContent = "";
  }

  function matchWorkspaceAudio(wavPath) {
    if (!wavPath || workspaceAudioPaths.length === 0) return "";
    const norm = String(wavPath).replace(/\\/g, "/").replace(/^\/+/, "");
    if (workspaceAudioPaths.includes(norm)) return norm;
    const rawNorm = String(wavPath).replace(/\\/g, "/");
    const suffixMatches = workspaceAudioPaths.filter(
      (entry) => rawNorm.endsWith(`/${entry}`) || entry.endsWith(`/${norm}`)
    );
    if (suffixMatches.length === 1) return suffixMatches[0];
    const base = rawNorm.split("/").pop();
    if (!base) return "";
    const baseMatches = workspaceAudioPaths.filter((entry) => entry === base || entry.endsWith(`/${base}`));
    return baseMatches.length === 1 ? baseMatches[0] : "";
  }

  function autoSelectMasterAudio(wavPath) {
    if (wavSelect.value) return;
    const matched = matchWorkspaceAudio(wavPath);
    if (matched) {
      wavSelect.value = matched;
    }
  }

  function renderTrimExport() {
    const entries = [];
    for (const [slotIdx, vals] of trimState.entries()) {
      const ms = Number(vals.phase_trim_ms || 0);
      const bs = Math.trunc(Number(vals.beat_shift || 0));
      if (Math.abs(ms) > 0.01 || bs !== 0) {
        const item = { slot_index: slotIdx, phase_trim_ms: ms, beat_shift: bs };
        if (Array.isArray(vals.reasons) && vals.reasons.length > 0) {
          item.reasons = vals.reasons;
        }
        entries.push(item);
      }
    }
    entries.sort((a, b) => a.slot_index - b.slot_index);
    trimsOutput.textContent = JSON.stringify(
      { schema: "pocket.set-trim-proposals/v1", trims: entries },
      null,
      2
    );
  }

  function renderReviewExport() {
    if (!currentReport || !seamState || !reviewOutput) return;
    reviewOutput.textContent = formatSeamReviewMarkdown(currentReport, seamState);
  }

  function commitSeamState(next) {
    seamState = next;
    writeStoredJson(storage, seamStorageKey, seamState);
    renderReviewExport();
  }

  function makeSeamReviewCell(tx) {
    const entry = seamState.transitions[tx.id] || { verdict: "", notes: "" };
    const stack = makeEl(doc, "div", { className: "sa-profile-stack" });
    const select = makeEl(doc, "select", { className: "pk-select sa-slot-profile" });
    select.setAttribute("aria-label", `${tx.id} listener verdict`);
    for (const v of SEAM_VERDICTS) {
      const opt = makeEl(doc, "option", { text: v.label });
      opt.value = v.value;
      select.append(opt);
    }
    select.value = entry.verdict;
    select.addEventListener("change", () => commitSeamState(updateSeamReview(seamState, tx.id, { verdict: select.value })));
    const note = makeEl(doc, "input", { className: "pk-input sa-seam-note" });
    note.type = "text";
    note.placeholder = "Notes";
    note.value = entry.notes;
    note.setAttribute("aria-label", `${tx.id} listener notes`);
    note.addEventListener("input", () => commitSeamState(updateSeamReview(seamState, tx.id, { notes: note.value })));
    stack.append(select, note);
    return makeEl(doc, "td", {}, stack);
  }

  function seekAndPlay(sec, label) {
    const targetSec = finiteOrNull(sec);
    if (targetSec === null) {
      showError("Seam timestamp unavailable for this transition.");
      return;
    }
    let audioPath = wavSelect.value;
    if (!audioPath && currentReport?.wav_path) {
      autoSelectMasterAudio(currentReport.wav_path);
      audioPath = wavSelect.value;
    }
    if (!audioPath) {
      showError("Select a rendered master audio file in the workspace to audition seams.");
      return;
    }
    clearError();
    if (pendingSeekCleanup) {
      pendingSeekCleanup();
      pendingSeekCleanup = null;
    }

    const targetUrl = clasp.mediaUrl(audioPath);
    const resolvedHref =
      typeof window !== "undefined" && window.location?.origin
        ? new URL(targetUrl, window.location.origin).href
        : targetUrl;
    if (player.src !== resolvedHref || player.error) {
      player.src = targetUrl;
      if (player.error) {
        player.load?.();
      }
    }
    playerSection.hidden = false;
    nowPlaying.textContent = String(label || "Master Render");
    const startAt = Math.max(0, targetSec - 2.0);

    const doSeek = () => {
      if (pendingSeekCleanup) {
        pendingSeekCleanup();
        pendingSeekCleanup = null;
      }
      try {
        player.currentTime = startAt;
      } catch {
        // Ignore seek failures on uninitialized mock elements.
      }
      const playPromise = player.play?.();
      if (playPromise && typeof playPromise.catch === "function") {
        playPromise.catch(() => {});
      }
    };

    const onError = () => {
      if (pendingSeekCleanup) {
        pendingSeekCleanup();
        pendingSeekCleanup = null;
      }
      showError(`Unable to stream audio from workspace path: ${audioPath}`);
    };

    if ((player.readyState ?? 0) >= 1) {
      doSeek();
    } else {
      pendingSeekCleanup = () => {
        player.removeEventListener("loadedmetadata", doSeek);
        player.removeEventListener("error", onError);
      };
      player.addEventListener("loadedmetadata", doSeek, { once: true });
      player.addEventListener("error", onError, { once: true });
    }
  }

  function renderReport(rawReport) {
    const report = normalizeReport(rawReport);
    currentReport = report;

    if (VALID_RHYTHM_PROFILE_SET.has(report.rhythm_profile)) {
      rhythmProfileSelect.value = report.rhythm_profile;
    }
    autoSelectMasterAudio(report.wav_path);

    seamStorageKey = seamReviewStorageKey(report);
    seamState = sanitizeSeamReviewState(report, readStoredJson(storage, seamStorageKey));
    if (reviewOverallInput) reviewOverallInput.value = seamState.overall_notes;
    if (reviewSection) reviewSection.hidden = report.transitions.length === 0;

    trimState.clear();
    const proposalBySlot = new Map();
    for (const p of report.proposed_trims) {
      proposalBySlot.set(p.slot_index, p);
      trimState.set(p.slot_index, {
        phase_trim_ms: p.phase_trim_ms,
        beat_shift: p.beat_shift,
        reasons: p.reasons,
      });
    }

    if (reportMeta) {
      const parts = [];
      if (report.schema) parts.push(`schema: ${report.schema}`);
      parts.push(`profile: ${report.rhythm_profile}`);
      if (report.wav_path) {
        const wavName = String(report.wav_path).replace(/\\/g, "/").split("/").pop();
        parts.push(`audio: ${wavName}`);
      }
      if (report.synthesized_transitions) {
        parts.push("seams: synthesized from slot beat grid (no audition_plan.json)");
      }
      reportMeta.textContent = parts.join(" · ");
      reportMeta.hidden = parts.length === 0;
    }

    summarySection.hidden = false;
    tracksSection.hidden = report.tracks.length === 0;
    transitionsSection.hidden = report.transitions.length === 0;
    if (auxSection) auxSection.hidden = report.aux.length === 0;
    trimsSection.hidden = report.tracks.length === 0 && report.proposed_trims.length === 0;

    doc.getElementById("kpi-opener").textContent =
      report.opener_ok === null ? "—" : (report.opener_ok ? "OK" : "FLAG");
    const hardCount =
      finiteOrNull(report.hard_flag_count) ??
      (Array.isArray(report.hard_flags) ? report.hard_flags.length : 0);
    const advCount =
      finiteOrNull(report.advisory_flag_count) ??
      (Array.isArray(report.advisory_flags) ? report.advisory_flags.length : 0);
    doc.getElementById("kpi-hard").textContent = String(hardCount);
    doc.getElementById("kpi-adv").textContent = String(advCount);

    const rmss = report.tracks.map((t) => finiteOrNull(t.body_rms)).filter((v) => v !== null);
    const spread =
      finiteOrNull(report.body_rms_spread_db) ??
      (rmss.length > 0 ? Math.max(...rmss) - Math.min(...rmss) : null);
    doc.getElementById("kpi-rms").textContent =
      spread !== null ? `${spread.toFixed(2)} dB` : "—";

    tracksTbody.replaceChildren();
    for (const t of report.tracks) {
      const idx = t.index;
      const g = t.grid;
      const flags = t.flags;
      const cur = trimState.get(idx) || { phase_trim_ms: 0, beat_shift: 0, reasons: [] };
      const proposal = proposalBySlot.get(idx);
      const badgeClass = classifyTrackSeverity(t, report.hard_flags);
      const statusText = flags.length === 0 ? "OK" : flags.join(" · ");

      const tr = makeEl(doc, "tr");
      tr.append(
        makeEl(doc, "td", {}, makeEl(doc, "code", { text: `S${pad2(idx)}` })),
        makeEl(doc, "td", { text: t.label })
      );

      // Per-slot rhythm profile selector + auto-detected 16-step groove pill
      const profileStack = makeEl(doc, "div", { className: "sa-profile-stack" });
      const slotSelect = makeEl(doc, "select", { className: "pk-select sa-slot-profile" });
      slotSelect.setAttribute("aria-label", `Slot ${idx} rhythm profile`);
      const inheritOpt = makeEl(doc, "option", { text: `global (${t.rhythm_profile})` });
      inheritOpt.value = "";
      slotSelect.append(inheritOpt);
      for (const p of RHYTHM_PROFILES) {
        const opt = makeEl(doc, "option", { text: p.value });
        opt.value = p.value;
        slotSelect.append(opt);
      }
      slotSelect.value = slotProfileOverrides.get(idx) || "";
      slotSelect.addEventListener("change", () => {
        if (slotSelect.value && VALID_RHYTHM_PROFILE_SET.has(slotSelect.value)) {
          slotProfileOverrides.set(idx, slotSelect.value);
        } else {
          slotProfileOverrides.delete(idx);
        }
      });
      profileStack.append(slotSelect);
      if (g.halftime_beat3_backbeat) {
        profileStack.append(makeEl(doc, "span", { className: "sa-subpill", text: "half-time B3" }));
      } else if (g.twostep_bar1_locked) {
        profileStack.append(makeEl(doc, "span", { className: "sa-subpill", text: "2-step 1.1.1" }));
      }
      tr.append(makeEl(doc, "td", {}, profileStack));

      const kickMed = finiteOrNull(g.kick_med_ms);
      const kickDrift = finiteOrNull(g.kick_drift_ms);
      const kickText = `${kickMed !== null ? `${kickMed.toFixed(1)}ms` : "—"} (Δ${kickDrift !== null ? kickDrift.toFixed(1) : "—"})`;
      const binsText = `[${g.punch_peak_bin ?? "-"}, ${g.hat_peak_bin ?? "-"}]`;
      const clapVal = finiteOrNull(g.clap_ratio_aligned);
      const rmsVal = finiteOrNull(t.body_rms);

      tr.append(
        makeEl(doc, "td", {}, makeEl(doc, "code", { text: kickText })),
        makeEl(doc, "td", {}, makeEl(doc, "code", { text: binsText })),
        makeEl(doc, "td", {}, makeEl(doc, "code", { text: clapVal !== null ? clapVal.toFixed(2) : "—" })),
        makeEl(doc, "td", {}, makeEl(doc, "code", { text: rmsVal !== null ? rmsVal.toFixed(1) : "—" })),
        makeEl(doc, "td", {}, makeEl(doc, "span", { className: `sa-badge ${badgeClass}`, text: statusText }))
      );

      const inpMs = makeEl(doc, "input", { className: "sa-trim-input" });
      inpMs.type = "number";
      inpMs.step = "0.5";
      inpMs.value = String(cur.phase_trim_ms);
      inpMs.setAttribute("aria-label", `Slot ${idx} phase_trim_ms`);
      inpMs.addEventListener("input", () => {
        const prev = trimState.get(idx) || { phase_trim_ms: 0, beat_shift: 0, reasons: [] };
        trimState.set(idx, { ...prev, phase_trim_ms: Number(inpMs.value || 0) });
        renderTrimExport();
      });

      const inpBs = makeEl(doc, "input", { className: "sa-trim-input" });
      inpBs.type = "number";
      inpBs.step = "1";
      inpBs.value = String(cur.beat_shift);
      inpBs.setAttribute("aria-label", `Slot ${idx} beat_shift`);
      inpBs.addEventListener("input", () => {
        const prev = trimState.get(idx) || { phase_trim_ms: 0, beat_shift: 0, reasons: [] };
        trimState.set(idx, { ...prev, beat_shift: Math.trunc(Number(inpBs.value || 0)) });
        renderTrimExport();
      });

      const reasonsText = proposal && proposal.reasons.length > 0 ? proposal.reasons.join(", ") : "—";
      tr.append(
        makeEl(doc, "td", {}, inpMs),
        makeEl(doc, "td", {}, inpBs),
        makeEl(doc, "td", { className: "sa-reasons", text: reasonsText })
      );
      tracksTbody.append(tr);
    }

    transitionsTbody.replaceChildren();
    for (const tx of report.transitions) {
      const flags = tx.flags;
      const badgeClass = classifyTransitionSeverity(tx, report.trackBySlot, report.hard_flags);
      const slotSpan = `S${pad2(tx.outgoing_slot_index)}→S${pad2(tx.incoming_slot_index)}`;
      const punchLag = finiteOrNull(tx.punch_lag_ms);
      const dipDb = finiteOrNull(tx.dip_db);
      const subDipDb = finiteOrNull(tx.sub_dip_db);
      const dipText =
        dipDb !== null
          ? `${dipDb.toFixed(1)} / ${(subDipDb ?? 0).toFixed(1)} dB`
          : "—";

      const tr = makeEl(
        doc,
        "tr",
        { dataset: { transitionId: String(tx.id || "") } },
        makeEl(doc, "td", {}, makeEl(doc, "code", { text: tx.id })),
        makeEl(doc, "td", {}, makeEl(doc, "code", { text: slotSpan })),
        makeEl(doc, "td", {}, makeEl(doc, "code", { text: tx.mode || "—" })),
        makeEl(doc, "td", {}, makeEl(doc, "code", { text: `${tx.ov_b}b` })),
        makeEl(doc, "td", {}, makeEl(doc, "code", { text: punchLag !== null ? `${punchLag.toFixed(1)}ms` : "—" })),
        makeEl(doc, "td", {}, makeEl(doc, "code", { text: dipText })),
        makeEl(
          doc,
          "td",
          {},
          makeEl(doc, "span", {
            className: `sa-badge ${badgeClass}`,
            text: flags.length > 0 ? flags.join(" · ") : "OK",
          })
        )
      );

      const tdBtn = makeEl(doc, "td");
      if (tx.seam_sec !== null) {
        const group = makeEl(doc, "div", { className: "sa-btn-group" });
        const seamBtn = makeEl(doc, "button", { className: "pk-btn", text: "Play Seam" });
        seamBtn.type = "button";
        seamBtn.addEventListener("click", () => {
          seekAndPlay(tx.seam_sec, `${tx.id} ${slotSpan} (${tx.mode || "seam"})`);
        });
        group.append(seamBtn);

        if (
          tx.swap_sec !== null &&
          tx.overlap_start_sec !== null &&
          Math.abs(tx.swap_sec - tx.overlap_start_sec) >= 1.0
        ) {
          const swapBtn = makeEl(doc, "button", { className: "pk-btn", text: "Play Swap" });
          swapBtn.type = "button";
          swapBtn.addEventListener("click", () => {
            seekAndPlay(tx.swap_sec, `${tx.id} ${slotSpan} (swap)`);
          });
          group.append(swapBtn);
        }
        tdBtn.append(group);
      } else {
        tdBtn.textContent = "—";
      }
      tr.append(tdBtn, makeSeamReviewCell(tx));
      transitionsTbody.append(tr);
    }

    if (auxTbody) {
      auxTbody.replaceChildren();
      for (const a of report.aux) {
        const flags = a.flags;
        const wPrefix = `W${pad2(a.index)} `;
        const isHard = Array.isArray(report.hard_flags)
          ? report.hard_flags.some((hf) => String(hf).startsWith(wPrefix))
          : flags.some((f) => /^(START_DRIFT=|WEAVE_HALFBEAT_BIN=|PEAK_HOT=)/.test(f));
        const badgeClass = flags.length === 0 ? "sa-ok" : (isHard ? "sa-hard" : "sa-warn");
        const stretch = finiteOrNull(a.stretch_pct);
        const bump = finiteOrNull(a.level_bump_db);
        const peak = finiteOrNull(a.peak_dbfs);
        const tr = makeEl(
          doc,
          "tr",
          {},
          makeEl(doc, "td", {}, makeEl(doc, "code", { text: `W${pad2(a.index)}` })),
          makeEl(doc, "td", { text: a.label }),
          makeEl(doc, "td", {}, makeEl(doc, "code", { text: a.unwarped ? `${a.lane} (unwarped)` : a.lane })),
          makeEl(doc, "td", {}, makeEl(doc, "code", { text: stretch !== null ? `${stretch.toFixed(1)}%` : "—" })),
          makeEl(
            doc,
            "td",
            {},
            makeEl(doc, "code", {
              text: bump !== null ? `${bump.toFixed(1)} dB / ${(peak ?? 0).toFixed(1)} dBFS` : "—",
            })
          ),
          makeEl(
            doc,
            "td",
            {},
            makeEl(doc, "span", {
              className: `sa-badge ${badgeClass}`,
              text: flags.length > 0 ? flags.join(" · ") : "OK",
            })
          )
        );
        const tdBtn = makeEl(doc, "td");
        if (a.start_sec !== null) {
          const btn = makeEl(doc, "button", { className: "pk-btn", text: "Play Entry" });
          btn.type = "button";
          btn.addEventListener("click", () => {
            seekAndPlay(a.start_sec, `W${pad2(a.index)} ${a.label}`);
          });
          tdBtn.append(btn);
        } else {
          tdBtn.textContent = "—";
        }
        tr.append(tdBtn);
        auxTbody.append(tr);
      }
    }

    renderTrimExport();
    renderReviewExport();
  }

  async function getAuditRequiredFields() {
    if (cachedAuditRequiredFields) return cachedAuditRequiredFields;
    try {
      const spec = await clasp.providerSchema("set_render_audit");
      const req = spec?.input_schema?.required;
      if (Array.isArray(req)) {
        cachedAuditRequiredFields = new Set(req.map(String));
        return cachedAuditRequiredFields;
      }
    } catch {
      // Fall back to permissive defaults if schema endpoint is unreachable.
    }
    return new Set(["build_dir"]);
  }

  async function loadWorkspaceAudio() {
    try {
      const listing = await clasp.listFiles({ kind: "audio", maxDepth: 4 });
      const entries = Array.isArray(listing?.entries) ? listing.entries : [];
      workspaceAudioPaths = entries.map((item) => String(item.path));
      const priorSelection = wavSelect.value;
      wavSelect.replaceChildren();
      const emptyOpt = makeEl(doc, "option", {
        text: entries.length > 0 ? "Select rendered master audio..." : "No workspace audio found",
      });
      emptyOpt.value = "";
      wavSelect.append(emptyOpt);
      for (const path of workspaceAudioPaths) {
        const opt = makeEl(doc, "option", { text: path });
        opt.value = path;
        wavSelect.append(opt);
      }
      if (priorSelection && workspaceAudioPaths.includes(priorSelection)) {
        wavSelect.value = priorSelection;
      } else if (currentReport?.wav_path) {
        autoSelectMasterAudio(currentReport.wav_path);
      }
    } catch (err) {
      if (!currentReport) {
        showError(err?.message || "Failed to list workspace audio.");
      }
    }
  }

  runAuditBtn.addEventListener("click", async () => {
    if (inFlightRunGeneration !== 0) {
      return;
    }
    clearError();
    const build_dir = buildDirInput.value.trim();
    const audition_dir = auditionDirInput.value.trim();
    if (!build_dir) {
      showError("Provide build_dir (containing build_manifest.json), or load an audit / manifest JSON file.");
      return;
    }

    const gen = ++loadGeneration;
    inFlightRunGeneration = gen;
    runAuditBtn.disabled = true;

    try {
      const requiredFields = await getAuditRequiredFields();
      if (gen !== loadGeneration) return;

      const selectedProfile = VALID_RHYTHM_PROFILE_SET.has(rhythmProfileSelect.value)
        ? rhythmProfileSelect.value
        : "four_on_floor";
      const args = {
        build_dir,
        rhythm_profile: selectedProfile,
      };
      if (audition_dir) {
        args.audition_dir = audition_dir;
      } else if (requiredFields.has("audition_dir")) {
        args.audition_dir = build_dir;
      }
      if (wavSelect.value) {
        args.wav_path = wavSelect.value;
      }
      if (slotProfileOverrides.size > 0) {
        const overridesObj = {};
        for (const [slotIdx, prof] of slotProfileOverrides.entries()) {
          overridesObj[String(slotIdx)] = prof;
        }
        args.slot_rhythm_profiles = overridesObj;
      }

      const res = await clasp.call("set_render_audit", args);
      if (gen !== loadGeneration) return;
      renderReport(res);
      focusDeepLinkTransition();
    } catch (err) {
      if (gen !== loadGeneration) return;
      const msg = String(err?.message || "Audit failed.");
      if ((err?.code === "missing_audition_plan" || msg.includes("audition_plan.json")) && !audition_dir) {
        showError(
          `${msg} — Enter audition_dir from set_audition_plan, or load build_manifest.json / audit.json directly to audition transition seams.`
        );
      } else {
        showError(err?.hint ? `${msg} — ${err.hint}` : msg);
      }
    } finally {
      if (inFlightRunGeneration === gen) {
        inFlightRunGeneration = 0;
        runAuditBtn.disabled = false;
      }
    }
  });

  buildDirInput.addEventListener("change", () => {
    slotProfileOverrides.clear();
  });

  jsonFileInput.addEventListener("change", async () => {
    const file = jsonFileInput.files?.[0];
    if (!file) return;
    // Immediately invalidate any in-flight Clasp audit call so late responses cannot overwrite loaded JSON.
    const gen = ++loadGeneration;
    if (inFlightRunGeneration !== 0) {
      inFlightRunGeneration = 0;
      runAuditBtn.disabled = false;
    }
    slotProfileOverrides.clear();
    clearError();
    try {
      const text = await file.text();
      if (gen !== loadGeneration) return;
      const parsed = JSON.parse(text);
      if (isAuditionManifest(parsed)) {
        if (!lab) throw new Error("Audition Lab markup is unavailable on this page.");
        lab.loadManifest(parsed);
      } else {
        renderReport(parsed);
      }
    } catch (err) {
      if (gen !== loadGeneration) return;
      showError(`Invalid JSON file: ${err?.message || "parse error"}`);
    }
  });

  reviewOverallInput?.addEventListener("input", () => {
    if (seamState) commitSeamState({ ...seamState, overall_notes: reviewOverallInput.value });
  });
  reviewCopyBtn?.addEventListener("click", async () => {
    if (!currentReport || !seamState) return;
    try {
      await navigator.clipboard.writeText(formatSeamReviewMarkdown(currentReport, seamState));
      if (reviewToast) {
        reviewToast.textContent = "Copied seam review Markdown.";
        reviewToast.hidden = false;
        if (reviewToastTimer) clearTimeout(reviewToastTimer);
        reviewToastTimer = setTimeout(() => {
          reviewToast.hidden = true;
        }, 2400);
      }
    } catch {
      showError("Clipboard copy unavailable in this browser context.");
    }
  });

  copyTrimsBtn.addEventListener("click", async () => {
    if (!trimsOutput.textContent) return;
    try {
      await navigator.clipboard.writeText(trimsOutput.textContent);
      copyTrimsBtn.textContent = "Copied!";
      setTimeout(() => {
        copyTrimsBtn.textContent = "Copy JSON";
      }, 1400);
    } catch {
      showError("Clipboard copy unavailable in this browser context.");
    }
  });

  const locationObj = doc.defaultView?.location || (typeof window !== "undefined" ? window.location : null);
  const deepLink = parseSetAuditQuery(locationObj?.search || "");
  const lab = initAuditionLab(doc, {
    clasp,
    storage,
    showError,
    clearError,
    origin: locationObj?.origin || "",
    initialOption: deepLink.audition_option,
    blind: deepLink.audition_mode === "abx",
  });
  if (lab && deepLink.audition_lab) lab.loadFromQuery(deepLink.audition_lab);
  if (deepLink.build_dir) buildDirInput.value = deepLink.build_dir;
  if (deepLink.audition_dir) auditionDirInput.value = deepLink.audition_dir;
  if (deepLink.rhythm_profile) rhythmProfileSelect.value = deepLink.rhythm_profile;

  function focusDeepLinkTransition() {
    if (!deepLink.transition) return;
    const targetId = deepLink.transition.toUpperCase();
    const row = Array.from(transitionsTbody.querySelectorAll("tr")).find(
      (r) => String(r.getAttribute?.("data-transition-id") || "").toUpperCase() === targetId
    );
    if (row) {
      row.classList.add("sa-focus-row");
      if (typeof row.scrollIntoView === "function") {
        row.scrollIntoView({ behavior: "smooth", block: "center" });
      }
    }
  }

  loadWorkspaceAudio().then(() => {
    if (deepLink.wav) {
      autoSelectMasterAudio(deepLink.wav);
    }
    if (deepLink.autorun && deepLink.build_dir) {
      runAuditBtn.click();
    }
  });

  const wrappedRenderReport = (raw) => {
    renderReport(raw);
    focusDeepLinkTransition();
  };
  return { renderReport: wrappedRenderReport, seekAndPlay, deepLink, lab };
}

if (typeof document !== "undefined" && document.getElementById("run-audit-btn")) {
  initSetAuditApp(document);
}
