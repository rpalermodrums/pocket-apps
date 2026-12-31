// SPDX-License-Identifier: MIT
import assert from "node:assert/strict";
import test from "node:test";
import { FakeNode, LAB_IDS, MemoryStorage, SAMPLE_MANIFEST, loadSetAuditApp, makeFakeDoc } from "./support.mjs";

const { initSetAuditApp } = await loadSetAuditApp();
const { initAuditionLab } = await import(new URL("../../apps/set-audit/audition-lab.mjs", import.meta.url).href);

const fakeClasp = { mediaUrl: (p) => `/media/${p}` };

function mountLab({ storage = new MemoryStorage(), fetchFn = null, ...labOpts } = {}) {
  const { doc, byId } = makeFakeDoc(LAB_IDS);
  const errors = [];
  const lab = initAuditionLab(doc, {
    clasp: fakeClasp,
    storage,
    showError: (m) => errors.push(m),
    clearError: () => {},
    fetchFn,
    origin: "http://127.0.0.1:1",
    ...labOpts,
  });
  return { doc, byId, lab, errors, storage, player: byId.get("audition-player") };
}

const optionButtons = (byId) => byId.get("audition-options").children;
const loaded = (player) => player.dispatch("loadedmetadata");

test("initAuditionLab returns null when the lab markup is absent", () => {
  assert.equal(initAuditionLab(makeFakeDoc([]).doc, { clasp: fakeClasp }), null);
});

