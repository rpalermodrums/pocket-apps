/* SPDX-License-Identifier: MIT */
// DOM controller for the A/B/C/D Station Audition Lab. All decision logic lives
// in audition.mjs; this module only wires it to the page and one <audio> element.
import {
  AUDITION_OPTION_KEYS,
  auditionStorageKey,
  computeOptionSwitch,
  countAuditionDecisions,
  createAuditionState,
  formatAuditionDecisionsMarkdown,
  normalizeAuditionManifest,
  optionKeyForShortcut,
  readStoredJson,
  resolveAuditionLabUrl,
  sanitizeAuditionState,
  updateAuditionOverallNotes,
  updateAuditionStation,
  writeStoredJson,
} from "./audition.mjs";

function el(doc, tag, className = "", text = null) {
  const node = doc.createElement(tag);
  if (className) node.className = className;
  if (text !== null && text !== undefined) node.textContent = String(text);
  return node;
}

/**
 * Wire the lab to the document. Returns null when the lab markup is absent so
 * other pages/tests that mount app.js without it keep working.
 */
export function initAuditionLab(
  doc,
  { clasp, storage = null, showError = () => {}, clearError = () => {}, fetchFn = null, origin = "", initialOption = "", blind = false } = {}
) {
  const root = doc.getElementById("audition-lab");
  if (!root) return null;
  const $ = (id) => doc.getElementById(id);
  const jsonInput = $("audition-json");
  const loadBtn = $("audition-load-btn");
  const workspace = $("audition-workspace");
  const titleEl = $("audition-title");
  const promptEl = $("audition-prompt");
  const stationsNav = $("audition-stations");
  const stationTitle = $("audition-station-title");
  const stationMeta = $("audition-station-meta");
  const stationNote = $("audition-station-note");
  const optionsBox = $("audition-options");
  const player = $("audition-player");
  const winnerBtn = $("audition-winner-btn");
  const notesInput = $("audition-notes");
  const overallInput = $("audition-overall-notes");
  const progressEl = $("audition-progress");
  const copyBtn = $("audition-copy-btn");
  const toastEl = $("audition-toast");
  const previewEl = $("audition-preview");

  let manifest = null;
  let state = createAuditionState();
  let storageKey = "";
  let stationIdx = 0;
  const activeByStation = new Map();
  let switchToken = 0;
  let toastTimer = null;
  let keyHandlerBound = false;

  const station = () => manifest.stations[stationIdx];
  const activeKey = () => activeByStation.get(station().id) || station().options[0].key;

  function persist() {
    writeStoredJson(storage, storageKey, state);
  }

  function renderPreview() {
    previewEl.textContent = formatAuditionDecisionsMarkdown(manifest, state);
    const { decided, total } = countAuditionDecisions(manifest, state);
    progressEl.textContent = `${decided} of ${total} stations decided`;
  }

  function renderStations() {
    stationsNav.replaceChildren();
    manifest.stations.forEach((st, idx) => {
      const decided = Boolean(state.stations[st.id]?.winner);
      const btn = el(doc, "button", "pk-btn pk-btn-secondary pk-btn-sm sa-lab-station", `${decided ? "✓ " : ""}${st.id}`);
      btn.type = "button";
      btn.setAttribute("aria-pressed", idx === stationIdx ? "true" : "false");
      btn.setAttribute("aria-label", `${st.id}: ${st.title}${decided ? " (decided)" : ""}`);
      btn.addEventListener("click", () => selectStation(idx));
      stationsNav.append(btn);
    });
  }

  function renderOptions() {
    const st = station();
    const winner = state.stations[st.id]?.winner || null;
    const active = activeKey();
    optionsBox.replaceChildren();
    st.options.forEach((opt) => {
      const btn = el(doc, "button", "pk-btn sa-lab-option");
      btn.type = "button";
      btn.setAttribute("aria-pressed", opt.key === active ? "true" : "false");
      btn.setAttribute("aria-keyshortcuts", String(AUDITION_OPTION_KEYS.indexOf(opt.key) + 1));
      btn.setAttribute("data-option-key", opt.key);
      const reveal = !blind || Boolean(winner);
      btn.append(el(doc, "strong", "sa-lab-key", opt.key), el(doc, "span", "sa-lab-label", reveal ? ` ${opt.label}` : " Candidate"));
      const tags = [];
      if (reveal && st.recommended_option === opt.key) tags.push("recommended");
      if (winner === opt.key) tags.push("★ winner");
      if (tags.length) btn.append(el(doc, "span", "sa-subpill", tags.join(" · ")));
      if (reveal && opt.description) btn.append(el(doc, "span", "sa-lab-desc", opt.description));
      btn.addEventListener("click", () => selectOption(opt.key));
      optionsBox.append(btn);
    });
    const isWinner = winner === active;
    winnerBtn.textContent = isWinner ? `★ ${active} is the winner (click to clear)` : `Pick ${active} as winner`;
    winnerBtn.setAttribute("aria-pressed", isWinner ? "true" : "false");
  }

  function renderStation() {
    const st = station();
    stationTitle.textContent = `${st.id} — ${st.title}`;
    const meta = [];
    if (st.time_range) meta.push(`Time range ${st.time_range}`);
    if (blind && !state.stations[st.id]?.winner) meta.push("Blind compare: labels are hidden until you pick a winner");
    stationMeta.textContent = meta.join(" · ");
    stationNote.textContent = st.context_note;
    stationNote.hidden = !st.context_note;
    notesInput.value = state.stations[st.id]?.notes || "";
    renderStations();
    renderOptions();
    renderPreview();
  }

  function loadOptionAudio(key, { keepPlayhead }) {
    const opt = station().options.find((o) => o.key === key);
    if (!opt) return;
    const before = keepPlayhead
      ? { currentTime: player.currentTime, paused: player.paused }
      : { currentTime: 0, paused: true };
    const token = ++switchToken;
    player.pause?.();
    const apply = () => {
      if (token !== switchToken) return;
      const { seekTo, resume } = computeOptionSwitch({ ...before, duration: player.duration });
      try {
        player.currentTime = seekTo;
      } catch {
        // Seeking can fail before metadata is available; the next switch retries.
      }
      if (resume) {
        const p = player.play?.();
        if (p && typeof p.catch === "function") p.catch(() => {});
      }
    };
    player.addEventListener("loadedmetadata", apply, { once: true });
    player.addEventListener(
      "error",
      () => {
        if (token === switchToken) showError(`Unable to stream audio from workspace path: ${opt.audio_path}`);
      },
      { once: true }
    );
    player.src = clasp.mediaUrl(opt.audio_path);
    player.load?.();
  }

  function selectOption(key, { keepPlayhead = true } = {}) {
    if (!manifest || !station().options.some((o) => o.key === key) || key === activeKey()) return;
    clearError();
    activeByStation.set(station().id, key);
    loadOptionAudio(key, { keepPlayhead });
    renderOptions();
  }

  function selectStation(idx) {
    if (!manifest || idx < 0 || idx >= manifest.stations.length) return;
    stationIdx = idx;
    const st = station();
    if (!activeByStation.has(st.id)) {
      const requested = st.options.some((o) => o.key === initialOption) ? initialOption : null;
      activeByStation.set(st.id, requested || (blind ? null : st.recommended_option) || st.options[0].key);
    }
    renderStation();
    loadOptionAudio(activeKey(), { keepPlayhead: false });
  }

  function commit(next) {
    state = next;
    persist();
    renderStations();
    renderOptions();
    renderPreview();
  }

  function showToast(message) {
    toastEl.textContent = message;
    toastEl.hidden = false;
    if (toastTimer) clearTimeout(toastTimer);
    toastTimer = setTimeout(() => {
      toastEl.hidden = true;
    }, 2400);
  }

  function loadManifest(raw) {
    const normalized = normalizeAuditionManifest(raw);
    manifest = normalized;
    storageKey = auditionStorageKey(normalized);
    state = sanitizeAuditionState(normalized, readStoredJson(storage, storageKey));
    stationIdx = 0;
    activeByStation.clear();
    workspace.hidden = false;
    titleEl.textContent = `${normalized.set_title} — Station Audition`;
    promptEl.textContent = normalized.overall_prompt;
    promptEl.hidden = !normalized.overall_prompt;
    overallInput.value = state.overall_notes;
    if (!keyHandlerBound && typeof doc.addEventListener === "function") {
      keyHandlerBound = true;
      doc.addEventListener("keydown", (event) => {
        if (!manifest) return;
        const key = optionKeyForShortcut(event, station());
        if (key) {
          event.preventDefault?.();
          selectOption(key);
        }
      });
    }
    selectStation(0);
    return normalized;
  }

  winnerBtn.addEventListener("click", () => {
    if (!manifest) return;
    const st = station();
    const current = state.stations[st.id]?.winner || null;
    commit(updateAuditionStation(manifest, state, st.id, { winner: current === activeKey() ? null : activeKey() }));
    stationMeta.textContent = [
      st.time_range ? `Time range ${st.time_range}` : "",
      blind && !state.stations[st.id]?.winner ? "Blind compare: labels are hidden until you pick a winner" : "",
    ]
      .filter(Boolean)
      .join(" · ");
  });
  notesInput.addEventListener("input", () => {
    if (!manifest) return;
    state = updateAuditionStation(manifest, state, station().id, { notes: notesInput.value });
    persist();
    renderPreview();
  });
  overallInput.addEventListener("input", () => {
    if (!manifest) return;
    state = updateAuditionOverallNotes(state, overallInput.value);
    persist();
    renderPreview();
  });
  copyBtn.addEventListener("click", async () => {
    if (!manifest) return;
    const text = formatAuditionDecisionsMarkdown(manifest, state);
    try {
      await navigator.clipboard.writeText(text);
      const { decided, total } = countAuditionDecisions(manifest, state);
      showToast(`Copied decisions Markdown (${decided}/${total} stations decided).`);
    } catch {
      showToast("Clipboard unavailable — copy the preview below manually.");
    }
  });
  loadBtn.addEventListener("click", () => {
    clearError();
    try {
      loadManifest(JSON.parse(jsonInput.value));
    } catch (err) {
      showError(`Invalid audition manifest: ${err?.message || "parse error"}`);
    }
  });

  async function loadFromQuery(value) {
    const url = resolveAuditionLabUrl(value, origin);
    const doFetch = fetchFn || (typeof fetch === "function" ? fetch.bind(globalThis) : null);
    if (!url || !doFetch) {
      showError("audition_lab must be a same-origin path to a manifest JSON file.");
      return;
    }
    try {
      const res = await doFetch(url, { credentials: "same-origin" });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      loadManifest(await res.json());
    } catch (err) {
      showError(`Unable to load audition_lab manifest: ${err?.message || "request failed"}`);
    }
  }

  return { loadManifest, loadFromQuery, selectOption, selectStation, getState: () => ({ manifest, state, stationIdx, activeKey: manifest ? activeKey() : null }) };
}
