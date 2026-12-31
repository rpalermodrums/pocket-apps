/* SPDX-License-Identifier: MIT */
// Pure, DOM-free helpers for the Set Audit A/B/C/D Station Audition Lab and
// structured listener-decision export. Nothing here touches the network, the
// DOM, or audio: it can be imported directly by Node tests.

export const AUDITION_MANIFEST_SCHEMA = "pocket.set-audition-lab/v1";
export const AUDITION_OPTION_KEYS = Object.freeze(["A", "B", "C", "D"]);
export const AUDITION_STORAGE_PREFIX = "pocket-apps.set-audit.lab/v1";
export const SEAM_REVIEW_STORAGE_PREFIX = "pocket-apps.set-audit.seams/v1";

export const SEAM_VERDICTS = Object.freeze([
  Object.freeze({ value: "", label: "Unreviewed" }),
  Object.freeze({ value: "keep", label: "Sounds fine — keep" }),
  Object.freeze({ value: "trim", label: "Needs trim / shift" }),
  Object.freeze({ value: "rework", label: "Needs rework" }),
]);

const SEAM_VERDICT_LABELS = new Map(SEAM_VERDICTS.filter((v) => v.value).map((v) => [v.value, v.label]));

function oneLine(value) {
  return String(value ?? "").replace(/\s+/g, " ").trim();
}

function normalizeNotes(value) {
  return String(value ?? "").replace(/\r\n?/g, "\n").trim();
}

function formatClock(sec) {
  const total = Math.max(0, Math.round(Number(sec)));
  const m = Math.floor(total / 60);
  const s = total % 60;
  return `${m}:${String(s).padStart(2, "0")}`;
}

function normalizeTimeRange(value) {
  if (Array.isArray(value) && value.length >= 2 && value.slice(0, 2).every((v) => Number.isFinite(Number(v)) && v !== null && v !== "")) {
    return `${formatClock(value[0])}–${formatClock(value[1])}`;
  }
  return typeof value === "string" ? oneLine(value) : "";
}

function normalizeAudioPath(value) {
  const path = String(value ?? "").trim().replace(/\\/g, "/").replace(/^\/+/, "");
  if (!path || path.includes("\0")) return "";
  if (path.split("/").some((part) => part === "..")) return "";
  return path;
}

/** Deterministic 32-bit FNV-1a hash, returned as 8 lowercase hex chars. */
export function hashString(text) {
  let h = 0x811c9dc5;
  const str = String(text);
  for (let i = 0; i < str.length; i += 1) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h.toString(16).padStart(8, "0");
}

/** True when a parsed JSON value looks like an A/B/C/D audition manifest. */
export function isAuditionManifest(raw) {
  return Boolean(raw) && typeof raw === "object" && !Array.isArray(raw) && Array.isArray(raw.stations);
}

/**
 * Validate and normalize an audition manifest. Throws an Error with a
 * listener-readable message on structural problems; tolerates and drops
 * individually malformed options as long as every station keeps at least one.
 */
export function normalizeAuditionManifest(raw) {
  if (!isAuditionManifest(raw)) {
    throw new Error("Expected a JSON object with a stations array: { set_title, stations: [{ id, title, time_range, options }] }.");
  }
  if (raw.stations.length === 0) {
    throw new Error("Audition manifest has no stations.");
  }
  const seenIds = new Set();
  const stations = raw.stations.map((st, pos) => {
    const id = oneLine(st?.id) || `S${pos + 1}`;
    if (seenIds.has(id)) throw new Error(`Duplicate station id: ${id}`);
    seenIds.add(id);
    const byKey = new Map();
    for (const opt of Array.isArray(st?.options) ? st.options : []) {
      const key = String(opt?.key ?? "").trim().toUpperCase();
      const audioPath = normalizeAudioPath(opt?.audio_path);
      if (!AUDITION_OPTION_KEYS.includes(key) || !audioPath || byKey.has(key)) continue;
      byKey.set(key, {
        key,
        label: oneLine(opt?.label) || `Option ${key}`,
        description: oneLine(opt?.description),
        audio_path: audioPath,
      });
    }
    if (byKey.size === 0) {
      throw new Error(`Station ${id} has no valid options (need key A–D and a relative audio_path).`);
    }
    const options = AUDITION_OPTION_KEYS.filter((k) => byKey.has(k)).map((k) => byKey.get(k));
    const rec = String(st?.recommended_option ?? "").trim().toUpperCase();
    return {
      id,
      title: oneLine(st?.title) || id,
      time_range: normalizeTimeRange(st?.time_range),
      context_note: oneLine(st?.context_note),
      recommended_option: byKey.has(rec) ? rec : null,
      options,
    };
  });
  return {
    schema: AUDITION_MANIFEST_SCHEMA,
    set_title: oneLine(raw.set_title) || "Untitled Set",
    overall_prompt: oneLine(raw.overall_prompt),
    stations,
  };
}

