/* SPDX-License-Identifier: MIT */
/**
 * Pure, deterministic Jazz & 6th-Diminished Theory Engine for Jazz Ear Studio.
 *
 * Bridges Barry Harris 6th-diminished / symmetric harmony and general functional jazz theory
 * while outputting strict standard jazz nomenclature, chord symbols, Roman numerals,
 * interval labels, voicing classifications, and exact spelled pitches `(step, alter, octave)`.
 */

export const STEP_LETTERS = ["C", "D", "E", "F", "G", "A", "B"];
export const NATURAL_PC = [0, 2, 4, 5, 7, 9, 11];

/** Canonical 12 concert keys with idiomatic jazz lead-sheet spelling. */
export const CONCERT_KEYS = [
  { id: "C", label: "C", step: 0, alter: 0, pc: 0, preferFlats: false },
  { id: "Db", label: "D♭", step: 1, alter: -1, pc: 1, preferFlats: true },
  { id: "D", label: "D", step: 1, alter: 0, pc: 2, preferFlats: false },
  { id: "Eb", label: "E♭", step: 2, alter: -1, pc: 3, preferFlats: true },
  { id: "E", label: "E", step: 2, alter: 0, pc: 4, preferFlats: false },
  { id: "F", label: "F", step: 3, alter: 0, pc: 5, preferFlats: true },
  { id: "Gb", label: "G♭", step: 4, alter: -1, pc: 6, preferFlats: true },
  { id: "G", label: "G", step: 4, alter: 0, pc: 7, preferFlats: false },
  { id: "Ab", label: "A♭", step: 5, alter: -1, pc: 8, preferFlats: true },
  { id: "A", label: "A", step: 5, alter: 0, pc: 9, preferFlats: false },
  { id: "Bb", label: "B♭", step: 6, alter: -1, pc: 10, preferFlats: true },
  { id: "B", label: "B", step: 6, alter: 0, pc: 11, preferFlats: false },
];

export const KEYS_EASY = ["C", "F", "Bb", "G"];
export const KEYS_MEDIUM = ["C", "F", "Bb", "Eb", "Ab", "G", "D", "A"];
export const KEYS_ALL = CONCERT_KEYS.map((k) => k.id);

const FLAT_PC_SPELLING = [
  { step: 0, alter: 0 },  // C
  { step: 1, alter: -1 }, // Db
  { step: 1, alter: 0 },  // D
  { step: 2, alter: -1 }, // Eb
  { step: 2, alter: 0 },  // E
  { step: 3, alter: 0 },  // F
  { step: 4, alter: -1 }, // Gb
  { step: 4, alter: 0 },  // G
  { step: 5, alter: -1 }, // Ab
  { step: 5, alter: 0 },  // A
  { step: 6, alter: -1 }, // Bb
  { step: 6, alter: 0 },  // B
];

const SHARP_PC_SPELLING = [
  { step: 0, alter: 0 },  // C
  { step: 0, alter: 1 },  // C#
  { step: 1, alter: 0 },  // D
  { step: 2, alter: -1 }, // Eb (standard jazz root over D# unless diatonic)
  { step: 2, alter: 0 },  // E
  { step: 3, alter: 0 },  // F
  { step: 3, alter: 1 },  // F#
  { step: 4, alter: 0 },  // G
  { step: 4, alter: 1 },  // G#
  { step: 5, alter: 0 },  // A
  { step: 6, alter: -1 }, // Bb
  { step: 6, alter: 0 },  // B
];

/** Deterministic 32-bit hash mixer (matches Barry's deterministic PRNG spirit). */
export function mixSeed(x) {
  let v = (x >>> 0) + 0x9e3779b9;
  v ^= v >>> 16;
  v = Math.imul(v, 0x7feb352d);
  v ^= v >>> 15;
  v = Math.imul(v, 0x846ca68b);
  v ^= v >>> 16;
  return v >>> 0;
}

export function createRng(seed) {
  let s = (Number(seed) || 1) >>> 0;
  return {
    nextU32() {
      s = mixSeed(s + 17);
      return s;
    },
    nextFloat() {
      return this.nextU32() / 4294967296;
    },
    pick(arr) {
      if (!arr || arr.length === 0) return undefined;
      return arr[this.nextU32() % arr.length];
    },
    shuffle(arr) {
      const copy = arr.slice();
      for (let i = copy.length - 1; i > 0; i--) {
        const j = this.nextU32() % (i + 1);
        [copy[i], copy[j]] = [copy[j], copy[i]];
      }
      return copy;
    },
  };
}

export function getKeyById(id) {
  return CONCERT_KEYS.find((k) => k.id === id) || CONCERT_KEYS[0];
}

export function pickKeyForDifficulty(difficulty, rng, fixedKeyId = "adaptive") {
  if (fixedKeyId && fixedKeyId !== "adaptive" && fixedKeyId !== "all") {
    return getKeyById(fixedKeyId);
  }
  if (fixedKeyId === "all" || difficulty >= 3) {
    return getKeyById(rng.pick(KEYS_ALL));
  }
  if (difficulty === 2) {
    return getKeyById(rng.pick(KEYS_MEDIUM));
  }
  return getKeyById(rng.pick(KEYS_EASY));
}

export function alterGlyph(alter) {
  if (alter === 1) return "♯";
  if (alter === -1) return "♭";
  if (alter === 2) return "𝄪";
  if (alter === -2) return "𝄫";
  return "";
}

export function alterAscii(alter) {
  if (alter === 1) return "#";
  if (alter === -1) return "b";
  if (alter === 2) return "##";
  if (alter === -2) return "bb";
  return "";
}

export function formatPitchClass(spc) {
  return `${STEP_LETTERS[spc.step]}${alterGlyph(spc.alter)}`;
}

export function formatPitch(p) {
  return `${STEP_LETTERS[p.step]}${alterGlyph(p.alter)}${p.octave}`;
}

export function formatPitchAscii(p) {
  return `${STEP_LETTERS[p.step]}${alterAscii(p.alter)}${p.octave}`;
}

export function makePitch(step, alter, octave) {
  const midi = (octave + 1) * 12 + NATURAL_PC[step] + alter;
  return {
    step,
    alter,
    octave,
    midi,
    pc: ((midi % 12) + 12) % 12,
    letter: STEP_LETTERS[step],
    label: `${STEP_LETTERS[step]}${alterGlyph(alter)}${octave}`,
    ascii: `${STEP_LETTERS[step]}${alterAscii(alter)}${octave}`,
  };
}

export function midiToSpelledPitch(midi, preferFlats = true) {
  const pc = ((midi % 12) + 12) % 12;
  const table = preferFlats ? FLAT_PC_SPELLING : SHARP_PC_SPELLING;
  const sp = table[pc];
  // Compute octave so `(octave + 1) * 12 + NATURAL_PC[sp.step] + sp.alter === midi`
  const octave = Math.round((midi - NATURAL_PC[sp.step] - sp.alter) / 12) - 1;
  return makePitch(sp.step, sp.alter, octave);
}

/**
 * Exact diatonic + chromatic interval transposition `(dSteps, semitones)` from a spelled pitch.
 * Falls back to clean enharmonic spelling only if `|alter| > 2` (avoiding triple accidentals).
 */
export function transposePitch(pitch, dSteps, semitones, preferFlats = true) {
  const absStep = pitch.octave * 7 + pitch.step + dSteps;
  const targetOct = Math.floor(absStep / 7);
  const targetStep = ((absStep % 7) + 7) % 7;
  const targetMidi = pitch.midi + semitones;
  const naturalMidi = (targetOct + 1) * 12 + NATURAL_PC[targetStep];
  const targetAlter = targetMidi - naturalMidi;
  if (Math.abs(targetAlter) > 2) {
    return midiToSpelledPitch(targetMidi, preferFlats);
  }
  return makePitch(targetStep, targetAlter, targetOct);
}

