/* SPDX-License-Identifier: MIT */
import { ClaspClient } from "/clasp/v1/client.mjs";

const clasp = ClaspClient.fromDocument();

const EQ_PRESETS = {
  vocal: { hpf: 280, hpfOrder: 4, lpf: 6500, lpfOrder: 4, side: -24, presHz: 1800, presGain: 2.5, presQ: 1.2, suffix: "vocal-eq" },
  sub: { hpf: 30, hpfOrder: 4, lpf: 160, lpfOrder: 6, side: -18, presHz: 80, presGain: 0, presQ: 1.0, suffix: "sub-eq" },
  tops: { hpf: 2400, hpfOrder: 4, lpf: 16000, lpfOrder: 4, side: 0, presHz: 6000, presGain: 1.5, presQ: 1.0, suffix: "tops-eq" },
  snare: { hpf: 180, hpfOrder: 4, lpf: 5500, lpfOrder: 4, side: -6, presHz: 950, presGain: 2.0, presQ: 1.4, suffix: "snare-mid" },
  clean: { hpf: 90, hpfOrder: 4, lpf: 20000, lpfOrder: 2, side: 0, presHz: 1800, presGain: 0, presQ: 1.2, suffix: "clean-hpf" },
};

const state = {
  workspace: null,
  sourcePath: null,
  sourceMeta: null,
  dspCaps: null,
  audioCtx: null,
  sourceBuffer: null,
  sourceSpectrum: null, // Float32Array magnitude dB bins
  activeBItem: null,
  activeBBuffer: null,
  activeBSpectrum: null,
  // Bounded crop [rangeStart, rangeEnd)
  rangeStart: 0,
  rangeEnd: 1,
  dragging: false,
  dragAnchorFrame: 0,
  // Synced A/B Web Audio transport
  playing: false,
  activeChannel: "A", // "A" | "B"
  playStartCtxTime: 0,
  playOffsetSec: 0,
  nodeA: null,
  nodeB: null,
  gainA: null,
  gainB: null,
  rafId: null,
  outputs: [],
  runSeq: 1,
};

const els = {
  error: document.getElementById("error-banner"),
  readiness: document.getElementById("dsp-readiness"),
  wsSelect: document.getElementById("workspace-select"),
  sourceSelect: document.getElementById("source-select"),
  refreshBtn: document.getElementById("refresh-btn"),
  sourceMeta: document.getElementById("source-meta"),
  sourcePills: document.getElementById("source-pills"),
  rangeReadout: document.getElementById("range-readout"),
  waveCanvas: document.getElementById("wave-canvas"),
  abPlayBtn: document.getElementById("ab-play-btn"),
  abSrcA: document.getElementById("ab-src-a"),
  abSrcB: document.getElementById("ab-src-b"),
  abLoop: document.getElementById("ab-loop"),
  abClock: document.getElementById("ab-clock"),
  rangeStart: document.getElementById("range-start"),
  rangeEnd: document.getElementById("range-end"),
  rangeResetBtn: document.getElementById("range-reset-btn"),
  specShowCurve: document.getElementById("spec-show-curve"),
  specShowA: document.getElementById("spec-show-a"),
  specShowB: document.getElementById("spec-show-b"),
  eqCanvas: document.getElementById("eq-canvas"),
  eqHpf: document.getElementById("eq-hpf"),
  eqHpfOrder: document.getElementById("eq-hpf-order"),
  eqLpf: document.getElementById("eq-lpf"),
  eqLpfOrder: document.getElementById("eq-lpf-order"),
  eqSide: document.getElementById("eq-side"),
  eqPresHz: document.getElementById("eq-pres-hz"),
  eqPresGain: document.getElementById("eq-pres-gain"),
  eqPresQ: document.getElementById("eq-pres-q"),
  eqRms: document.getElementById("eq-rms"),
  eqPeak: document.getElementById("eq-peak"),
  eqSubtype: document.getElementById("eq-subtype"),
  eqAuralSelect: document.getElementById("eq-aural-select"),
  eqZeroPhase: document.getElementById("eq-zerophase"),
  eqSnapAttack: document.getElementById("eq-snap-attack"),
  eqOutput: document.getElementById("eq-output"),
  runEqBtn: document.getElementById("run-eq-btn"),
  resSr: document.getElementById("res-sr"),
  resProfile: document.getElementById("res-profile"),
  resOutput: document.getElementById("res-output"),
  runResBtn: document.getElementById("run-res-btn"),
  resStatus: document.getElementById("res-status"),
  warpAvailPill: document.getElementById("warp-avail-pill"),
  warpSrcBpm: document.getElementById("warp-src-bpm"),
  warpTgtBpm: document.getElementById("warp-tgt-bpm"),
  warpOutput: document.getElementById("warp-output"),
  runWarpBtn: document.getElementById("run-warp-btn"),
  warpStatus: document.getElementById("warp-status"),
  prerollPreviewPill: document.getElementById("preroll-preview-pill"),
  prStartSec: document.getElementById("pr-start-sec"),
  prDurBeats: document.getElementById("pr-dur-beats"),
  prPreBeats: document.getElementById("pr-pre-beats"),
  prTargetSr: document.getElementById("pr-target-sr"),
  prOutput: document.getElementById("pr-output"),
  runPrerollBtn: document.getElementById("run-preroll-btn"),
  samPython: document.getElementById("sam-python"),
  samCkpt: document.getElementById("sam-ckpt"),
  samPrompt: document.getElementById("sam-prompt"),
  samOutdir: document.getElementById("sam-outdir"),
  samPolish: document.getElementById("sam-polish"),
  samInspectBtn: document.getElementById("sam-inspect-btn"),
  samRunBtn: document.getElementById("sam-run-btn"),
  samOutput: document.getElementById("sam-output"),
  outputsCount: document.getElementById("outputs-count"),
  outputsEmpty: document.getElementById("outputs-empty"),
  outputsList: document.getElementById("outputs-list"),
};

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

function fmtSec(sec) {
  const s = Math.max(0, sec);
  const m = Math.floor(s / 60);
  const rem = (s % 60).toFixed(2).padStart(5, "0");
  return `${m}:${rem}`;
}