/** Stable localStorage key: manifest title plus a hash of its station/option identity. */
export function auditionStorageKey(manifest) {
  const identity = manifest.stations.map((st) => [st.id, st.options.map((o) => `${o.key}=${o.audio_path}`).join(",")].join(":")).join("|");
  return `${AUDITION_STORAGE_PREFIX}:${manifest.set_title}:${hashString(`${manifest.set_title}\n${identity}`)}`;
}

export function createAuditionState() {
  return { stations: {}, overall_notes: "" };
}

/** Rebuild trusted state from untrusted stored data, keeping only known stations/options. */
export function sanitizeAuditionState(manifest, raw) {
  const state = createAuditionState();
  if (!raw || typeof raw !== "object") return state;
  state.overall_notes = typeof raw.overall_notes === "string" ? raw.overall_notes : "";
  const stored = raw.stations && typeof raw.stations === "object" ? raw.stations : {};
  for (const st of manifest.stations) {
    const entry = stored[st.id];
    if (!entry || typeof entry !== "object") continue;
    const winner = st.options.some((o) => o.key === entry.winner) ? entry.winner : null;
    const notes = typeof entry.notes === "string" ? entry.notes : "";
    if (winner || notes) state.stations[st.id] = { winner, notes };
  }
  return state;
}

/** Immutable per-station update ({ winner?, notes? }). Unknown stations are ignored. */
export function updateAuditionStation(manifest, state, stationId, patch) {
  const station = manifest.stations.find((st) => st.id === stationId);
  if (!station) return state;
  const prev = state.stations[stationId] || { winner: null, notes: "" };
  const next = { ...prev };
  if ("winner" in patch) next.winner = station.options.some((o) => o.key === patch.winner) ? patch.winner : null;
  if ("notes" in patch) next.notes = String(patch.notes ?? "");
  return { ...state, stations: { ...state.stations, [stationId]: next } };
}

export function updateAuditionOverallNotes(state, notes) {
  return { ...state, overall_notes: String(notes ?? "") };
}

export function countAuditionDecisions(manifest, state) {
  const decided = manifest.stations.filter((st) => state.stations[st.id]?.winner).length;
  return { decided, total: manifest.stations.length };
}

/**
 * Playhead math for A/B/C/D switching: the new option resumes at exactly the
 * same offset (clamped into the new file's duration when known) and keeps the
 * play/pause state.
 */
export function computeOptionSwitch({ currentTime = 0, duration = null, paused = true } = {}) {
  let seekTo = Number(currentTime);
  if (!Number.isFinite(seekTo) || seekTo < 0) seekTo = 0;
  const dur = Number(duration);
  if (duration !== null && Number.isFinite(dur) && dur >= 0 && seekTo > dur) seekTo = dur;
  return { seekTo, resume: !paused };
}

/** Elements where typing must never trigger option shortcuts. */
export function isTypingTarget(target) {
  if (!target) return false;
  const tag = String(target.tagName || "").toUpperCase();
  if (tag === "TEXTAREA" || tag === "SELECT") return true;
  if (tag === "INPUT") {
    const type = String(target.type || "text").toLowerCase();
    return !["button", "checkbox", "radio", "range", "file", "submit", "reset"].includes(type);
  }
  return Boolean(target.isContentEditable);
}

/** Map keyboard `1`–`4` to option keys `A`–`D`, only for options the station has. */
export function optionKeyForShortcut(event, station) {
  if (!event || event.ctrlKey || event.metaKey || event.altKey) return null;
  if (isTypingTarget(event.target)) return null;
  const idx = ["1", "2", "3", "4"].indexOf(String(event.key));
  if (idx < 0) return null;
  const key = AUDITION_OPTION_KEYS[idx];
  return station?.options?.some((o) => o.key === key) ? key : null;
}

/** Resolve `?audition_lab=` to a same-origin fetch URL, or null when unsafe/empty. */
export function resolveAuditionLabUrl(value, origin) {
  const raw = String(value ?? "").trim();
  if (!raw || !origin) return null;
  try {
    const base = new URL(origin);
    const url = new URL(raw, `${base.origin}/`);
    return url.origin === base.origin ? `${url.pathname}${url.search}` : null;
  } catch {
    return null;
  }
}

function slotLabel(index) {
  const n = Number(index);
  return index === null || index === undefined || !Number.isFinite(n) ? "S??" : `S${String(Math.trunc(n)).padStart(2, "0")}`;
}