test("loading a manifest renders station 1 on its recommended candidate", async () => {
  const { lab, byId, player } = mountLab();
  lab.loadManifest(SAMPLE_MANIFEST);
  assert.equal(byId.get("audition-workspace").hidden, false);
  assert.equal(byId.get("audition-title").textContent, "Demo Set — Station Audition");
  assert.equal(byId.get("audition-station-title").textContent, "S1 — Opening Drop");
  assert.equal(player.src, "/media/renders/s1_b.wav");
  assert.equal(optionButtons(byId).length, 2);
  assert.equal(optionButtons(byId)[1].getAttribute("aria-pressed"), "true");
  assert.match(byId.get("audition-preview").textContent, /^### Demo Set — Audition Decisions/);
});

test("switching candidates keeps the exact playhead and playing state", async () => {
  const { lab, byId, player, doc } = mountLab();
  lab.loadManifest(SAMPLE_MANIFEST);
  await loaded(player);
  player.currentTime = 23.456;
  player.paused = false;
  await optionButtons(byId)[0].dispatch("click"); // B -> A
  assert.equal(player.src, "/media/renders/s1_a.wav");
  assert.equal(player.paused, true, "audio is paused while the new source loads");
  player.duration = 60;
  await loaded(player);
  assert.equal(player.currentTime, 23.456);
  assert.equal(player.paused, false);
  assert.equal(player.playCalls, 1);

  // Keyboard 2 switches back to B while paused: playhead preserved, stays paused.
  player.pause();
  await doc.press("2");
  await loaded(player);
  assert.equal(player.src, "/media/renders/s1_b.wav");
  assert.equal(player.currentTime, 23.456);
  assert.equal(player.paused, true);
  assert.equal(player.playCalls, 1);
});

test("keyboard shortcuts are ignored while typing in a notes field", async () => {
  const { lab, doc, byId, player } = mountLab();
  lab.loadManifest(SAMPLE_MANIFEST);
  const before = player.src;
  const field = new FakeNode("textarea");
  await doc.press("1", field);
  assert.equal(player.src, before);
  await doc.press("1");
  assert.equal(player.src, "/media/renders/s1_a.wav");
  assert.equal(byId.get("audition-station-title").textContent, "S1 — Opening Drop");
});

test("winner, notes and overall notes persist and restore across a reload", async () => {
  const storage = new MemoryStorage();
  const first = mountLab({ storage });
  first.lab.loadManifest(SAMPLE_MANIFEST);
  await optionButtons(first.byId)[0].dispatch("click"); // choose A
  await first.byId.get("audition-winner-btn").dispatch("click");
  first.byId.get("audition-notes").value = "Cleanest transient.";
  await first.byId.get("audition-notes").dispatch("input");
  first.byId.get("audition-overall-notes").value = "Ship it.";
  await first.byId.get("audition-overall-notes").dispatch("input");
  assert.equal(first.byId.get("audition-progress").textContent, "1 of 2 stations decided");

  const second = mountLab({ storage });
  second.lab.loadManifest(SAMPLE_MANIFEST);
  assert.equal(second.byId.get("audition-notes").value, "Cleanest transient.");
  assert.equal(second.byId.get("audition-overall-notes").value, "Ship it.");
  assert.match(second.byId.get("audition-preview").textContent, /\*\*S1 \(Opening Drop, 0:00–1:00\):\*\* \*\*A — Original\*\*\n {2}- Notes: Cleanest transient\./);
  assert.match(second.byId.get("audition-preview").textContent, /### Overall Set Notes\nShip it\./);

  // A different manifest identity does not inherit those notes.
  const other = mountLab({ storage });
  other.lab.loadManifest({ ...SAMPLE_MANIFEST, set_title: "Another Set" });
  assert.equal(other.byId.get("audition-overall-notes").value, "");
});

test("winner button toggles and switching stations resets to the start", async () => {
  const { lab, byId, player } = mountLab();
  lab.loadManifest(SAMPLE_MANIFEST);
  const winner = byId.get("audition-winner-btn");
  await winner.dispatch("click");
  assert.match(byId.get("audition-preview").textContent, /\*\*B — Tighter kick\*\*/);
  await winner.dispatch("click");
  assert.match(byId.get("audition-preview").textContent, /S1 \(Opening Drop, 0:00–1:00\):\*\* \*\*\(undecided\)\*\*/);
  player.currentTime = 40;
  await byId.get("audition-stations").children[1].dispatch("click");
  assert.equal(byId.get("audition-station-title").textContent, "S2 — Bridge");
  assert.equal(player.src, "/media/renders/s2_a.wav");
  await loaded(player);
  assert.equal(player.currentTime, 0);
  assert.equal(player.paused, true);
});

test("Copy Decisions Markdown writes the exact export and confirms with a toast", async () => {
  const { lab, byId } = mountLab();
  lab.loadManifest(SAMPLE_MANIFEST);
  const writes = [];
  Object.defineProperty(globalThis, "navigator", { value: { clipboard: { writeText: async (t) => writes.push(t) } }, configurable: true });
  await byId.get("audition-copy-btn").dispatch("click");
  assert.equal(writes.length, 1);
  assert.equal(writes[0], byId.get("audition-preview").textContent);
  assert.equal(byId.get("audition-toast").hidden, false);
  assert.match(byId.get("audition-toast").textContent, /Copied decisions Markdown \(0\/2 stations decided\)/);

  Object.defineProperty(globalThis, "navigator", { value: {}, configurable: true });
  await byId.get("audition-copy-btn").dispatch("click");
  assert.match(byId.get("audition-toast").textContent, /Clipboard unavailable/);
});

test("pasted JSON loads through the button and bad JSON surfaces a readable error", async () => {
  const { byId, errors, lab } = mountLab();
  byId.get("audition-json").value = "{nope";
  await byId.get("audition-load-btn").dispatch("click");
  assert.match(errors[0], /Invalid audition manifest/);
  byId.get("audition-json").value = JSON.stringify(SAMPLE_MANIFEST);
  await byId.get("audition-load-btn").dispatch("click");
  assert.equal(lab.getState().manifest.set_title, "Demo Set");
});

test("loadFromQuery fetches same-origin manifests and refuses cross-origin ones", async () => {
  const calls = [];
  const fetchFn = async (url) => {
    calls.push(url);
    return { ok: true, status: 200, json: async () => SAMPLE_MANIFEST };
  };
  const { lab, errors } = mountLab({ fetchFn });
  await lab.loadFromQuery("/apps/set-audit/lab.json");
  assert.deepEqual(calls, ["/apps/set-audit/lab.json"]);
  assert.equal(lab.getState().manifest.stations.length, 2);
  await lab.loadFromQuery("http://example.invalid/x.json");
  assert.equal(calls.length, 1);
  assert.match(errors.at(-1), /same-origin/);
  const missing = mountLab({ fetchFn: async () => ({ ok: false, status: 404 }) });
  await missing.lab.loadFromQuery("/nope.json");
  assert.match(missing.errors[0], /HTTP 404/);
});

test("the JSON picker routes audition manifests to the lab and audit reports to the audit view", async () => {
  const ids = [
    ...LAB_IDS, "error", "build-dir", "audition-dir", "rhythm-profile", "run-audit-btn", "json-file", "wav-select",
    "report-meta", "summary-section", "player-section", "tracks-section", "transitions-section", "aux-section",
    "trims-section", "player", "now-playing", "tracks-tbody", "transitions-tbody", "aux-tbody", "trims-output",
    "copy-trims-btn", "kpi-opener", "kpi-hard", "kpi-adv", "kpi-rms", "review-section", "review-overall-notes",
    "review-copy-btn", "review-toast", "review-output",
  ];
  const { doc, byId } = makeFakeDoc(ids);
  const client = {
    listFiles: async () => ({ entries: [] }),
    providerSchema: async () => ({}),
    mediaUrl: (p) => `/media/${p}`,
    call: async () => ({}),
  };
  byId.get("tracks-section").hidden = true;
  byId.get("review-section").hidden = true;
  const app = initSetAuditApp(doc, client);
  await new Promise((r) => setTimeout(r, 5));
  const pick = async (obj) => {
    byId.get("json-file").files = [{ text: async () => JSON.stringify(obj) }];
    await byId.get("json-file").dispatch("change");
  };
  await pick(SAMPLE_MANIFEST);
  assert.equal(byId.get("audition-workspace").hidden, false);
  assert.equal(byId.get("tracks-section").hidden, true);

  await pick({
    set_title: "Demo Set",
    tracks: [{ index: 1, label: "A", flags: [] }, { index: 2, label: "B", flags: [] }],
    transitions: [{ id: "T01", outgoing_slot_index: 1, incoming_slot_index: 2, swap_sec: 30, flags: ["PUNCH_LAG=20ms"] }],
  });
  assert.equal(byId.get("review-section").hidden, false);
  const row = byId.get("transitions-tbody").children[0];
  assert.equal(row.getAttribute("data-transition-id"), "T01");
  const select = row.children.at(-1).find((n) => n.tagName === "SELECT")[0];
  select.value = "rework";
  await select.dispatch("change");
  assert.match(byId.get("review-output").textContent, /\*\*T01 \(S01→S02\):\*\* \*\*Needs rework\*\*\n {2}- Flags: PUNCH_LAG=20ms/);
  assert.ok(app.lab);
});

test("deep-link initialOption selects the requested candidate on every station that has it", () => {
  const { lab, player, byId } = mountLab({ initialOption: "A" });
  lab.loadManifest(SAMPLE_MANIFEST);
  assert.equal(player.src, "/media/renders/s1_a.wav");
  assert.equal(optionButtons(byId)[0].getAttribute("aria-pressed"), "true");
  const missing = mountLab({ initialOption: "D" });
  missing.lab.loadManifest(SAMPLE_MANIFEST);
  assert.equal(missing.player.src, "/media/renders/s1_b.wav"); // S1 has no D: falls back to its recommendation
});

test("blind (abx) mode hides labels and recommendations until a winner is picked", async () => {
  const { lab, byId } = mountLab({ blind: true });
  lab.loadManifest(SAMPLE_MANIFEST);
  const text = () => optionButtons(byId).map((b) => b.textContent).join("|");
  assert.equal(byId.get("audition-player").src, "/media/renders/s1_a.wav");
  assert.doesNotMatch(text(), /Tighter kick|Original|recommended|Kick trimmed/);
  assert.match(byId.get("audition-station-meta").textContent, /Blind compare/);
  await byId.get("audition-winner-btn").dispatch("click");
  assert.match(text(), /Original/);
  assert.doesNotMatch(byId.get("audition-station-meta").textContent, /Blind compare/);
});