function baseStem(path) {
  if (!path) return "audio";
  const name = path.split("/").pop() || "audio";
  return name.replace(/\.[^.]+$/, "");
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

/* Lightweight in-place radix-2 Cooley-Tukey FFT for visual spectrum overlay only */
function fftRadix2(re, im) {
  const n = re.length;
  for (let i = 1, j = 0; i < n; i += 1) {
    let bit = n >> 1;
    while (j & bit) {
      j ^= bit;
      bit >>= 1;
    }
    j ^= bit;
    if (i < j) {
      const tr = re[i]; re[i] = re[j]; re[j] = tr;
      const ti = im[i]; im[i] = im[j]; im[j] = ti;
    }
  }
  for (let len = 2; len <= n; len <<= 1) {
    const ang = (-2 * Math.PI) / len;
    const wlenRe = Math.cos(ang);
    const wlenIm = Math.sin(ang);
    for (let i = 0; i < n; i += len) {
      let wRe = 1;
      let wIm = 0;
      const half = len >> 1;
      for (let j = 0; j < half; j += 1) {
        const uRe = re[i + j];
        const uIm = im[i + j];
        const vRe = re[i + j + half] * wRe - im[i + j + half] * wIm;
        const vIm = re[i + j + half] * wIm + im[i + j + half] * wRe;
        re[i + j] = uRe + vRe;
        im[i + j] = uIm + vIm;
        re[i + j + half] = uRe - vRe;
        im[i + j + half] = uIm - vIm;
        const nextRe = wRe * wlenRe - wIm * wlenIm;
        wIm = wRe * wlenIm + wIm * wlenRe;
        wRe = nextRe;
      }
    }
  }
}

function computeAverageSpectrumDb(audioBuffer, startFrac = 0, endFrac = 1) {
  if (!audioBuffer) return null;
  const N = 2048;
  const ch0 = audioBuffer.getChannelData(0);
  const s0 = Math.max(0, Math.floor(startFrac * ch0.length));
  const s1 = Math.min(ch0.length, Math.max(s0 + N, Math.floor(endFrac * ch0.length)));
  const span = s1 - s0;
  if (span < N) return null;

  const hops = 12;
  const step = Math.max(1, Math.floor((span - N) / Math.max(1, hops - 1)));
  const acc = new Float64Array(N / 2);
  const re = new Float64Array(N);
  const im = new Float64Array(N);
  const hann = new Float64Array(N);
  for (let i = 0; i < N; i += 1) {
    hann[i] = 0.5 * (1 - Math.cos((2 * Math.PI * i) / (N - 1)));
  }

  let count = 0;
  for (let h = 0; h < hops; h += 1) {
    const pos = s0 + h * step;
    if (pos + N > ch0.length) break;
    for (let i = 0; i < N; i += 1) {
      re[i] = ch0[pos + i] * hann[i];
      im[i] = 0;
    }
    fftRadix2(re, im);
    for (let k = 0; k < N / 2; k += 1) {
      acc[k] += Math.hypot(re[k], im[k]) / (N * 0.5);
    }
    count += 1;
  }
  if (count === 0) return null;
  const db = new Float32Array(N / 2);
  for (let k = 0; k < N / 2; k += 1) {
    const mag = acc[k] / count;
    db[k] = 20 * Math.log10(Math.max(1e-6, mag));
  }
  return { db, sampleRate: audioBuffer.sampleRate, fftSize: N };
}

function isFullTrackSelected() {
  if (!state.sourceMeta) return true;
  return state.rangeStart <= 0 && state.rangeEnd >= state.sourceMeta.frames;
}

function updateRangeUI() {
  if (!state.sourceMeta) return;
  const sr = state.sourceMeta.sample_rate || 44100;
  els.rangeStart.max = String(Math.max(0, state.sourceMeta.frames - 1));
  els.rangeEnd.max = String(state.sourceMeta.frames);
  els.rangeStart.value = String(state.rangeStart);
  els.rangeEnd.value = String(state.rangeEnd);
  const s0 = state.rangeStart / sr;
  const s1 = state.rangeEnd / sr;
  const spanFrames = state.rangeEnd - state.rangeStart;
  els.rangeReadout.textContent = isFullTrackSelected()
    ? `Full track · [0, ${state.sourceMeta.frames.toLocaleString()}) (${(spanFrames / sr).toFixed(2)}s)`
    : `Crop span [${state.rangeStart.toLocaleString()}, ${state.rangeEnd.toLocaleString()}) · ${fmtSec(s0)} – ${fmtSec(s1)} (${(spanFrames / sr).toFixed(2)}s)`;
  els.prStartSec.value = s0.toFixed(2);
  refreshPreRollPreview();
  if (state.sourceBuffer) {
    const total = Math.max(1, state.sourceMeta.frames);
    state.sourceSpectrum = computeAverageSpectrumDb(state.sourceBuffer, state.rangeStart / total, state.rangeEnd / total);
  }
  drawWaveform();
  drawEqCurve();
}

function suggestOutputs(eqTag = "carved") {
  const stem = baseStem(state.sourcePath);
  const seq = state.runSeq;
  els.eqOutput.value = `stems/${stem}-${eqTag}-${seq}.wav`;
  els.resOutput.value = `dsp/${stem}-${els.resSr.value}hz-${seq}.wav`;
  els.warpOutput.value = `dsp/${stem}-${Math.round(Number(els.warpTgtBpm.value) || 126)}bpm-${seq}.wav`;
  els.prOutput.value = `dsp/${stem}-slice-${Math.round(Number(els.warpTgtBpm.value) || 126)}bpm-${seq}.wav`;
  els.samOutdir.value = `stems/${stem}-sam-${seq}`;
}

function drawWaveform() {
  const canvas = els.waveCanvas;
  const rect = canvas.getBoundingClientRect();
  const dpr = window.devicePixelRatio || 1;
  const width = Math.max(300, Math.floor(rect.width));
  const height = 148;
  canvas.width = width * dpr;
  canvas.height = height * dpr;
  const ctx = canvas.getContext("2d");
  ctx.scale(dpr, dpr);

  const styles = getComputedStyle(document.documentElement);
  const bg = styles.getPropertyValue("--surface-alt").trim() || "#efe9dc";
  const accent = styles.getPropertyValue("--accent").trim() || "#254f70";
  const clay = styles.getPropertyValue("--clay").trim() || "#8b432e";
  const line = styles.getPropertyValue("--line").trim() || "#d6cebe";

  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, width, height);
  if (!state.sourceMeta) return;

  const total = Math.max(1, state.sourceMeta.frames);
  const x0 = (state.rangeStart / total) * width;
  const x1 = (state.rangeEnd / total) * width;

  // Dim outside selected span
  if (!isFullTrackSelected()) {
    ctx.fillStyle = "rgba(15, 31, 43, 0.14)";
    ctx.fillRect(0, 0, x0, height);
    ctx.fillRect(x1, 0, width - x1, height);
    ctx.fillStyle = "rgba(37, 79, 112, 0.12)";
    ctx.fillRect(x0, 0, Math.max(2, x1 - x0), height);
  }

  // Waveform peaks
  if (state.sourceBuffer) {
    const data = state.sourceBuffer.getChannelData(0);
    const step = Math.max(1, Math.floor(data.length / width));
    const midY = height * 0.5;
    const amp = height * 0.42;
    ctx.strokeStyle = accent;
    ctx.lineWidth = 1.15;
    ctx.beginPath();
    for (let px = 0; px < width; px += 1) {
      const start = Math.floor((px / width) * data.length);
      let lo = 1.0;
      let hi = -1.0;
      const end = Math.min(data.length, start + step);
      for (let i = start; i < end; i += 1) {
        const v = data[i];
        if (v < lo) lo = v;
        if (v > hi) hi = v;
      }
      ctx.moveTo(px + 0.5, midY - hi * amp);
      ctx.lineTo(px + 0.5, midY - lo * amp);
    }
    ctx.stroke();
  }

  // Crop handles
  if (!isFullTrackSelected()) {
    ctx.strokeStyle = clay;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(x0, 0);
    ctx.lineTo(x0, height);
    ctx.moveTo(x1, 0);
    ctx.lineTo(x1, height);
    ctx.stroke();
  } else {
    ctx.strokeStyle = line;
    ctx.beginPath();
    ctx.moveTo(0, height / 2);
    ctx.lineTo(width, height / 2);
    ctx.stroke();
  }

  // Live A/B playhead
  const sr = state.sourceMeta.sample_rate || 44100;
  const playSec = currentPlayheadSec();
  const px = Math.min(width, Math.max(0, ((playSec * sr) / total) * width));
  ctx.strokeStyle = state.activeChannel === "B" ? clay : accent;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(px, 0);
  ctx.lineTo(px, height);
  ctx.stroke();
}

