// SPDX-License-Identifier: MIT
import assert from "node:assert/strict";
import path from "node:path";
import { pathToFileURL } from "node:url";
import test from "node:test";
import { REPO_ROOT, SAMPLE_MANIFEST } from "./support.mjs";

const lib = await import(pathToFileURL(path.join(REPO_ROOT, "apps", "set-audit", "audition.mjs")).href);
const {
  auditionStorageKey, computeOptionSwitch, createAuditionState, formatAuditionDecisionsMarkdown,
  formatSeamReviewMarkdown, normalizeAuditionManifest, optionKeyForShortcut, resolveAuditionLabUrl,
  sanitizeAuditionState, sanitizeSeamReviewState, updateAuditionOverallNotes, updateAuditionStation,
  updateSeamReview, countAuditionDecisions, createSeamReviewState, hashString, isTypingTarget,
  readStoredJson, writeStoredJson,
} = lib;

const clone = (v) => JSON.parse(JSON.stringify(v));

test("normalizeAuditionManifest normalizes keys, ranges, recommendation and ordering", () => {
  const m = normalizeAuditionManifest(SAMPLE_MANIFEST);
  assert.equal(m.set_title, "Demo Set");
  assert.deepEqual(m.stations.map((s) => s.id), ["S1", "S2"]);
  assert.equal(m.stations[0].recommended_option, "B");
  assert.equal(m.stations[0].time_range, "0:00–1:00");
  assert.equal(m.stations[1].time_range, "1:00–2:05");
  assert.deepEqual(m.stations[1].options.map((o) => o.key), ["A", "C", "D"]);
  assert.equal(m.stations[1].recommended_option, null);
});

test("normalizeAuditionManifest applies defaults and drops malformed options", () => {
  const m = normalizeAuditionManifest({
    stations: [
      {
        options: [
          { key: "d", audio_path: "\\renders\\d.wav" },
          { key: "E", label: "bad key", audio_path: "x.wav" },
          { key: "A", label: "escapes", audio_path: "../outside.wav" },
          { key: "B", label: "no path" },
          { key: "D", label: "duplicate", audio_path: "dup.wav" },
        ],
      },
    ],
  });
  assert.equal(m.set_title, "Untitled Set");
  const [st] = m.stations;
  assert.equal(st.id, "S1");
  assert.equal(st.title, "S1");
  assert.deepEqual(st.options, [{ key: "D", label: "Option D", description: "", audio_path: "renders/d.wav" }]);
});

test("normalizeAuditionManifest rejects structurally invalid manifests", () => {
  assert.throws(() => normalizeAuditionManifest(null), /stations array/);
  assert.throws(() => normalizeAuditionManifest([]), /stations array/);
  assert.throws(() => normalizeAuditionManifest({ stations: [] }), /no stations/);
  assert.throws(() => normalizeAuditionManifest({ stations: [{ id: "X", options: [] }] }), /Station X has no valid options/);
  const dup = clone(SAMPLE_MANIFEST);
  dup.stations[1].id = "S1";
  assert.throws(() => normalizeAuditionManifest(dup), /Duplicate station id: S1/);
});

test("computeOptionSwitch preserves the exact playhead and play state", () => {
  assert.deepEqual(computeOptionSwitch({ currentTime: 12.3456, paused: false }), { seekTo: 12.3456, resume: true });
  assert.deepEqual(computeOptionSwitch({ currentTime: 12.3456, paused: true }), { seekTo: 12.3456, resume: false });
});

test("computeOptionSwitch clamps into the new duration and sanitizes bad input", () => {
  assert.equal(computeOptionSwitch({ currentTime: 50, duration: 30, paused: true }).seekTo, 30);
  assert.equal(computeOptionSwitch({ currentTime: 10, duration: NaN, paused: true }).seekTo, 10);
  assert.equal(computeOptionSwitch({ currentTime: -4 }).seekTo, 0);
  assert.equal(computeOptionSwitch({ currentTime: NaN }).seekTo, 0);
  assert.deepEqual(computeOptionSwitch(), { seekTo: 0, resume: false });
});

