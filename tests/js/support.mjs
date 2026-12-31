// SPDX-License-Identifier: MIT
// Shared helpers for the headless Node tests of the static micro-apps.
import { cp, mkdtemp, readFile, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

export const REPO_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..");

/** Import apps/set-audit/app.js with the Clasp SDK import replaced by a tiny stub. */
export async function loadSetAuditApp() {
  const dir = await mkdtemp(path.join(tmpdir(), "pocket-apps-set-audit-"));
  await cp(path.join(REPO_ROOT, "apps", "set-audit"), dir, { recursive: true });
  await writeFile(path.join(dir, "clasp-stub.mjs"), "export class ClaspClient { static fromDocument() { return new ClaspClient(); } }\n");
  const appPath = path.join(dir, "app.js");
  const src = (await readFile(appPath, "utf8")).replace('"/clasp/v1/client.mjs"', '"./clasp-stub.mjs"');
  const patched = path.join(dir, "app.patched.mjs");
  await writeFile(patched, src);
  return import(pathToFileURL(patched).href);
}

export class FakeNode {
  constructor(tag = "div") {
    this.tagName = String(tag).toUpperCase();
    this.className = "";
    this.hidden = false;
    this.disabled = false;
    this.value = "";
    this.type = "";
    this.src = "";
    this.readyState = 1;
    this.currentTime = 0;
    this.duration = NaN;
    this.paused = true;
    this.files = [];
    this.children = [];
    this.attrs = new Map();
    this.listeners = new Map();
    this.playCalls = 0;
    this._text = "";
  }
  set innerHTML(_v) {
    throw new Error("innerHTML must never be used");
  }
  get textContent() {
    return this.children.length === 0 ? this._text : this._text + this.children.map((c) => c.textContent).join("");
  }
  set textContent(v) {
    this._text = String(v ?? "");
    this.children = [];
  }
  setAttribute(k, v) {
    this.attrs.set(k, String(v));
  }
  getAttribute(k) {
    return this.attrs.has(k) ? this.attrs.get(k) : null;
  }
  append(...nodes) {
    for (const n of nodes) {
      if (typeof n === "string") {
        const t = new FakeNode("#text");
        t._text = n;
        this.children.push(t);
      } else if (n) {
        this.children.push(n);
      }
    }
  }
  replaceChildren(...nodes) {
    this.children = [];
    this._text = "";
    this.append(...nodes);
  }
  addEventListener(ev, fn, opts) {
    const arr = this.listeners.get(ev) || [];
    arr.push({ fn, once: Boolean(opts?.once) });
    this.listeners.set(ev, arr);
  }
  removeEventListener(ev, fn) {
    this.listeners.set(ev, (this.listeners.get(ev) || []).filter((l) => l.fn !== fn));
  }
  async dispatch(ev, payload = {}) {
    for (const l of [...(this.listeners.get(ev) || [])]) {
      if (l.once) this.removeEventListener(ev, l.fn);
      await l.fn({ target: this, ...payload });
    }
  }
  play() {
    this.paused = false;
    this.playCalls += 1;
    return Promise.resolve();
  }
  pause() {
    this.paused = true;
  }
  load() {}
  find(pred, acc = []) {
    if (pred(this)) acc.push(this);
    for (const c of this.children) c.find(pred, acc);
    return acc;
  }
}

export function makeFakeDoc(ids) {
  const byId = new Map(ids.map((id) => [id, new FakeNode(id.includes("player") ? "audio" : "div")]));
  const docListeners = new Map();
  const doc = {
    createElement: (tag) => new FakeNode(tag),
    getElementById: (id) => byId.get(id) || null,
    addEventListener: (ev, fn) => docListeners.set(ev, [...(docListeners.get(ev) || []), fn]),
    defaultView: { location: { search: "", origin: "http://127.0.0.1:1" } },
    press: async (key, target = new FakeNode("body")) => {
      const event = { key, target, preventDefault() {} };
      for (const fn of docListeners.get("keydown") || []) await fn(event);
    },
  };
  return { doc, byId };
}

export class MemoryStorage {
  constructor() {
    this.map = new Map();
  }
  getItem(k) {
    return this.map.has(k) ? this.map.get(k) : null;
  }
  setItem(k, v) {
    this.map.set(k, String(v));
  }
}

export const LAB_IDS = [
  "audition-lab", "audition-json", "audition-load-btn", "audition-workspace", "audition-title",
  "audition-prompt", "audition-stations", "audition-station-title", "audition-station-meta",
  "audition-station-note", "audition-options", "audition-player", "audition-winner-btn",
  "audition-notes", "audition-overall-notes", "audition-progress", "audition-copy-btn",
  "audition-toast", "audition-preview",
];

export const SAMPLE_MANIFEST = Object.freeze({
  set_title: "Demo Set",
  overall_prompt: "Pick the version that keeps the groove steady.",
  stations: [
    {
      id: "S1",
      title: "Opening Drop",
      time_range: "0:00–1:00",
      context_note: "First big downbeat.",
      recommended_option: "b",
      options: [
        { key: "A", label: "Original", audio_path: "renders/s1_a.wav" },
        { key: "B", label: "Tighter kick", description: "Kick trimmed 4 ms", audio_path: "renders/s1_b.wav" },
      ],
    },
    {
      id: "S2",
      title: "Bridge",
      time_range: [60, 125],
      options: [
        { key: "A", label: "Original", audio_path: "renders/s2_a.wav" },
        { key: "C", label: "Wide pad", audio_path: "renders/s2_c.wav" },
        { key: "D", label: "Dry", audio_path: "renders/s2_d.wav" },
      ],
    },
  ],
});