function drawSpectrumTrace(ctx, spec, width, height, logMin, logMax, strokeStyle, fillStyle) {
  if (!spec) return;
  const { db, sampleRate, fftSize } = spec;
  const binHz = sampleRate / fftSize;
  const yForSpecDb = (val) => {
    const norm = Math.max(0, Math.min(1, (val + 84) / 84));
    return height - 20 - norm * (height - 30);
  };
  ctx.beginPath();
  let first = true;
  let lastX = 0;
  for (let px = 0; px <= width; px += 2) {
    const hz = 10 ** (logMin + (px / width) * (logMax - logMin));
    const bin = Math.min(db.length - 1, Math.max(1, Math.round(hz / binHz)));
    const y = yForSpecDb(db[bin]);
    if (first) {
      ctx.moveTo(px, y);
      first = false;
    } else {
      ctx.lineTo(px, y);
    }
    lastX = px;
  }
  ctx.strokeStyle = strokeStyle;
  ctx.lineWidth = 1.4;
  ctx.stroke();
  if (fillStyle) {
    ctx.lineTo(lastX, height - 20);
    ctx.lineTo(0, height - 20);
    ctx.closePath();
    ctx.fillStyle = fillStyle;
    ctx.fill();
  }
}

function drawEqCurve() {
  const canvas = els.eqCanvas;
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
  const line = styles.getPropertyValue("--line").trim() || "#d6cebe";
  const ink = styles.getPropertyValue("--ink").trim() || "#17364d";
  const accent = styles.getPropertyValue("--accent").trim() || "#254f70";
  const clay = styles.getPropertyValue("--clay").trim() || "#8b432e";
  const evMeasure = styles.getPropertyValue("--ev-measurement").trim() || "#255a3b";

  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, width, height);

  const fMin = 20;
  const fMax = 20000;
  const logMin = Math.log10(fMin);
  const logMax = Math.log10(fMax);
  const xForHz = (hz) => ((Math.log10(Math.max(fMin, Math.min(fMax, hz))) - logMin) / (logMax - logMin)) * width;
  const yForDb = (db) => height * 0.42 - (db / 36) * (height * 0.68);

  // Frequency gridlines
  ctx.strokeStyle = line;
  ctx.lineWidth = 1;
  ctx.font = "10.5px PocketText, system-ui, sans-serif";
  for (const hz of [30, 60, 120, 250, 500, 1000, 2000, 4000, 8000, 16000]) {
    const x = xForHz(hz);
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, height - 18);
    ctx.stroke();
    ctx.fillStyle = ink;
    ctx.fillText(hz >= 1000 ? `${hz / 1000}k` : String(hz), x + 3, height - 5);
  }

  // Real FFT Magnitude Spectra (Original A vs Active Derivative B)
  if (els.specShowA.checked && state.sourceSpectrum) {
    drawSpectrumTrace(ctx, state.sourceSpectrum, width, height, logMin, logMax, "rgba(37, 90, 59, 0.72)", "rgba(37, 90, 59, 0.14)");
  }
  if (els.specShowB.checked && state.activeBSpectrum) {
    drawSpectrumTrace(ctx, state.activeBSpectrum, width, height, logMin, logMax, clay, "rgba(139, 67, 46, 0.14)");
  }

  // 0 dB filter reference line
  const y0 = yForDb(0);
  ctx.strokeStyle = line;
  ctx.beginPath();
  ctx.moveTo(0, y0);
  ctx.lineTo(width, y0);
  ctx.stroke();

  if (els.specShowCurve.checked) {
    const hpf = Number(els.eqHpf.value) || 0;
    const hpfSlope = (Number(els.eqHpfOrder.value) || 4) * 6;
    const lpf = Number(els.eqLpf.value) || 20000;
    const lpfSlope = (Number(els.eqLpfOrder.value) || 4) * 6;
    const presHz = Number(els.eqPresHz.value) || 1800;
    const presGain = Number(els.eqPresGain.value) || 0;
    const presQ = Math.max(0.4, Number(els.eqPresQ.value) || 1.2);
    const sideDb = Number(els.eqSide.value) || 0;

    ctx.strokeStyle = accent;
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    for (let px = 0; px <= width; px += 2) {
      const hz = 10 ** (logMin + (px / width) * (logMax - logMin));
      let db = 0;
      if (hpf > 10 && hz < hpf) {
        db -= hpfSlope * Math.log2(hpf / hz);
      }
      if (lpf > 50 && hz > lpf) {
        db -= lpfSlope * Math.log2(hz / lpf);
      }
      if (Math.abs(presGain) > 0.01 && presHz > 20) {
        const oct = Math.log2(hz / presHz);
        const bw = 0.7 / presQ;
        db += presGain * Math.exp(-(oct * oct) / Math.max(0.04, bw * bw));
      }
      const y = Math.max(8, Math.min(height - 20, yForDb(db)));
      if (px === 0) ctx.moveTo(px, y);
      else ctx.lineTo(px, y);
    }
    ctx.stroke();

    if (sideDb < 0) {
      const ySide = Math.max(8, Math.min(height - 20, yForDb(sideDb)));
      ctx.strokeStyle = evMeasure;
      ctx.setLineDash([5, 4]);
      ctx.lineWidth = 1.3;
      ctx.beginPath();
      ctx.moveTo(0, ySide);
      ctx.lineTo(width, ySide);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.fillStyle = evMeasure;
      ctx.fillText(`Side: ${sideDb} dB`, 8, Math.max(14, ySide - 5));
    }
  }
}

