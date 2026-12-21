/* SPDX-License-Identifier: MIT */
import { ClaspClient } from "/clasp/v1/client.mjs";

const clasp = ClaspClient.fromDocument();
const errorBox = document.getElementById("error");
const buildDirInput = document.getElementById("build-dir");
const auditionDirInput = document.getElementById("audition-dir");
const rhythmProfileSelect = document.getElementById("rhythm-profile");
const runAuditBtn = document.getElementById("run-audit-btn");
const jsonFileInput = document.getElementById("json-file");
const wavSelect = document.getElementById("wav-select");
const summarySection = document.getElementById("summary-section");
const playerSection = document.getElementById("player-section");
const tracksSection = document.getElementById("tracks-section");
const transitionsSection = document.getElementById("transitions-section");
const trimsSection = document.getElementById("trims-section");
const player = document.getElementById("player");
const nowPlaying = document.getElementById("now-playing");
const tracksTbody = document.getElementById("tracks-tbody");
const transitionsTbody = document.getElementById("transitions-tbody");
const trimsOutput = document.getElementById("trims-output");
const copyTrimsBtn = document.getElementById("copy-trims-btn");

let currentReport = null;
const trimState = new Map();

function showError(msg) {
  errorBox.hidden = false;
  errorBox.textContent = msg;
}

function clearError() {
  errorBox.hidden = true;
  errorBox.textContent = "";
}

function renderTrimExport() {
  const entries = [];
  for (const [slotIdx, vals] of trimState.entries()) {
    const ms = Number(vals.phase_trim_ms || 0);
    const bs = Number(vals.beat_shift || 0);
    if (Math.abs(ms) > 0.01 || bs !== 0) {
      entries.push({ slot_index: slotIdx, phase_trim_ms: ms, beat_shift: bs });
    }
  }
  entries.sort((a, b) => a.slot_index - b.slot_index);
  trimsOutput.textContent = JSON.stringify({ schema: "pocket.set-trim-proposals/v1", trims: entries }, null, 2);
}

function seekAndPlay(sec, label) {
  const audioPath = wavSelect.value;
  if (!audioPath) {
    showError("Select a rendered master audio file in the workspace to audition seams.");
    return;
  }
  clearError();
  const targetUrl = clasp.mediaUrl(audioPath);
  if (player.src !== new URL(targetUrl, window.location.origin).href) {
    player.src = targetUrl;
  }
  playerSection.hidden = false;
  nowPlaying.textContent = label;
  const startAt = Math.max(0, Number(sec) - 2.0);
  const doSeek = () => {
    player.currentTime = startAt;
    player.play().catch(() => {});
  };
  if (player.readyState >= 1) {
    doSeek();
  } else {
    player.addEventListener("loadedmetadata", doSeek, { once: true });
  }
}