/** Transpose a pitch-class root cleanly for chord symbols (avoids Cb, Fb, E#, B# roots on lead sheets). */
export function transposeRoot(rootSpc, dSteps, semitones, preferFlats = true) {
  const ref = transposePitch(makePitch(rootSpc.step, rootSpc.alter, 4), dSteps, semitones, preferFlats);
  // Lead-sheet normalization: avoid double accidentals or Cb/Fb/E#/B# as chord roots
  const awkwardRoot =
    Math.abs(ref.alter) > 1 ||
    (ref.step === 0 && ref.alter === -1) || // Cb -> B
    (ref.step === 3 && ref.alter === -1) || // Fb -> E
    (ref.step === 2 && ref.alter === 1) ||  // E# -> F
    (ref.step === 6 && ref.alter === 1);    // B# -> C
  if (awkwardRoot) {
    const clean = midiToSpelledPitch(ref.midi, preferFlats);
    return { step: clean.step, alter: clean.alter, pc: clean.pc };
  }
  return { step: ref.step, alter: ref.alter, pc: ref.pc };
}

/** Canonical diatonic + chromatic interval definitions. */
export const INTERVALS = {
  P1:  { id: "P1",  short: "P1",    degree: "1",   name: "Unison (P1)",                dSteps: 0, semitones: 0 },
  m2:  { id: "m2",  short: "m2",    degree: "♭2",  name: "Minor 2nd (m2 / ♭9)",        dSteps: 1, semitones: 1 },
  M2:  { id: "M2",  short: "M2",    degree: "2",   name: "Major 2nd (M2 / 9)",         dSteps: 1, semitones: 2 },
  A2:  { id: "A2",  short: "♯9",    degree: "♯9",  name: "Augmented 2nd (♯9)",         dSteps: 1, semitones: 3 },
  m3:  { id: "m3",  short: "m3",    degree: "♭3",  name: "Minor 3rd (m3)",             dSteps: 2, semitones: 3 },
  M3:  { id: "M3",  short: "M3",    degree: "3",   name: "Major 3rd (M3)",             dSteps: 2, semitones: 4 },
  P4:  { id: "P4",  short: "P4",    degree: "4",   name: "Perfect 4th (P4 / 11)",      dSteps: 3, semitones: 5 },
  A4:  { id: "A4",  short: "♯4/♭5", degree: "♯11", name: "Tritone (♯4 / ♭5)",          dSteps: 3, semitones: 6 },
  d5:  { id: "d5",  short: "♭5",    degree: "♭5",  name: "Diminished 5th (♭5)",        dSteps: 4, semitones: 6 },
  P5:  { id: "P5",  short: "P5",    degree: "5",   name: "Perfect 5th (P5)",           dSteps: 4, semitones: 7 },
  A5:  { id: "A5",  short: "♯5",    degree: "♯5",  name: "Augmented 5th (♯5)",         dSteps: 4, semitones: 8 },
  m6:  { id: "m6",  short: "m6",    degree: "♭6",  name: "Minor 6th (m6 / ♭13)",       dSteps: 5, semitones: 8 },
  M6:  { id: "M6",  short: "M6",    degree: "6",   name: "Major 6th (M6 / 13)",        dSteps: 5, semitones: 9 },
  d7:  { id: "d7",  short: "°7",    degree: "𝄫7",  name: "Diminished 7th (°7)",        dSteps: 6, semitones: 9 },
  m7:  { id: "m7",  short: "m7",    degree: "♭7",  name: "Minor 7th (m7 / ♭7)",        dSteps: 6, semitones: 10 },
  M7:  { id: "M7",  short: "M7",    degree: "7",   name: "Major 7th (M7 / ♮7)",        dSteps: 6, semitones: 11 },
  P8:  { id: "P8",  short: "P8",    degree: "8",   name: "Perfect Octave (P8)",        dSteps: 7, semitones: 12 },
  b9:  { id: "b9",  short: "♭9",    degree: "♭9",  name: "Minor 9th (♭9)",             dSteps: 8, semitones: 13 },
  M9:  { id: "M9",  short: "9",     degree: "9",   name: "Major 9th (9)",              dSteps: 8, semitones: 14 },
  s9:  { id: "s9",  short: "♯9",    degree: "♯9",  name: "Sharp 9th (♯9)",             dSteps: 8, semitones: 15 },
  P11: { id: "P11", short: "11",    degree: "11",  name: "Eleventh (11)",              dSteps: 10, semitones: 17 },
  s11: { id: "s11", short: "♯11",   degree: "♯11", name: "Sharp 11th (♯11)",           dSteps: 10, semitones: 18 },
  b13: { id: "b13", short: "♭13",   degree: "♭13", name: "Flat 13th (♭13)",            dSteps: 12, semitones: 20 },
  M13: { id: "M13", short: "13",    degree: "13",  name: "Major 13th (13)",            dSteps: 12, semitones: 21 },
};

/**
 * Standard jazz chord quality catalog with standard symbols, full names,
 * Clasp `pocket.harmony` mapping, interval recipes, and 6th-diminished lens explanations.
 */