/* Synchronized A/B Audition Deck */
function getEffectiveABWindowSec() {
  if (!state.sourceMeta) {
    return { startSec: 0, endSec: 0, bStartSec: 0, bRateRatio: 1 };
  }
  const sr = state.sourceMeta.sample_rate || 44100;
  const totalSec = state.sourceMeta.frames / sr;
  let startSec = state.rangeStart / sr;
  let endSec = state.rangeEnd / sr;
  let bStartSec = 0;
  let bRateRatio = 1;

  if (state.activeBBuffer && state.activeBItem) {
    const item = state.activeBItem;
    const tempoScale = Number(item.tempoScale) > 0 ? Number(item.tempoScale) : 1;
    bRateRatio = 1 / tempoScale;
    bStartSec = Number(item.cropStartSec) || 0;
    if (item.boundedCrop) {
      const eps = 1 / sr;
      const bSpanSourceSec = state.activeBBuffer.duration * tempoScale;
      const bEndSec = Math.min(
        totalSec,
        Number.isFinite(item.cropEndSec) ? Number(item.cropEndSec) : bStartSec + bSpanSourceSec,
      );
      const ovStart = Math.max(startSec, bStartSec);
      const ovEnd = Math.min(endSec, bEndSec);
      if (ovEnd - ovStart >= eps) {
        startSec = ovStart;
        endSec = ovEnd;
      } else {
        startSec = bStartSec;
        endSec = Math.min(totalSec, Math.max(bStartSec + eps, bEndSec));
      }
    }
  }
  return { startSec, endSec, bStartSec, bRateRatio };
}

function currentPlayheadSec() {
  if (!state.sourceMeta) return 0;
  const sr = state.sourceMeta.sample_rate || 44100;
  const eps = 1 / sr;
  const { startSec, endSec } = getEffectiveABWindowSec();
  const span = Math.max(eps, endSec - startSec);
  if (!state.playing || !state.audioCtx) {
    return Math.min(endSec, Math.max(startSec, state.playOffsetSec));
  }
  const elapsed = state.audioCtx.currentTime - state.playStartCtxTime;
  if (els.abLoop.checked) {
    return startSec + ((state.playOffsetSec - startSec + elapsed) % span + span) % span;
  }
  return Math.min(endSec, state.playOffsetSec + elapsed);
}

function stopAB() {
  for (const n of [state.nodeA, state.nodeB]) {
    if (n) {
      try { n.stop(); } catch { /* already stopped */ }
      try { n.disconnect(); } catch { /* ok */ }
    }
  }
  state.nodeA = null;
  state.nodeB = null;
  state.gainA = null;
  state.gainB = null;
  if (state.playing) {
    state.playOffsetSec = currentPlayheadSec();
  }
  state.playing = false;
  if (state.rafId) {
    cancelAnimationFrame(state.rafId);
    state.rafId = null;
  }
  els.abPlayBtn.textContent = "▶ Play A/B";
  drawWaveform();
}

function applyABGains() {
  if (!state.audioCtx || !state.gainA) return;
  const now = state.audioCtx.currentTime;
  const aOn = state.activeChannel === "A" || !state.nodeB;
  state.gainA.gain.cancelScheduledValues(now);
  state.gainA.gain.setTargetAtTime(aOn ? 1.0 : 0.0, now, 0.008);
  if (state.gainB) {
    state.gainB.gain.cancelScheduledValues(now);
    state.gainB.gain.setTargetAtTime(aOn ? 0.0 : 1.0, now, 0.008);
  }
}

function setABChannel(ch) {
  if (ch === "B" && !state.activeBBuffer) return;
  state.activeChannel = ch;
  els.abSrcA.setAttribute("aria-pressed", String(ch === "A"));
  els.abSrcB.setAttribute("aria-pressed", String(ch === "B"));
  applyABGains();
  drawWaveform();
}

function startAB(fromSec = null) {
  const ctx = ensureAudioContext();
  if (!ctx || !state.sourceBuffer || !state.sourceMeta) return;
  stopAB();
  const sr = state.sourceMeta.sample_rate || 44100;
  const eps = 1 / sr;
  const { startSec, endSec, bStartSec, bRateRatio } = getEffectiveABWindowSec();
  const maxStart = Math.max(startSec, endSec - eps);
  const candidateSec = fromSec !== null ? fromSec : (state.playOffsetSec ?? startSec);
  const offset = Math.max(startSec, Math.min(maxStart, candidateSec));

  const loop = els.abLoop.checked;
  const gainA = ctx.createGain();
  gainA.gain.value = state.activeChannel === "A" || !state.activeBBuffer ? 1.0 : 0.0;
  gainA.connect(ctx.destination);

  const srcA = ctx.createBufferSource();
  srcA.buffer = state.sourceBuffer;
  srcA.loop = loop;
  if (loop) {
    srcA.loopStart = startSec;
    srcA.loopEnd = endSec;
  }
  srcA.connect(gainA);

  let srcB = null;
  let gainB = null;
  if (state.activeBBuffer) {
    gainB = ctx.createGain();
    gainB.gain.value = state.activeChannel === "B" ? 1.0 : 0.0;
    gainB.connect(ctx.destination);
    srcB = ctx.createBufferSource();
    srcB.buffer = state.activeBBuffer;
    srcB.playbackRate.value = bRateRatio;
    srcB.loop = loop;
    // Both A and B are locked to the intersection with B's valid source interval [bStartSec, bEndSec]
    const bDur = state.activeBBuffer.duration;
    const bEps = 1 / (state.activeBBuffer.sampleRate || sr);
    const bLoopStart = Math.max(0, Math.min(Math.max(0, bDur - bEps), (startSec - bStartSec) * bRateRatio));
    const bLoopEnd = Math.min(bDur, Math.max(bLoopStart + bEps, (endSec - bStartSec) * bRateRatio));
    const bOffset = Math.max(bLoopStart, Math.min(Math.max(bLoopStart, bLoopEnd - bEps), (offset - bStartSec) * bRateRatio));
    if (loop) {
      srcB.loopStart = bLoopStart;
      srcB.loopEnd = bLoopEnd;
    }
    srcB.connect(gainB);
    srcB.start(0, bOffset, loop ? undefined : Math.max(bEps, bLoopEnd - bOffset));
  }

  srcA.start(0, offset, loop ? undefined : Math.max(eps, endSec - offset));
  srcA.onended = () => {
    if (state.nodeA === srcA && !loop) stopAB();
  };

  state.nodeA = srcA;
  state.nodeB = srcB;
  state.gainA = gainA;
  state.gainB = gainB;
  state.playStartCtxTime = ctx.currentTime;
  state.playOffsetSec = offset;
  state.playing = true;
  els.abPlayBtn.textContent = "■ Stop A/B";

  const tick = () => {
    if (!state.playing) return;
    els.abClock.textContent = fmtSec(currentPlayheadSec());
    drawWaveform();
    state.rafId = requestAnimationFrame(tick);
  };
  state.rafId = requestAnimationFrame(tick);
}

