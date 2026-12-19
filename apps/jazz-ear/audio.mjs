/* SPDX-License-Identifier: MIT */
/**
 * Zero-Latency Polyphonic Web Audio Jazz Piano / Rhodes + Upright Bass Synthesizer
 * for Jazz Ear Studio. Requires zero external audio assets or data/blob URLs.
 */

function midiToHz(midi) {
  return 440 * Math.pow(2, (midi - 69) / 12);
}

export class JazzAudioEngine {
  constructor() {
    this.ctx = null;
    this.masterGain = null;
    this.compressor = null;
    this.timbre = "rhodes"; // "rhodes" | "piano"
    this.volume = 0.82;
    this.activeVoices = new Set();
  }

  ensureContext() {
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return null;
      this.ctx = new AudioCtx();
      this.compressor = this.ctx.createDynamicsCompressor();
      this.compressor.threshold.value = -16;
      this.compressor.knee.value = 18;
      this.compressor.ratio.value = 3.5;
      this.compressor.attack.value = 0.004;
      this.compressor.release.value = 0.18;

      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = this.volume;
      this.compressor.connect(this.masterGain);
      this.masterGain.connect(this.ctx.destination);
    }
    if (this.ctx.state === "suspended") {
      this.ctx.resume();
    }
    return this.ctx;
  }

  setTimbre(mode) {
    if (mode === "rhodes" || mode === "piano") {
      this.timbre = mode;
    }
  }

  stopAll() {
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    for (const voice of this.activeVoices) {
      try {
        voice.env.gain.cancelScheduledValues(now);
        voice.env.gain.setValueAtTime(Math.max(0.0001, voice.env.gain.value || 0.05), now);
        voice.env.gain.exponentialRampToValueAtTime(0.0001, now + 0.03);
        for (const osc of voice.oscs) {
          osc.stop(now + 0.04);
        }
      } catch {
        // Already stopped
      }
    }
    this.activeVoices.clear();
  }

  scheduleVoice(midi, startSec, durSec, velocity = 0.78) {
    const ctx = this.ensureContext();
    if (!ctx) return;

    const hz = midiToHz(midi);
    const isBass = midi < 48;
    const vel = Math.max(0.15, Math.min(1.0, velocity));
    const panner = ctx.createStereoPanner ? ctx.createStereoPanner() : null;
    if (panner) {
      // Subtle stereo piano perspective: low left (-0.24) to high right (+0.24)
      panner.pan.setValueAtTime(Math.max(-0.28, Math.min(0.28, ((midi - 60) / 36) * 0.25)), startSec);
    }

    const filter = ctx.createBiquadFilter();
    filter.type = "lowpass";

    const env = ctx.createGain();
    env.gain.setValueAtTime(0.0001, startSec);

    const oscs = [];

    if (isBass) {
      // Warm plucked upright bass
      const osc1 = ctx.createOscillator();
      osc1.type = "triangle";
      osc1.frequency.setValueAtTime(hz, startSec);

      const osc2 = ctx.createOscillator();
      osc2.type = "sine";
      osc2.frequency.setValueAtTime(hz * 2, startSec);
      const subGain = ctx.createGain();
      subGain.gain.setValueAtTime(0.24, startSec);

      filter.frequency.setValueAtTime(hz * 4.5, startSec);
      filter.frequency.exponentialRampToValueAtTime(Math.max(140, hz * 2.1), startSec + Math.min(0.45, durSec));

      const peak = 0.26 * vel;
      env.gain.linearRampToValueAtTime(peak, startSec + 0.012);
      env.gain.exponentialRampToValueAtTime(peak * 0.45, startSec + Math.min(0.32, durSec * 0.6));
      env.gain.exponentialRampToValueAtTime(0.0001, startSec + durSec + 0.09);

      osc1.connect(filter);
      osc2.connect(subGain);
      subGain.connect(filter);
      oscs.push(osc1, osc2);
    } else if (this.timbre === "rhodes") {
      // Warm Rhodes electric piano: fundamental + bell tine overtone
      const osc1 = ctx.createOscillator();
      osc1.type = "sine";
      osc1.frequency.setValueAtTime(hz, startSec);

      const osc2 = ctx.createOscillator();
      osc2.type = "triangle";
      osc2.frequency.setValueAtTime(hz * 2, startSec);
      const g2 = ctx.createGain();
      g2.gain.setValueAtTime(0.18 * vel, startSec);
      g2.gain.exponentialRampToValueAtTime(0.02, startSec + Math.min(0.45, durSec));

      const oscTine = ctx.createOscillator();
      oscTine.type = "sine";
      oscTine.frequency.setValueAtTime(hz * 4, startSec);
      const gTine = ctx.createGain();
      gTine.gain.setValueAtTime(0.075 * vel, startSec);
      gTine.gain.exponentialRampToValueAtTime(0.001, startSec + 0.14);

      filter.frequency.setValueAtTime(Math.min(5200, hz * 6.5), startSec);

      const peak = 0.21 * vel;
      env.gain.linearRampToValueAtTime(peak, startSec + 0.008);
      env.gain.exponentialRampToValueAtTime(peak * 0.62, startSec + Math.min(0.35, durSec * 0.5));
      env.gain.exponentialRampToValueAtTime(0.0001, startSec + durSec + 0.11);

      osc1.connect(filter);
      osc2.connect(g2);
      g2.connect(filter);
      oscTine.connect(gTine);
      gTine.connect(filter);
      oscs.push(osc1, osc2, oscTine);
    } else {
      // Studio Acoustic Piano: detuned warm strings + hammer brightness decay
      const osc1 = ctx.createOscillator();
      osc1.type = "triangle";
      osc1.frequency.setValueAtTime(hz, startSec);

      const osc2 = ctx.createOscillator();
      osc2.type = "sawtooth";
      osc2.detune.setValueAtTime(3.2, startSec);
      osc2.frequency.setValueAtTime(hz, startSec);
      const g2 = ctx.createGain();
      g2.gain.setValueAtTime(0.12 * vel, startSec);

      const osc3 = ctx.createOscillator();
      osc3.type = "sine";
      osc3.frequency.setValueAtTime(hz * 2, startSec);
      const g3 = ctx.createGain();
      g3.gain.setValueAtTime(0.11 * vel, startSec);

      filter.frequency.setValueAtTime(Math.min(6400, hz * 7.5), startSec);
      filter.frequency.exponentialRampToValueAtTime(Math.min(2400, hz * 3.1), startSec + Math.min(0.55, durSec));

      const peak = 0.2 * vel;
      env.gain.linearRampToValueAtTime(peak, startSec + 0.006);
      env.gain.exponentialRampToValueAtTime(peak * 0.5, startSec + Math.min(0.4, durSec * 0.55));
      env.gain.exponentialRampToValueAtTime(0.0001, startSec + durSec + 0.09);

      osc1.connect(filter);
      osc2.connect(g2);
      g2.connect(filter);
      osc3.connect(g3);
      g3.connect(filter);
      oscs.push(osc1, osc2, osc3);
    }

    filter.connect(env);
    if (panner) {
      env.connect(panner);
      panner.connect(this.compressor);
    } else {
      env.connect(this.compressor);
    }

    const voiceRecord = { env, oscs };
    this.activeVoices.add(voiceRecord);

    const stopAt = startSec + durSec + 0.14;
    for (const osc of oscs) {
      osc.start(startSec);
      osc.stop(stopAt);
    }
    oscs[0].addEventListener("ended", () => {
      this.activeVoices.delete(voiceRecord);
    });
  }

  playSingleMidi(midi, durSec = 0.85) {
    const ctx = this.ensureContext();
    if (!ctx) return;
    this.scheduleVoice(midi, ctx.currentTime + 0.01, durSec, 0.82);
  }

  playEvents(events, bpm = 108, { arpeggiate = false, tempoScale = 1.0 } = {}) {
    const ctx = this.ensureContext();
    if (!ctx || !Array.isArray(events) || events.length === 0) return;
    this.stopAll();

    const effectiveBpm = Math.max(48, bpm * tempoScale);
    const secPerBeat = 60 / effectiveBpm;
    const t0 = ctx.currentTime + 0.035;

    for (const ev of events) {
      const onsetSec = t0 + ev.onsetBeats * secPerBeat;
      const durSec = Math.max(0.18, ev.durationBeats * secPerBeat);
      const sorted = (ev.pitches || []).slice().sort((a, b) => a.midi - b.midi);
      const rollStepSec = arpeggiate
        ? 0.115
        : (ev.arpeggiateMs || 0) / 1000;

      sorted.forEach((p, idx) => {
        const delay = idx * rollStepSec;
        this.scheduleVoice(p.midi, onsetSec + delay, Math.max(0.2, durSec - delay * 0.35), ev.velocity ?? 0.78);
      });
    }
  }

  playQuestion(question, mode = "normal") {
    if (!question || !question.playbackPlan) return;
    const { anchorEvents = [], targetEvents = [] } = question.playbackPlan;
    if (mode === "anchor_only") {
      if (anchorEvents.length > 0) {
        this.playEvents(anchorEvents, question.bpm);
      } else {
        // Synthesize tonic root + 3rd + 5th + 7th in question's key
        const rootMidi = 48 + question.key.pc;
        const ctx = this.ensureContext();
        if (!ctx) return;
        this.stopAll();
        const t0 = ctx.currentTime + 0.03;
        [rootMidi - 12, rootMidi + 4, rootMidi + 7, rootMidi + 11].forEach((m, i) => {
          this.scheduleVoice(m, t0 + i * 0.04, 1.35, 0.74);
        });
      }
      return;
    }

    const allEvents = [...anchorEvents, ...targetEvents];
    if (mode === "arpeggio") {
      this.playEvents(allEvents, question.bpm, { arpeggiate: true, tempoScale: 0.76 });
    } else {
      this.playEvents(allEvents, question.bpm, { arpeggiate: false, tempoScale: 1.0 });
    }
  }
}