export const CHORD_QUALITIES = {
  maj: {
    id: "maj", suffix: "", fullName: "Major Triad", claspQuality: "maj",
    tones: ["P1", "M3", "P5"], guide: ["M3"],
    barryNote: "Core triad of the Major 6th-Diminished tonic chord; also generated by lowering 1 note of an Augmented triad.",
  },
  min: {
    id: "min", suffix: "m", fullName: "Minor Triad", claspQuality: "min",
    tones: ["P1", "m3", "P5"], guide: ["m3"],
    barryNote: "Core triad of the Minor 6th-Diminished tonic chord; also generated by raising 1 note of an Augmented triad.",
  },
  dim: {
    id: "dim", suffix: "°", fullName: "Diminished Triad", claspQuality: "dim",
    tones: ["P1", "m3", "d5"], guide: ["m3", "d5"],
    barryNote: "Upper guide-tone triad `(3–5–♭7)` inside every dominant 7th chord.",
  },
  aug: {
    id: "aug", suffix: "+", fullName: "Augmented Triad", claspQuality: "aug",
    tones: ["P1", "M3", "A5"], guide: ["M3", "A5"],
    barryNote: "Symmetric major-third parent (`12 = 4 × 3`) living inside a single Whole-Tone scale; characteristic upper color of Melodic Minor (`♭III+`).",
  },
  "6": {
    id: "6", suffix: "6", fullName: "Major 6th", claspQuality: "6",
    tones: ["P1", "M3", "P5", "M6"], guide: ["M3", "M6"],
    barryNote: "Home tonic chord of Barry Harris's Major 6th-Diminished scale (`1–3–5–6`), avoiding the `♮7` clash under tonic melody notes `1` and `5`.",
  },
  m6: {
    id: "m6", suffix: "m6", fullName: "Minor 6th", claspQuality: "m6",
    tones: ["P1", "m3", "P5", "M6"], guide: ["m3", "M6"],
    barryNote: "Home tonic chord of the Minor 6th-Diminished scale (`1–♭3–5–6`). Built on the 2nd of a dominant, it supplies `G9`/`G13` (`Dm6/G`); on `♭2`, it supplies `G7alt` (`A♭m6/G`).",
  },
  maj7: {
    id: "maj7", suffix: "maj7", fullName: "Major 7th", claspQuality: "maj7",
    tones: ["P1", "M3", "P5", "M7"], guide: ["M3", "M7"],
    barryNote: "In 6th-diminished voice-leading, `Cmaj7` is either a 1-note displacement (`6 → 7`) from `C6` or an `Em` / `G6` color over `C`.",
  },
  "7": {
    id: "7", suffix: "7", fullName: "Dominant 7th", claspQuality: "7",
    tones: ["P1", "M3", "P5", "m7"], guide: ["M3", "m7"],
    barryNote: "Born by lowering 1 note of its Diminished 7th parent (`vii°7` of the target tonic) by a half-step.",
  },
  m7: {
    id: "m7", suffix: "m7", fullName: "Minor 7th", claspQuality: "m7",
    tones: ["P1", "m3", "P5", "m7"], guide: ["m3", "m7"],
    barryNote: "Equivalent to the relative Major 6th chord a minor 3rd above (`Dm7 = F6/D` — Barry's subdominant Major 6th on `IV`).",
  },
  m7b5: {
    id: "m7b5", suffix: "m7♭5", altSuffix: "ø7", fullName: "Half-Diminished 7th (m7♭5 / ø7)", claspQuality: "m7b5",
    tones: ["P1", "m3", "d5", "m7"], guide: ["m3", "m7"],
    barryNote: "Identical in pitch content to a Minor 6th chord a minor 3rd above (`Dm7♭5 = Fm6/D` — `iv6` in minor `iiø7–V7(♭9)–im6`!).",
  },
  dim7: {
    id: "dim7", suffix: "°7", altSuffix: "dim7", fullName: "Fully Diminished 7th (°7)", claspQuality: "dim7",
    tones: ["P1", "m3", "d5", "d7"], guide: ["m3", "d7"],
    barryNote: "One of only 3 distinct Diminished 7th parents partitioning the 12-note chromatic scale (`12 = 3 × 4`). Lowering any note by half-step creates 4 related `7(♭9)` dominants.",
  },
  m_maj7: {
    id: "m_maj7", suffix: "m(maj7)", fullName: "Minor-Major 7th", claspQuality: "m_maj7",
    tones: ["P1", "m3", "P5", "M7"], guide: ["m3", "M7"],
    barryNote: "A single half-step displacement (`6 → 7`) from `m6` inside the Minor 6th-Diminished or Melodic Minor 6th-Diminished scale.",
  },
  "7sus4": {
    id: "7sus4", suffix: "7sus4", fullName: "Dominant 7th Suspended 4th", claspQuality: "7sus4",
    tones: ["P1", "P4", "P5", "m7"], guide: ["P4", "m7"],
    barryNote: "Suspends the guide-tone tritone by holding `ii7` / `IVmaj7` (`Dm7` or `F6` over `G`) before `4 → 3` resolves.",
  },
  maj9: {
    id: "maj9", suffix: "maj9", fullName: "Major 9th", claspQuality: "maj7", claspExtensions: ["9"],
    tones: ["P1", "M3", "P5", "M7", "M9"], guide: ["M3", "M7"],
    barryNote: "Two-voice displacement (`1 → 2`, `6 → 7`) from `I6`, or `G6` over `C` bass.",
  },
  m9: {
    id: "m9", suffix: "m9", fullName: "Minor 9th", claspQuality: "m7", claspExtensions: ["9"],
    tones: ["P1", "m3", "P5", "m7", "M9"], guide: ["m3", "m7"],
    barryNote: "`Fmaj7` (`3–5–7–9`) over `D` bass — lush subdominant minor-9th voicing.",
  },
  "9": {
    id: "9", suffix: "9", fullName: "Dominant 9th", claspQuality: "7", claspExtensions: ["9"],
    tones: ["P1", "M3", "P5", "m7", "M9"], guide: ["M3", "m7"],
    barryNote: "`Bm7♭5` (`Dm6`) over `G` bass — Barry's 'Important Minor' (`m6` on the 5th of `G7`).",
  },
  "13": {
    id: "13", suffix: "13", fullName: "Dominant 13th", claspQuality: "7", claspExtensions: ["9", "13"],
    tones: ["P1", "M3", "m7", "M9", "M13"], guide: ["M3", "m7"],
    barryNote: "Combines the `3–♭7` guide-tone tritone with natural `9` and `13` (Mixolydian / `Dm6` upper color).",
  },
  "7b9": {
    id: "7b9", suffix: "7(♭9)", fullName: "Dominant 7th Flat 9", claspQuality: "7", claspAlterations: ["b9"],
    tones: ["P1", "M3", "P5", "m7", "b9"], guide: ["M3", "m7"],
    barryNote: "A complete Diminished 7th parent (`3–5–♭7–♭9`, e.g. `B°7`) sounded over the dominant root (`G`).",
  },
  "7s9": {
    id: "7s9", suffix: "7(♯9)", fullName: "Dominant 7th Sharp 9", claspQuality: "7", claspAlterations: ["#9"],
    tones: ["P1", "M3", "P5", "m7", "s9"], guide: ["M3", "m7"],
    barryNote: "Blues-inflected split-third tension (`3` against `♯9`), derived from the Half-Whole Diminished or Altered (`m6` on `♭2`) color.",
  },
  "7s11": {
    id: "7s11", suffix: "7(♯11)", fullName: "Lydian Dominant 7(♯11)", claspQuality: "7", claspAlterations: ["#11"],
    tones: ["P1", "M3", "P5", "m7", "s11"], guide: ["M3", "m7"],
    barryNote: "Lydian Dominant (`4th mode of Melodic Minor` = `m6` built a Perfect 4th below, e.g. `Dm6` over `G7` yields `9, ♯11, 13`; `Am6` over `D7` yields `D9(♯11)`!).",
  },
  "7b13": {
    id: "7b13", suffix: "7(♭13)", fullName: "Dominant 7th Flat 13", claspQuality: "7", claspAlterations: ["b13"],
    tones: ["P1", "M3", "m7", "M9", "b13"], guide: ["M3", "m7"],
    barryNote: "Natural `9` + `♭13` (`5th mode Melodic Minor` / Whole-Tone / `Cm6` over `F7`) pulling strongly toward a minor or major `3rd`.",
  },
  "13b9": {
    id: "13b9", suffix: "13(♭9)", fullName: "Dominant 13(♭9)", claspQuality: "7", claspExtensions: ["13"], claspAlterations: ["b9"],
    tones: ["P1", "M3", "m7", "b9", "M13"], guide: ["M3", "m7"],
    barryNote: "Classic Half-Whole Diminished dominant (`UST VI` — e.g., `E` major triad over `G7` shell = `3, ♭7, ♭9, ♮13`).",
  },
  "7alt": {
    id: "7alt", suffix: "7alt", fullName: "Altered Dominant (♭9/♯9, ♭5/♭13)", claspQuality: "7alt",
    tones: ["P1", "M3", "m7", "b13", "s9"], guide: ["M3", "m7"],
    barryNote: "7th mode of Melodic Minor — identically a Minor 6th chord built a half-step above the dominant root (`A♭m6` over `G` = `♭9, 3, ♭13, ♭7` — Barry's 'Tritone's Minor'!).",
  },
  maj7s11: {
    id: "maj7s11", suffix: "maj7(♯11)", fullName: "Lydian Major 7(♯11)", claspQuality: "maj7", claspAlterations: ["#11"],
    tones: ["P1", "M3", "P5", "M7", "s11"], guide: ["M3", "M7"],
    barryNote: "Lydian tonic color — identically the Major 6th-Diminished scale built on the 5th (`G6` over `C` = `5, 7, 9, 3, ♯11`).",
  },
};

export function formatChordSymbol(rootSpc, qualityId) {
  const q = CHORD_QUALITIES[qualityId] || CHORD_QUALITIES.maj7;
  return `${formatPitchClass(rootSpc)}${q.suffix}`;
}

export function buildCloseChordPitches(rootSpc, qualityId, octave = 4, preferFlats = true) {
  const q = CHORD_QUALITIES[qualityId] || CHORD_QUALITIES.maj7;
  const base = makePitch(rootSpc.step, rootSpc.alter, octave);
  return q.tones.map((ivId) => transposePitch(base, INTERVALS[ivId].dSteps, INTERVALS[ivId].semitones, preferFlats));
}