async function loadDerivativeIntoB(item) {
  clearError();
  const wasPlaying = state.playing;
  const prevSec = currentPlayheadSec();
  if (wasPlaying) stopAB();
  try {
    const resp = await fetch(clasp.mediaUrl(item.outputPath, state.workspace), { cache: "no-store", credentials: "same-origin" });
    if (!resp.ok) throw new Error(`Could not stream ${item.outputPath} (${resp.status})`);
    const ab = await resp.arrayBuffer();
    const ctx = ensureAudioContext();
    if (!ctx) return;
    const decoded = await ctx.decodeAudioData(ab.slice(0));
    state.activeBItem = item;
    state.activeBBuffer = decoded;
    state.activeBSpectrum = computeAverageSpectrumDb(decoded, 0, 1);
    els.abSrcB.disabled = false;
    const shortName = item.outputPath.split("/").pop();
    els.abSrcB.textContent = `B: ${shortName}`;
    renderOutputs();
    drawEqCurve();
    if (wasPlaying) startAB(prevSec);
  } catch (err) {
    showError(err);
  }
}

async function runLayerAudit(item, btn) {
  if (!state.sourcePath) return;
  clearError();
  btn.disabled = true;
  btn.textContent = "Auditing…";
  try {
    const audit = await clasp.call(
      "aural_layer_audit",
      {
        host_path: state.sourcePath,
        layer_path: item.outputPath,
        bpm: Number(els.warpSrcBpm.value) || null,
      },
      { workspace: state.workspace },
    );
    item.audit = audit;
    renderOutputs();
  } catch (err) {
    showError(err);
  } finally {
    btn.disabled = false;
    btn.textContent = "Audit vs. Source";
  }
}

function renderAuditBox(audit) {
  const box = document.createElement("div");
  box.className = "stem-audit-box";
  const head = document.createElement("div");
  head.className = "pk-between";
  const t = document.createElement("strong");
  t.textContent = "Physical Layer Audit (aural_layer_audit)";
  head.append(t, pill(audit.remix_guard_passed ? "remix_guard: pass" : "remix_guard: flagged", audit.remix_guard_passed ? "pk-pill-measurement" : "pk-pill-warn"));

  const pills = document.createElement("div");
  pills.className = "pk-row";
  pills.append(
    pill(`Phase: ${audit.phase_locked ? "locked" : "offset"} (${Number(audit.lag_ms ?? 0).toFixed(1)} ms)`, audit.phase_locked ? "pk-pill-measurement" : "pk-pill-warn"),
    pill(`Mid crowd: ${Number(audit.mid_crowding_db ?? 0).toFixed(1)} dB`, audit.mid_crowded ? "pk-pill-warn" : "pk-pill-measurement"),
    pill(`Sub floor: ${Number(audit.sub_floor_dbfs ?? 0).toFixed(1)} dBFS`, audit.sub_floor_ok ? "pk-pill-measurement" : "pk-pill-warn"),
    pill(`Chroma: ${audit.chroma_clash ? "clash" : (audit.harmonic_relation && audit.harmonic_relation.relation) || "ok"}`, audit.chroma_clash ? "pk-pill-warn" : "pk-pill-measurement"),
  );

  const policy = document.createElement("span");
  policy.className = "pk-muted";
  policy.textContent = `automatic_edit_authorized: ${audit.automatic_edit_authorized} · ${audit.verdict_policy || "Measurements never replace human listening."}`;

  box.append(head, pills, policy);
  return box;
}

function renderOutputs() {
  els.outputsCount.textContent = `${state.outputs.length} output${state.outputs.length === 1 ? "" : "s"}`;
  els.outputsEmpty.hidden = state.outputs.length > 0;
  els.outputsList.replaceChildren(
    ...state.outputs.map((item) => {
      const card = document.createElement("div");
      const isB = state.activeBItem && state.activeBItem.outputPath === item.outputPath;
      card.className = isB ? "stem-output-card is-loaded-b" : "stem-output-card";

      const head = document.createElement("div");
      head.className = "pk-between";
      const title = document.createElement("strong");
      title.textContent = item.label;
      head.append(title, pill(item.profile, "pk-pill-measurement"));

      const meta = document.createElement("span");
      meta.className = "pk-muted mono";
      meta.textContent = item.summary;

      const actions = document.createElement("div");
      actions.className = "pk-row";
      const loadBBtn = document.createElement("button");
      loadBBtn.type = "button";
      loadBBtn.className = isB ? "pk-btn pk-btn-sm" : "pk-btn pk-btn-secondary pk-btn-sm";
      loadBBtn.textContent = isB ? "Loaded in Slot B" : "Load in A/B Deck (B)";
      loadBBtn.addEventListener("click", () => {
        loadDerivativeIntoB(item).then(() => setABChannel("B"));
      });

      const auditBtn = document.createElement("button");
      auditBtn.type = "button";
      auditBtn.className = "pk-btn pk-btn-secondary pk-btn-sm";
      auditBtn.textContent = item.audit ? "Re-run Audit" : "Audit vs. Source";
      auditBtn.addEventListener("click", () => runLayerAudit(item, auditBtn));

      actions.append(loadBBtn, auditBtn);

      const audio = document.createElement("audio");
      audio.controls = true;
      audio.preload = "metadata";
      audio.src = clasp.mediaUrl(item.outputPath, state.workspace);

      card.append(head, meta, actions, audio);
      if (item.audit) {
        card.append(renderAuditBox(item.audit));
      }
      return card;
    }),
  );
}

async function refreshPreRollPreview() {
  if (!state.sourceMeta) return;
  const startSec = Number(els.prStartSec.value) || 0;
  const srcBpm = Number(els.warpSrcBpm.value) || 120;
  const pref = Math.max(0, Math.round(Number(els.prPreBeats.value) || 4));
  try {
    const res = await clasp.call(
      "quantized_pre_roll_beats",
      { start_sec: startSec, src_bpm: srcBpm, preferred_pre_beats: pref, beats_per_bar: 4 },
      { workspace: state.workspace },
    );
    const beats = typeof res === "number" ? res : (res.pre_roll_beats ?? res.beats ?? JSON.stringify(res));
    els.prerollPreviewPill.textContent = `Quantized pre-roll: ${beats} beats`;
  } catch {
    els.prerollPreviewPill.textContent = "Pre-roll: —";
  }
}