function renderReport(report) {
  currentReport = report;
  trimState.clear();
  for (const p of report.proposed_trims || []) {
    trimState.set(Number(p.slot_index), {
      phase_trim_ms: Number(p.phase_trim_ms || 0),
      beat_shift: Number(p.beat_shift || 0),
    });
  }

  summarySection.hidden = false;
  tracksSection.hidden = false;
  transitionsSection.hidden = false;
  trimsSection.hidden = false;

  document.getElementById("kpi-opener").textContent = report.opener_ok ? "OK" : "FLAG";
  document.getElementById("kpi-hard").textContent = String((report.hard_flags || []).length);
  document.getElementById("kpi-adv").textContent = String((report.advisory_flags || []).length);
  const rmss = (report.tracks || []).map((t) => Number(t.body_rms)).filter(Number.isFinite);
  const spread = report.body_rms_spread_db != null
    ? Number(report.body_rms_spread_db)
    : (rmss.length ? Math.max(...rmss) - Math.min(...rmss) : 0);
  document.getElementById("kpi-rms").textContent = `${spread.toFixed(2)} dB`;

  tracksTbody.replaceChildren();
  for (const t of report.tracks || []) {
    const idx = Number(t.index);
    const g = t.grid || {};
    const flags = t.flags || [];
    const cur = trimState.get(idx) || { phase_trim_ms: 0, beat_shift: 0 };
    const tr = document.createElement("tr");

    const badgeClass = flags.length === 0 ? "sa-ok" : (flags.some((f) => /CLAP_FLIP|KICK_|PUNCH_BIN|BPM_DRIFT|START_DRIFT/.test(f)) ? "sa-hard" : "sa-warn");
    const statusText = flags.length === 0 ? "OK" : flags.join(" · ");

    tr.innerHTML = `
      <td><code>S${String(idx).padStart(2, "0")}</code></td>
      <td>${String(t.label || "")}</td>
      <td><code>${g.kick_med_ms != null ? `${Number(g.kick_med_ms).toFixed(1)}ms` : "—"} (Δ${g.kick_drift_ms != null ? Number(g.kick_drift_ms).toFixed(1) : "—"})</code></td>
      <td><code>[${g.punch_peak_bin ?? "-"}, ${g.hat_peak_bin ?? "-"}]</code></td>
      <td><code>${g.clap_ratio_aligned != null ? Number(g.clap_ratio_aligned).toFixed(2) : "—"}</code></td>
      <td><code>${t.body_rms != null ? Number(t.body_rms).toFixed(1) : "—"}</code></td>
      <td><span class="sa-badge ${badgeClass}">${statusText}</span></td>
    `;

    const tdMs = document.createElement("td");
    const inpMs = document.createElement("input");
    inpMs.type = "number";
    inpMs.step = "0.5";
    inpMs.value = String(cur.phase_trim_ms);
    inpMs.className = "sa-trim-input";
    inpMs.addEventListener("input", () => {
      const prev = trimState.get(idx) || { phase_trim_ms: 0, beat_shift: 0 };
      trimState.set(idx, { ...prev, phase_trim_ms: Number(inpMs.value || 0) });
      renderTrimExport();
    });
    tdMs.append(inpMs);

    const tdBs = document.createElement("td");
    const inpBs = document.createElement("input");
    inpBs.type = "number";
    inpBs.step = "1";
    inpBs.value = String(cur.beat_shift);
    inpBs.className = "sa-trim-input";
    inpBs.addEventListener("input", () => {
      const prev = trimState.get(idx) || { phase_trim_ms: 0, beat_shift: 0 };
      trimState.set(idx, { ...prev, beat_shift: Number(inpBs.value || 0) });
      renderTrimExport();
    });
    tdBs.append(inpBs);

    tr.append(tdMs, tdBs);
    tracksTbody.append(tr);
  }

  transitionsTbody.replaceChildren();
  for (const tx of report.transitions || []) {
    const flags = tx.flags || [];
    const tr = document.createElement("tr");
    const badgeClass = flags.length === 0 ? "sa-ok" : (flags.some((f) => /PUNCH_LAG|HALFBEAT|OV_NON16|RAMP_IN_OV/.test(f)) ? "sa-hard" : "sa-warn");
    tr.innerHTML = `
      <td><code>${tx.id}</code></td>
      <td><code>S${String(tx.outgoing_slot_index ?? "?").padStart(2, "0")}→S${String(tx.incoming_slot_index ?? "?").padStart(2, "0")}</code></td>
      <td><code>${tx.mode || ""}</code></td>
      <td><code>${tx.ov_b ?? 0}b</code></td>
      <td><code>${tx.punch_lag_ms != null ? `${Number(tx.punch_lag_ms).toFixed(1)}ms` : "—"}</code></td>
      <td><code>${tx.dip_db != null ? `${Number(tx.dip_db).toFixed(1)} / ${Number(tx.sub_dip_db ?? 0).toFixed(1)} dB` : "—"}</code></td>
      <td><span class="sa-badge ${badgeClass}">${flags.length ? flags.join(" · ") : "OK"}</span></td>
    `;
    const tdBtn = document.createElement("td");
    if (tx.overlap_start_sec != null) {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "pk-btn";
      btn.textContent = "Play Seam";
      btn.addEventListener("click", () => seekAndPlay(tx.overlap_start_sec, `${tx.id} (${tx.mode || "seam"})`));
      tdBtn.append(btn);
    } else {
      tdBtn.textContent = "—";
    }
    tr.append(tdBtn);
    transitionsTbody.append(tr);
  }

  renderTrimExport();
}

async function loadWorkspaceAudio() {
  try {
    const listing = await clasp.listFiles({ kind: "audio", maxDepth: 4 });
    wavSelect.replaceChildren();
    const entries = listing.entries || [];
    const emptyOpt = document.createElement("option");
    emptyOpt.value = "";
    emptyOpt.textContent = entries.length ? "Select rendered master audio..." : "No workspace audio found";
    wavSelect.append(emptyOpt);
    for (const item of entries) {
      const opt = document.createElement("option");
      opt.value = item.path;
      opt.textContent = item.path;
      wavSelect.append(opt);
    }
  } catch (err) {
    showError(err.message);
  }
}

runAuditBtn.addEventListener("click", async () => {
  clearError();
  const build_dir = buildDirInput.value.trim();
  const audition_dir = auditionDirInput.value.trim();
  if (!build_dir || !audition_dir) {
    showError("Provide both build_dir and audition_dir, or load an audit JSON file.");
    return;
  }
  runAuditBtn.disabled = true;
  try {
    const res = await clasp.call("set_render_audit", {
      build_dir,
      audition_dir,
      rhythm_profile: rhythmProfileSelect.value,
    });
    renderReport(res);
  } catch (err) {
    showError(err.hint ? `${err.message} — ${err.hint}` : err.message);
  } finally {
    runAuditBtn.disabled = false;
  }
});

jsonFileInput.addEventListener("change", async () => {
  clearError();
  const file = jsonFileInput.files?.[0];
  if (!file) return;
  try {
    const parsed = JSON.parse(await file.text());
    renderReport(parsed);
  } catch (err) {
    showError(`Invalid JSON file: ${err.message}`);
  }
});

copyTrimsBtn.addEventListener("click", async () => {
  if (!trimsOutput.textContent) return;
  try {
    await navigator.clipboard.writeText(trimsOutput.textContent);
    copyTrimsBtn.textContent = "Copied!";
    setTimeout(() => { copyTrimsBtn.textContent = "Copy JSON"; }, 1400);
  } catch {
    showError("Clipboard copy unavailable in this browser context.");
  }
});

loadWorkspaceAudio();