/**
 * Build canonical jazz voicings (`shell_a`, `shell_b`, `rootless_a`, `rootless_b`, `drop2`, `quartal`, `close`)
 * returning `{ bass: Pitch | null, voices: Pitch[], all: Pitch[], styleLabel, roleFormula }`.
 */
export function buildJazzVoicing(rootSpc, qualityId, style = "rootless_a", opts = {}) {
  const preferFlats = opts.preferFlats ?? (rootSpc.alter < 0);
  const bassOct = opts.bassOctave ?? 2;
  const compOct = opts.compOctave ?? 3;
  const bassRoot = makePitch(rootSpc.step, rootSpc.alter, bassOct);
  const compRoot = makePitch(rootSpc.step, rootSpc.alter, compOct);
  const at = (base, ivId) => transposePitch(base, INTERVALS[ivId].dSteps, INTERVALS[ivId].semitones, preferFlats);
  const upOct = (p) => makePitch(p.step, p.alter, p.octave + 1);

  const thirdIv = ["min", "m6", "m7", "m9", "m7b5", "dim", "dim7", "m_maj7"].includes(qualityId)
    ? "m3"
    : qualityId === "7sus4"
      ? "P4"
      : "M3";
  const fifthIv = ["m7b5", "dim", "dim7"].includes(qualityId)
    ? "d5"
    : ["aug", "7alt", "7b13"].includes(qualityId)
      ? "m6"
      : "P5";
  const seventhIv = ["maj7", "maj9", "maj7s11", "m_maj7"].includes(qualityId)
    ? "M7"
    : ["6", "m6"].includes(qualityId)
      ? "M6"
      : qualityId === "dim7"
        ? "d7"
        : "m7";
  const ninthIv = ["7b9", "13b9"].includes(qualityId)
    ? "b9"
    : ["7s9", "7alt"].includes(qualityId)
      ? "s9"
      : "M9";
  const colorFiveOrThirteen = ["13", "13b9"].includes(qualityId)
    ? "M6"
    : ["7alt", "7b13"].includes(qualityId)
      ? "m6"
      : qualityId === "7s11" || qualityId === "maj7s11"
        ? "A4"
        : fifthIv;

  if (style === "shell_137" || style === "shell_a") {
    const bass = bassRoot;
    const v3 = at(compRoot, thirdIv);
    const v7 = at(compRoot, seventhIv);
    const voices = [v3, v7.midi <= v3.midi ? upOct(v7) : v7];
    return {
      bass,
      voices,
      all: [bass, ...voices],
      styleLabel: "Shell Voicing (1–3–7)",
      roleFormula: "1 – 3 – 7",
    };
  }

  if (style === "shell_173" || style === "shell_b") {
    const bass = bassRoot;
    const v7 = at(compRoot, seventhIv);
    let v3 = at(compRoot, thirdIv);
    while (v3.midi <= v7.midi) v3 = upOct(v3);
    const voices = [v7, v3];
    return {
      bass,
      voices,
      all: [bass, ...voices],
      styleLabel: "Shell Voicing (1–7–3)",
      roleFormula: "1 – 7 – 3",
    };
  }

  if (style === "guide_dyad") {
    const v3 = at(compRoot, thirdIv);
    const v7 = at(compRoot, seventhIv);
    const voices = opts.invertGuide
      ? [v7, v3.midi <= v7.midi ? upOct(v3) : v3]
      : [v3, v7.midi <= v3.midi ? upOct(v7) : v7];
    return {
      bass: bassRoot,
      voices,
      all: [bassRoot, ...voices],
      styleLabel: opts.invertGuide ? "Guide-Tone Shell (7–3)" : "Guide-Tone Shell (3–7)",
      roleFormula: opts.invertGuide ? "7 – 3" : "3 – 7",
    };
  }

  if (style === "rootless_a") {
    const p3 = at(compRoot, thirdIv);
    let p5 = at(compRoot, colorFiveOrThirteen);
    while (p5.midi <= p3.midi) p5 = upOct(p5);
    let p7 = at(compRoot, seventhIv);
    while (p7.midi <= p5.midi) p7 = upOct(p7);
    let p9 = at(compRoot, ninthIv);
    while (p9.midi <= p7.midi) p9 = upOct(p9);
    const voices = [p3, p5, p7, p9];
    const bass = opts.withBass ? bassRoot : null;
    return {
      bass,
      voices,
      all: bass ? [bass, ...voices] : voices,
      styleLabel: "Rootless Type A (3–5–7–9)",
      roleFormula: ["13", "13b9"].includes(qualityId) ? "3 – 13 – ♭7 – 9/♭9" : ["7alt", "7b13"].includes(qualityId) ? "3 – ♭13 – ♭7 – ♯9/9" : "3 – 5 – 7 – 9",
    };
  }

  if (style === "rootless_b") {
    const baseB = compRoot.midi >= 53 ? makePitch(rootSpc.step, rootSpc.alter, compOct - 1) : compRoot;
    const p7 = at(baseB, seventhIv);
    let p9 = at(baseB, ninthIv);
    while (p9.midi <= p7.midi) p9 = upOct(p9);
    let p3 = at(baseB, thirdIv);
    while (p3.midi <= p9.midi) p3 = upOct(p3);
    let p5 = at(baseB, colorFiveOrThirteen);
    while (p5.midi <= p3.midi) p5 = upOct(p5);
    const voices = [p7, p9, p3, p5];
    const bass = opts.withBass ? bassRoot : null;
    return {
      bass,
      voices,
      all: bass ? [bass, ...voices] : voices,
      styleLabel: "Rootless Type B (7–9–3–5)",
      roleFormula: ["13", "13b9"].includes(qualityId) ? "♭7 – 9/♭9 – 3 – 13" : ["7alt", "7b13"].includes(qualityId) ? "♭7 – ♯9/9 – 3 – ♭13" : "7 – 9 – 3 – 5",
    };
  }

  if (style === "quartal") {
    // Major / 6th: McCoy Tyner / Evans 6/9 quartal stack (1 in bass + 3–6–9–5 fourths)
    // Dominant 7th: Evans/Corea dominant quartal (1 in bass + ♭7–3–6–9) — avoids minor ♭3 clash!
    // Minor / 7sus4: Bill Evans "So What" stack (1–4–♭7–♭3–5: three P4s + top M3)
    const p1 = makePitch(rootSpc.step, rootSpc.alter, 3);
    if (["maj7", "6", "maj9", "maj7s11"].includes(qualityId)) {
      const q1 = at(p1, "M3");
      const q2 = at(q1, "P4"); // 6
      const q3 = at(q2, "P4"); // 9
      const q4 = at(q3, "P4"); // 5
      return {
        bass: p1,
        voices: [q1, q2, q3, q4],
        all: [p1, q1, q2, q3, q4],
        styleLabel: "Quartal 6/9 Voicing (3–6–9–5)",
        roleFormula: "1 – 3 – 6 – 9 – 5",
      };
    }
    if (["7", "9", "13"].includes(qualityId)) {
      const qBass = makePitch(rootSpc.step, rootSpc.alter, 2);
      const q1 = at(p1, "m7");
      const q2 = at(q1, "A4"); // 3 (tritone above b7)
      const q3 = at(q2, "P4"); // 13 / 6
      const q4 = at(q3, "P4"); // 9
      return {
        bass: qBass,
        voices: [q1, q2, q3, q4],
        all: [qBass, q1, q2, q3, q4],
        styleLabel: "Dominant Quartal Voicing (♭7–3–13–9)",
        roleFormula: "1 – ♭7 – 3 – 13 – 9",
      };
    }
    const p2 = at(p1, "P4");
    const p3 = at(p2, "P4");
    const p4 = at(p3, "P4");
    const p5 = at(p4, "M3");
    const voices = [p2, p3, p4, p5];
    return {
      bass: p1,
      voices,
      all: [p1, ...voices],
      styleLabel: 'Quartal Voicing ("So What" 4–4–4–3)',
      roleFormula: "1 – 4 – ♭7 – ♭3 – 5",
    };
  }

  if (style === "drop2") {
    const inv = ((opts.inversion ?? 0) % 4 + 4) % 4;
    const fourIvs = ["P1", thirdIv, fifthIv, seventhIv];
    const base4 = makePitch(rootSpc.step, rootSpc.alter, 4);
    const closed = fourIvs.map((iv) => at(base4, iv));
    // Rotate to inversion `inv` in close position
    const rotated = [];
    for (let i = 0; i < 4; i++) {
      let note = closed[(inv + i) % 4];
      while (rotated.length > 0 && note.midi <= rotated[rotated.length - 1].midi) {
        note = upOct(note);
      }
      rotated.push(note);
    }
    // Drop the 2nd highest voice (`rotated[2]`) down an octave!
    // Result bottom-to-top for inv=0..3:
    //   inv 0: [5, 1, 3, 7]  (7th/6th in Soprano, 5th in Bass)
    //   inv 1: [7, 3, 5, 1]  (Root in Soprano, 7th/6th in Bass)
    //   inv 2: [1, 5, 7, 3]  (3rd in Soprano, Root in Bass)
    //   inv 3: [3, 7, 1, 5]  (5th in Soprano, 3rd in Bass)
    const dropped = makePitch(rotated[2].step, rotated[2].alter, rotated[2].octave - 1);
    const voices = [dropped, rotated[0], rotated[1], rotated[3]];
    const invNames = [
      "7th/6th on top · 5th in bass",
      "Root on top · 7th/6th in bass",
      "3rd on top · Root in bass",
      "5th on top · 3rd in bass",
    ];
    return {
      bass: opts.withBass ? bassRoot : null,
      voices,
      all: opts.withBass ? [bassRoot, ...voices] : voices,
      styleLabel: `Drop-2 (${invNames[inv]})`,
      roleFormula: invNames[inv],
    };
  }

  // Default: 4-way close with optional bass
  const voices = buildCloseChordPitches(rootSpc, qualityId, 4, preferFlats);
  return {
    bass: opts.withBass ? bassRoot : null,
    voices,
    all: opts.withBass ? [bassRoot, ...voices] : voices,
    styleLabel: "Close Position",
    roleFormula: qFormula(qualityId),
  };
}