function pushNotes(lines, notes) {
  const clean = normalizeNotes(notes);
  if (!clean) return;
  const [first, ...rest] = clean.split("\n");
  lines.push(`  - Notes: ${first}`);
  for (const line of rest) lines.push(line ? `    ${line}` : "");
}

/** Deterministic Markdown ready to paste back into an agent chat. */
export function formatAuditionDecisionsMarkdown(manifest, state = createAuditionState()) {
  const lines = [`### ${manifest.set_title} — Audition Decisions`, ""];
  for (const st of manifest.stations) {
    const entry = state.stations?.[st.id] || { winner: null, notes: "" };
    const opt = st.options.find((o) => o.key === entry.winner);
    const where = st.time_range ? `${st.title}, ${st.time_range}` : st.title;
    lines.push(`- **${st.id} (${where}):** **${opt ? `${opt.key} — ${opt.label}` : "(undecided)"}**`);
    pushNotes(lines, entry.notes);
  }
  const overall = normalizeNotes(state.overall_notes);
  lines.push("", "### Overall Set Notes", overall || "(none)", "");
  return lines.join("\n");
}

// ---- Standard flagged-transition (seam) review export ----------------------

export function seamReviewStorageKey(report) {
  const ids = (report.transitions || []).map((tx) => tx.id).join(",");
  const title = oneLine(report.set_title || report.title) || "Set Audit";
  return `${SEAM_REVIEW_STORAGE_PREFIX}:${title}:${hashString(`${title}\n${ids}`)}`;
}

export function createSeamReviewState() {
  return { transitions: {}, overall_notes: "" };
}

export function sanitizeSeamReviewState(report, raw) {
  const state = createSeamReviewState();
  if (!raw || typeof raw !== "object") return state;
  state.overall_notes = typeof raw.overall_notes === "string" ? raw.overall_notes : "";
  const stored = raw.transitions && typeof raw.transitions === "object" ? raw.transitions : {};
  for (const tx of report.transitions || []) {
    const entry = stored[tx.id];
    if (!entry || typeof entry !== "object") continue;
    const verdict = SEAM_VERDICT_LABELS.has(entry.verdict) ? entry.verdict : "";
    const notes = typeof entry.notes === "string" ? entry.notes : "";
    if (verdict || notes) state.transitions[tx.id] = { verdict, notes };
  }
  return state;
}

export function updateSeamReview(state, transitionId, patch) {
  const prev = state.transitions[transitionId] || { verdict: "", notes: "" };
  const next = { ...prev };
  if ("verdict" in patch) next.verdict = SEAM_VERDICT_LABELS.has(patch.verdict) ? patch.verdict : "";
  if ("notes" in patch) next.notes = String(patch.notes ?? "");
  return { ...state, transitions: { ...state.transitions, [transitionId]: next } };
}

/** Markdown for flagged (or listener-touched) transitions of a standard audit report. */
export function formatSeamReviewMarkdown(report, state = createSeamReviewState()) {
  const title = oneLine(report.set_title || report.title) || "Set Audit";
  const lines = [`### ${title} — Seam Review Decisions`, ""];
  let included = 0;
  for (const tx of report.transitions || []) {
    const entry = state.transitions?.[tx.id] || { verdict: "", notes: "" };
    const flags = Array.isArray(tx.flags) ? tx.flags : [];
    if (flags.length === 0 && !entry.verdict && !normalizeNotes(entry.notes)) continue;
    included += 1;
    const span = `${slotLabel(tx.outgoing_slot_index)}→${slotLabel(tx.incoming_slot_index)}`;
    const where = tx.mode ? `${span}, ${tx.mode}` : span;
    const verdict = SEAM_VERDICT_LABELS.get(entry.verdict) || "(unreviewed)";
    lines.push(`- **${tx.id} (${where}):** **${verdict}**`);
    if (flags.length > 0) lines.push(`  - Flags: ${flags.map(oneLine).join(" · ")}`);
    pushNotes(lines, entry.notes);
  }
  if (included === 0) lines.push("- (no flagged or reviewed transitions)");
  const overall = normalizeNotes(state.overall_notes);
  lines.push("", "### Overall Set Notes", overall || "(none)", "");
  return lines.join("\n");
}

// ---- localStorage helpers (never throw) -----------------------------------

export function readStoredJson(storage, key) {
  try {
    const text = storage?.getItem?.(key);
    return text ? JSON.parse(text) : null;
  } catch {
    return null;
  }
}

export function writeStoredJson(storage, key, value) {
  try {
    storage?.setItem?.(key, JSON.stringify(value));
    return true;
  } catch {
    return false;
  }
}
