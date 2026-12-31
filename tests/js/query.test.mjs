// SPDX-License-Identifier: MIT
import assert from "node:assert/strict";
import path from "node:path";
import { pathToFileURL } from "node:url";
import test from "node:test";
import { REPO_ROOT, loadSetAuditApp } from "./support.mjs";

const { parsePadKitQuery } = await import(pathToFileURL(path.join(REPO_ROOT, "apps", "pad-kit", "query.mjs")).href);
const { parseSetAuditQuery } = await loadSetAuditApp();

test("parsePadKitQuery reads and validates deep-link parameters", () => {
  assert.deepEqual(parsePadKitQuery("?workspace=studio&source=loops/a.wav&store_root=out&slices=6&detect=YES"), {
    workspace: "studio",
    source: "loops/a.wav",
    store_root: "out",
    slices: 6,
    detect: true,
  });
});

test("parsePadKitQuery rejects unsupported slice counts and tolerates junk input", () => {
  assert.equal(parsePadKitQuery("?slices=5").slices, 0);
  assert.equal(parsePadKitQuery("?slices=abc").slices, 0);
  assert.equal(parsePadKitQuery("?detect=0").detect, false);
  for (const junk of [undefined, null, 42, ""]) {
    assert.deepEqual(parsePadKitQuery(junk), { workspace: "", source: "", store_root: "", slices: 0, detect: false });
  }
});

test("parseSetAuditQuery reads classic and audition_lab deep links", () => {
  assert.deepEqual(
    parseSetAuditQuery("?build_dir=b&audition_dir=a&wav_path=r/x.wav&rhythm_profile=halftime_beat3&transition=T02&audition_lab=/apps/x/lab.json&autorun=true"),
    {
      build_dir: "b",
      audition_dir: "a",
      wav: "r/x.wav",
      rhythm_profile: "halftime_beat3",
      transition: "T02",
      audition_lab: "/apps/x/lab.json",
      audition_option: "",
      audition_mode: "",
      autorun: true,
    }
  );
});

test("parseSetAuditQuery accepts audition_plan, option/station A-D and ab/abx mode", () => {
  const q = parseSetAuditQuery("?audition_plan=plan.json&station=c&mode=ABX");
  assert.deepEqual([q.audition_lab, q.audition_option, q.audition_mode], ["plan.json", "C", "abx"]);
  assert.equal(parseSetAuditQuery("?audition_lab=a.json&audition_plan=b.json").audition_lab, "a.json");
  assert.equal(parseSetAuditQuery("?option=d&station=a").audition_option, "D");
  const bad = parseSetAuditQuery("?station=S1&mode=blind");
  assert.deepEqual([bad.audition_option, bad.audition_mode], ["", ""]);
});

test("parseSetAuditQuery prefers wav over wav_path, drops unknown profiles and non-truthy autorun", () => {
  const q = parseSetAuditQuery("?wav=one.wav&wav_path=two.wav&rhythm_profile=nope&autorun=0");
  assert.equal(q.wav, "one.wav");
  assert.equal(q.rhythm_profile, "");
  assert.equal(q.autorun, false);
  assert.equal(q.audition_lab, "");
  assert.equal(parseSetAuditQuery().build_dir, "");
});