function qFormula(qualityId) {
  const q = CHORD_QUALITIES[qualityId] || CHORD_QUALITIES.maj7;
  return q.tones.map((t) => INTERVALS[t].degree).join(" – ");
}

/**
 * Barry Harris's 6 Scales of Chords (8-note scales alternating Tonic 6th/7th and Passing °7).
 * Provides Drop-2 voicings across all 8 steps + standard chord symbol nomenclature for every step.
 */
export const SIXTH_DIM_FAMILIES = {
  major6: {
    id: "major6",
    standardName: "Major 6th Diminished Scale (Bebop Major 6th-Dim)",
    tonicQuality: "6",
    dimOffset: { dSteps: 6, semitones: 11 }, // vii°7
    degrees: ["P1", "M2", "M3", "P4", "P5", "m6", "M6", "M7"],
    degreeSymbols: ["1", "2", "3", "4", "5", "♭6", "6", "7"],
  },
  minor6: {
    id: "minor6",
    standardName: "Minor 6th Diminished Scale",
    tonicQuality: "m6",
    dimOffset: { dSteps: 6, semitones: 11 }, // vii°7
    degrees: ["P1", "M2", "m3", "P4", "P5", "m6", "M6", "M7"],
    degreeSymbols: ["1", "2", "♭3", "4", "5", "♭6", "6", "7"],
  },
  melodic_minor6: {
    id: "melodic_minor6",
    standardName: "Melodic Minor 6th Diminished Scale (♯5 Passing °7)",
    tonicQuality: "m6",
    dimOffset: { dSteps: 4, semitones: 8 }, // #v°7
    degrees: ["P1", "M2", "m3", "P4", "P5", "A5", "M6", "M7"],
    degreeSymbols: ["1", "2", "♭3", "4", "5", "♯5", "6", "7"],
  },
  harmonic_minor6: {
    id: "harmonic_minor6",
    standardName: "Harmonic Minor 7th Diminished Scale",
    tonicQuality: "m7",
    dimOffset: { dSteps: 6, semitones: 11 }, // vii°7
    degrees: ["P1", "M2", "m3", "P4", "P5", "m6", "m7", "M7"],
    degreeSymbols: ["1", "2", "♭3", "4", "5", "♭6", "♭7", "7"],
  },
  dom7: {
    id: "dom7",
    standardName: "Dominant 7th Diminished Scale (Bebop Dominant + ♭6)",
    tonicQuality: "7",
    dimOffset: { dSteps: 6, semitones: 11 },
    degrees: ["P1", "M2", "M3", "P4", "P5", "m6", "m7", "M7"],
    degreeSymbols: ["1", "2", "3", "4", "5", "♭6", "♭7", "7"],
  },
  dom7b5: {
    id: "dom7b5",
    standardName: "Dominant 7(♭5) Diminished Scale",
    tonicQuality: "7s11",
    dimOffset: { dSteps: 6, semitones: 11 },
    degrees: ["P1", "M2", "M3", "P4", "d5", "m6", "m7", "M7"],
    degreeSymbols: ["1", "2", "3", "4", "♭5", "♭6", "♭7", "7"],
  },
};

/**
 * Build the Drop-2 chord at step `stepIdx` (0..7) of an 8-note 6th-Diminished scale.
 * Even steps `(0, 2, 4, 6)` yield Tonic 6th/7th inversions; odd steps `(1, 3, 5, 7)` yield Passing `vii°7` inversions!
 */
export function buildSixthDimDrop2Step(keyObj, familyId = "major6", stepIdx = 0) {
  const fam = SIXTH_DIM_FAMILIES[familyId] || SIXTH_DIM_FAMILIES.major6;
  const preferFlats = keyObj.preferFlats;
  const base = makePitch(keyObj.step, keyObj.alter, 4);

  const pitchAtScaleIdx = (idx) => {
    const octShift = Math.floor(idx / 8);
    const mod = ((idx % 8) + 8) % 8;
    const iv = INTERVALS[fam.degrees[mod]];
    const p = transposePitch(base, iv.dSteps + octShift * 7, iv.semitones + octShift * 12, preferFlats);
    return p;
  };

  // Closed 4-note chord takes every other scale tone: s, s+2, s+4, s+6
  const closed = [
    pitchAtScaleIdx(stepIdx),
    pitchAtScaleIdx(stepIdx + 2),
    pitchAtScaleIdx(stepIdx + 4),
    pitchAtScaleIdx(stepIdx + 6),
  ];
  // Drop-2 drops `closed[2]` down one octave
  const dropped = makePitch(closed[2].step, closed[2].alter, closed[2].octave - 1);
  const voices = [dropped, closed[0], closed[1], closed[3]];
  const isDiminished = (((stepIdx % 8) + 8) % 8) % 2 === 1;
  const tonicSym = formatChordSymbol(keyObj, fam.tonicQuality);
  const dimRoot = transposeRoot(keyObj, fam.dimOffset.dSteps, fam.dimOffset.semitones, preferFlats);
  const dimSym = `${formatPitchClass(dimRoot)}°7`;

  return {
    voices,
    isDiminished,
    role: isDiminished ? "passing_dim7" : "tonic_chord",
    standardSymbol: isDiminished ? dimSym : tonicSym,
    tonicSymbol: tonicSym,
    dimSymbol: dimSym,
    topPitch: closed[3],
    topDegree: fam.degreeSymbols[((stepIdx + 6) % 8 + 8) % 8],
    stepNumber: (((stepIdx % 8) + 8) % 8) + 1,
  };
}