test("optionKeyForShortcut maps 1-4 only for existing options and never while typing", () => {
  const station = normalizeAuditionManifest(SAMPLE_MANIFEST).stations[1]; // A, C, D
  const body = { tagName: "BODY" };
  assert.equal(optionKeyForShortcut({ key: "1", target: body }, station), "A");
  assert.equal(optionKeyForShortcut({ key: "2", target: body }, station), null); // B missing
  assert.equal(optionKeyForShortcut({ key: "3", target: body }, station), "C");
  assert.equal(optionKeyForShortcut({ key: "4", target: body }, station), "D");
  assert.equal(optionKeyForShortcut({ key: "5", target: body }, station), null);
  assert.equal(optionKeyForShortcut({ key: "1", target: { tagName: "TEXTAREA" } }, station), null);
  assert.equal(optionKeyForShortcut({ key: "1", target: { tagName: "INPUT", type: "text" } }, station), null);
  assert.equal(optionKeyForShortcut({ key: "1", target: { tagName: "INPUT", type: "range" } }, station), "A");
  assert.equal(optionKeyForShortcut({ key: "1", target: body, metaKey: true }, station), null);
  assert.equal(isTypingTarget({ tagName: "DIV", isContentEditable: true }), true);
  assert.equal(isTypingTarget(null), false);
});

test("formatAuditionDecisionsMarkdown is deterministic and matches the documented shape", () => {
  const m = normalizeAuditionManifest(SAMPLE_MANIFEST);
  let state = createAuditionState();
  state = updateAuditionStation(m, state, "S1", { winner: "B", notes: "  Kick feels locked.\nHats a touch hot.  " });
  state = updateAuditionOverallNotes(state, "Overall flow works.");
  const expected = [
    "### Demo Set — Audition Decisions",
    "",
    "- **S1 (Opening Drop, 0:00–1:00):** **B — Tighter kick**",
    "  - Notes: Kick feels locked.",
    "    Hats a touch hot.",
    "- **S2 (Bridge, 1:00–2:05):** **(undecided)**",
    "",
    "### Overall Set Notes",
    "Overall flow works.",
    "",
  ].join("\n");
  assert.equal(formatAuditionDecisionsMarkdown(m, state), expected);
  assert.equal(formatAuditionDecisionsMarkdown(m, state), expected);
});

test("formatAuditionDecisionsMarkdown handles empty state and missing time ranges", () => {
  const m = normalizeAuditionManifest({ set_title: "T", stations: [{ id: "X", title: "Y", options: [{ key: "A", label: "L", audio_path: "a.wav" }] }] });
  assert.equal(
    formatAuditionDecisionsMarkdown(m),
    "### T — Audition Decisions\n\n- **X (Y):** **(undecided)**\n\n### Overall Set Notes\n(none)\n"
  );
});

test("state updates are immutable and ignore unknown stations or invalid winners", () => {
  const m = normalizeAuditionManifest(SAMPLE_MANIFEST);
  const s0 = createAuditionState();
  const s1 = updateAuditionStation(m, s0, "S1", { winner: "B" });
  assert.deepEqual(s0, createAuditionState());
  assert.equal(updateAuditionStation(m, s1, "NOPE", { winner: "A" }), s1);
  assert.equal(updateAuditionStation(m, s1, "S1", { winner: "D" }).stations.S1.winner, null);
  assert.deepEqual(countAuditionDecisions(m, s1), { decided: 1, total: 2 });
  assert.deepEqual(countAuditionDecisions(m, updateAuditionStation(m, s1, "S1", { winner: null })), { decided: 0, total: 2 });
});

test("storage keys are stable per manifest identity and change when candidates change", () => {
  const a = normalizeAuditionManifest(SAMPLE_MANIFEST);
  const b = normalizeAuditionManifest(clone(SAMPLE_MANIFEST));
  assert.equal(auditionStorageKey(a), auditionStorageKey(b));
  assert.match(auditionStorageKey(a), /:Demo Set:[0-9a-f]{8}$/);
  const changed = clone(SAMPLE_MANIFEST);
  changed.stations[0].options[0].audio_path = "renders/other.wav";
  assert.notEqual(auditionStorageKey(a), auditionStorageKey(normalizeAuditionManifest(changed)));
  assert.equal(hashString("abc"), hashString("abc"));
  assert.notEqual(hashString("abc"), hashString("abd"));
});