async function inspectSource(path) {
  stopAB();
  state.sourcePath = path;
  state.sourceBuffer = null;
  state.sourceSpectrum = null;
  state.activeBItem = null;
  state.activeBBuffer = null;
  state.activeBSpectrum = null;
  els.abSrcB.disabled = true;
  els.abSrcB.textContent = "B: No derivative loaded";
  setABChannel("A");
  if (!path) {
    els.sourceMeta.hidden = true;
    return;
  }
  clearError();
  try {
    const meta = await clasp.call("identify_audio", { path }, { workspace: state.workspace });
    state.sourceMeta = meta;
    state.rangeStart = 0;
    state.rangeEnd = meta.frames;
    state.playOffsetSec = 0;
    els.sourceMeta.hidden = false;
    const dur = meta.sample_rate ? (meta.frames / meta.sample_rate).toFixed(2) : "?";
    els.sourcePills.replaceChildren(
      pill(`SHA ${meta.sha256.slice(0, 12)}…`, "pk-pill-measurement"),
      pill(`${meta.sample_rate.toLocaleString()} Hz`),
      pill(`${meta.channels} ch`),
      pill(`${meta.frames.toLocaleString()} frames (${dur}s)`),
    );
    suggestOutputs();

    const resp = await fetch(clasp.mediaUrl(path, state.workspace), { cache: "no-store", credentials: "same-origin" });
    if (resp.ok) {
      const ab = await resp.arrayBuffer();
      const ctx = ensureAudioContext();
      if (ctx) {
        state.sourceBuffer = await ctx.decodeAudioData(ab.slice(0));
      }
    }
    updateRangeUI();
  } catch (err) {
    showError(err);
  }
}

async function refreshFiles() {
  clearError();
  const listing = await clasp.listFiles({ workspace: state.workspace, maxDepth: 3, limit: 300 });
  const entries = listing.entries || [];
  const audioFiles = entries.filter((f) => f.kind === "audio");
  const auralFiles = entries.filter((f) => f.kind === "aural");

  els.eqAuralSelect.replaceChildren();
  const noneOpt = document.createElement("option");
  noneOpt.value = "";
  noneOpt.textContent = "None (exact integer bounds)";
  els.eqAuralSelect.append(noneOpt);
  for (const af of auralFiles) {
    const opt = document.createElement("option");
    opt.value = af.path;
    opt.textContent = af.path;
    els.eqAuralSelect.append(opt);
  }

  els.sourceSelect.replaceChildren();
  if (audioFiles.length === 0) {
    const opt = document.createElement("option");
    opt.value = "";
    opt.textContent = "Add a .wav or .flac file to your workspace";
    els.sourceSelect.append(opt);
    els.sourceMeta.hidden = true;
    return;
  }
  for (const f of audioFiles) {
    const opt = document.createElement("option");
    opt.value = f.path;
    opt.textContent = f.path;
    els.sourceSelect.append(opt);
  }
  const chosen = audioFiles.some((f) => f.path === state.sourcePath) ? state.sourcePath : audioFiles[0].path;
  els.sourceSelect.value = chosen;
  await inspectSource(chosen);
}

async function loadDspCapabilities() {
  try {
    const caps = await clasp.call("inspect_dsp_capabilities", {}, { workspace: state.workspace });
    state.dspCaps = caps;
    const profiles = caps.profiles || {};
    const pills = [pill("stem_extract_eq: ready", "pk-pill-measurement")];
    for (const [name, info] of Object.entries(profiles)) {
      const short = name.split("/")[0];
      const ok = Boolean(info && info.available);
      pills.push(pill(`${short}: ${ok ? "ready" : "optional"}`, ok ? "pk-pill-measurement" : ""));
    }
    els.readiness.replaceChildren(...pills);

    const rbAvail = Boolean(profiles["librubberband_mixed_formant/v1"] && profiles["librubberband_mixed_formant/v1"].available);
    els.warpAvailPill.textContent = rbAvail ? "librubberband ready" : "ffmpeg librubberband unavailable";
    els.warpAvailPill.className = rbAvail ? "pk-pill pk-pill-measurement" : "pk-pill pk-pill-warn";
    els.runWarpBtn.disabled = !rbAvail;
    els.runPrerollBtn.disabled = !rbAvail;

    const soxrAvail = Boolean(profiles["libsoxr_28bit/v1"] && profiles["libsoxr_28bit/v1"].available);
    const soxrOpt = els.resProfile.querySelector('option[value="libsoxr_28bit/v1"]');
    if (soxrOpt) {
      soxrOpt.disabled = !soxrAvail;
      if (!soxrAvail) els.resProfile.value = "catmull_rom_cubic/v1";
    }
  } catch (err) {
    showError(err);
  }
}

async function runEqCarve() {
  clearError();
  if (!state.sourcePath || !state.sourceMeta) return;
  const outputPath = els.eqOutput.value.trim();
  if (!outputPath) {
    showError({ code: "invalid_arguments", message: "Enter a new output WAV path." });
    return;
  }
  const full = isFullTrackSelected();
  const auralPath = els.eqAuralSelect.value || null;
  const args = {
    source_path: state.sourcePath,
    output_path: outputPath,
    start_frame: full ? 0 : state.rangeStart,
    end_frame: full ? null : state.rangeEnd,
    hpf_hz: Number(els.eqHpf.value) > 0 ? Number(els.eqHpf.value) : null,
    hpf_order: Number(els.eqHpfOrder.value) || 4,
    lpf_hz: Number(els.eqLpf.value) > 0 ? Number(els.eqLpf.value) : null,
    lpf_order: Number(els.eqLpfOrder.value) || 4,
    side_attenuation_db: Number(els.eqSide.value),
    presence_hz: Number(els.eqPresGain.value) !== 0 ? Number(els.eqPresHz.value) : null,
    presence_gain_db: Number(els.eqPresGain.value),
    presence_q: Number(els.eqPresQ.value) || 1.2,
    zero_phase: els.eqZeroPhase.checked,
    target_rms_dbfs: els.eqRms.value.trim() === "" ? null : Number(els.eqRms.value),
    peak_ceiling_dbfs: Number(els.eqPeak.value),
    subtype: els.eqSubtype.value,
    aural_path: auralPath,
    snap_to_attack: Boolean(auralPath && els.eqSnapAttack.checked),
  };
  els.runEqBtn.disabled = true;
  els.runEqBtn.textContent = "Carving…";
  try {
    const rec = await clasp.call("stem_extract_eq", args, { workspace: state.workspace });
    const m = rec.measurements || {};
    const sr = state.sourceMeta.sample_rate || 44100;
    const actualStartFrame = Number.isFinite(rec.start_frame) ? Number(rec.start_frame) : (args.start_frame || 0);
    const actualEndFrame = Number.isFinite(rec.end_frame) ? Number(rec.end_frame) : (args.end_frame ?? state.sourceMeta.frames);
    const isBounded = !full || actualStartFrame > 0 || actualEndFrame < state.sourceMeta.frames;
    const item = {
      label: outputPath,
      outputPath,
      profile: "stem_extract_eq",
      boundedCrop: isBounded,
      cropStartSec: isBounded ? actualStartFrame / sr : 0,
      cropEndSec: isBounded ? actualEndFrame / sr : null,
      tempoScale: 1,
      summary: `span [${actualStartFrame}, ${actualEndFrame}) · peak ${Number(m.peak_dbfs ?? 0).toFixed(2)} dBFS · RMS ${Number(m.rms_dbfs ?? 0).toFixed(2)} dBFS · corr ${Number(m.stereo_correlation ?? 0).toFixed(2)}`,
      audit: null,
    };
    state.outputs.unshift(item);
    state.runSeq += 1;
    suggestOutputs();
    renderOutputs();
    await loadDerivativeIntoB(item);
  } catch (err) {
    showError(err);
  } finally {
    els.runEqBtn.disabled = false;
    els.runEqBtn.textContent = "Extract Carved Stem";
  }
}