/**
 * Canonical Upper-Structure Triads (USTs) over a Dominant 7th tritone shell (`1` + `3–♭7` in L.H., triad in R.H.).
 * Uses universally recognized standard UST Roman labels + polychord slash symbols + resultant tension formulas.
 */
export const UPPER_STRUCTURE_TRIADS = [
  {
    id: "UST_II",
    ustLabel: "UST II (Major Triad on 2)",
    triadQuality: "maj",
    offset: { dSteps: 1, semitones: 2 },
    tensions: "9, ♯11, 13",
    resultQuality: "13(♯11)",
    scaleSource: "Lydian Dominant (4th mode Melodic Minor)",
    barrySource: "Major triad from the Half-Whole Diminished / Lydian Dominant (`m6` on 5th).",
  },
  {
    id: "UST_bVI",
    ustLabel: "UST ♭VI (Major Triad on ♭6)",
    triadQuality: "maj",
    offset: { dSteps: 5, semitones: 8 },
    tensions: "♭13, (1), ♯9",
    resultQuality: "7(♯9,♭13)",
    scaleSource: "Altered Scale (7th mode Melodic Minor)",
    barrySource: "Major triad derived from `m6` on `♭2` ('Tritone's Minor' altered dominant).",
  },
  {
    id: "UST_bV",
    ustLabel: "UST ♭V / ♯IV (Major Triad on ♭5)",
    triadQuality: "maj",
    offset: { dSteps: 4, semitones: 6 },
    tensions: "♯11, ♭7, ♭9",
    resultQuality: "7(♭9,♯11)",
    scaleSource: "Half-Whole Diminished",
    barrySource: "Tritone-related dominant triad from the dominant's Diminished 7th parent.",
  },
  {
    id: "UST_VI",
    ustLabel: "UST VI (Major Triad on 6)",
    triadQuality: "maj",
    offset: { dSteps: 5, semitones: 9 },
    tensions: "13, ♭9, (3)",
    resultQuality: "13(♭9)",
    scaleSource: "Half-Whole Diminished",
    barrySource: "Major triad built by lowering 1 note of the dominant's Diminished 7th parent.",
  },
  {
    id: "UST_bIII",
    ustLabel: "UST ♭III (Major Triad on ♭3)",
    triadQuality: "maj",
    offset: { dSteps: 2, semitones: 3 },
    tensions: "♯9, 5, ♭7",
    resultQuality: "7(♯9)",
    scaleSource: "Half-Whole Diminished / Blues Dominant",
    barrySource: "Minor-third Brother triad from the dominant's Diminished 7th parent.",
  },
  {
    id: "UST_bii",
    ustLabel: "UST ♭ii (Minor Triad on ♭2)",
    triadQuality: "min",
    offset: { dSteps: 1, semitones: 1 },
    tensions: "♭9, (3), ♭13",
    resultQuality: "7(♭9,♭13)",
    scaleSource: "Altered Scale",
    barrySource: "Core minor triad of Barry's 'Tritone's Minor' (`♭iim6` over `V7`).",
  },
  {
    id: "UST_v",
    ustLabel: "UST v (Minor Triad on 5)",
    triadQuality: "min",
    offset: { dSteps: 4, semitones: 7 },
    tensions: "5, ♭7, 9",
    resultQuality: "9 (Natural Mixolydian)",
    scaleSource: "Mixolydian",
    barrySource: "Minor triad built by raising 1 note of the Diminished parent (`ii` / `v` natural dominant color).",
  },
  {
    id: "UST_siv_min",
    ustLabel: "UST ♯iv (Minor Triad on ♯4)",
    triadQuality: "min",
    offset: { dSteps: 3, semitones: 6 },
    tensions: "♯11, 13, ♭9",
    resultQuality: "13(♭9,♯11)",
    scaleSource: "Half-Whole Diminished",
    barrySource: "Minor triad raised from the dominant's Diminished 7th parent (`13, ♭9, ♯11` crunch).",
  },
];

export function buildUpperStructureVoicing(domRootSpc, ustId, preferFlats = true) {
  const ust = UPPER_STRUCTURE_TRIADS.find((u) => u.id === ustId) || UPPER_STRUCTURE_TRIADS[0];
  const bass = makePitch(domRootSpc.step, domRootSpc.alter, 2);
  const shellBase = makePitch(domRootSpc.step, domRootSpc.alter, 3);
  const third = transposePitch(shellBase, INTERVALS.M3.dSteps, INTERVALS.M3.semitones, preferFlats);
  let flat7 = transposePitch(shellBase, INTERVALS.m7.dSteps, INTERVALS.m7.semitones, preferFlats);
  if (flat7.midi <= third.midi) flat7 = makePitch(flat7.step, flat7.alter, flat7.octave + 1);

  const triadRootSpc = transposeRoot(domRootSpc, ust.offset.dSteps, ust.offset.semitones, preferFlats);
  let triadPitches = buildCloseChordPitches(triadRootSpc, ust.triadQuality, 4, preferFlats);
  // Keep the entire upper-structure triad in ascending close root position strictly above flat7
  while (triadPitches[0].midi <= flat7.midi + 1) {
    triadPitches = triadPitches.map((p) => makePitch(p.step, p.alter, p.octave + 1));
  }
  const domSym = `${formatPitchClass(domRootSpc)}7`;
  const triadSym = `${formatPitchClass(triadRootSpc)}${ust.triadQuality === "min" ? "m" : ""}`;

  return {
    ust,
    bass,
    shell: [third, flat7],
    triadPitches,
    all: [bass, third, flat7, ...triadPitches],
    triadSymbol: triadSym,
    domSymbol: domSym,
    slashSymbol: `${triadSym}/${domSym}`,
    standardFullLabel: `${triadSym}/${domSym} — ${ust.ustLabel} → ${formatPitchClass(domRootSpc)}${ust.resultQuality}`,
  };
}

/**
 * Standard Jazz Scale & Mode Catalog (with exact spelled intervals and 6th-Diminished correspondence).
 */