test("sanitizeAuditionState keeps only known stations, valid winners and string notes", () => {
  const m = normalizeAuditionManifest(SAMPLE_MANIFEST);
  const state = sanitizeAuditionState(m, {
    overall_notes: "keep",
    stations: { S1: { winner: "B", notes: "n" }, S2: { winner: "B", notes: 5 }, GHOST: { winner: "A", notes: "x" } },
  });
  assert.deepEqual(state, { overall_notes: "keep", stations: { S1: { winner: "B", notes: "n" } } });
  assert.deepEqual(sanitizeAuditionState(m, "garbage"), createAuditionState());
});

test("stored JSON helpers never throw", () => {
  const throwing = { getItem() { throw new Error("denied"); }, setItem() { throw new Error("full"); } };
  assert.equal(readStoredJson(throwing, "k"), null);
  assert.equal(writeStoredJson(throwing, "k", {}), false);
  assert.equal(readStoredJson({ getItem: () => "{oops" }, "k"), null);
  assert.equal(readStoredJson(null, "k"), null);
});

test("resolveAuditionLabUrl only allows same-origin paths", () => {
  const origin = "http://127.0.0.1:8765";
  assert.equal(resolveAuditionLabUrl("/apps/set-audit/lab.json?x=1", origin), "/apps/set-audit/lab.json?x=1");
  assert.equal(resolveAuditionLabUrl("lab.json", origin), "/lab.json");
  assert.equal(resolveAuditionLabUrl("http://127.0.0.1:8765/a.json", origin), "/a.json");
  assert.equal(resolveAuditionLabUrl("http://example.invalid/a.json", origin), null);
  assert.equal(resolveAuditionLabUrl("//example.invalid/a.json", origin), null);
  assert.equal(resolveAuditionLabUrl("", origin), null);
  assert.equal(resolveAuditionLabUrl("/a.json", ""), null);
});

test("formatSeamReviewMarkdown exports flagged and reviewed transitions only", () => {
  const report = {
    set_title: "Demo Set",
    transitions: [
      { id: "T01", outgoing_slot_index: 1, incoming_slot_index: 2, mode: "sculpt", flags: ["PUNCH_LAG=18.0ms"] },
      { id: "T02", outgoing_slot_index: 2, incoming_slot_index: 3, mode: "", flags: [] },
      { id: "T03", outgoing_slot_index: 3, incoming_slot_index: 4, mode: "hardcut", flags: [] },
    ],
  };
  let state = createSeamReviewState();
  state = updateSeamReview(state, "T01", { verdict: "trim", notes: "Pull incoming 6 ms earlier." });
  state = updateSeamReview(state, "T03", { verdict: "keep" });
  state = updateSeamReview(state, "T02", { verdict: "bogus" });
  state = { ...state, overall_notes: "Good set." };
  assert.equal(
    formatSeamReviewMarkdown(report, state),
    [
      "### Demo Set — Seam Review Decisions",
      "",
      "- **T01 (S01→S02, sculpt):** **Needs trim / shift**",
      "  - Flags: PUNCH_LAG=18.0ms",
      "  - Notes: Pull incoming 6 ms earlier.",
      "- **T03 (S03→S04, hardcut):** **Sounds fine — keep**",
      "",
      "### Overall Set Notes",
      "Good set.",
      "",
    ].join("\n")
  );
  assert.match(formatSeamReviewMarkdown({ transitions: [] }), /- \(no flagged or reviewed transitions\)/);
  assert.match(formatSeamReviewMarkdown({ transitions: [{ id: "T9", flags: ["X"] }] }), /\*\*T9 \(S\?\?→S\?\?\):\*\* \*\*\(unreviewed\)\*\*/);
  const restored = sanitizeSeamReviewState(report, { transitions: { T01: { verdict: "trim", notes: "n" }, T02: { verdict: "zzz", notes: 1 } }, overall_notes: "o" });
  assert.deepEqual(restored, { transitions: { T01: { verdict: "trim", notes: "n" } }, overall_notes: "o" });
});