async function runResample() {
  clearError();
  if (!state.sourcePath) return;
  const outputPath = els.resOutput.value.trim();
  const targetSr = Number(els.resSr.value);
  const profile = els.resProfile.value;
  els.runResBtn.disabled = true;
  els.resStatus.textContent = "Resampling…";
  try {
    const rec = await clasp.call(
      "resample_audio",
      { input_path: state.sourcePath, output_path: outputPath, target_sr: targetSr, profile },
      { workspace: state.workspace },
    );
    const item = {
      label: outputPath,
      outputPath,
      profile,
      cropStartSec: 0,
      summary: `${rec.sample_rate_in} → ${rec.sample_rate_out} Hz · ${Number(rec.frames_out || 0).toLocaleString()} frames`,
      audit: null,
    };
    state.outputs.unshift(item);
    state.runSeq += 1;
    suggestOutputs();
    renderOutputs();
    await loadDerivativeIntoB(item);
    els.resStatus.textContent = "Done (loaded in slot B).";
  } catch (err) {
    showError(err);
    els.resStatus.textContent = "Refused.";
  } finally {
    els.runResBtn.disabled = false;
  }
}

async function runWarp() {
  clearError();
  if (!state.sourcePath) return;
  const outputPath = els.warpOutput.value.trim();
  const srcBpm = Number(els.warpSrcBpm.value);
  const targetBpm = Number(els.warpTgtBpm.value);
  els.runWarpBtn.disabled = true;
  els.warpStatus.textContent = "Warping…";
  try {
    const rec = await clasp.call(
      "warp_audio",
      {
        input_path: state.sourcePath,
        output_path: outputPath,
        src_bpm: srcBpm,
        target_bpm: targetBpm,
        profile: "librubberband_mixed_formant/v1",
      },
      { workspace: state.workspace },
    );
    const item = {
      label: outputPath,
      outputPath,
      profile: "librubberband_mixed_formant/v1",
      boundedCrop: false,
      cropStartSec: 0,
      tempoScale: targetBpm / srcBpm,
      summary: `${srcBpm} → ${targetBpm} BPM (ratio ${Number(rec.tempo_ratio ?? targetBpm / srcBpm).toFixed(3)})`,
      audit: null,
    };
    state.outputs.unshift(item);
    state.runSeq += 1;
    suggestOutputs();
    renderOutputs();
    await loadDerivativeIntoB(item);
    els.warpStatus.textContent = "Done (loaded in slot B).";
  } catch (err) {
    showError(err);
    els.warpStatus.textContent = "Refused.";
  } finally {
    els.runWarpBtn.disabled = false;
  }
}

async function runPreRollSliceWarp() {
  clearError();
  if (!state.sourcePath) return;
  const outputPath = els.prOutput.value.trim();
  const srcBpm = Number(els.warpSrcBpm.value) || 120;
  const playBpm = Number(els.warpTgtBpm.value) || 126;
  const startSec = Number(els.prStartSec.value) || 0;
  const durationBeats = Number(els.prDurBeats.value) || 16;
  const prefPre = Math.max(0, Math.round(Number(els.prPreBeats.value) || 4));
  const targetSr = Number(els.prTargetSr.value) || 48000;
  els.runPrerollBtn.disabled = true;
  els.runPrerollBtn.textContent = "Warping Slice…";
  try {
    const rec = await clasp.call(
      "warp_slice_with_quantized_preroll",
      {
        input_path: state.sourcePath,
        output_path: outputPath,
        start_sec: startSec,
        duration_beats: durationBeats,
        src_bpm: srcBpm,
        play_bpm: playBpm,
        preferred_pre_beats: prefPre,
        target_sr: targetSr,
      },
      { workspace: state.workspace },
    );
    const preBeats = Number(rec.pre_roll_beats ?? prefPre) || 0;
    const sliceSourceStartSec = Math.max(0, startSec - preBeats * (60 / srcBpm));
    const sliceSourceEndSec = startSec + durationBeats * (60 / srcBpm);
    const item = {
      label: outputPath,
      outputPath,
      profile: "warp_slice_preroll",
      boundedCrop: true,
      cropStartSec: sliceSourceStartSec,
      cropEndSec: sliceSourceEndSec,
      tempoScale: playBpm / srcBpm,
      summary: `@ ${startSec.toFixed(2)}s · ${durationBeats} beats · ${srcBpm} → ${playBpm} BPM · pre-roll ${rec.pre_roll_beats ?? prefPre} beats`,
      audit: null,
    };
    state.outputs.unshift(item);
    state.runSeq += 1;
    suggestOutputs();
    renderOutputs();
    await loadDerivativeIntoB(item);
  } catch (err) {
    showError(err);
  } finally {
    els.runPrerollBtn.disabled = false;
    els.runPrerollBtn.textContent = "Warp Quantized Slice";
  }
}

async function runSamInspect() {
  clearError();
  els.samInspectBtn.disabled = true;
  try {
    const res = await clasp.call(
      "stem_model_inspect",
      { executable_path: els.samPython.value.trim(), checkpoint_path: els.samCkpt.value.trim() },
      { workspace: state.workspace },
    );
    els.samOutput.hidden = false;
    els.samOutput.textContent = JSON.stringify(res, null, 2);
  } catch (err) {
    showError(err);
  } finally {
    els.samInspectBtn.disabled = false;
  }
}