export const JAZZ_SCALES = {
  ionian: {
    id: "ionian",
    name: "Ionian (Major Scale)",
    formula: "1 – 2 – 3 – 4 – 5 – 6 – 7",
    intervals: ["P1", "M2", "M3", "P4", "P5", "M6", "M7"],
    contextQuality: "maj7",
    barryBridge: "Core 7-note diatonic major; adding the chromatic `♭6` passing tone yields the 8-note Major 6th-Diminished / Major Bebop scale.",
  },
  dorian: {
    id: "dorian",
    name: "Dorian Mode",
    formula: "1 – 2 – ♭3 – 4 – 5 – 6 – ♭7",
    intervals: ["P1", "M2", "m3", "P4", "P5", "M6", "m7"],
    contextQuality: "m7",
    barryBridge: "Primary `ii7` minor mode (characteristic natural `6` / `13`). In Barry's system, `D Dorian` is the `F Major` / `F6` parent over `D`.",
  },
  lydian: {
    id: "lydian",
    name: "Lydian Mode",
    formula: "1 – 2 – 3 – ♯4 – 5 – 6 – 7",
    intervals: ["P1", "M2", "M3", "A4", "P5", "M6", "M7"],
    contextQuality: "maj7s11",
    barryBridge: "Tonic / `IVmaj7(♯11)` color avoiding the `4` clash — equivalent to playing the Major 6th-Diminished scale built on the 5th (`G6` over `Cmaj7`).",
  },
  mixolydian: {
    id: "mixolydian",
    name: "Mixolydian Mode",
    formula: "1 – 2 – 3 – 4 – 5 – 6 – ♭7",
    intervals: ["P1", "M2", "M3", "P4", "P5", "M6", "m7"],
    contextQuality: "7",
    barryBridge: "Unaltered `V7` sound; adding `♮7` yields the 8-note Dominant Bebop scale so `1, 3, 5, ♭7` land cleanly on downbeats.",
  },
  melodic_minor: {
    id: "melodic_minor",
    name: "Melodic Minor (Jazz Ascending Minor)",
    formula: "1 – 2 – ♭3 – 4 – 5 – 6 – 7",
    intervals: ["P1", "M2", "m3", "P4", "P5", "M6", "M7"],
    contextQuality: "m6",
    barryBridge: "Tonic minor `im6` / `im(maj7)` sound; adding `♭6` or `♯5` produces Barry's 8-note Minor 6th-Diminished / Melodic Minor 6th-Diminished scale.",
  },
  harmonic_minor: {
    id: "harmonic_minor",
    name: "Harmonic Minor",
    formula: "1 – 2 – ♭3 – 4 – 5 – ♭6 – 7",
    intervals: ["P1", "M2", "m3", "P4", "P5", "m6", "M7"],
    contextQuality: "m_maj7",
    barryBridge: "Characteristic augmented-2nd pull (`♭6 – ♮7 – 1`) powering minor `iiø7 – V7(♭9) – im` harmony.",
  },
  lydian_dominant: {
    id: "lydian_dominant",
    name: "Lydian Dominant (Mixolydian ♯11)",
    formula: "1 – 2 – 3 – ♯4 – 5 – 6 – ♭7",
    intervals: ["P1", "M2", "M3", "A4", "P5", "M6", "m7"],
    contextQuality: "7s11",
    barryBridge: "4th mode of Melodic Minor (used on `♭II7`, `♭VII7`, `II7`) — identically `m6` built on the 5th (`Dm6` over `G7(♯11)`, or `Am6` over `D7(♯11)`).",
  },
  altered: {
    id: "altered",
    name: "Altered Scale (Super-Locrian)",
    formula: "1 – ♭2 – ♯2 – 3 – ♭5 – ♭6 – ♭7",
    intervals: ["P1", "m2", "A2", "M3", "d5", "m6", "m7"],
    contextQuality: "7alt",
    barryBridge: "7th mode of Melodic Minor (`♭9, ♯9, 3, ♯11/♭5, ♭13, ♭7`) — identically Barry's 'Tritone's Minor' (`m6` a half-step above the root, e.g. `A♭m6` over `G7alt`!).",
  },
  locrian_nat2: {
    id: "locrian_nat2",
    name: "Locrian ♮2 (Half-Diminished Mode)",
    formula: "1 – 2 – ♭3 – 4 – ♭5 – ♭6 – ♭7",
    intervals: ["P1", "M2", "m3", "P4", "d5", "m6", "m7"],
    contextQuality: "m7b5",
    barryBridge: "6th mode of Melodic Minor (removes the harsh `♭9` on `m7♭5`) — identically `m6` a minor 3rd above (`Fm6` over `Dm7♭5`).",
  },
  half_whole_dim: {
    id: "half_whole_dim",
    name: "Half-Whole Diminished (Dominant Diminished)",
    formula: "1 – ♭2 – ♯2 – 3 – ♯4 – 5 – 6 – ♭7",
    intervals: ["P1", "m2", "A2", "M3", "A4", "P5", "M6", "m7"],
    contextQuality: "13b9",
    barryBridge: "Union of two Diminished 7th parents (`D_a ∪ D_b`), giving `♭9, ♯9, ♯11, ♮13` over `V13(♭9)`.",
  },
  whole_half_dim: {
    id: "whole_half_dim",
    name: "Whole-Half Diminished",
    formula: "1 – 2 – ♭3 – 4 – ♭5 – ♭6 – 6 – 7",
    intervals: ["P1", "M2", "m3", "P4", "d5", "m6", "M6", "M7"],
    contextQuality: "dim7",
    barryBridge: "Symmetric auxiliary diminished scale over `°7` chords (`D_a` chord tones + `D_b` diatonic tensions a whole-step above each chord tone).",
  },
  whole_tone: {
    id: "whole_tone",
    name: "Whole-Tone Scale",
    formula: "1 – 2 – 3 – ♯4 – ♯5 – ♭7",
    intervals: ["P1", "M2", "M3", "A4", "A5", "m7"],
    contextQuality: "aug",
    barryBridge: "One of the two 6-note Whole-Tone parents partitioning the chromatic scale (`12 = 2 × 6`), each containing two Augmented triads.",
  },
  bebop_dominant: {
    id: "bebop_dominant",
    name: "Dominant Bebop Scale",
    formula: "1 – 2 – 3 – 4 – 5 – 6 – ♭7 – ♮7",
    intervals: ["P1", "M2", "M3", "P4", "P5", "M6", "m7", "M7"],
    contextQuality: "7",
    barryBridge: "8-note Mixolydian + chromatic `♮7` passing tone between `1` and `♭7`, keeping `1, 3, 5, ♭7` locked onto downbeats.",
  },
  bebop_major: {
    id: "bebop_major",
    name: "Major Bebop Scale",
    formula: "1 – 2 – 3 – 4 – 5 – ♭6 – 6 – 7",
    intervals: ["P1", "M2", "M3", "P4", "P5", "m6", "M6", "M7"],
    contextQuality: "6",
    barryBridge: "Identical pitch set to the Major 6th-Diminished scale (`1–2–3–4–5–♭6–6–7`), keeping `1, 3, 5, 6` on downbeats.",
  },
};

export function buildScalePitches(keyObj, scaleId, octave = 4, includeTopOctave = true) {
  const sc = JAZZ_SCALES[scaleId] || JAZZ_SCALES.ionian;
  const base = makePitch(keyObj.step, keyObj.alter, octave);
  const notes = sc.intervals.map((ivId) =>
    transposePitch(base, INTERVALS[ivId].dSteps, INTERVALS[ivId].semitones, keyObj.preferFlats),
  );
  if (includeTopOctave) {
    notes.push(makePitch(keyObj.step, keyObj.alter, octave + 1));
  }
  return notes;
}

/**
 * Diminished 7th Symmetric Parent lookup (`D0 = {0,3,6,9}`, `D1 = {1,4,7,10}`, `D2 = {2,5,8,11}`).
 * For a dominant 7th chord on `rootPc`, its `3–5–♭7–♭9` diminished parent is `(rootPc + 1) % 3`!
 */
export const DIM_PARENTS = [
  { id: "D0", pcs: [0, 3, 6, 9], standardLabel: "C°7 / E♭°7 / F♯°7 / A°7", dominants: ["B7", "D7", "F7", "A♭7"] },
  { id: "D1", pcs: [1, 4, 7, 10], standardLabel: "C♯°7 / E°7 / G°7 / B♭°7", dominants: ["C7", "E♭7", "G♭7", "A7"] },
  { id: "D2", pcs: [2, 5, 8, 11], standardLabel: "D°7 / F°7 / A♭°7 / B°7", dominants: ["D♭7", "E7", "G7", "B♭7"] },
];

export function getDominantDimFamily(keyObj) {
  const parentIdx = (keyObj.pc + 1) % 3;
  return DIM_PARENTS[parentIdx];
}

/**
 * Bebop Descending Chromatic Passing-Tone Parity Rules (in standard scale-degree & downbeat terms).
 * On an 8th-note descending line starting on a downbeat:
 * - Dominant (Mixolydian chord tones `1, 3, 5, ♭7`) / Major (`1, 3, 5, 6`):
 *   - Starting on a chord tone (`1, 3, 5, 7/♭7` or `6` in major): needs an ODD number of chromatic passing steps (`1` or `3`) to keep chord tones on beats 1 & 3!
 *   - Starting on a non-chord tension (`2, 4, 6` in dominant; `2, 4, 7` in major 6th): needs `0` (zero) or `2` chromatic passing steps so the very next upbeat/downbeat snaps onto chord tones!
 */
export function getBebopDescendingRule(family, startDegree) {
  if (family === "dominant") {
    // Degrees 1..7 of Mixolydian: chord tones are 1, 3, 5, 7 (= b7)
    switch (startDegree) {
      case 1:
        return { count: 1, validCounts: [1, 3], isChordTone: true, detail: "Insert 1 chromatic passing tone (`1 – ♮7 – ♭7`) or 3 (`1 – ♮7 – ♭7 – 6 – ♭6 – 5` + `3 – ♭3 – 2`) so `5` and `3` hit downbeats." };
      case 7:
        return { count: 1, validCounts: [1, 3], isChordTone: true, detail: "From `♭7`, insert 1 chromatic passing step (`1 – ♮7 – ♭7`) so `♭7, 5, 3, 1` stay locked to beats 1–4 and resolve back into `♭7` on Beat 1." };
      case 5:
        return { count: 1, validCounts: [1, 3], isChordTone: true, detail: "From `5`, insert 1 chromatic passing step (`1 – ♮7 – ♭7`) to realign the 7-note scale onto 8 eighth-notes." };
      case 3:
        return { count: 1, validCounts: [1, 3], isChordTone: true, detail: "From `3`, insert 1 chromatic passing step (`1 – ♮7 – ♭7`) after passing `2 – 1` so `♭7` lands on Beat 3." };
      case 6:
      case 4:
      case 2:
      default:
        return { count: 0, validCounts: [0, 2], isChordTone: false, detail: `Degree ${startDegree} is an odd/passing tension on Beat 1, so descending purely diatonically (0 chromatic steps) immediately places chord tones onto every following downbeat (or use 2 chromatic steps to preserve parity).` };
    }
  }
  // Major 6th-Bebop: chord tones are 1, 3, 5, 6
  switch (startDegree) {
    case 1:
    case 5:
    case 3:
    case 6:
      return { count: 1, validCounts: [1], isChordTone: true, detail: "Starting on a `I6` chord tone (`1, 3, 5, 6`), 1 chromatic passing tone (`6 – ♭6 – 5`) expands the 7-note major scale to 8 notes so chord tones stay locked to downbeats." };
    default:
      return { count: 0, validCounts: [0, 2], isChordTone: false, detail: `Starting on non-chord degree ${startDegree}, 0 chromatic steps immediately snaps the next downbeat onto a \`I6\` chord tone (or 2 chromatic steps preserves downbeat alignment).` };
  }
}

/**
 * Voice-lead a chord sequence `[{ roman, dSteps, semitones, quality, beats }]` in a given `keyObj`
 * using minimal-L1 Rootless A/B alternation (or Drop-2 / Shell) for authentic jazz ear training!
 */
export function realizeProgression(keyObj, chordSpecs, voicingMode = "rootless_ab") {
  const preferFlats = keyObj.preferFlats;
  let prevCompMidis = null;
  let totalL1 = 0;

  return chordSpecs.map((spec, idx) => {
    const rootSpc = transposeRoot(keyObj, spec.dSteps, spec.semitones, spec.preferFlats ?? preferFlats);
    const symbol = spec.customSymbol
      ? spec.customSymbol(rootSpc, keyObj)
      : formatChordSymbol(rootSpc, spec.quality);

    let chosen;
    if (voicingMode === "shell") {
      const candA = buildJazzVoicing(rootSpc, spec.quality, "shell_a", { preferFlats });
      const candB = buildJazzVoicing(rootSpc, spec.quality, "shell_b", { preferFlats });
      chosen = pickMinL1([candA, candB], prevCompMidis);
    } else if (voicingMode === "drop2") {
      const cands = [0, 1, 2, 3].map((inv) =>
        buildJazzVoicing(rootSpc, spec.quality, "drop2", { inversion: inv, withBass: true, preferFlats }),
      );
      chosen = pickMinL1(cands, prevCompMidis);
    } else {
      // Smooth Bill Evans Rootless Type A <-> Type B alternation with bass root
      const candA = buildJazzVoicing(rootSpc, spec.quality, "rootless_a", { withBass: true, preferFlats });
      const candB = buildJazzVoicing(rootSpc, spec.quality, "rootless_b", { withBass: true, preferFlats });
      chosen = pickMinL1([candA, candB], prevCompMidis);
    }

    const compMidis = chosen.voices.map((v) => v.midi);
    const stepL1 = prevCompMidis ? computeL1(prevCompMidis, compMidis) : 0;
    totalL1 += stepL1;
    prevCompMidis = compMidis;

    return {
      index: idx,
      roman: spec.roman,
      root: rootSpc,
      quality: spec.quality,
      symbol,
      beats: spec.beats ?? 2,
      bass: chosen.bass,
      voices: chosen.voices,
      allPitches: chosen.all,
      styleLabel: chosen.styleLabel,
      stepL1,
      cumulativeL1: totalL1,
    };
  });
}

export function computeL1(prevMidis, nextMidis) {
  if (!prevMidis || prevMidis.length === 0 || !nextMidis || nextMidis.length === 0) return 0;
  let sum = 0;
  for (const n of nextMidis) {
    let best = Infinity;
    for (const p of prevMidis) {
      const d = Math.abs(n - p);
      if (d < best) best = d;
    }
    sum += best;
  }
  return sum;
}

function pickMinL1(candidates, prevMidis) {
  if (!prevMidis) {
    // Center near F3..G4 (MIDI 53..67)
    return candidates.reduce((best, c) => {
      const avg = c.voices.reduce((s, p) => s + p.midi, 0) / c.voices.length;
      const bestAvg = best.voices.reduce((s, p) => s + p.midi, 0) / best.voices.length;
      return Math.abs(avg - 60) < Math.abs(bestAvg - 60) ? c : best;
    }, candidates[0]);
  }
  let best = candidates[0];
  let bestScore = computeL1(prevMidis, best.voices.map((v) => v.midi));
  for (let i = 1; i < candidates.length; i++) {
    const score = computeL1(prevMidis, candidates[i].voices.map((v) => v.midi));
    if (score < bestScore) {
      bestScore = score;
      best = candidates[i];
    }
  }
  return best;
}

/**
 * SuperMemo SM-2 Spaced Repetition scheduler (ported directly from `barry-core::trainer`).
 */
export function updateSm2Card(prevCard, correct, responseMs = 4000) {
  const prevEase = Number.isFinite(prevCard?.ease) ? Math.min(3.5, Math.max(1.3, prevCard.ease)) : 2.5;
  const prevInterval = Number.isFinite(prevCard?.intervalDays) && prevCard.intervalDays >= 0 ? prevCard.intervalDays : 0;
  const prevReps = Number.isInteger(prevCard?.reps) && prevCard.reps >= 0 ? prevCard.reps : 0;
  const quality = !correct ? 1 : responseMs < 6500 ? 5 : 4;

  const nextEaseRaw = Math.max(1.3, prevEase + (0.1 - (5 - quality) * (0.08 + (5 - quality) * 0.02)));
  const nextEase = Math.round(nextEaseRaw * 100) / 100;
  let nextReps = 0;
  let nextIntervalDays = 1;

  if (quality >= 3) {
    nextReps = prevReps + 1;
    if (nextReps === 1) nextIntervalDays = 1;
    else if (nextReps === 2) nextIntervalDays = 6;
    else nextIntervalDays = Math.max(1, Math.round(Math.max(1, prevInterval) * nextEase));
  }

  const now = Date.now();
  return {
    ease: nextEase,
    intervalDays: nextIntervalDays,
    reps: nextReps,
    attempts: (prevCard?.attempts || 0) + 1,
    correctCount: (prevCard?.correctCount || 0) + (correct ? 1 : 0),
    lastPracticedAt: now,
    dueAt: now + nextIntervalDays * 86400 * 1000,
    lastQuality: quality,
  };
}