async function runSamSeparate() {
  clearError();
  if (!state.sourcePath || !state.sourceMeta) return;
  const full = isFullTrackSelected();
  els.samRunBtn.disabled = true;
  try {
    const res = await clasp.call(
      "stem_separate_sam",
      {
        source_path: state.sourcePath,
        output_dir: els.samOutdir.value.trim(),
        prompt: els.samPrompt.value.trim(),
        executable_path: els.samPython.value.trim(),
        checkpoint_path: els.samCkpt.value.trim(),
        start_frame: full ? 0 : state.rangeStart,
        end_frame: full ? null : state.rangeEnd,
        trim_and_polish: els.samPolish.checked,
      },
      { workspace: state.workspace },
    );
    els.samOutput.hidden = false;
    els.samOutput.textContent = JSON.stringify(res, null, 2);
  } catch (err) {
    showError(err);
  } finally {
    els.samRunBtn.disabled = false;
  }
}

// Waveform drag-to-select range or click-to-seek
function frameFromPointer(evt) {
  const rect = els.waveCanvas.getBoundingClientRect();
  const ratio = Math.max(0, Math.min(1, (evt.clientX - rect.left) / rect.width));
  return Math.round(ratio * (state.sourceMeta ? state.sourceMeta.frames : 1));
}

els.waveCanvas.addEventListener("pointerdown", (evt) => {
  if (!state.sourceMeta) return;
  els.waveCanvas.setPointerCapture(evt.pointerId);
  state.dragging = true;
  state.dragAnchorFrame = frameFromPointer(evt);
});

els.waveCanvas.addEventListener("pointermove", (evt) => {
  if (!state.dragging || !state.sourceMeta) return;
  const cur = frameFromPointer(evt);
  if (Math.abs(cur - state.dragAnchorFrame) > Math.max(256, state.sourceMeta.frames * 0.004)) {
    state.rangeStart = Math.max(0, Math.min(state.dragAnchorFrame, cur));
    state.rangeEnd = Math.min(state.sourceMeta.frames, Math.max(state.dragAnchorFrame, cur));
    drawWaveform();
  }
});

els.waveCanvas.addEventListener("pointerup", (evt) => {
  if (!state.dragging || !state.sourceMeta) return;
  state.dragging = false;
  const cur = frameFromPointer(evt);
  const moved = Math.abs(cur - state.dragAnchorFrame);
  if (moved <= Math.max(256, state.sourceMeta.frames * 0.004)) {
    // Simple click → seek playhead
    const sr = state.sourceMeta.sample_rate || 44100;
    const sec = cur / sr;
    state.playOffsetSec = sec;
    els.abClock.textContent = fmtSec(sec);
    if (state.playing) startAB(sec);
    else drawWaveform();
  } else {
    state.rangeStart = Math.max(0, Math.min(state.dragAnchorFrame, cur));
    state.rangeEnd = Math.min(state.sourceMeta.frames, Math.max(state.dragAnchorFrame, cur));
    updateRangeUI();
  }
});

els.rangeStart.addEventListener("change", () => {
  if (!state.sourceMeta) return;
  const s = Math.max(0, Math.min(state.sourceMeta.frames - 1, Math.round(Number(els.rangeStart.value) || 0)));
  state.rangeStart = s;
  if (state.rangeEnd <= s) state.rangeEnd = Math.min(state.sourceMeta.frames, s + 1);
  updateRangeUI();
});

els.rangeEnd.addEventListener("change", () => {
  if (!state.sourceMeta) return;
  const e = Math.max(state.rangeStart + 1, Math.min(state.sourceMeta.frames, Math.round(Number(els.rangeEnd.value) || state.sourceMeta.frames)));
  state.rangeEnd = e;
  updateRangeUI();
});

els.rangeResetBtn.addEventListener("click", () => {
  if (!state.sourceMeta) return;
  state.rangeStart = 0;
  state.rangeEnd = state.sourceMeta.frames;
  updateRangeUI();
});

els.abPlayBtn.addEventListener("click", () => {
  if (state.playing) stopAB();
  else startAB();
});
els.abSrcA.addEventListener("click", () => setABChannel("A"));
els.abSrcB.addEventListener("click", () => setABChannel("B"));

// Tabs
for (const tab of document.querySelectorAll(".stem-tab")) {
  tab.addEventListener("click", () => {
    for (const t of document.querySelectorAll(".stem-tab")) {
      t.setAttribute("aria-selected", String(t === tab));
    }
    for (const panel of document.querySelectorAll(".stem-tabpanel")) {
      panel.hidden = panel.id !== tab.dataset.panel;
    }
    if (tab.dataset.panel === "panel-eq") drawEqCurve();
  });
}

// Presets
for (const btn of document.querySelectorAll("[data-eq-preset]")) {
  btn.addEventListener("click", () => {
    const p = EQ_PRESETS[btn.dataset.eqPreset];
    if (!p) return;
    els.eqHpf.value = String(p.hpf);
    els.eqHpfOrder.value = String(p.hpfOrder);
    els.eqLpf.value = String(p.lpf);
    els.eqLpfOrder.value = String(p.lpfOrder);
    els.eqSide.value = String(p.side);
    els.eqPresHz.value = String(p.presHz);
    els.eqPresGain.value = String(p.presGain);
    els.eqPresQ.value = String(p.presQ);
    suggestOutputs(p.suffix);
    drawEqCurve();
  });
}

for (const input of [els.eqHpf, els.eqHpfOrder, els.eqLpf, els.eqLpfOrder, els.eqSide, els.eqPresHz, els.eqPresGain, els.eqPresQ, els.specShowCurve, els.specShowA, els.specShowB]) {
  input.addEventListener("input", drawEqCurve);
  input.addEventListener("change", drawEqCurve);
}

for (const input of [els.prStartSec, els.prPreBeats, els.warpSrcBpm]) {
  input.addEventListener("change", refreshPreRollPreview);
}

els.sourceSelect.addEventListener("change", () => inspectSource(els.sourceSelect.value));
els.resSr.addEventListener("change", () => suggestOutputs());
els.warpTgtBpm.addEventListener("input", () => suggestOutputs());
els.refreshBtn.addEventListener("click", () => refreshFiles().catch(showError));
els.runEqBtn.addEventListener("click", runEqCarve);
els.runResBtn.addEventListener("click", runResample);
els.runWarpBtn.addEventListener("click", runWarp);
els.runPrerollBtn.addEventListener("click", runPreRollSliceWarp);
els.samInspectBtn.addEventListener("click", runSamInspect);
els.samRunBtn.addEventListener("click", runSamSeparate);
els.wsSelect.addEventListener("change", () => {
  state.workspace = els.wsSelect.value;
  refreshFiles().catch(showError);
});
window.addEventListener("resize", () => {
  drawWaveform();
  drawEqCurve();
});

async function init() {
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
    await Promise.all([loadDspCapabilities(), refreshFiles()]);
    drawEqCurve();
  } catch (err) {
    showError(err);
  }
}

init();
