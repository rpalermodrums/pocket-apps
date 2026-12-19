/* SPDX-License-Identifier: MIT */
/**
 * Progressive 8-Module Jazz Ear-Training Roadmap, 40-Skill Core Practice Catalog,
 * Module Capstones, Cumulative Refreshers, and Deterministic Question Generator.
 *
 * Grounded in Barry Harris 6th-diminished & symmetric theory + functional jazz harmony,
 * while strictly presenting standard jazz nomenclature, chord symbols, Roman numerals,
 * interval symbols, and spelled staff notation.
 */

import {
  CHORD_QUALITIES,
  INTERVALS,
  JAZZ_SCALES,
  SIXTH_DIM_FAMILIES,
  UPPER_STRUCTURE_TRIADS,
  buildCloseChordPitches,
  buildJazzVoicing,
  buildScalePitches,
  buildSixthDimDrop2Step,
  buildUpperStructureVoicing,
  createRng,
  formatChordSymbol,
  formatPitch,
  formatPitchClass,
  getBebopDescendingRule,
  getDominantDimFamily,
  makePitch,
  mixSeed,
  pickKeyForDifficulty,
  realizeProgression,
  transposePitch,
  transposeRoot,
} from "./theory.mjs";

// ============================================================================
// 1. EIGHT-MODULE PROGRESSIVE ROADMAP
// ============================================================================

export const ROADMAP_MODULES = [
  {
    id: "mod-1",
    order: 1,
    tier: 1,
    tierLabel: "Tier I · Foundations",
    code: "M1",
    title: "Intervals & Core Chord Qualities",
    subtitle: "Diatonic & chromatic intervals, triads, 6th chords, and the five essential 7th qualities.",
    badgeSymbols: "M3 · ♯4/♭5 · maj7 · m7♭5 · °7",
    capstoneCount: 10,
    passThreshold: 0.8,
    nomenclatureSheet: [
      ["maj7 / Δ7", "Major 7th (1 – 3 – 5 – 7)"],
      ["6", "Major 6th tonic (1 – 3 – 5 – 6)"],
      ["7", "Dominant 7th (1 – 3 – 5 – ♭7)"],
      ["m7 / −7", "Minor 7th (1 – ♭3 – 5 – ♭7)"],
      ["m6", "Tonic Minor 6th (1 – ♭3 – 5 – 6)"],
      ["m7♭5 / ø7", "Half-Diminished 7th (1 – ♭3 – ♭5 – ♭7)"],
      ["°7 / dim7", "Fully Diminished 7th (1 – ♭3 – ♭5 – 𝄫7)"],
      ["m(maj7)", "Minor-Major 7th (1 – ♭3 – 5 – 7)"],
    ],
    lessons: [
      { id: "m1-l1", order: 1, title: "Consonant & Guide Intervals in Key", subtitle: "m3, M3, P4, P5, M6, P8 against a tonic anchor", questionCount: 6, skillIds: ["cs-01", "cs-02"] },
      { id: "m1-l2", order: 2, title: "Tension Intervals & the Tritone", subtitle: "m2 (♭9), M2 (9), ♯4/♭5, m6 (♭13), m7, M7", questionCount: 6, skillIds: ["cs-02", "cs-03"] },
      { id: "m1-l3", order: 3, title: "Triads & Jazz 6th Foundations", subtitle: "Maj, Min, Dim, Aug, 6, and m6 sonorities", questionCount: 7, skillIds: ["cs-04"] },
      { id: "m1-l4", order: 4, title: "Five Core 7ths & Minor-Tonic Shades", subtitle: "maj7, 7, m7, m7♭5 (ø7), °7, and m(maj7)", questionCount: 7, skillIds: ["cs-05", "cs-06"] },
    ],
  },
  {
    id: "mod-2",
    order: 2,
    tier: 1,
    tierLabel: "Tier I · Foundations",
    code: "M2",
    title: "Shells, Guide Tones & ii–V–I Cadences",
    subtitle: "3-note Bud Powell shells, 7th-to-3rd guide-tone voice leading, and major/minor cadences.",
    badgeSymbols: "1–3–7 · ii7–V7–Imaj7 · iiø7–V7(♭9)–im6",
    capstoneCount: 10,
    refresherCount: 12,
    passThreshold: 0.8,
    nomenclatureSheet: [
      ["Shell (1–3–7)", "Root + 3rd + 7th (Type A guide-tone frame)"],
      ["Shell (1–7–3)", "Root + 7th + 10th/3rd (Type B open shell)"],
      ["Guide Tones", "3rd and 7th (6th on tonic 6/m6 chords)"],
      ["ii7 – V7 – Imaj7", "Primary Major Cadence (♭7 of ii7 → 3 of V7; ♭7 of V7 → 3 of I)"],
      ["iiø7 – V7(♭9) – im6", "Primary Minor Cadence (m7♭5 → altered/♭9 dominant → m6)"],
    ],
    lessons: [
      { id: "m2-l1", order: 1, title: "Bud Powell 3-Note Shells", subtitle: "Distinguishing 1–3–7 and 1–7–3 across maj7, 7, and m7", questionCount: 6, skillIds: ["cs-07"] },
      { id: "m2-l2", order: 2, title: "Guide-Tone Half-Step Resolution", subtitle: "Hearing ♭7 → 3 and 7 → ♭7/3 across falling-fifth motion", questionCount: 6, skillIds: ["cs-08"] },
      { id: "m2-l3", order: 3, title: "Major Cadences & Diatonic Pillars", subtitle: "ii7 – V7 – Imaj7, IVmaj7, and vi7 progressions", questionCount: 7, skillIds: ["cs-09", "cs-10"] },
      { id: "m2-l4", order: 4, title: "Minor iiø7 – V7(♭9) – im6 Cadences", subtitle: "Major vs. minor cadential gravity and m6 / m(maj7) resolution", questionCount: 7, skillIds: ["cs-11"] },
    ],
  },
  {
    id: "mod-3",
    order: 3,
    tier: 2,
    tierLabel: "Tier II · 6th-Diminished & Voice Leading",
    code: "M3",
    title: "6th-Diminished Harmony & Drop-2 Voicings",
    subtitle: "Alternating tonic 6th and passing °7 chords, Drop-2 inversions, and half-step voice displacements.",
    badgeSymbols: "I6 ↔ vii°7 · Drop-2 · ♯i°7 · 6→maj7",
    capstoneCount: 10,
    refresherCount: 12,
    passThreshold: 0.8,
    nomenclatureSheet: [
      ["Drop-2 Voicing", "4-way close chord with 2nd voice from top dropped one octave"],
      ["Inversions", "Root pos. (5th top), 1st inv. (6/7th top), 2nd inv. (Root top), 3rd inv. (3rd top)"],
      ["I6 ↔ vii°7", "8-note Major/Minor 6th-Diminished chord-scale alternation"],
      ["♯i°7 / ♯ii°7", "Ascending chromatic passing diminished 7th chords"],
      ["Voice Displacement", "Moving 1–2 voices of I6/im6 into vii°7 to form maj7, 6/9, maj9, m(maj7)"],
    ],
    lessons: [
      { id: "m3-l1", order: 1, title: "Tonic 6th vs. Passing Diminished 7th", subtitle: "Hearing stable 6 / m6 inversions vs. active vii°7 tension", questionCount: 6, skillIds: ["cs-12"] },
      { id: "m3-l2", order: 2, title: "Drop-2 Inversions & Top-Voice Lead", subtitle: "Identifying Root, 1st, 2nd, and 3rd inversion Drop-2 grips by melody degree", questionCount: 6, skillIds: ["cs-13"] },
      { id: "m3-l3", order: 3, title: "Chromatic Passing °7 Progressions", subtitle: "Imaj7 – ♯i°7 – ii7 – ♯ii°7 – iii7 and descending ♭iii°7 motion", questionCount: 7, skillIds: ["cs-14"] },
      { id: "m3-l4", order: 4, title: "Half-Step Displacements in Standard Symbols", subtitle: "Hearing 6 → maj7, 6 → maj9, and m6 → m(maj7) inner-voice motion", questionCount: 7, skillIds: ["cs-15", "cs-16"] },
    ],
  },
  {
    id: "mod-4",
    order: 4,
    tier: 2,
    tierLabel: "Tier II · 6th-Diminished & Voice Leading",
    code: "M4",
    title: "Symmetric Dominants, Tritone Subs & Turnarounds",
    subtitle: "Diminished-parent dominant families, tritone substitutions, backdoor cadences, and turnarounds.",
    badgeSymbols: "♭II7 · ♭VII7 · V7/ii · I–VI7–ii7–V7",
    capstoneCount: 10,
    refresherCount: 12,
    passThreshold: 0.8,
    nomenclatureSheet: [
      ["♭II7 (subV7/I)", "Tritone substitution sharing the exact 3rd & 7th tritone with V7"],
      ["♭VII7", "Backdoor dominant (iv6 / Fm6 → B♭9 → Cmaj7)"],
      ["V7/ii (VI7)", "Secondary dominant resolving down a 5th to ii7"],
      ["V7/V (II7)", "Secondary dominant resolving to V7 (Lydian Dominant / Mixolydian)"],
      ["♯ivø7 – VII7", "Tonicizing step-down turnaround into iii7 – VI7 – ii7 – V7"],
    ],
    lessons: [
      { id: "m4-l1", order: 1, title: "Symmetric °7 Axes & Dominant Families", subtitle: "How one °7 parent yields V7, ♭II7, ♭VII7, and III7", questionCount: 6, skillIds: ["cs-17"] },
      { id: "m4-l2", order: 2, title: "Tritone Substitution (ii7 – ♭II7 – Imaj7)", subtitle: "Chromatic bass descent vs. root-motion-by-fifth V7", questionCount: 6, skillIds: ["cs-18"] },
      { id: "m4-l3", order: 3, title: "Backdoor & Subdominant Minor Cadences", subtitle: "iv6 – Imaj7 and ii7/IV – ♭VII7 – Imaj7 vs. authentic V7", questionCount: 7, skillIds: ["cs-19"] },
      { id: "m4-l4", order: 4, title: "Standard Turnarounds & Secondary Dominants", subtitle: "I–vi7–ii7–V7, I–VI7–ii7–V7, iii7–♭iii°7–ii7–V7, and ♯ivø7–VII7", questionCount: 7, skillIds: ["cs-20", "cs-21"] },
    ],
  },
  {
    id: "mod-5",
    order: 5,
    tier: 3,
    tierLabel: "Tier III · Tensions, Modes & Bebop Ear",
    code: "M5",
    title: "Dominant Extensions, Alterations & Upper Structures",
    subtitle: "Natural tensions (9, 13, sus4), altered dominants (♭9, ♯9, ♯11, ♭13), and polychord USTs.",
    badgeSymbols: "13 · 7sus4 · 7(♯9,♭13) · UST II · UST ♭VI",
    capstoneCount: 12,
    refresherCount: 14,
    passThreshold: 0.8,
    nomenclatureSheet: [
      ["9 / 13 / 7sus4", "Unaltered Mixolydian dominant extensions"],
      ["7(♭9) / 13(♭9)", "Diminished / Half-Whole dominant colors"],
      ["7(♯9) / 7(♭13) / 7alt", "Altered scale tensions (♭9, ♯9, ♯11/♭5, ♭13)"],
      ["7(♯11)", "Lydian Dominant color (natural 9, ♯11, natural 13)"],
      ["UST (Polychord)", "Major or minor triad voiced above a 3–♭7 dominant tritone shell (e.g. D/C7 = UST II)"],
    ],
    lessons: [
      { id: "m5-l1", order: 1, title: "Unaltered Dominant Colors", subtitle: "7, 9, 13, and 7sus4 sonorities in cadential context", questionCount: 6, skillIds: ["cs-22"] },
      { id: "m5-l2", order: 2, title: "Altered Dominant Tensions", subtitle: "Distinguishing 7(♭9), 7(♯9), 7(♯11), 7(♭13), and 7alt", questionCount: 7, skillIds: ["cs-23", "cs-24"] },
      { id: "m5-l3", order: 3, title: "Major Upper-Structure Triads", subtitle: "UST II (13♯11), UST ♭VI (7♯9♭13), UST ♭V (7♭9♯11), and UST VI (13♭9)", questionCount: 7, skillIds: ["cs-25"] },
      { id: "m5-l4", order: 4, title: "Minor Upper-Structure Triads", subtitle: "UST ♭ii, UST ♯iv, and UST v over dominant tritone shells", questionCount: 7, skillIds: ["cs-26"] },
    ],
  },
  {
    id: "mod-6",
    order: 6,
    tier: 3,
    tierLabel: "Tier III · Tensions, Modes & Bebop Ear",
    code: "M6",
    title: "Jazz Modes, Melodic Minor & Symmetric Scales",
    subtitle: "Diatonic modes, essential Melodic Minor modes, octatonic/whole-tone symmetry, and Bebop scales.",
    badgeSymbols: "Dorian · Lydian Dom · Altered · H-W Dim · Bebop",
    capstoneCount: 12,
    refresherCount: 14,
    passThreshold: 0.8,
    nomenclatureSheet: [
      ["Dorian / Lydian / Mixolydian", "Core diatonic modes for ii7, Imaj7(♯11)/IVmaj7, and V7"],
      ["Melodic Minor", "1 – 2 – ♭3 – 4 – 5 – 6 – 7 (Jazz ascending tonic minor)"],
      ["Lydian Dominant", "4th mode Melodic Minor: 1 – 2 – 3 – ♯4 – 5 – 6 – ♭7"],
      ["Altered (Super-Locrian)", "7th mode Melodic Minor: 1 – ♭2 – ♯2 – 3 – ♭5 – ♭6 – ♭7"],
      ["Locrian ♮2", "6th mode Melodic Minor: 1 – 2 – ♭3 – 4 – ♭5 – ♭6 – ♭7 (over m7♭5)"],
      ["Half-Whole / Whole-Tone", "Symmetric 8-note octatonic and 6-note whole-tone dominant colors"],
    ],
    lessons: [
      { id: "m6-l1", order: 1, title: "Diatonic Jazz Modes", subtitle: "Ionian, Dorian, Lydian, and Mixolydian over pedal roots", questionCount: 6, skillIds: ["cs-27"] },
      { id: "m6-l2", order: 2, title: "Melodic Minor & Harmonic Minor Modes", subtitle: "Melodic Minor, Harmonic Minor, Lydian Dominant, Altered, and Locrian ♮2", questionCount: 7, skillIds: ["cs-28", "cs-29"] },
      { id: "m6-l3", order: 3, title: "Symmetric Scales", subtitle: "Half-Whole Diminished, Whole-Half Diminished, and Whole-Tone", questionCount: 6, skillIds: ["cs-30"] },
      { id: "m6-l4", order: 4, title: "8-Note Bebop Scales", subtitle: "Major Bebop (♮5–♯5–6) vs. Dominant Bebop (♭7–♮7–1) vs. 7-note diatonic", questionCount: 7, skillIds: ["cs-31"] },
    ],
  },
  {
    id: "mod-7",
    order: 7,
    tier: 4,
    tierLabel: "Tier IV · Melodic Syntax & Modern Voicings",
    code: "M7",
    title: "Bebop Melodic Syntax, Enclosures & Parity",
    subtitle: "Chromatic & diatonic enclosures, downbeat chord-tone alignment, and canonical jazz melodic cells.",
    badgeSymbols: "Enclosure · Parity · 1–2–3–5 · 3–5–7–♭9",
    capstoneCount: 12,
    refresherCount: 15,
    passThreshold: 0.8,
    nomenclatureSheet: [
      ["Chromatic Approach", "Single half-step approach from below (or above) into a chord tone on the beat"],
      ["Enclosure", "Upper diatonic/chromatic neighbor + lower chromatic leading tone wrapping a target"],
      ["Double Chromatic", "Two consecutive half-steps into a target chord tone"],
      ["Downbeat Alignment", "Adding 0, 1, 2, or 3 chromatic passing steps so 1, 3, 5, 6/♭7 land on beats 1 & 3"],
      ["3–5–7–♭9 Cell", "Diminished arpeggio from the 3rd of V7 resolving by half-step into the 3rd of I"],
    ],
    lessons: [
      { id: "m7-l1", order: 1, title: "Approach Tones & Enclosures", subtitle: "Chromatic below, diatonic above, double-chromatic, and upper-lower enclosures", questionCount: 6, skillIds: ["cs-32"] },
      { id: "m7-l2", order: 2, title: "Bebop Downbeat Chromatic Parity", subtitle: "Hearing downbeat-aligned vs. metrically slipped descending bebop lines", questionCount: 6, skillIds: ["cs-33"] },
      { id: "m7-l3", order: 3, title: "Canonical Bebop Cells & Arpeggio Pivots", subtitle: "1–2–3–5 digital cell, 3–5–7–♭9 → 3 resolution, 5–4–3–2 cell, and octave pivot", questionCount: 7, skillIds: ["cs-34"] },
      { id: "m7-l4", order: 4, title: "Short-Phrase Jazz Melodic Dictation", subtitle: "Matching heard 4- to 6-note jazz phrases to standard degree & staff notation", questionCount: 7, skillIds: ["cs-35"] },
    ],
  },
  {
    id: "mod-8",
    order: 8,
    tier: 4,
    tierLabel: "Tier IV · Melodic Syntax & Modern Voicings",
    code: "M8",
    title: "Modern Voicings, Coltrane Cycles & Forms",
    subtitle: "Bill Evans Rootless Type A/B, So-What quartals, major-thirds cycles, and standard harmonic forms.",
    badgeSymbols: "Rootless A/B · Quartal · Coltrane Cycle · Blues",
    capstoneCount: 15,
    refresherCount: 16,
    passThreshold: 0.8,
    nomenclatureSheet: [
      ["Rootless Type A", "3 – 5 – 7 – 9 (or 3 – 13 – ♭7 – 9 on V13)"],
      ["Rootless Type B", "7 – 9 – 3 – 5 (or ♭7 – 9 – 3 – 13 on V13)"],
      ["Quartal ('So What')", "1 – 4 – ♭7 – ♭3 – 5 (three P4s + M3 on top)"],
      ["Coltrane Matrix", "Symmetric major-thirds tonic cycle: Imaj7 – ♭III7 – ♭VImaj7 – VII7 – ♭IIImaj7 – V7 – Imaj7"],
      ["Jazz Blues / Rhythm Bridge", "I7 – IV7 – ♯iv°7 – I7 – VI7 – ii7 – V7 and III7 – VI7 – II7 – V7"],
    ],
    lessons: [
      { id: "m8-l1", order: 1, title: "Bill Evans Rootless Type A vs. Type B", subtitle: "3rd-on-bottom (Type A) vs. 7th-on-bottom (Type B) and falling-fifth A↔B voice leading", questionCount: 6, skillIds: ["cs-36"] },
      { id: "m8-l2", order: 2, title: "Piano Voicing Texture Identification", subtitle: "Distinguishing Shell, Drop-2, Rootless A/B, Quartal, and Upper-Structure voicings", questionCount: 7, skillIds: ["cs-37"] },
      { id: "m8-l3", order: 3, title: "Augmented Symmetry & Coltrane Cycles", subtitle: "Major-thirds tonic modulation vs. diatonic circle-of-fifths progressions", questionCount: 7, skillIds: ["cs-38", "cs-39"] },
      { id: "m8-l4", order: 4, title: "Standard Jazz Harmonic Forms", subtitle: "Jazz Blues turnaround, Rhythm Changes bridge, Modal Vamp, and Minor Cycle", questionCount: 7, skillIds: ["cs-40"] },
    ],
  },
];

// ============================================================================
// 2. FORTY GRANULAR CORE SKILLS (NEETCODE PRACTICE VIEW CATALOG)
// ============================================================================

export const SKILL_TOPICS = [
  { id: "intervals-qualities", title: "Intervals & Chord Qualities", moduleId: "mod-1" },
  { id: "shells-cadences", title: "Shells, Guide Tones & Cadences", moduleId: "mod-2" },
  { id: "sixth-dim-drop2", title: "6th-Diminished & Drop-2 Voicings", moduleId: "mod-3" },
  { id: "dominants-subs", title: "Dominants, Subs & Turnarounds", moduleId: "mod-4" },
  { id: "extensions-ust", title: "Extensions, Alterations & USTs", moduleId: "mod-5" },
  { id: "modes-scales", title: "Jazz Modes, Melodic Minor & Scales", moduleId: "mod-6" },
  { id: "bebop-melody", title: "Bebop Lines, Enclosures & Parity", moduleId: "mod-7" },
  { id: "modern-voicings-forms", title: "Modern Voicings, Cycles & Forms", moduleId: "mod-8" },
];

export const CORE_SKILLS = [
  // Topic 1: Intervals & Chord Qualities
  { id: "cs-01", code: "01", topicId: "intervals-qualities", moduleId: "mod-1", difficulty: "Foundation", numDiff: 1, title: "Consonant Melodic Intervals (m3, M3, P4, P5, M6, P8)", symbols: "m3 · M3 · P4 · P5 · M6", generator: "interval_consonant" },
  { id: "cs-02", code: "02", topicId: "intervals-qualities", moduleId: "mod-1", difficulty: "Foundation", numDiff: 1, title: "Harmonic Dyads & Guide Intervals", symbols: "M3 · m7 · M7 · ♯4/♭5", generator: "interval_harmonic" },
  { id: "cs-03", code: "03", topicId: "intervals-qualities", moduleId: "mod-1", difficulty: "Intermediate", numDiff: 2, title: "Chromatic & Tension Intervals (m2/♭9, M2/9, ♯4/♭5, m6/♭13, M7)", symbols: "m2 · M2 · ♯4/♭5 · m6 · M7", generator: "interval_chromatic" },
  { id: "cs-04", code: "04", topicId: "intervals-qualities", moduleId: "mod-1", difficulty: "Foundation", numDiff: 1, title: "Triads & 6th Chords (Maj, Min, Dim, Aug, 6, m6)", symbols: "Maj · m · ° · + · 6 · m6", generator: "chord_triads_sixths" },
  { id: "cs-05", code: "05", topicId: "intervals-qualities", moduleId: "mod-1", difficulty: "Foundation", numDiff: 1, title: "Core Five 7th Qualities (maj7, 7, m7, m7♭5, °7)", symbols: "maj7 · 7 · m7 · m7♭5 · °7", generator: "chord_five_sevenths" },
  { id: "cs-06", code: "06", topicId: "intervals-qualities", moduleId: "mod-1", difficulty: "Intermediate", numDiff: 2, title: "Minor-Family Shades: m7 vs. m6 vs. m(maj7) vs. m7♭5", symbols: "m7 · m6 · m(maj7) · m7♭5", generator: "chord_minor_shades" },

  // Topic 2: Shells, Guide Tones & Cadences
  { id: "cs-07", code: "07", topicId: "shells-cadences", moduleId: "mod-2", difficulty: "Foundation", numDiff: 1, title: "Bud Powell 3-Note Shells: 1–3–7 vs. 1–7–3", symbols: "1–3–7 · 1–7–3", generator: "shell_inversion" },
  { id: "cs-08", code: "08", topicId: "shells-cadences", moduleId: "mod-2", difficulty: "Foundation", numDiff: 1, title: "Guide-Tone Resolution Tracking (7th → 3rd)", symbols: "♭7→3 · 3→♭7", generator: "guide_tone_resolution" },
  { id: "cs-09", code: "09", topicId: "shells-cadences", moduleId: "mod-2", difficulty: "Foundation", numDiff: 1, title: "Major ii7 – V7 – Imaj7 vs. Plagal / Deceptive Cadences", symbols: "ii7–V7–Imaj7 · IVmaj7 · vi7", generator: "cadence_major" },
  { id: "cs-10", code: "10", topicId: "shells-cadences", moduleId: "mod-2", difficulty: "Foundation", numDiff: 1, title: "Diatonic Chord Function in Key (Imaj7, ii7, iii7, IVmaj7, V7, vi7)", symbols: "Imaj7 · ii7 · iii7 · IVmaj7 · vi7", generator: "diatonic_function" },
  { id: "cs-11", code: "11", topicId: "shells-cadences", moduleId: "mod-2", difficulty: "Intermediate", numDiff: 2, title: "Major vs. Minor ii–V–I Cadences (iiø7 – V7(♭9) – im6)", symbols: "ii7–V7–I · iiø7–V7(♭9)–im6", generator: "cadence_major_vs_minor" },

  // Topic 3: 6th-Diminished & Drop-2 Voicings
  { id: "cs-12", code: "12", topicId: "sixth-dim-drop2", moduleId: "mod-3", difficulty: "Foundation", numDiff: 1, title: "6th-Diminished Scale Alternation: Tonic 6/m6 vs. Passing vii°7", symbols: "I6 · im6 · vii°7", generator: "sixth_dim_role" },
  { id: "cs-13", code: "13", topicId: "sixth-dim-drop2", moduleId: "mod-3", difficulty: "Intermediate", numDiff: 2, title: "Drop-2 Inversion & Top-Voice Degree Recognition", symbols: "Root · 1st · 2nd · 3rd Inv.", generator: "drop2_inversion" },
  { id: "cs-14", code: "14", topicId: "sixth-dim-drop2", moduleId: "mod-3", difficulty: "Intermediate", numDiff: 2, title: "Chromatic Passing Diminished Progressions (♯i°7, ♯ii°7, ♭iii°7)", symbols: "I–♯i°7–ii7 · iii7–♭iii°7–ii7", generator: "passing_dim_prog" },
  { id: "cs-15", code: "15", topicId: "sixth-dim-drop2", moduleId: "mod-3", difficulty: "Intermediate", numDiff: 2, title: "Major Tonic Displacements: 6 vs. maj7 vs. maj9 vs. maj7(♯11)", symbols: "6 · maj7 · maj9 · maj7(♯11)", generator: "major_tonic_borrows" },
  { id: "cs-16", code: "16", topicId: "sixth-dim-drop2", moduleId: "mod-3", difficulty: "Intermediate", numDiff: 2, title: "6th-Diminished Scale Family Ear (Major 6-Dim, Minor 6-Dim, Dom7-Dim)", symbols: "Maj6-Dim · Min6-Dim · Dom7-Dim", generator: "sixth_dim_family" },

  // Topic 4: Dominants, Subs & Turnarounds
  { id: "cs-17", code: "17", topicId: "dominants-subs", moduleId: "mod-4", difficulty: "Intermediate", numDiff: 2, title: "Symmetric °7 Parent & Related 7(♭9) Dominant Family", symbols: "V7 · ♭II7 · ♭VII7 · III7", generator: "dim_parent_family" },
  { id: "cs-18", code: "18", topicId: "dominants-subs", moduleId: "mod-4", difficulty: "Intermediate", numDiff: 2, title: "Tritone Substitution: ii7 – ♭II7 – Imaj7 vs. ii7 – V7 – Imaj7", symbols: "ii7–♭II7–Imaj7 · ii7–V7–Imaj7", generator: "tritone_sub_cadence" },
  { id: "cs-19", code: "19", topicId: "dominants-subs", moduleId: "mod-4", difficulty: "Intermediate", numDiff: 2, title: "Backdoor Dominant & Minor Plagal Cadences (iv6 / ♭VII7 → Imaj7)", symbols: "iv6–Imaj7 · iv7–♭VII7–Imaj7", generator: "backdoor_cadence" },
  { id: "cs-20", code: "20", topicId: "dominants-subs", moduleId: "mod-4", difficulty: "Intermediate", numDiff: 2, title: "Turnaround Variations (I–vi7–ii–V, I–VI7–ii–V, iii–♭iii°7–ii–V, ♯ivø7–VII7)", symbols: "I–VI7–ii7–V7 · ♯ivø7–VII7", generator: "turnaround_variants" },
  { id: "cs-21", code: "21", topicId: "dominants-subs", moduleId: "mod-4", difficulty: "Intermediate", numDiff: 2, title: "Secondary Dominants in Context (V7/ii, V7/V, V7/IV, V7/vi)", symbols: "V7/ii · V7/V · V7/IV · V7/vi", generator: "secondary_dominants" },

  // Topic 5: Extensions, Alterations & USTs
  { id: "cs-22", code: "22", topicId: "extensions-ust", moduleId: "mod-5", difficulty: "Foundation", numDiff: 1, title: "Unaltered Dominant Extensions (7, 9, 13, 7sus4)", symbols: "7 · 9 · 13 · 7sus4", generator: "dom_natural_extensions" },
  { id: "cs-23", code: "23", topicId: "extensions-ust", moduleId: "mod-5", difficulty: "Intermediate", numDiff: 2, title: "Altered Dominant Single Tensions: 7(♭9) vs. 7(♯9) vs. 7(♯11) vs. 7(♭13)", symbols: "7(♭9) · 7(♯9) · 7(♯11) · 7(♭13)", generator: "dom_single_alterations" },
  { id: "cs-24", code: "24", topicId: "extensions-ust", moduleId: "mod-5", difficulty: "Advanced", numDiff: 3, title: "Compound Dominant Colors: 13(♭9) vs. 7(♯11) vs. 7alt vs. 13", symbols: "13(♭9) · 7(♯11) · 7alt · 13", generator: "dom_compound_colors" },
  { id: "cs-25", code: "25", topicId: "extensions-ust", moduleId: "mod-5", difficulty: "Advanced", numDiff: 3, title: "Major Upper-Structure Triads (UST II, UST ♭VI, UST ♭V, UST VI)", symbols: "UST II · UST ♭VI · UST ♭V · UST VI", generator: "ust_major" },
  { id: "cs-26", code: "26", topicId: "extensions-ust", moduleId: "mod-5", difficulty: "Advanced", numDiff: 3, title: "Minor & Mixed Upper-Structure Triads (UST ♭ii, UST ♯iv, UST v, UST ♭III)", symbols: "UST ♭ii · UST ♯iv · UST v · UST ♭III", generator: "ust_minor_mixed" },

  // Topic 6: Jazz Modes, Melodic Minor & Scales
  { id: "cs-27", code: "27", topicId: "modes-scales", moduleId: "mod-6", difficulty: "Foundation", numDiff: 1, title: "Diatonic Jazz Modes (Ionian, Dorian, Lydian, Mixolydian)", symbols: "Ionian · Dorian · Lydian · Mixolydian", generator: "scales_diatonic" },
  { id: "cs-28", code: "28", topicId: "modes-scales", moduleId: "mod-6", difficulty: "Intermediate", numDiff: 2, title: "Minor Scale Comparison: Dorian vs. Melodic Minor vs. Harmonic Minor", symbols: "Dorian · Mel. Min · Harm. Min", generator: "scales_minor_compare" },
  { id: "cs-29", code: "29", topicId: "modes-scales", moduleId: "mod-6", difficulty: "Advanced", numDiff: 3, title: "Melodic Minor Modes (Lydian Dominant, Altered, Locrian ♮2, Melodic Minor)", symbols: "Lyd. Dom · Altered · Locrian ♮2", generator: "scales_melodic_minor_modes" },
  { id: "cs-30", code: "30", topicId: "modes-scales", moduleId: "mod-6", difficulty: "Intermediate", numDiff: 2, title: "Symmetric Scales: Half-Whole Dim vs. Whole-Half Dim vs. Whole-Tone", symbols: "H-W Dim · W-H Dim · Whole-Tone", generator: "scales_symmetric" },
  { id: "cs-31", code: "31", topicId: "modes-scales", moduleId: "mod-6", difficulty: "Intermediate", numDiff: 2, title: "Bebop Scale Recognition (Major Bebop, Dominant Bebop, Mixolydian, Ionian)", symbols: "Maj Bebop · Dom Bebop", generator: "scales_bebop" },

  // Topic 7: Bebop Lines, Enclosures & Parity
  { id: "cs-32", code: "32", topicId: "bebop-melody", moduleId: "mod-7", difficulty: "Intermediate", numDiff: 2, title: "Target Approach & Enclosure Types (Chromatic, Diatonic, Double-Chromatic, Enclosure)", symbols: "Chrom · Diat · Dbl-Chrom · Encl.", generator: "melody_enclosures" },
  { id: "cs-33", code: "33", topicId: "bebop-melody", moduleId: "mod-7", difficulty: "Advanced", numDiff: 3, title: "Bebop Descending Chromatic Passing-Tone Parity", symbols: "0 · 1 · 2 · 3 Chromatic Steps", generator: "melody_bebop_parity" },
  { id: "cs-34", code: "34", topicId: "bebop-melody", moduleId: "mod-7", difficulty: "Intermediate", numDiff: 2, title: "Canonical Jazz Cells (1–2–3–5, 3–5–7–♭9 → 3, 5–4–3–2 Enclosure, Guide Line)", symbols: "1–2–3–5 · 3–5–7–♭9 · 5–4–3–2", generator: "melody_bebop_cells" },
  { id: "cs-35", code: "35", topicId: "bebop-melody", moduleId: "mod-7", difficulty: "Advanced", numDiff: 3, title: "Four-Note to Six-Note Melodic Degree Dictation", symbols: "Scale-Degree Dictation", generator: "melody_degree_dictation" },

  // Topic 8: Modern Voicings, Cycles & Forms
  { id: "cs-36", code: "36", topicId: "modern-voicings-forms", moduleId: "mod-8", difficulty: "Intermediate", numDiff: 2, title: "Bill Evans Rootless Voicings: Type A (3–5–7–9) vs. Type B (7–9–3–5)", symbols: "Type A · Type B", generator: "voicing_rootless_ab" },
  { id: "cs-37", code: "37", topicId: "modern-voicings-forms", moduleId: "mod-8", difficulty: "Advanced", numDiff: 3, title: "Voicing Architecture Ear (Shell vs. Drop-2 vs. Rootless vs. Quartal)", symbols: "Shell · Drop-2 · Rootless · Quartal", generator: "voicing_texture_compare" },
  { id: "cs-38", code: "38", topicId: "modern-voicings-forms", moduleId: "mod-8", difficulty: "Advanced", numDiff: 3, title: "Augmented Symmetry & Major-Thirds Tonic Cycles", symbols: "Imaj7 · ♭VImaj7 · IIImaj7", generator: "augmented_major_thirds" },
  { id: "cs-39", code: "39", topicId: "modern-voicings-forms", moduleId: "mod-8", difficulty: "Advanced", numDiff: 3, title: "Coltrane Matrix Substitution vs. Standard ii–V–I", symbols: "Imaj7–♭III7–♭VImaj7–VII7", generator: "coltrane_matrix" },
  { id: "cs-40", code: "40", topicId: "modern-voicings-forms", moduleId: "mod-8", difficulty: "Intermediate", numDiff: 2, title: "Standard Jazz Form Excerpts (Jazz Blues, Rhythm Bridge, Minor Cycle, Modal Vamp)", symbols: "Blues · Rhythm Bridge · Modal", generator: "standard_form_excerpts" },
];

export function getModuleById(moduleId) {
  return ROADMAP_MODULES.find((m) => m.id === moduleId) || ROADMAP_MODULES[0];
}

export function getSkillById(skillId) {
  return CORE_SKILLS.find((s) => s.id === skillId) || CORE_SKILLS[0];
}

// ============================================================================
// 3. QUESTION GENERATION HELPERS
// ============================================================================

function chordEvent(onsetBeats, durationBeats, pitches, velocity = 0.78, arpeggiateMs = 0) {
  return {
    kind: "chord",
    onsetBeats,
    durationBeats,
    pitches,
    velocity,
    arpeggiateMs,
  };
}

function melodyEvents(startBeat, stepBeats, pitches, velocity = 0.8) {
  return pitches.map((p, idx) => ({
    kind: "note",
    onsetBeats: startBeat + idx * stepBeats,
    durationBeats: stepBeats * 0.92,
    pitches: [p],
    velocity: idx % 2 === 0 ? velocity : velocity * 0.88,
  }));
}

function tonicAnchorEvents(keyObj, mode = "major") {
  const qual = mode === "minor" ? "m6" : "maj7";
  const v = buildJazzVoicing(keyObj, qual, "shell_a", { preferFlats: keyObj.preferFlats });
  return [chordEvent(0, 1.8, v.all, 0.65, 18)];
}

function tonicAnchorBar(keyObj, mode = "major") {
  const qual = mode === "minor" ? "m6" : "maj7";
  const v = buildJazzVoicing(keyObj, qual, "shell_a", { preferFlats: keyObj.preferFlats });
  return {
    barNumber: 1,
    chordSymbol: formatChordSymbol(keyObj, qual),
    romanLabel: mode === "minor" ? "im6 (Anchor)" : "Imaj7 (Anchor)",
    bassPitches: v.bass ? [v.bass] : [],
    trebleChords: [v.voices],
    melodyNotes: [],
    maskedBeforeAnswer: false,
  };
}

function singleChordClaspSpec(label, keyObj, rootSpc, qualityId, bpm = 104, mode = "major") {
  const q = CHORD_QUALITIES[qualityId] || CHORD_QUALITIES.maj7;
  return {
    label,
    tonic: { step: STEP_LETTERS_LOOKUP(keyObj.step), alter: keyObj.alter },
    mode,
    bpm,
    spans: [
      {
        root: { step: STEP_LETTERS_LOOKUP(keyObj.step), alter: keyObj.alter },
        quality: mode === "minor" ? "m6" : "maj7",
        beats: 4,
        func: mode === "minor" ? "im6" : "Imaj7",
      },
      {
        root: { step: STEP_LETTERS_LOOKUP(rootSpc.step), alter: rootSpc.alter },
        quality: q.claspQuality,
        extensions: q.claspExtensions || [],
        alterations: q.claspAlterations || [],
        beats: 4,
        func: formatChordSymbol(rootSpc, qualityId),
      },
    ],
  };
}

function progressionClaspSpec(label, keyObj, realized, bpm = 112, mode = "major") {
  return {
    label,
    tonic: { step: STEP_LETTERS_LOOKUP(keyObj.step), alter: keyObj.alter },
    mode,
    bpm,
    spans: realized.map((slice) => {
      const q = CHORD_QUALITIES[slice.quality] || CHORD_QUALITIES.maj7;
      return {
        root: { step: STEP_LETTERS_LOOKUP(slice.root.step), alter: slice.root.alter },
        quality: q.claspQuality,
        extensions: q.claspExtensions || [],
        alterations: q.claspAlterations || [],
        beats: Math.max(1, Math.round(slice.beats)),
        func: slice.roman,
      };
    }),
  };
}

function STEP_LETTERS_LOOKUP(stepIdx) {
  return ["C", "D", "E", "F", "G", "A", "B"][((stepIdx % 7) + 7) % 7];
}

// ============================================================================
// 4. DETERMINISTIC SKILL QUESTION GENERATORS
// ============================================================================

const PROGRESSION_BANKS = {
  cadence_major: [
    {
      id: "ii-V-I",
      symbol: "ii7 – V7 – Imaj7",
      subtitle: "Authentic Major ii–V–I Cadence",
      specs: [
        { roman: "ii7", dSteps: 1, semitones: 2, quality: "m7", beats: 2 },
        { roman: "V7", dSteps: 4, semitones: 7, quality: "7", beats: 2 },
        { roman: "Imaj7", dSteps: 0, semitones: 0, quality: "maj7", beats: 4 },
      ],
      standard: "Classic falling-fifth major cadence: the `♭7` of `ii7` resolves down a half-step to the `3rd` of `V7`, and the `♭7` of `V7` resolves down a half-step to the `3rd` of `Imaj7`.",
      barry: "`ii7` shares all 4 tones with `IV6` (`Subdominant Major 6th`). Moving into `V7` (born from `vii°7`) and `I6`/`Imaj7` connects subdominant, dominant-diminished, and tonic families smoothly.",
    },
    {
      id: "IV-V-I",
      symbol: "IVmaj7 – V7 – Imaj7",
      subtitle: "Subdominant Major7 to Authentic Cadence",
      specs: [
        { roman: "IVmaj7", dSteps: 3, semitones: 5, quality: "maj7", beats: 2 },
        { roman: "V7", dSteps: 4, semitones: 7, quality: "7", beats: 2 },
        { roman: "Imaj7", dSteps: 0, semitones: 0, quality: "maj7", beats: 4 },
      ],
      standard: "Opens on the bright major-7th subdominant `IVmaj7` (`4 – 6 – 1 – 3`) before stepping up in the bass to `V7` and resolving to `Imaj7`.",
      barry: "`IVmaj7` is a 1-note displacement (`6 → 7`, i.e. `D → E` in C) from `F6` (`ii7`), giving a brighter major-7th opening than `ii7`.",
    },
    {
      id: "ii-V-vi",
      symbol: "ii7 – V7 – vi7",
      subtitle: "Deceptive Resolution to Relative Minor (vi7)",
      specs: [
        { roman: "ii7", dSteps: 1, semitones: 2, quality: "m7", beats: 2 },
        { roman: "V7", dSteps: 4, semitones: 7, quality: "7", beats: 2 },
        { roman: "vi7", dSteps: 5, semitones: 9, quality: "m7", beats: 4 },
      ],
      standard: "Deceptive cadence: `V7`'s guide tones still resolve smoothly (`7 → 1`, `4 → 3`), while the bass steps up `5 → 6` into `vi7` (`Am7` = `C6/A`).",
      barry: "Because `vi7` (`Am7`) has the exact same 4 pitch classes as `I6` (`C6`), Barry Harris treats `I6` and `vi7` as the same tonic chord over different bass degrees!",
    },
    {
      id: "IV-iv6-I",
      symbol: "IVmaj7 – iv6 – Imaj7",
      subtitle: "Minor-Plagal Subdominant Cadence",
      specs: [
        { roman: "IVmaj7", dSteps: 3, semitones: 5, quality: "maj7", beats: 2 },
        { roman: "iv6", dSteps: 3, semitones: 5, quality: "m6", beats: 2 },
        { roman: "Imaj7", dSteps: 0, semitones: 0, quality: "maj7", beats: 4 },
      ],
      standard: "Modal-interchange plagal cadence: `6 → ♭6 → 5` inner line (`A → A♭ → G` in C) collapses gently into `Imaj7` without a `V7` bass leap.",
      barry: "Borrows `iv6` (`Fm6` — Barry's Minor 6th on the 4th), one of the central sources of warmth in ballads and Chopin-to-Evans voice leading.",
    },
  ],

  cadence_major_vs_minor: [
    {
      id: "min-ii-V-i",
      symbol: "iiø7 – V7(♭9) – im6",
      subtitle: "Minor ii–V–i Cadence to Tonic Minor 6th",
      mode: "minor",
      specs: [
        { roman: "iiø7", dSteps: 1, semitones: 2, quality: "m7b5", beats: 2 },
        { roman: "V7(♭9)", dSteps: 4, semitones: 7, quality: "7b9", beats: 2 },
        { roman: "im6", dSteps: 0, semitones: 0, quality: "m6", beats: 4 },
      ],
      standard: "Canonical jazz minor cadence: `iiø7` (`m7♭5`) introduces `♭6` of the minor key, `V7(♭9)` holds that `♭6` as `♭9` over the leading-tone tritone, resolving cleanly to `im6`.",
      barry: "`Dm7♭5` IS `Fm6/D` (`iv6`), and `G7(♭9)` IS `B°7/G` — resolving into `Cm6` (`C Minor 6th-Diminished` home chord).",
    },
    {
      id: "min-ii-Valt-immaj7",
      symbol: "iiø7 – V7alt – im(maj7)",
      subtitle: "Altered Minor Cadence to Minor-Major 7th",
      mode: "minor",
      specs: [
        { roman: "iiø7", dSteps: 1, semitones: 2, quality: "m7b5", beats: 2 },
        { roman: "V7alt", dSteps: 4, semitones: 7, quality: "7alt", beats: 2 },
        { roman: "im(maj7)", dSteps: 0, semitones: 0, quality: "m_maj7", beats: 4 },
      ],
      standard: "High-tension minor cadence: `V7alt` (`♯9, ♭13`) resolves into the dramatic `im(maj7)` tonic chord (`1 – ♭3 – 5 – ♮7`).",
      barry: "`G7alt` is `A♭m6/G` ('Tritone's Minor'), and `Cm(maj7)` is a 1-note displacement (`6 → 7`) from `Cm6`.",
    },
    {
      id: "maj-ii-V-I",
      symbol: "ii7 – V7 – Imaj7",
      subtitle: "Unaltered Major ii–V–I Cadence",
      mode: "major",
      specs: [
        { roman: "ii7", dSteps: 1, semitones: 2, quality: "m7", beats: 2 },
        { roman: "V7", dSteps: 4, semitones: 7, quality: "7", beats: 2 },
        { roman: "Imaj7", dSteps: 0, semitones: 0, quality: "maj7", beats: 4 },
      ],
      standard: "Bright natural-5th `ii7` and unaltered `V7` resolving to `Imaj7` (`♮3` and `♮7`).",
      barry: "Pure diatonic major cadence (`F6/D → G7 → C6/Cmaj7`).",
    },
    {
      id: "borrowed-min-to-maj",
      symbol: "iiø7 – V7(♭9) – Imaj7",
      subtitle: "Minor-Borrowed iiø7–V7(♭9) to Picardy/Major Imaj7",
      mode: "major",
      specs: [
        { roman: "iiø7", dSteps: 1, semitones: 2, quality: "m7b5", beats: 2 },
        { roman: "V7(♭9)", dSteps: 4, semitones: 7, quality: "7b9", beats: 2 },
        { roman: "Imaj7", dSteps: 0, semitones: 0, quality: "maj7", beats: 4 },
      ],
      standard: "Modal mixture cadence common in standards (e.g. *What Is This Thing Called Love* / *Night and Day*): dark `iiø7 – V7(♭9)` brightening unexpectedly onto `Imaj7`!",
      barry: "Combines `iv6` (`Fm6/D`) and `vii°7` (`B°7/G`) before opening into `C Major 6th-Diminished`.",
    },
  ],

  passing_dim_prog: [
    {
      id: "asc-i-si-ii",
      symbol: "Imaj7 – ♯i°7 – ii7 – V7",
      subtitle: "Ascending Passing Diminished (I → ♯i°7 → ii7)",
      specs: [
        { roman: "Imaj7", dSteps: 0, semitones: 0, quality: "maj7", beats: 2 },
        { roman: "♯i°7", dSteps: 0, semitones: 1, quality: "dim7", beats: 2, preferFlats: false },
        { roman: "ii7", dSteps: 1, semitones: 2, quality: "m7", beats: 2 },
        { roman: "V7", dSteps: 4, semitones: 7, quality: "7", beats: 2 },
      ],
      standard: "Chromatic bass climb `1 → ♯1 → 2`: `♯i°7` acts as `vii°7/ii` (rootless `VI7(♭9)`), pulling smoothly into `ii7`.",
      barry: "`C♯°7` shares the exact Diminished 7th parent of `A7(♭9)` (`V7/ii`), giving chromatic bass motion with minimal upper-voice movement.",
    },
    {
      id: "asc-ii-sii-iii",
      symbol: "Imaj7 – ii7 – ♯ii°7 – iii7",
      subtitle: "Stepwise Ascent Through ♯ii°7 into iii7",
      specs: [
        { roman: "Imaj7", dSteps: 0, semitones: 0, quality: "maj7", beats: 2 },
        { roman: "ii7", dSteps: 1, semitones: 2, quality: "m7", beats: 2 },
        { roman: "♯ii°7", dSteps: 1, semitones: 3, quality: "dim7", beats: 2, preferFlats: false },
        { roman: "iii7", dSteps: 2, semitones: 4, quality: "m7", beats: 2 },
      ],
      standard: "Bass line walks chromatically `2 → ♯2 → 3` into `iii7` (`Em7` = first-inversion `Cmaj9` color).",
      barry: "`D♯°7` (`F♯°7`) connects `F6` (`Dm7`) upward into `G6/E` (`Em7`).",
    },
    {
      id: "desc-iii-biii-ii",
      symbol: "iii7 – ♭iii°7 – ii7 – V7",
      subtitle: "Descending Chromatic Passing °7 (iii7 → ♭iii°7 → ii7)",
      specs: [
        { roman: "iii7", dSteps: 2, semitones: 4, quality: "m7", beats: 2 },
        { roman: "♭iii°7", dSteps: 2, semitones: 3, quality: "dim7", beats: 2, preferFlats: true },
        { roman: "ii7", dSteps: 1, semitones: 2, quality: "m7", beats: 2 },
        { roman: "V7", dSteps: 4, semitones: 7, quality: "7", beats: 2 },
      ],
      standard: "Classic Rhythm-Changes / standard turnaround descent `3 → ♭3 → 2`: two voices of `♭iii°7` glide down by half-step into `ii7` while two hold as common tones.",
      barry: "`E♭°7` (`C°7`) shares common tones `C` and `A` with `Dm7`/`F6` while `E♭ → D` and `G♭ → F` resolve downward.",
    },
    {
      id: "common-tone-dim",
      symbol: "Imaj7 – ♯iv°7 – IV6 – V7",
      subtitle: "Raised-Fourth Diminished Neighbor",
      specs: [
        { roman: "Imaj7", dSteps: 0, semitones: 0, quality: "maj7", beats: 2 },
        { roman: "♯iv°7", dSteps: 3, semitones: 6, quality: "dim7", beats: 2, preferFlats: false },
        { roman: "IV6", dSteps: 3, semitones: 5, quality: "6", beats: 2 },
        { roman: "V7", dSteps: 4, semitones: 7, quality: "7", beats: 2 },
      ],
      standard: "Blues/gospel-tinged `♯iv°7` stepping down to `IV6` (or up to `I/5` & `V7`).",
      barry: "`F♯°7` (`C°7`) holds `C` and `A` invariant from `F6` while `F♯ → F` and `E♭ → D` relax into `IV6`.",
    },
  ],

  turnaround_variants: [
    {
      id: "diatonic-turn",
      symbol: "Imaj7 – vi7 – ii7 – V7",
      subtitle: "Diatonic Minor-vi Turnaround",
      specs: [
        { roman: "Imaj7", dSteps: 0, semitones: 0, quality: "maj7", beats: 2 },
        { roman: "vi7", dSteps: 5, semitones: 9, quality: "m7", beats: 2 },
        { roman: "ii7", dSteps: 1, semitones: 2, quality: "m7", beats: 2 },
        { roman: "V7", dSteps: 4, semitones: 7, quality: "7", beats: 2 },
      ],
      standard: "Purely diatonic turnaround with smooth `vi7` keeping degree `1` unraised before `ii7`.",
      barry: "`Imaj7` and `vi7` live in the exact same Major 6th-Diminished family before stepping to `IV6/2` (`ii7`).",
    },
    {
      id: "sec-dom-turn",
      symbol: "Imaj7 – VI7(♭9) – ii7 – V7",
      subtitle: "Secondary Dominant V7/ii Turnaround",
      specs: [
        { roman: "Imaj7", dSteps: 0, semitones: 0, quality: "maj7", beats: 2 },
        { roman: "VI7(♭9)", dSteps: 5, semitones: 9, quality: "7b9", beats: 2 },
        { roman: "ii7", dSteps: 1, semitones: 2, quality: "m7", beats: 2 },
        { roman: "V7", dSteps: 4, semitones: 7, quality: "7", beats: 2 },
      ],
      standard: "Raises the 3rd of `vi` (`1 → ♯1`) to create `VI7(♭9)` (`V7/ii`), driving strongly into `ii7`.",
      barry: "`VI7(♭9)` introduces the `♯i°7` diminished parent, pulling by half-step into `ii7` (`IV6`).",
    },
    {
      id: "tritone-turn",
      symbol: "Imaj7 – ♭III7 – ♭VImaj7 – ♭II7",
      subtitle: "Tadd Dameron / Tritone-Sub Turnaround",
      specs: [
        { roman: "Imaj7", dSteps: 0, semitones: 0, quality: "maj7", beats: 2 },
        { roman: "♭III7", dSteps: 2, semitones: 3, quality: "7", beats: 2, preferFlats: true },
        { roman: "♭VImaj7", dSteps: 5, semitones: 8, quality: "maj7", beats: 2, preferFlats: true },
        { roman: "♭II7", dSteps: 1, semitones: 1, quality: "7", beats: 2, preferFlats: true },
      ],
      standard: "Tadd Dameron (*Lady Bird*) turnaround replacing `VI7 – ii7 – V7` with tritone/modal-interchange cycle-of-fifths `♭III7 – ♭VImaj7 – ♭II7`.",
      barry: "`E♭7` is the tritone Brother of `A7`, and `D♭7` is the tritone Brother of `G7`, framing `A♭maj7` (`Fm7` / `iv` relative major!).",
    },
    {
      id: "stepdown-turn",
      symbol: "♯ivø7 – VII7(♭9) – iii7 – VI7(♭9)",
      subtitle: "High-Register ♯ivø7 – VII7 Step-Down Turnaround",
      specs: [
        { roman: "♯ivø7", dSteps: 3, semitones: 6, quality: "m7b5", beats: 2, preferFlats: false },
        { roman: "VII7(♭9)", dSteps: 6, semitones: 11, quality: "7b9", beats: 2 },
        { roman: "iii7", dSteps: 2, semitones: 4, quality: "m7", beats: 2 },
        { roman: "VI7(♭9)", dSteps: 5, semitones: 9, quality: "7b9", beats: 2 },
      ],
      standard: "Replaces `Imaj7` on beat 1 with `♯ivø7 – VII7(♭9)` (a minor `ii–V` of `iii7`), creating a continuous chain of falling fifths.",
      barry: "`F♯m7♭5` = `Am6/F♯` (Barry's Minor 6th on `vi`!), launching a seamless guide-tone descent.",
    },
  ],
};

function makeChoices(rng, items, correctId) {
  const shuffled = rng.shuffle(items);
  return {
    choices: shuffled,
    correctChoiceId: correctId,
  };
}

/**
 * Generate a complete, self-contained ear-training question for `skillId` at a deterministic `seed`.
 */
export function generateQuestionForSkill(skillId, seed, opts = {}) {
  const skill = getSkillById(skillId);
  const rng = createRng(mixSeed(seed));
  const diff = opts.difficulty || skill.numDiff || 1;
  const keyObj = pickKeyForDifficulty(diff, rng, opts.keyId || "adaptive");
  const gen = skill.generator;

  // 1. INTERVALS
  if (gen === "interval_consonant" || gen === "interval_harmonic" || gen === "interval_chromatic") {
    const poolIds =
      gen === "interval_consonant"
        ? ["m3", "M3", "P4", "P5", "M6", "P8"]
        : gen === "interval_harmonic"
          ? ["m3", "M3", "P5", "A4", "m7", "M7"]
          : ["m2", "M2", "A4", "m6", "m7", "M7"];
    const targetIvId = rng.pick(poolIds);
    const targetIv = INTERVALS[targetIvId];
    const rootP = makePitch(keyObj.step, keyObj.alter, 4);
    const topP = transposePitch(rootP, targetIv.dSteps, targetIv.semitones, keyObj.preferFlats);
    const isHarmonic = gen === "interval_harmonic";

    const distractorIds = rng.shuffle(poolIds.filter((id) => id !== targetIvId)).slice(0, 3);
    const candidateIds = [targetIvId, ...distractorIds];

    const anchor = tonicAnchorEvents(keyObj, "major");
    const buildIvEvents = (ivId) => {
      const iv = INTERVALS[ivId];
      const p2 = transposePitch(rootP, iv.dSteps, iv.semitones, keyObj.preferFlats);
      if (isHarmonic) {
        return [chordEvent(2.2, 2.2, [rootP, p2], 0.8, 0)];
      }
      return [
        chordEvent(2.2, 0.9, [rootP], 0.8, 0),
        chordEvent(3.2, 1.1, [p2], 0.82, 0),
        chordEvent(4.5, 1.5, [rootP, p2], 0.72, 0),
      ];
    };

    const rawChoices = candidateIds.map((ivId) => {
      const iv = INTERVALS[ivId];
      return {
        id: ivId,
        symbol: iv.short,
        subtitle: iv.name,
        previewEvents: [...anchor, ...buildIvEvents(ivId)],
      };
    });
    const { choices, correctChoiceId } = makeChoices(rng, rawChoices, targetIvId);

    return {
      id: `q-${skill.id}-${seed}`,
      skillId: skill.id,
      moduleId: skill.moduleId,
      topicTitle: skill.title,
      difficulty: diff,
      key: keyObj,
      bpm: 104,
      kind: "interval",
      promptTitle: isHarmonic
        ? `Identify the harmonic interval above ${formatPitch(rootP)}`
        : `Identify the ascending interval from ${formatPitch(rootP)}`,
      promptContext: `Key of ${keyObj.label} Major · Tonic Imaj7 anchor plays first, followed by the interval`,
      hint: "Sing the tonic root first, then measure whether the upper tone is a guide tone (3rd/7th), perfect pillar (4th/5th/8ve), or chromatic tension (♭9/♯11/♭13).",
      playbackPlan: {
        anchorEvents: anchor,
        targetEvents: buildIvEvents(targetIvId),
      },
      staffBars: [
        tonicAnchorBar(keyObj, "major"),
        {
          barNumber: 2,
          chordSymbol: `${formatPitchClass(keyObj)} + ${targetIv.short}`,
          romanLabel: `${targetIv.name} (${formatPitch(rootP)} → ${formatPitch(topP)})`,
          bassPitches: [],
          trebleChords: isHarmonic ? [[rootP, topP]] : [],
          melodyNotes: isHarmonic ? [] : [rootP, topP],
          maskedBeforeAnswer: true,
        },
      ],
      highlightPitches: [rootP, topP],
      guidePitches: [topP],
      claspProgression: singleChordClaspSpec(`${keyObj.label} Interval Study`, keyObj, keyObj, "maj7", 104),
      choices,
      correctChoiceId,
      standardExplanation: `From ${formatPitch(rootP)} up to ${formatPitch(topP)} spans ${targetIv.semitones} semitones (${targetIv.name}, chord degree ${targetIv.degree}).`,
      barryBridgeNote:
        targetIvId === "A4"
          ? "The tritone (`♯4/♭5`, 6 semitones) bisects the octave symmetrically and forms the active `3–♭7` engine inside every dominant 7th and diminished parent."
          : targetIvId === "M6"
            ? "The Major 6th (`M6`) is the defining consonance of `I6` and `im6` — the two tonic home chords of 6th-diminished harmony."
            : `Hearing ${targetIv.short} (${targetIv.degree}) relative to the tonic ${keyObj.label} anchors chord-tone vs. passing-diminished tension recognition.`,
    };
  }

  // 2. SINGLE CHORD QUALITIES & MINOR/MAJOR SHADES & NATURAL/ALTERED DOMINANTS
  if (
    [
      "chord_triads_sixths",
      "chord_five_sevenths",
      "chord_minor_shades",
      "major_tonic_borrows",
      "dom_natural_extensions",
      "dom_single_alterations",
      "dom_compound_colors",
    ].includes(gen)
  ) {
    const pools = {
      chord_triads_sixths: ["maj", "min", "dim", "aug", "6", "m6"],
      chord_five_sevenths: ["maj7", "7", "m7", "m7b5", "dim7"],
      chord_minor_shades: ["m7", "m6", "m_maj7", "m7b5"],
      major_tonic_borrows: ["6", "maj7", "maj9", "maj7s11"],
      dom_natural_extensions: ["7", "9", "13", "7sus4"],
      dom_single_alterations: ["7b9", "7s9", "7s11", "7b13"],
      dom_compound_colors: ["13", "13b9", "7s11", "7alt"],
    };
    const pool = pools[gen];
    const targetQ = rng.pick(pool);
    const isDomPool = gen.startsWith("dom_");
    const chordRoot = isDomPool
      ? transposeRoot(keyObj, 4, 7, keyObj.preferFlats) // V7 of the active key so tensions are heard in functional dominant context!
      : keyObj;
    const mode = gen === "chord_minor_shades" ? "minor" : "major";
    const style = [
      "chord_triads_sixths",
      "chord_five_sevenths",
      "major_tonic_borrows",
      "dom_natural_extensions",
      "dom_single_alterations",
    ].includes(gen)
      ? "close"
      : "rootless_a";

    const buildQVoicing = (qId) =>
      buildJazzVoicing(chordRoot, qId, style, { withBass: true, preferFlats: keyObj.preferFlats });

    const targetV = buildQVoicing(targetQ);
    const anchor = tonicAnchorEvents(keyObj, mode);
    const distractors = rng.shuffle(pool.filter((q) => q !== targetQ)).slice(0, 3);
    const candidateQs = [targetQ, ...distractors];

    const rawChoices = candidateQs.map((qId) => {
      const qInfo = CHORD_QUALITIES[qId];
      const sym = formatChordSymbol(chordRoot, qId);
      const v = buildQVoicing(qId);
      return {
        id: qId,
        symbol: sym,
        subtitle: qInfo.fullName,
        visual: {
          kind: "scale_badges",
          tokens: qInfo.tones.map((t) => ({
            text: INTERVALS[t].degree,
            altered: /[♭♯°𝄫]/.test(INTERVALS[t].degree),
          })),
        },
        previewEvents: [...anchor, chordEvent(2.3, 2.5, v.all, 0.8, 16)],
      };
    });
    const { choices, correctChoiceId } = makeChoices(rng, rawChoices, targetQ);
    const qMeta = CHORD_QUALITIES[targetQ];
    const targetSym = formatChordSymbol(chordRoot, targetQ);

    return {
      id: `q-${skill.id}-${seed}`,
      skillId: skill.id,
      moduleId: skill.moduleId,
      topicTitle: skill.title,
      difficulty: diff,
      key: keyObj,
      bpm: 102,
      kind: "chord_quality",
      promptTitle: isDomPool
        ? `Identify the dominant chord quality & extension built on V (${formatPitchClass(chordRoot)})`
        : `Identify the chord quality built on ${formatPitchClass(chordRoot)}`,
      promptContext: `Key of ${keyObj.label} ${mode === "minor" ? "Minor" : "Major"} · Tonic anchor precedes target sonority`,
      hint: isDomPool
        ? "First check whether the 3rd is suspended (`7sus4`) or active (`3–♭7` tritone), then listen to the upper color: warm natural `9/13`, dark `♭9`, bluesy `♯9`, bright Lydian `♯11`, or biting `♭13`/`7alt`."
        : "Listen separately to the 3rd (`3` vs. `♭3`), the 5th (`5` vs. `♭5`/`♯5`), and the top color (`6`, `♭7`, `♮7`, or `°7`).",
      playbackPlan: {
        anchorEvents: anchor,
        targetEvents: [chordEvent(2.3, 2.6, targetV.all, 0.82, 16)],
      },
      staffBars: [
        tonicAnchorBar(keyObj, mode),
        {
          barNumber: 2,
          chordSymbol: targetSym,
          romanLabel: `${qMeta.fullName} (${targetV.voices.map(formatPitch).join(" ")})`,
          bassPitches: targetV.bass ? [targetV.bass] : [],
          trebleChords: [targetV.voices],
          melodyNotes: [],
          maskedBeforeAnswer: true,
        },
      ],
      highlightPitches: targetV.all,
      guidePitches: targetV.voices.slice(0, 2),
      claspProgression: singleChordClaspSpec(`${targetSym} Ear Drill`, keyObj, chordRoot, targetQ, 102, mode),
      choices,
      correctChoiceId,
      standardExplanation: `${targetSym} (${qMeta.fullName}) is voiced here as [${targetV.all.map(formatPitch).join(" – ")}] with formula (${qMeta.tones.map((t) => INTERVALS[t].degree).join(" – ")}).`,
      barryBridgeNote: qMeta.barryNote,
    };
  }

  // 3. SHELLS & VOICING ARCHITECTURES (cs-07, cs-13, cs-36, cs-37)
  if (["shell_inversion", "drop2_inversion", "voicing_rootless_ab", "voicing_texture_compare"].includes(gen)) {
    const qual = rng.pick(["maj7", "7", "m7", "13"]);
    const chordRoot = qual === "7" || qual === "13"
      ? transposeRoot(keyObj, 4, 7, keyObj.preferFlats)
      : qual === "m7"
        ? transposeRoot(keyObj, 1, 2, keyObj.preferFlats)
        : keyObj;
    const baseSym = formatChordSymbol(chordRoot, qual);
    const anchor = tonicAnchorEvents(keyObj, "major");

    let variants = [];
    let promptChordSym = baseSym;
    let promptChordRoot = chordRoot;
    let promptChordQual = qual;
    if (gen === "shell_inversion") {
      variants = [
        {
          id: "shell_137",
          symbol: "1 – 3 – 7 Shell",
          subtitle: `${baseSym} (3rd below 7th)`,
          visual: { kind: "stack", degrees: ["7", "3", "1"], sopranoIdx: 0 },
          v: buildJazzVoicing(chordRoot, qual, "shell_137", { preferFlats: keyObj.preferFlats }),
        },
        {
          id: "shell_173",
          symbol: "1 – 7 – 3 Shell",
          subtitle: `${baseSym} (7th below 10th/3rd)`,
          visual: { kind: "stack", degrees: ["3", "7", "1"], sopranoIdx: 0 },
          v: buildJazzVoicing(chordRoot, qual, "shell_173", { preferFlats: keyObj.preferFlats }),
        },
      ];
    } else if (gen === "drop2_inversion") {
      const qDrop = qual === "13" ? "7" : qual === "maj7" ? "6" : qual;
      const dSym = formatChordSymbol(chordRoot, qDrop);
      promptChordSym = dSym;
      promptChordQual = qDrop;
      const sevenLbl = qDrop === "6" ? "6" : qDrop === "7" ? "♭7" : "7";
      const thirdLbl = qDrop === "m7" ? "♭3" : "3";
      // Actual Drop-2 bottom-to-top for inv=0..3:
      //   inv 0: [5, 1, 3, 7/6]  -> top-to-bottom stack [7/6, 3, 1, 5]
      //   inv 1: [7/6, 3, 5, 1]  -> top-to-bottom stack [1, 5, 3, 7/6]
      //   inv 2: [1, 5, 7/6, 3]  -> top-to-bottom stack [3, 7/6, 5, 1]
      //   inv 3: [3, 7/6, 1, 5]  -> top-to-bottom stack [5, 1, 7/6, 3]
      const fifthNote = formatPitchClass(transposeRoot(chordRoot, 4, 7, keyObj.preferFlats));
      const sevenNote = formatPitchClass(transposeRoot(chordRoot, qDrop === "6" ? 5 : 6, qDrop === "6" ? 9 : 10, keyObj.preferFlats));
      const rootNote = formatPitchClass(chordRoot);
      const thirdNote = formatPitchClass(transposeRoot(chordRoot, 2, qDrop === "m7" ? 3 : 4, keyObj.preferFlats));
      variants = [
        {
          id: "inv0",
          symbol: `${dSym}/${fifthNote} (Drop-2 · ${sevenLbl} on top)`,
          subtitle: `Soprano ${sevenLbl} · Bass ${fifthNote}`,
          visual: { kind: "stack", degrees: [sevenLbl, thirdLbl, "1", "5"], sopranoIdx: 0 },
          v: buildJazzVoicing(chordRoot, qDrop, "drop2", { inversion: 0, preferFlats: keyObj.preferFlats }),
        },
        {
          id: "inv1",
          symbol: `${dSym}/${sevenNote} (Drop-2 · Root on top)`,
          subtitle: `Soprano 1 · Bass ${sevenNote}`,
          visual: { kind: "stack", degrees: ["1", "5", thirdLbl, sevenLbl], sopranoIdx: 0 },
          v: buildJazzVoicing(chordRoot, qDrop, "drop2", { inversion: 1, preferFlats: keyObj.preferFlats }),
        },
        {
          id: "inv2",
          symbol: `${dSym}/${rootNote} (Drop-2 · ${thirdLbl} on top)`,
          subtitle: `Soprano ${thirdLbl} · Bass ${rootNote}`,
          visual: { kind: "stack", degrees: [thirdLbl, sevenLbl, "5", "1"], sopranoIdx: 0 },
          v: buildJazzVoicing(chordRoot, qDrop, "drop2", { inversion: 2, preferFlats: keyObj.preferFlats }),
        },
        {
          id: "inv3",
          symbol: `${dSym}/${thirdNote} (Drop-2 · 5th on top)`,
          subtitle: `Soprano 5 · Bass ${thirdNote}`,
          visual: { kind: "stack", degrees: ["5", "1", sevenLbl, thirdLbl], sopranoIdx: 0 },
          v: buildJazzVoicing(chordRoot, qDrop, "drop2", { inversion: 3, preferFlats: keyObj.preferFlats }),
        },
      ];
    } else if (gen === "voicing_rootless_ab") {
      variants = [
        {
          id: "type_a",
          symbol: "Rootless Type A (3–5–7–9)",
          subtitle: `${baseSym} · 3rd on bottom, 9th in soprano`,
          visual: { kind: "stack", degrees: ["9", "7", "5", "3"], sopranoIdx: 0 },
          v: buildJazzVoicing(chordRoot, qual, "rootless_a", { withBass: false, preferFlats: keyObj.preferFlats }),
        },
        {
          id: "type_b",
          symbol: "Rootless Type B (7–9–3–5)",
          subtitle: `${baseSym} · 7th on bottom, 5th/13th in soprano`,
          visual: { kind: "stack", degrees: ["5", "3", "9", "7"], sopranoIdx: 0 },
          v: buildJazzVoicing(chordRoot, qual, "rootless_b", { withBass: false, preferFlats: keyObj.preferFlats }),
        },
      ];
    } else {
      const qTex = qual === "13" ? "m7" : qual;
      const tRoot = qTex === "m7" ? transposeRoot(keyObj, 1, 2, keyObj.preferFlats) : chordRoot;
      const tSym = formatChordSymbol(tRoot, qTex);
      promptChordSym = tSym;
      promptChordRoot = tRoot;
      promptChordQual = qTex;
      const qDegs = ["maj7", "6"].includes(qTex)
        ? ["5", "9", "6", "3", "1"]
        : ["7", "9", "13"].includes(qTex)
          ? ["9", "13", "3", "♭7", "1"]
          : ["5", "♭3", "♭7", "4", "1"];
      variants = [
        {
          id: "shell",
          symbol: "Bud Powell Shell (1–3–7)",
          subtitle: `${tSym} · Sparse 3-voice guide-tone frame`,
          visual: { kind: "stack", degrees: ["7", "3", "1"], sopranoIdx: 0 },
          v: buildJazzVoicing(tRoot, qTex, "shell_137", { preferFlats: keyObj.preferFlats }),
        },
        {
          id: "drop2",
          symbol: "Drop-2 Four-Way Spread",
          subtitle: `${tSym} · Open 4-voice block spacing`,
          visual: { kind: "stack", degrees: ["3", "7", "5", "1"], sopranoIdx: 0 },
          v: buildJazzVoicing(tRoot, qTex, "drop2", { inversion: 2, withBass: true, preferFlats: keyObj.preferFlats }),
        },
        {
          id: "rootless",
          symbol: "Bill Evans Rootless Type A",
          subtitle: `${tSym} · Compact 3–5–7–9 stack`,
          visual: { kind: "stack", degrees: ["9", "7", "5", "3"], sopranoIdx: 0 },
          v: buildJazzVoicing(tRoot, qTex, "rootless_a", { withBass: true, preferFlats: keyObj.preferFlats }),
        },
        {
          id: "quartal",
          symbol: "Quartal Voicing (4ths Stack)",
          subtitle: `${tSym} · Open fourths architecture`,
          visual: { kind: "stack", degrees: qDegs, sopranoIdx: 0 },
          v: buildJazzVoicing(tRoot, qTex, "quartal", { preferFlats: keyObj.preferFlats }),
        },
      ];
    }

    const picked = rng.pick(variants);
    const rawChoices = variants.map((item) => ({
      id: item.id,
      symbol: item.symbol,
      subtitle: item.subtitle,
      visual: item.visual,
      previewEvents: [...anchor, chordEvent(2.2, 2.5, item.v.all, 0.8, 18)],
    }));
    const { choices, correctChoiceId } = makeChoices(rng, rawChoices, picked.id);

    return {
      id: `q-${skill.id}-${seed}`,
      skillId: skill.id,
      moduleId: skill.moduleId,
      topicTitle: skill.title,
      difficulty: diff,
      key: keyObj,
      bpm: 100,
      kind: "voicing",
      promptTitle: `Identify the voicing architecture / inversion heard on ${promptChordSym}`,
      promptContext: `Key of ${keyObj.label} Major · Listen to both vertical spacing and the highest (soprano) chord degree`,
      hint: "Focus first on the top melody degree (is the soprano the Root, 3rd, 5th/13th, 7th, or 9th?) and whether adjacent inner voices form a crunchy 2nd (Rootless), open 4ths (Quartal), or wide 10th shell.",
      playbackPlan: {
        anchorEvents: anchor,
        targetEvents: [chordEvent(2.2, 2.6, picked.v.all, 0.82, 18)],
      },
      staffBars: [
        tonicAnchorBar(keyObj, "major"),
        {
          barNumber: 2,
          chordSymbol: promptChordSym,
          romanLabel: `${picked.symbol} [${picked.v.all.map(formatPitch).join(" ")}]`,
          bassPitches: picked.v.bass ? [picked.v.bass] : [],
          trebleChords: [picked.v.voices],
          melodyNotes: [],
          maskedBeforeAnswer: true,
        },
      ],
      highlightPitches: picked.v.all,
      guidePitches: [picked.v.voices[picked.v.voices.length - 1]],
      claspProgression: singleChordClaspSpec(`${promptChordSym} Voicing Drill`, keyObj, promptChordRoot, promptChordQual, 100),
      choices,
      correctChoiceId,
      standardExplanation: `${picked.symbol} voices ${promptChordSym} from low to high as [${picked.v.all.map(formatPitch).join(" – ")}] (${picked.v.roleFormula}).`,
      barryBridgeNote: "In 6th-diminished piano and guitar arranging, tracking the soprano melody degree automatically determines which of the 4 Drop-2 inversions sits underneath.",
    };
  }

  // 4. SIXTH-DIMINISHED ALTERNATION & FAMILY (cs-12, cs-16)
  if (gen === "sixth_dim_role" || gen === "sixth_dim_family") {
    if (gen === "sixth_dim_role") {
      const famId = rng.pick(["major6", "minor6"]);
      const stepIdx = rng.nextU32() % 8;
      const stepInfo = buildSixthDimDrop2Step(keyObj, famId, stepIdx);
      const mode = famId === "minor6" ? "minor" : "major";
      const anchor = tonicAnchorEvents(keyObj, mode);
      const tonicStep = buildSixthDimDrop2Step(keyObj, famId, 0);
      const dimStep = buildSixthDimDrop2Step(keyObj, famId, 1);

      const rawChoices = [
        {
          id: "tonic_chord",
          symbol: `${stepInfo.tonicSymbol} (Tonic 6th Inversion)`,
          subtitle: `Stable tonic 6th chord (scale degrees 1, 3, 5, 6)`,
          previewEvents: [...anchor, chordEvent(2.2, 2.4, tonicStep.voices, 0.8, 16)],
        },
        {
          id: "passing_dim7",
          symbol: `${stepInfo.dimSymbol} (Passing vii°7 Inversion)`,
          subtitle: `Active leading-tone diminished 7th (2, 4, ♭6, 7)`,
          previewEvents: [...anchor, chordEvent(2.2, 2.4, dimStep.voices, 0.8, 16)],
        },
      ];
      const { choices, correctChoiceId } = makeChoices(rng, rawChoices, stepInfo.role);

      return {
        id: `q-${skill.id}-${seed}`,
        skillId: skill.id,
        moduleId: skill.moduleId,
        topicTitle: skill.title,
        difficulty: diff,
        key: keyObj,
        bpm: 104,
        kind: "voicing",
        promptTitle: `In ${keyObj.label} ${famId === "minor6" ? "Minor" : "Major"}, is this Drop-2 chord a Tonic 6th (${stepInfo.tonicSymbol}) or Passing Diminished (${stepInfo.dimSymbol})?`,
        promptContext: `Degree ${stepInfo.topDegree} in soprano · Step ${stepInfo.stepNumber} of 8 in ${SIXTH_DIM_FAMILIES[famId].standardName}`,
        hint: "Tonic `6` / `m6` inversions contain the asymmetric Major 6th / Perfect 5th stability; `vii°7` inversions are symmetrically stacked minor 3rds + tritone pulling toward the tonic.",
        playbackPlan: {
          anchorEvents: anchor,
          targetEvents: [chordEvent(2.2, 2.4, stepInfo.voices, 0.82, 14)],
        },
        staffBars: [
          tonicAnchorBar(keyObj, mode),
          {
            barNumber: 2,
            chordSymbol: stepInfo.standardSymbol,
            romanLabel: `Step ${stepInfo.stepNumber} (${stepInfo.isDiminished ? "vii°7 Passing" : "Tonic 6th"}, soprano ${stepInfo.topDegree})`,
            bassPitches: [stepInfo.voices[0]],
            trebleChords: [stepInfo.voices.slice(1)],
            melodyNotes: [],
            maskedBeforeAnswer: true,
          },
        ],
        highlightPitches: stepInfo.voices,
        guidePitches: [stepInfo.topPitch],
        claspProgression: singleChordClaspSpec(`${stepInfo.standardSymbol} 6th-Dim Step`, keyObj, keyObj, stepInfo.isDiminished ? "dim7" : (famId === "minor6" ? "m6" : "6"), 104, mode),
        choices,
        correctChoiceId,
        standardExplanation: `This Drop-2 chord is ${stepInfo.standardSymbol} [${stepInfo.voices.map(formatPitch).join(" – ")}] with scale degree ${stepInfo.topDegree} (${formatPitch(stepInfo.topPitch)}) in the soprano.`,
        barryBridgeNote: `Every 8-note 6th-Diminished scale strictly alternates Tonic (${stepInfo.tonicSymbol} on degrees 1, 3, 5, 6) and Passing Diminished (${stepInfo.dimSymbol} on degrees 2, 4, ♭6, 7).`,
      };
    }

    // sixth_dim_family: play ascending 4-chord harmonized Drop-2 climb (steps 0..3) of Major 6-Dim, Minor 6-Dim, Harmonic Minor 7-Dim, or Dom7-Dim!
    const famPool = ["major6", "minor6", "harmonic_minor6", "dom7"];
    const pickedFam = rng.pick(famPool);
    const buildClimb = (fId) => {
      const steps = [0, 1, 2, 3].map((s) => buildSixthDimDrop2Step(keyObj, fId, s));
      return steps.map((st, idx) => chordEvent(0.2 + idx * 1.15, 1.05, st.voices, 0.78, 10));
    };
    const stepsTarget = [0, 1, 2, 3].map((s) => buildSixthDimDrop2Step(keyObj, pickedFam, s));
    const labels = {
      major6: [`${keyObj.label}6 ↔ vii°7`, "Major 6th Diminished (1–2–3–4–5–♭6–6–7)"],
      minor6: [`${keyObj.label}m6 ↔ vii°7`, "Minor 6th Diminished (1–2–♭3–4–5–♭6–6–7)"],
      harmonic_minor6: [`${keyObj.label}m7 ↔ vii°7`, "Harmonic Minor 7th Diminished (1–2–♭3–4–5–♭6–♭7–7)"],
      dom7: [`${keyObj.label}7 ↔ vii°7`, "Dominant 7th Diminished (1–2–3–4–5–♭6–♭7–7)"],
    };
    const rawChoices = famPool.map((fId) => {
      const steps = [0, 1, 2, 3].map((s) => buildSixthDimDrop2Step(keyObj, fId, s));
      return {
        id: fId,
        symbol: labels[fId][0],
        subtitle: labels[fId][1],
        visual: {
          kind: "leadsheet",
          chords: steps.map((st, idx) => ({
            symbol: st.standardSymbol,
            roman: `deg ${idx + 1}`,
          })),
        },
        previewEvents: buildClimb(fId),
      };
    });
    const { choices, correctChoiceId } = makeChoices(rng, rawChoices, pickedFam);

    return {
      id: `q-${skill.id}-${seed}`,
      skillId: skill.id,
      moduleId: skill.moduleId,
      topicTitle: skill.title,
      difficulty: diff,
      key: keyObj,
      bpm: 108,
      kind: "progression",
      promptTitle: `Identify the harmonized 8-note chord-scale family heard in Drop-2 voicings`,
      promptContext: `Root ${keyObj.label} · Four consecutive ascending scale degrees harmonized in Drop-2`,
      hint: "Listen to the tonic chords on steps 1 & 3: Major 6th (`3, 6`), Minor 6th (`♭3, 6`), Minor 7th (`♭3, ♭7`), or Dominant 7th (`3, ♭7`) alternating with `vii°7` on steps 2 & 4.",
      playbackPlan: {
        anchorEvents: [],
        targetEvents: buildClimb(pickedFam),
      },
      staffBars: stepsTarget.map((st, idx) => ({
        barNumber: idx + 1,
        chordSymbol: st.standardSymbol,
        romanLabel: `Step ${idx + 1} (top ${st.topDegree})`,
        bassPitches: [st.voices[0]],
        trebleChords: [st.voices.slice(1)],
        melodyNotes: [],
        maskedBeforeAnswer: true,
      })),
      highlightPitches: stepsTarget[0].voices,
      guidePitches: [stepsTarget[0].topPitch],
      claspProgression: singleChordClaspSpec(`${keyObj.label} 6th-Dim Climb`, keyObj, keyObj, SIXTH_DIM_FAMILIES[pickedFam].tonicQuality, 108),
      choices,
      correctChoiceId,
      standardExplanation: `You heard the first 4 harmonized Drop-2 chords of ${keyObj.label} ${labels[pickedFam][1]}: ${stepsTarget.map((s) => s.standardSymbol).join(" → ")}.`,
      barryBridgeNote: "Harmonizing every step of an 8-note 6th-Diminished scale creates breathing parallel/contrary block-chord motion used by Barry Harris, George Shearing, and Wes Montgomery.",
    };
  }

  // 5. UPPER STRUCTURE TRIADS (cs-25, cs-26)
  if (gen === "ust_major" || gen === "ust_minor_mixed") {
    const domRoot = transposeRoot(keyObj, 4, 7, keyObj.preferFlats); // V7 of key
    const poolIds = gen === "ust_major"
      ? ["UST_II", "UST_bVI", "UST_bV", "UST_VI"]
      : ["UST_bii", "UST_siv_min", "UST_v", "UST_bIII"];
    const pickedId = rng.pick(poolIds);
    const targetUst = buildUpperStructureVoicing(domRoot, pickedId, keyObj.preferFlats);
    const anchor = tonicAnchorEvents(keyObj, "major");

    const rawChoices = poolIds.map((uId) => {
      const built = buildUpperStructureVoicing(domRoot, uId, keyObj.preferFlats);
      const ustShort = built.ust.ustLabel.split(" (")[0];
      return {
        id: uId,
        symbol: `${built.slashSymbol} (${ustShort})`,
        subtitle: `Yields ${formatPitchClass(domRoot)}${built.ust.resultQuality} · ${built.ust.tensions}`,
        visual: {
          kind: "polychord",
          top: built.triadSymbol,
          bottom: built.domSymbol,
          tag: ustShort,
          result: `${formatPitchClass(domRoot)}${built.ust.resultQuality}`,
        },
        previewEvents: [...anchor, chordEvent(2.2, 2.6, built.all, 0.8, 20)],
      };
    });
    const { choices, correctChoiceId } = makeChoices(rng, rawChoices, pickedId);

    return {
      id: `q-${skill.id}-${seed}`,
      skillId: skill.id,
      moduleId: skill.moduleId,
      topicTitle: skill.title,
      difficulty: diff,
      key: keyObj,
      bpm: 100,
      kind: "voicing",
      promptTitle: `Over a ${formatPitchClass(domRoot)}7 tritone shell, which Upper-Structure Triad is voiced in the right hand?`,
      promptContext: `Key of ${keyObj.label} Major (Dominant V7 = ${formatPitchClass(domRoot)}7) · L.H. plays root + 3–♭7 shell`,
      hint: "Listen to the bright major or dark minor triad floating in the upper register and identify its root interval above the dominant (`2` = bright Lydian 13♯11, `♭6` = altered ♯9/♭13, `6` = H-W 13♭9, `♭5` = tritone ♭9/♯11).",
      playbackPlan: {
        anchorEvents: anchor,
        targetEvents: [chordEvent(2.2, 2.6, targetUst.all, 0.82, 20)],
      },
      staffBars: [
        tonicAnchorBar(keyObj, "major"),
        {
          barNumber: 2,
          chordSymbol: targetUst.slashSymbol,
          romanLabel: `${targetUst.ust.ustLabel} → ${formatPitchClass(domRoot)}${targetUst.ust.resultQuality}`,
          bassPitches: [targetUst.bass, ...targetUst.shell],
          trebleChords: [targetUst.triadPitches],
          melodyNotes: [],
          maskedBeforeAnswer: true,
        },
      ],
      highlightPitches: targetUst.all,
      guidePitches: targetUst.triadPitches,
      claspProgression: singleChordClaspSpec(`${targetUst.slashSymbol} UST`, keyObj, domRoot, "7alt", 100),
      choices,
      correctChoiceId,
      standardExplanation: `${targetUst.slashSymbol} places [${targetUst.triadPitches.map(formatPitch).join(" – ")}] above the ${formatPitchClass(domRoot)}7 guide-tone shell [${targetUst.shell.map(formatPitch).join(" – ")}], producing ${formatPitchClass(domRoot)}${targetUst.ust.resultQuality} (${targetUst.ust.scaleSource}).`,
      barryBridgeNote: targetUst.ust.barrySource,
    };
  }

  // 6. PROGRESSIONS, CADENCES, SUBS, TURNAROUNDS, COLTRANE, FORMS
  if (
    [
      "guide_tone_resolution",
      "cadence_major",
      "diatonic_function",
      "cadence_major_vs_minor",
      "passing_dim_prog",
      "dim_parent_family",
      "tritone_sub_cadence",
      "backdoor_cadence",
      "turnaround_variants",
      "secondary_dominants",
      "augmented_major_thirds",
      "coltrane_matrix",
      "standard_form_excerpts",
    ].includes(gen)
  ) {
    let bank = PROGRESSION_BANKS[gen];

    if (gen === "guide_tone_resolution") {
      bank = [
        {
          id: "gt-ii-V-I",
          symbol: "ii7 → V7 → Imaj7 (♭7→3 Half-Step Chain)",
          subtitle: "Smooth alternating 7th-to-3rd guide-tone descent",
          voicingMode: "shell",
          specs: [
            { roman: "ii7", dSteps: 1, semitones: 2, quality: "m7", beats: 2 },
            { roman: "V7", dSteps: 4, semitones: 7, quality: "7", beats: 2 },
            { roman: "Imaj7", dSteps: 0, semitones: 0, quality: "maj7", beats: 4 },
          ],
          standard: "In `ii7 → V7 → Imaj7`, one guide voice holds as a common tone while the other steps down by half-step (`C → B`, then `F → E` in C major).",
          barry: "Minimal L1 voice-leading across `F6/D → G7 → Cmaj7`.",
        },
        {
          id: "gt-ii-bII-I",
          symbol: "ii7 → ♭II7 → Imaj7 (Chromatic Parallel Guide Tones)",
          subtitle: "Both guide tones slide down chromatically into Imaj7",
          voicingMode: "shell",
          specs: [
            { roman: "ii7", dSteps: 1, semitones: 2, quality: "m7", beats: 2 },
            { roman: "♭II7", dSteps: 1, semitones: 1, quality: "7", beats: 2, preferFlats: true },
            { roman: "Imaj7", dSteps: 0, semitones: 0, quality: "maj7", beats: 4 },
          ],
          standard: "Because `♭II7` shares the exact same tritone as `V7` (`3rd` and `♭7th` swapped!), the bass and shells glide chromatically `2 → ♭2 → 1`.",
          barry: "`G7` and `D♭7` are tritone Brothers born from the same `B°7` diminished parent.",
        },
        {
          id: "gt-iv-bVII-I",
          symbol: "iv7 → ♭VII7 → Imaj7 (Backdoor Guide Resolution)",
          subtitle: "♭3 & ♭7 of iv/♭VII step up by whole/half-step into 3 & 7 of Imaj7",
          voicingMode: "shell",
          specs: [
            { roman: "iv7", dSteps: 3, semitones: 5, quality: "m7", beats: 2 },
            { roman: "♭VII7", dSteps: 6, semitones: 10, quality: "7", beats: 2, preferFlats: true },
            { roman: "Imaj7", dSteps: 0, semitones: 0, quality: "maj7", beats: 4 },
          ],
          standard: "In the backdoor progression (`iv7 – ♭VII7 – Imaj7`), the `♭7` of `♭VII7` resolves down to `5`, while the `3` of `♭VII7` steps up to `3` of `Imaj7`.",
          barry: "`♭VII7` is the minor-third sibling of `V7` from the same `vii°7` diminished parent, sharing subdominant minor `iv6`.",
        },
      ];
    } else if (gen === "diatonic_function") {
      bank = [
        { id: "df-ii", symbol: "Imaj7 → ii7", subtitle: "Tonic to Supertonic Minor 7th", specs: [{ roman: "Imaj7", dSteps: 0, semitones: 0, quality: "maj7", beats: 2 }, { roman: "ii7", dSteps: 1, semitones: 2, quality: "m7", beats: 4 }], standard: "Steps up a whole-step from `Imaj7` to the Dorian subdominant `ii7`.", barry: "`ii7` is `IV6` (`F6/D`) — primary pre-dominant color." },
        { id: "df-iii", symbol: "Imaj7 → iii7", subtitle: "Tonic to Mediant Minor 7th", specs: [{ roman: "Imaj7", dSteps: 0, semitones: 0, quality: "maj7", beats: 2 }, { roman: "iii7", dSteps: 2, semitones: 4, quality: "m7", beats: 4 }], standard: "`iii7` shares 3 of 4 tones (`3, 5, 7`) with `Imaj7`, functioning as a rootless `Imaj9` tonic extension.", barry: "`Em7` = `G6/E` (Major 6th on the 5th, giving Lydian/maj9 color over `I`)." },
        { id: "df-IV", symbol: "Imaj7 → IVmaj7", subtitle: "Tonic to Subdominant Major 7th", specs: [{ roman: "Imaj7", dSteps: 0, semitones: 0, quality: "maj7", beats: 2 }, { roman: "IVmaj7", dSteps: 3, semitones: 5, quality: "maj7", beats: 4 }], standard: "Opens upward by a Perfect 4th in the bass to the warm subdominant `IVmaj7`.", barry: "`IVmaj7` is a 1-note displacement (`6 → 7`) of `IV6`." },
        { id: "df-vi", symbol: "Imaj7 → vi7", subtitle: "Tonic to Relative Minor 7th", specs: [{ roman: "Imaj7", dSteps: 0, semitones: 0, quality: "maj7", beats: 2 }, { roman: "vi7", dSteps: 5, semitones: 9, quality: "m7", beats: 4 }], standard: "Moves to the relative minor `vi7` (`1, 3, 5` held in common while `7 → 6`).", barry: "`vi7` (`Am7`) has the exact pitch classes of `I6` (`C6`)!" },
      ];
    } else if (gen === "dim_parent_family") {
      const fam = getDominantDimFamily( transposeRoot(keyObj, 4, 7, keyObj.preferFlats) );
      bank = [
        { id: "dp-V7", symbol: "V7(♭9) → Imaj7 (Authentic Dominant)", subtitle: "Resolves down a Perfect 5th into Imaj7", specs: [{ roman: "V7(♭9)", dSteps: 4, semitones: 7, quality: "7b9", beats: 3 }, { roman: "Imaj7", dSteps: 0, semitones: 0, quality: "maj7", beats: 4 }], standard: "Authentic `V7(♭9)` dominant resolving down a 5th to `Imaj7`.", barry: `Member 1 of the symmetric ${fam.standardLabel} dominant family.` },
        { id: "dp-bII7", symbol: "♭II7(♯11) → Imaj7 (Tritone Dominant)", subtitle: "Resolves down a half-step into Imaj7", specs: [{ roman: "♭II7(♯11)", dSteps: 1, semitones: 1, quality: "7s11", beats: 3, preferFlats: true }, { roman: "Imaj7", dSteps: 0, semitones: 0, quality: "maj7", beats: 4 }], standard: "Tritone-substituted dominant `♭II7` resolving down by half-step into `Imaj7`.", barry: `Tritone partner (6 semitones away from V7) derived by lowering the opposite note of ${fam.standardLabel}.` },
        { id: "dp-bVII7", symbol: "♭VII9 → Imaj7 (Backdoor Dominant)", subtitle: "Resolves up a whole-step into Imaj7", specs: [{ roman: "♭VII9", dSteps: 6, semitones: 10, quality: "9", beats: 3, preferFlats: true }, { roman: "Imaj7", dSteps: 0, semitones: 0, quality: "maj7", beats: 4 }], standard: "Backdoor dominant `♭VII9` resolving upward by whole-step into `Imaj7`.", barry: `Minor-third partner (+3 st from V7) derived from the same ${fam.standardLabel} diminished axis.` },
        { id: "dp-III7", symbol: "III7(♭9) → vi7 (Mediant / V7 of vi)", subtitle: "Fourth symmetric dominant pulling toward relative minor", specs: [{ roman: "III7(♭9)", dSteps: 2, semitones: 4, quality: "7b9", beats: 3 }, { roman: "vi7", dSteps: 5, semitones: 9, quality: "m7", beats: 4 }], standard: "Mediant dominant `III7(♭9)` (`V7/vi`) resolving into the relative minor `vi7` (`= I6`).", barry: `Fourth member (-3 st from V7) of the ${fam.standardLabel} family — resolving directly to \`vi7\` (\`I6\`)!` },
      ];
    } else if (gen === "tritone_sub_cadence") {
      bank = [
        { id: "ts-diat", symbol: "ii7 – V7 – Imaj7", subtitle: "Root motion by falling 5ths (2 → 5 → 1)", specs: [{ roman: "ii7", dSteps: 1, semitones: 2, quality: "m7", beats: 2 }, { roman: "V7", dSteps: 4, semitones: 7, quality: "7", beats: 2 }, { roman: "Imaj7", dSteps: 0, semitones: 0, quality: "maj7", beats: 4 }], standard: "Standard falling-fifth bass line `2 → 5 → 1` with unaltered `V7`.", barry: "Diatonic `F6/D → G7 → Cmaj7`." },
        { id: "ts-sub", symbol: "ii7 – ♭II7(♯11) – Imaj7", subtitle: "Chromatic bass descent (2 → ♭2 → 1)", specs: [{ roman: "ii7", dSteps: 1, semitones: 2, quality: "m7", beats: 2 }, { roman: "♭II7", dSteps: 1, semitones: 1, quality: "7s11", beats: 2, preferFlats: true }, { roman: "Imaj7", dSteps: 0, semitones: 0, quality: "maj7", beats: 4 }], standard: "Tritone substitution: `♭II7` preserves the exact `3–♭7` guide-tone tritone of `V7` while the bass glides chromatically `2 → ♭2 → 1`.", barry: "Swaps `V7` for its tritone partner from the same Diminished 7th parent (`G7 ↔ D♭7`)." },
        { id: "ts-alt", symbol: "ii7 – V7alt – Imaj7", subtitle: "Falling-5th bass with altered tensions (♯9, ♭13)", specs: [{ roman: "ii7", dSteps: 1, semitones: 2, quality: "m7", beats: 2 }, { roman: "V7alt", dSteps: 4, semitones: 7, quality: "7alt", beats: 2 }, { roman: "Imaj7", dSteps: 0, semitones: 0, quality: "maj7", beats: 4 }], standard: "Keeps `5` in the bass while voicing the upper structure of `♭II7`/`A♭m6` (`♯9, ♭13`) above `V7`!", barry: "`V7alt` = `A♭m6` over `G` bass ('Tritone's Minor') — the exact upper harmony of `D♭9(♯11)` over `G`!" },
        { id: "ts-dbl", symbol: "♭IIImaj7 – ♭II7 – Imaj7", subtitle: "Parallel chromatic / phrygian descent", specs: [{ roman: "♭IIImaj7", dSteps: 2, semitones: 3, quality: "maj7", beats: 2, preferFlats: true }, { roman: "♭II7", dSteps: 1, semitones: 1, quality: "7", beats: 2, preferFlats: true }, { roman: "Imaj7", dSteps: 0, semitones: 0, quality: "maj7", beats: 4 }], standard: "Modal-interchange `♭IIImaj7` stepping down through `♭II7` into `Imaj7` (*Tadd Dameron* / *Nardis* ending).", barry: "Borrows from the parallel minor (`Cm7` / `E♭6`) before resolving via tritone sub `D♭7`." },
      ];
    } else if (gen === "backdoor_cadence") {
      bank = [
        { id: "bd-backdoor", symbol: "iv7 – ♭VII9 – Imaj7", subtitle: "Backdoor ii–V into Imaj7", specs: [{ roman: "iv7", dSteps: 3, semitones: 5, quality: "m7", beats: 2 }, { roman: "♭VII9", dSteps: 6, semitones: 10, quality: "9", beats: 2, preferFlats: true }, { roman: "Imaj7", dSteps: 0, semitones: 0, quality: "maj7", beats: 4 }], standard: "The backdoor progression (`iv7 – ♭VII9 – Imaj7`, heard in *Lady Bird*, *Stella*, *There Will Never Be Another You*).", barry: "`Fm7` + `B♭9` (`Fm6/B♭`) = Barry's Minor 6th on the 4th resolving directly into `I6`/`Imaj7`." },
        { id: "bd-plagal", symbol: "IVmaj7 – iv6 – Imaj7", subtitle: "Major-to-Minor Subdominant Plagal Resolution", specs: [{ roman: "IVmaj7", dSteps: 3, semitones: 5, quality: "maj7", beats: 2 }, { roman: "iv6", dSteps: 3, semitones: 5, quality: "m6", beats: 2 }, { roman: "Imaj7", dSteps: 0, semitones: 0, quality: "maj7", beats: 4 }], standard: "Stationary `4` bass with inner chromatic line `6 → ♭6 → 5` into `Imaj7`.", barry: "Direct transition from `IV` major to `iv6` (`Minor 6th on 4`) into `I`." },
        { id: "bd-auth", symbol: "ii7 – V9 – Imaj7", subtitle: "Authentic Diatonic ii–V–I", specs: [{ roman: "ii7", dSteps: 1, semitones: 2, quality: "m7", beats: 2 }, { roman: "V9", dSteps: 4, semitones: 7, quality: "9", beats: 2 }, { roman: "Imaj7", dSteps: 0, semitones: 0, quality: "maj7", beats: 4 }], standard: "Authentic `V9 → Imaj7` cadence with leading-tone `7 → 1` resolution.", barry: "Uses `Dm6/G` (`V9`) instead of `Fm6/B♭` (`♭VII9`)." },
        { id: "bd-tritone", symbol: "iiø7 – ♭II7 – Imaj7", subtitle: "Minor-Borrowed iiø7 to Tritone Sub", specs: [{ roman: "iiø7", dSteps: 1, semitones: 2, quality: "m7b5", beats: 2 }, { roman: "♭II7", dSteps: 1, semitones: 1, quality: "7", beats: 2, preferFlats: true }, { roman: "Imaj7", dSteps: 0, semitones: 0, quality: "maj7", beats: 4 }], standard: "Shares `♭6` (`Fm6/D`) across `iiø7` and `♭II7` before stepping down a half-step into `Imaj7`.", barry: "Another path out of `Fm6` (`iv6`): `D` bass → `D♭` bass → `C` bass!" },
      ];
    } else if (gen === "secondary_dominants") {
      bank = [
        { id: "sec-V-of-ii", symbol: "Imaj7 – V7/ii – ii7 – V7", subtitle: "VI7 tonicizing ii7", specs: [{ roman: "Imaj7", dSteps: 0, semitones: 0, quality: "maj7", beats: 2 }, { roman: "V7/ii", dSteps: 5, semitones: 9, quality: "7b9", beats: 2 }, { roman: "ii7", dSteps: 1, semitones: 2, quality: "m7", beats: 2 }, { roman: "V7", dSteps: 4, semitones: 7, quality: "7", beats: 2 }], standard: "`V7/ii` (`VI7`) introduces `♯1` as a leading tone upward into `2` (`ii7`).", barry: "`A7(♭9)` uses the `C♯°7` diminished parent to pull into `Dm7` (`F6`)." },
        { id: "sec-V-of-V", symbol: "Imaj7 – V7/V – V7 – Imaj7", subtitle: "II7 (Double Dominant) tonicizing V7", specs: [{ roman: "Imaj7", dSteps: 0, semitones: 0, quality: "maj7", beats: 2 }, { roman: "V7/V", dSteps: 1, semitones: 2, quality: "7", beats: 2 }, { roman: "V7", dSteps: 4, semitones: 7, quality: "7", beats: 2 }, { roman: "Imaj7", dSteps: 0, semitones: 0, quality: "maj7", beats: 2 }], standard: "`V7/V` (`II7`, e.g. *Take the 'A' Train*) raises `4 → ♯4` before relaxing `♯4 → ♮4` (`♭7` of `V7`).", barry: "`D7` takes Lydian Dominant (`Am6/D`) before `Am6` drops a half-step to `A♭m6`/`Dm6` over `G7`." },
        { id: "sec-V-of-IV", symbol: "Imaj7 – V7/IV – IVmaj7 – iv6", subtitle: "I7 tonicizing Subdominant IVmaj7", specs: [{ roman: "Imaj7", dSteps: 0, semitones: 0, quality: "maj7", beats: 2 }, { roman: "V7/IV", dSteps: 0, semitones: 0, quality: "7", beats: 2 }, { roman: "IVmaj7", dSteps: 3, semitones: 5, quality: "maj7", beats: 2 }, { roman: "iv6", dSteps: 3, semitones: 5, quality: "m6", beats: 2 }], standard: "Tonic `7` lowers `♮7 → ♭7` to become `V7/IV`, pulling strongly into `IVmaj7` (bars 4–6 of standards & blues).", barry: "Shifts from `C Major 6th-Dim` to `C Dom7-Dim` (`Gm6/C`) leading into `F6`/`Fm6`." },
        { id: "sec-V-of-vi", symbol: "Imaj7 – V7/vi – vi7 – ii7", subtitle: "III7 tonicizing Relative Minor vi7", specs: [{ roman: "Imaj7", dSteps: 0, semitones: 0, quality: "maj7", beats: 2 }, { roman: "V7/vi", dSteps: 2, semitones: 4, quality: "7b9", beats: 2 }, { roman: "vi7", dSteps: 5, semitones: 9, quality: "m7", beats: 2 }, { roman: "ii7", dSteps: 1, semitones: 2, quality: "m7", beats: 2 }], standard: "`V7/vi` (`III7(♭9)`, e.g. *All of Me* / *On Green Dolphin Street*) raises `5 → ♯5` to resolve into `6` (`vi7`).", barry: "`E7(♭9)` belongs to the `G♯°7` (`B°7`) diminished parent — resolving to `Am7` (`C6`)." },
      ];
    } else if (gen === "augmented_major_thirds" || gen === "coltrane_matrix") {
      bank = [
        {
          id: "coltrane-sub",
          symbol: "Imaj7 – ♭III7 – ♭VImaj7 – VII7 – IIImaj7 – V7 – Imaj7",
          subtitle: "Coltrane Three-Tonic Cycle (Giant Steps Matrix)",
          specs: [
            { roman: "Imaj7", dSteps: 0, semitones: 0, quality: "maj7", beats: 2 },
            { roman: "♭III7", dSteps: 2, semitones: 3, quality: "7", beats: 2, preferFlats: true },
            { roman: "♭VImaj7", dSteps: 5, semitones: 8, quality: "maj7", beats: 2, preferFlats: true },
            { roman: "VII7", dSteps: 6, semitones: 11, quality: "7", beats: 2, preferFlats: true },
            { roman: "IIImaj7", dSteps: 2, semitones: 4, quality: "maj7", beats: 2 },
            { roman: "V7", dSteps: 4, semitones: 7, quality: "7", beats: 2 },
            { roman: "Imaj7", dSteps: 0, semitones: 0, quality: "maj7", beats: 4 },
          ],
          standard: "John Coltrane's symmetric major-thirds tonic cycle (`I → ♭VI → III → I`), dividing the octave into three equal 4-semitone steps each preceded by its own `V7`.",
          barry: "Dual Genesis (`12 = 4 × 3`): lowering each of the 3 notes of an Augmented Parent by a half-step births the exact 3 Major Tonics of Coltrane's matrix!",
        },
        {
          id: "aug-hex-axis",
          symbol: "Imaj7 – IIImaj7 – ♭VImaj7 – Imaj7",
          subtitle: "Direct Major-Thirds Tonic Axis (Augmented Parent Cycle)",
          specs: [
            { roman: "Imaj7", dSteps: 0, semitones: 0, quality: "maj7", beats: 2 },
            { roman: "IIImaj7", dSteps: 2, semitones: 4, quality: "maj7", beats: 2 },
            { roman: "♭VImaj7", dSteps: 5, semitones: 8, quality: "maj7", beats: 2, preferFlats: true },
            { roman: "Imaj7", dSteps: 0, semitones: 0, quality: "maj7", beats: 4 },
          ],
          standard: "Direct chromatic-mediant cycle by ascending/descending Major 3rds (`+4 st`) without intervening dominants.",
          barry: "Walks directly around the 3 child Major chords of a single Augmented Parent (`A0..A3`).",
        },
        {
          id: "std-circle-fifths",
          symbol: "iii7 – VI7 – ii7 – V7 – Imaj7",
          subtitle: "Standard Circle-of-Fifths Turnaround",
          specs: [
            { roman: "iii7", dSteps: 2, semitones: 4, quality: "m7", beats: 2 },
            { roman: "VI7", dSteps: 5, semitones: 9, quality: "7", beats: 2 },
            { roman: "ii7", dSteps: 1, semitones: 2, quality: "m7", beats: 2 },
            { roman: "V7", dSteps: 4, semitones: 7, quality: "7", beats: 2 },
            { roman: "Imaj7", dSteps: 0, semitones: 0, quality: "maj7", beats: 4 },
          ],
          standard: "Traditional root motion by falling 5ths (`3 → 6 → 2 → 5 → 1`) remaining inside a single tonic key center.",
          barry: "Alternates `6th` chords and Diminished-parent dominants along the circle of fifths rather than the Augmented 3-tonic axis.",
        },
        {
          id: "chromatic-ii-v",
          symbol: "iii7 – ♭III7 – ii7 – ♭II7 – Imaj7",
          subtitle: "Chromatic Tritone-Sub Chain",
          specs: [
            { roman: "iii7", dSteps: 2, semitones: 4, quality: "m7", beats: 2 },
            { roman: "♭III7", dSteps: 2, semitones: 3, quality: "7", beats: 2, preferFlats: true },
            { roman: "ii7", dSteps: 1, semitones: 2, quality: "m7", beats: 2 },
            { roman: "♭II7", dSteps: 1, semitones: 1, quality: "7", beats: 2, preferFlats: true },
            { roman: "Imaj7", dSteps: 0, semitones: 0, quality: "maj7", beats: 4 },
          ],
          standard: "Replaces both `VI7` and `V7` with their tritone substitutes (`♭III7` and `♭II7`) for a continuous chromatic bass walk `3 → ♭3 → 2 → ♭2 → 1`.",
          barry: "Substitutes tritone Brothers from the `D1` and `D2` diminished parents while staying in one key.",
        },
      ];
    } else if (gen === "standard_form_excerpts") {
      bank = [
        {
          id: "form-blues",
          symbol: "IV7 – ♯iv°7 – I7 – VI7(♭9) – ii7 – V7",
          subtitle: "Jazz Blues Bars 5–10 (Parker / Bebop Blues)",
          specs: [
            { roman: "IV7", dSteps: 3, semitones: 5, quality: "7", beats: 2 },
            { roman: "♯iv°7", dSteps: 3, semitones: 6, quality: "dim7", beats: 2, preferFlats: false },
            { roman: "I7", dSteps: 0, semitones: 0, quality: "7", beats: 2 },
            { roman: "VI7(♭9)", dSteps: 5, semitones: 9, quality: "7b9", beats: 2 },
            { roman: "ii7", dSteps: 1, semitones: 2, quality: "m7", beats: 2 },
            { roman: "V7", dSteps: 4, semitones: 7, quality: "7", beats: 2 },
          ],
          standard: "Signature middle bars of a Jazz Blues: `IV7` rises through `♯iv°7` back to `I7`, then hits `VI7(♭9) – ii7 – V7`.",
          barry: "Dominant 7th qualities on both `I7` and `IV7` linked by the common-tone `♯iv°7` diminished parent.",
        },
        {
          id: "form-rhythm-bridge",
          symbol: "III7 – VI7 – II7 – V7",
          subtitle: "Rhythm Changes B-Section (Cycle of Four Dominants)",
          specs: [
            { roman: "III7", dSteps: 2, semitones: 4, quality: "9", beats: 2 },
            { roman: "VI7", dSteps: 5, semitones: 9, quality: "9", beats: 2 },
            { roman: "II7", dSteps: 1, semitones: 2, quality: "9", beats: 2 },
            { roman: "V7", dSteps: 4, semitones: 7, quality: "9", beats: 2 },
          ],
          standard: "Classic *I Got Rhythm* / *Oleo* / *Anthropology* bridge: four consecutive secondary dominants cycling around the circle of fifths back to home.",
          barry: "Steps sequentially through all 3 Diminished 7th parents (`D2 → D1 → D0 → D2` in C) as guide tones alternate `3 ↔ ♭7`.",
        },
        {
          id: "form-modal-dorian",
          symbol: "im7 – ♭IImaj7 (or ii7/i) Dorian Modal Vamp",
          subtitle: "Modal Jazz Pedal / Side-Slip Vamp (So What / Impressions)",
          voicingMode: "drop2",
          specs: [
            { roman: "im7", dSteps: 0, semitones: 0, quality: "m7", beats: 3 },
            { roman: "ii7", dSteps: 1, semitones: 2, quality: "m7", beats: 2 },
            { roman: "im7", dSteps: 0, semitones: 0, quality: "m7", beats: 3 },
          ],
          standard: "Static Dorian minor center oscillating between `im7` and `ii7` (quartal/Dorian planing) with zero dominant-tonic functional cadence.",
          barry: "Planes inside a single relative Major 6th parent (`E♭6` over `C Dorian`) without crossing into a `vii°7` dominant parent.",
        },
        {
          id: "form-autumn-cycle",
          symbol: "ii7 – V7 – Imaj7 – IVmaj7 – viiø7 – III7(♭9) – vim6",
          subtitle: "Full Diatonic Circle-of-Fifths Major-to-Relative-Minor Cycle",
          specs: [
            { roman: "ii7", dSteps: 1, semitones: 2, quality: "m7", beats: 2 },
            { roman: "V7", dSteps: 4, semitones: 7, quality: "7", beats: 2 },
            { roman: "Imaj7", dSteps: 0, semitones: 0, quality: "maj7", beats: 2 },
            { roman: "IVmaj7", dSteps: 3, semitones: 5, quality: "maj7", beats: 2 },
            { roman: "viiø7", dSteps: 6, semitones: 11, quality: "m7b5", beats: 2 },
            { roman: "III7(♭9)", dSteps: 2, semitones: 4, quality: "7b9", beats: 2 },
            { roman: "vim6", dSteps: 5, semitones: 9, quality: "m6", beats: 4 },
          ],
          standard: "Complete 7-chord diatonic cycle (*Autumn Leaves* archetype) linking a major `ii–V–I–IV` directly into the relative minor `iiø7–V7(♭9)–im6`.",
          barry: "Pairs `C Major 6th-Diminished` with its relative `A Minor 6th-Diminished` across one unbroken guide-tone chain.",
        },
      ];
    }

    const picked = rng.pick(bank);
    const mode = picked.mode || "major";
    const buildProgEvents = (item) => {
      const realized = realizeProgression(keyObj, item.specs, item.voicingMode || "rootless_ab");
      let beatCursor = 0;
      const evs = realized.map((sl) => {
        const ev = chordEvent(beatCursor, sl.beats * 0.94, sl.allPitches, 0.78, 12);
        beatCursor += sl.beats;
        return ev;
      });
      return { realized, evs };
    };

    const targetBuilt = buildProgEvents(picked);
    const anchor = gen === "standard_form_excerpts" ? [] : tonicAnchorEvents(keyObj, mode);
    const anchorShift = anchor.length > 0 ? 2.2 : 0;
    const shiftEvs = (evs) => evs.map((e) => ({ ...e, onsetBeats: e.onsetBeats + anchorShift }));

    const rawChoices = bank.map((item) => {
      const b = buildProgEvents(item);
      return {
        id: item.id,
        symbol: item.symbol,
        subtitle: item.subtitle,
        visual: {
          kind: "leadsheet",
          chords: b.realized.map((sl) => ({
            symbol: sl.symbol,
            roman: sl.roman,
          })),
        },
        previewEvents: [...anchor, ...shiftEvs(b.evs)],
      };
    });
    const { choices, correctChoiceId } = makeChoices(rng, rawChoices, picked.id);

    const staffBars = [
      ...(anchor.length > 0 ? [tonicAnchorBar(keyObj, mode)] : []),
      ...targetBuilt.realized.slice(0, 4).map((sl, i) => ({
        barNumber: (anchor.length > 0 ? 2 : 1) + i,
        chordSymbol: sl.symbol,
        romanLabel: `${sl.roman} (L1: ${sl.stepL1} st)`,
        bassPitches: sl.bass ? [sl.bass] : [],
        trebleChords: [sl.voices],
        melodyNotes: [],
        maskedBeforeAnswer: true,
      })),
    ];

    const lastSlice = targetBuilt.realized[targetBuilt.realized.length - 1];
    return {
      id: `q-${skill.id}-${seed}`,
      skillId: skill.id,
      moduleId: skill.moduleId,
      topicTitle: skill.title,
      difficulty: diff,
      key: keyObj,
      bpm: 112,
      kind: "progression",
      promptTitle: `Identify the harmonic progression in ${keyObj.label} ${mode === "minor" ? "Minor" : "Major"}`,
      promptContext: `${anchor.length > 0 ? `Tonic ${mode === "minor" ? "im6" : "Imaj7"} anchor plays first · ` : ""}Voice-led in ${lastSlice.styleLabel}`,
      hint: "Track two layers simultaneously: (1) bass root intervals (falling 5ths vs. chromatic half-steps vs. major-third leaps) and (2) chord quality shifts (major, minor, half-diminished, altered/♭9 dominant).",
      playbackPlan: {
        anchorEvents: anchor,
        targetEvents: shiftEvs(targetBuilt.evs),
      },
      staffBars,
      highlightPitches: lastSlice.allPitches,
      guidePitches: lastSlice.voices.slice(0, 2),
      claspProgression: progressionClaspSpec(`${keyObj.label} ${picked.symbol}`, keyObj, targetBuilt.realized, 112, mode),
      choices,
      correctChoiceId,
      standardExplanation: `In ${keyObj.label}, ${picked.symbol} spells ${targetBuilt.realized.map((s) => s.symbol).join(" → ")} (total inner-voice L1 motion: ${lastSlice.cumulativeL1} semitones). ${picked.standard}`,
      barryBridgeNote: picked.barry,
    };
  }

  // 7. SCALES & MODES (cs-27..cs-31)
  if (gen.startsWith("scales_")) {
    const pools = {
      scales_diatonic: ["ionian", "dorian", "lydian", "mixolydian"],
      scales_minor_compare: ["dorian", "melodic_minor", "harmonic_minor", "locrian_nat2"],
      scales_melodic_minor_modes: ["melodic_minor", "lydian_dominant", "altered", "locrian_nat2"],
      scales_symmetric: ["half_whole_dim", "whole_half_dim", "whole_tone", "altered"],
      scales_bebop: ["bebop_major", "bebop_dominant", "ionian", "mixolydian"],
    };
    const pool = pools[gen] || pools.scales_diatonic;
    const pickedId = rng.pick(pool);
    const pickedScale = JAZZ_SCALES[pickedId];
    const descending = gen === "scales_bebop";

    const buildScaleAudio = (scId) => {
      const sc = JAZZ_SCALES[scId];
      const padV = buildJazzVoicing(keyObj, sc.contextQuality, "shell_a", { preferFlats: keyObj.preferFlats });
      let notes = buildScalePitches(keyObj, scId, 4, true);
      if (descending) notes = notes.slice().reverse();
      return [
        chordEvent(0, 4.6, padV.all, 0.48, 12),
        ...melodyEvents(0.3, 0.46, notes, 0.82),
      ];
    };

    const targetNotes = (() => {
      const n = buildScalePitches(keyObj, pickedId, 4, true);
      return descending ? n.slice().reverse() : n;
    })();

    const rawChoices = pool.map((scId) => {
      const sc = JAZZ_SCALES[scId];
      return {
        id: scId,
        symbol: sc.name,
        subtitle: `Key of ${keyObj.label}`,
        visual: {
          kind: "scale_badges",
          tokens: sc.formula.split(/\s*–\s*/).map((deg) => ({
            text: deg,
            altered: /[♭♯]/.test(deg),
          })),
        },
        previewEvents: buildScaleAudio(scId),
      };
    });
    const { choices, correctChoiceId } = makeChoices(rng, rawChoices, pickedId);

    return {
      id: `q-${skill.id}-${seed}`,
      skillId: skill.id,
      moduleId: skill.moduleId,
      topicTitle: skill.title,
      difficulty: diff,
      key: keyObj,
      bpm: 112,
      kind: "scale",
      promptTitle: `Identify the jazz mode or scale sounded over a ${keyObj.label} pedal`,
      promptContext: `Root ${keyObj.label} · ${descending ? "Descending 8th-note line over shell accompaniment" : "Ascending scale over context shell"}`,
      hint: "Listen for the signature color tones: `♮3` vs. `♭3`, `♮4` vs. `♯4`, `♮6` vs. `♭6`, `♭7` vs. `♮7`, or the extra 8th chromatic passing step in Bebop scales.",
      playbackPlan: {
        anchorEvents: [],
        targetEvents: buildScaleAudio(pickedId),
      },
      staffBars: [
        {
          barNumber: 1,
          chordSymbol: formatChordSymbol(keyObj, pickedScale.contextQuality),
          romanLabel: `${keyObj.label} ${pickedScale.name} (part 1)`,
          bassPitches: [makePitch(keyObj.step, keyObj.alter, 2)],
          trebleChords: [],
          melodyNotes: targetNotes.slice(0, 4),
          maskedBeforeAnswer: true,
        },
        {
          barNumber: 2,
          chordSymbol: formatChordSymbol(keyObj, pickedScale.contextQuality),
          romanLabel: `Formula: ${pickedScale.formula}`,
          bassPitches: [],
          trebleChords: [],
          melodyNotes: targetNotes.slice(4, 9),
          maskedBeforeAnswer: true,
        },
      ],
      highlightPitches: targetNotes.slice(0, -1),
      guidePitches: [targetNotes[2], targetNotes[targetNotes.length - 2]],
      claspProgression: singleChordClaspSpec(`${keyObj.label} ${pickedScale.name}`, keyObj, keyObj, pickedScale.contextQuality, 112),
      choices,
      correctChoiceId,
      standardExplanation: `${keyObj.label} ${pickedScale.name} has scale formula (${pickedScale.formula}), spelled [${targetNotes.map(formatPitch).join(" – ")}].`,
      barryBridgeNote: pickedScale.barryBridge,
    };
  }

  // 8. BEBOP MELODIC SYNTAX, ENCLOSURES, PARITY & DICTATION (cs-32..cs-35)
  const base4 = makePitch(keyObj.step, keyObj.alter, 4);
  const at = (dS, semi) => transposePitch(base4, dS, semi, keyObj.preferFlats);

  if (gen === "melody_bebop_parity") {
    const fam = rng.pick(["dominant", "major"]);
    const deg = (rng.nextU32() % 7) + 1;
    const rule = getBebopDescendingRule(fam, deg);
    const scaleId = fam === "dominant" ? "mixolydian" : "ionian";
    const scalePitches = buildScalePitches(keyObj, scaleId, 4, true);
    const startPitch = scalePitches[deg - 1];
    const shellQual = fam === "dominant" ? "7" : "6";
    const shell = buildJazzVoicing(keyObj, shellQual, "shell_a", { preferFlats: keyObj.preferFlats });

    // Build an audible descending 8-eighth-note line from `startPitch` inserting `chromaticCount` (0..3)
    // chromatic passing half-steps at canonical Barry Harris / Bebop scale positions:
    // - Dominant (Mixolydian): primary `1 -> ♮7 -> ♭7`, then `2 -> ♭2 -> 1`, `3 -> ♭3 -> 2` (fallback `6 -> 5`, `5 -> 4`)
    // - Major 6th-Diminished (Ionian): primary `6 -> ♭6 -> 5`, then `2 -> ♭2 -> 1`, `3 -> ♭3 -> 2` (fallback `7 -> 6`, `5 -> 4`)
    const priorityDegrees = fam === "dominant" ? [1, 2, 3, 6, 5] : [6, 2, 3, 7, 5];
    const buildBebopDescent = (chromaticCount) => {
      const diatSteps = [];
      let curIdx = deg - 1;
      for (let s = 0; s < 9; s++) {
        const mod = ((curIdx % 7) + 7) % 7;
        const octAdj = Math.floor(curIdx / 7);
        const baseP = scalePitches[mod];
        diatSteps.push({
          degNum: mod + 1,
          pitch: makePitch(baseP.step, baseP.alter, baseP.octave + octAdj),
        });
        curIdx--;
      }
      // Among the `8 - chromaticCount` diatonic transitions whose chromatic passing tone lands within notes[0..7],
      // select `chromaticCount` whole-step transitions ranked by canonical scale-degree priority.
      const maxStepIdx = 7 - chromaticCount;
      const wholeStepCandidates = [];
      for (let k = 0; k <= maxStepIdx; k++) {
        if (diatSteps[k].pitch.midi - diatSteps[k + 1].pitch.midi === 2) {
          const prio = priorityDegrees.indexOf(diatSteps[k].degNum);
          wholeStepCandidates.push({ k, prio: prio === -1 ? 99 : prio });
        }
      }
      wholeStepCandidates.sort((a, b) => a.prio - b.prio || a.k - b.k);
      const chosenSteps = new Set(wholeStepCandidates.slice(0, chromaticCount).map((c) => c.k));

      const notes = [];
      for (let k = 0; k < diatSteps.length - 1 && notes.length < 8; k++) {
        notes.push(diatSteps[k].pitch);
        if (notes.length >= 8) break;
        if (chosenSteps.has(k)) {
          notes.push(transposePitch(diatSteps[k].pitch, 0, -1, true));
        }
      }
      return notes.slice(0, 8);
    };
    const lineNotes = buildBebopDescent(rule.count);

    const rawChoices = [0, 1, 2, 3].map((cnt) => ({
      id: String(cnt),
      symbol: `${cnt} Chromatic Passing Step${cnt === 1 ? "" : "s"}`,
      subtitle: cnt % 2 === 1 ? "Odd parity (used from downbeat chord tones)" : "Even parity (used from downbeat tensions 2, 4, 6/7)",
      previewEvents: [chordEvent(0, 3.0, shell.all, 0.55, 10), ...melodyEvents(0.2, 0.34, buildBebopDescent(cnt), 0.82)],
    }));
    const { choices, correctChoiceId } = makeChoices(rng, rawChoices, String(rule.count));

    return {
      id: `q-${skill.id}-${seed}`,
      skillId: skill.id,
      moduleId: skill.moduleId,
      topicTitle: skill.title,
      difficulty: diff,
      key: keyObj,
      bpm: 116,
      kind: "melody",
      promptTitle: `Descending ${keyObj.label} ${fam === "dominant" ? "Mixolydian (V7)" : "Major (I6)"} in 8th notes starting on Beat 1 from degree ${deg} (${formatPitch(startPitch)}): what canonical chromatic passing count aligns chord tones onto downbeats?`,
      promptContext: `${fam === "dominant" ? "Chord tones: 1, 3, 5, ♭7" : "Chord tones: 1, 3, 5, 6"} · Downbeat parity drill`,
      hint: "If Beat 1 starts ON a chord tone (1, 3, 5, ♭7/6), a 7-note scale needs an ODD chromatic insertion (1 step) to stay aligned; if Beat 1 starts OFF a chord tone (2, 4, 6), 0 chromatic steps immediately snaps Beat 2/3 onto chord tones!",
      playbackPlan: {
        anchorEvents: [],
        targetEvents: [chordEvent(0, 3.0, shell.all, 0.55, 10), ...melodyEvents(0.2, 0.34, lineNotes, 0.82)],
      },
      staffBars: [
        {
          barNumber: 1,
          chordSymbol: formatChordSymbol(keyObj, shellQual),
          romanLabel: `Start on degree ${deg} (${formatPitch(startPitch)}) → ${rule.count} chromatic step(s)`,
          bassPitches: shell.bass ? [shell.bass] : [],
          trebleChords: [],
          melodyNotes: lineNotes,
          maskedBeforeAnswer: true,
        },
      ],
      highlightPitches: lineNotes,
      guidePitches: [startPitch],
      claspProgression: singleChordClaspSpec(`${keyObj.label} Bebop Parity`, keyObj, keyObj, shellQual, 116),
      choices,
      correctChoiceId,
      standardExplanation: `Starting on scale degree ${deg} (${formatPitch(startPitch)}) over ${formatChordSymbol(keyObj, shellQual)}, valid downbeat-alignment chromatic counts are [${rule.validCounts.join(" or ")}] (primary rule: ${rule.count}). ${rule.detail}`,
      barryBridgeNote: "Barry Harris's half-step rules formalize Charlie Parker and Bud Powell's downbeat alignment so chord tones land naturally on beats 1 and 3 from ANY starting degree.",
    };
  }

  // Enclosures, Bebop Cells, and Short-Phrase Degree Dictation (cs-32, cs-34, cs-35)
  const cellBanks = {
    melody_enclosures: [
      { id: "chrom-below", symbol: "Single Chromatic Approach Below (♯2 → 3)", subtitle: "Lower leading-tone half-step into the Major 3rd on the downbeat", notes: [at(0, 0), at(1, 3), at(2, 4)], targetIdx: 2, desc: "Approaches the Major 3rd (`3`) from one half-step below (`♯2 → 3`) onto the strong beat." },
      { id: "diat-chrom-encl", symbol: "Diatonic-Above / Chromatic-Below Enclosure (4 → ♯2 → 3)", subtitle: "Upper diatonic neighbor + lower chromatic neighbor wrapping the 3rd", notes: [at(3, 5), at(1, 3), at(2, 4)], targetIdx: 2, desc: "Canonical bebop enclosure: steps above the target (`4`), leaps below by chromatic leading tone (`♯2`), and resolves into `3` on the downbeat." },
      { id: "dbl-chrom", symbol: "Double-Chromatic Approach (4 → ♯4 → 5)", subtitle: "Two consecutive ascending half-steps into the 5th", notes: [at(3, 5), at(3, 6), at(4, 7)], targetIdx: 2, desc: "Connects `4 → ♯4 → 5` in two consecutive chromatic steps into the 5th." },
      { id: "upper-lower-dbl", symbol: "Four-Note Chromatic Enclosure (♭5 → 4 → ♯2 → 3)", subtitle: "Double upper approach + lower chromatic snap into the 3rd", notes: [at(4, 6), at(3, 5), at(1, 3), at(2, 4)], targetIdx: 3, desc: "Extended Bird/Bud four-note enclosure descending `♭5 → 4` above, then `♯2 → 3` from below." },
    ],
    melody_bebop_cells: [
      { id: "cell-1235", symbol: "1 – 2 – 3 – 5 Digital Pattern", subtitle: "Coltrane / Bebop major pentatonic tetrad cell", notes: [at(0, 0), at(1, 2), at(2, 4), at(4, 7)], targetIdx: 3, desc: "The foundational `1 – 2 – 3 – 5` four-note digital pattern outlining tonic/chord stability." },
      { id: "cell-357b9", symbol: "3 – 5 – 7 – ♭9 → Target Resolution", subtitle: "Diminished 7th arpeggio from the 3rd of V7 resolving by half-step", notes: [at(2, 4), at(4, 7), at(6, 10), transposePitch(base4, 8, 13, true), at(7, 12)], targetIdx: 4, desc: "Outlines the `3 – 5 – ♭7 – ♭9` diminished arpeggio before resolving `♭9` down a half-step!" },
      { id: "cell-5432", symbol: "5 – 4 – 3 – 2 – 1 Stepwise Descent", subtitle: "Scalar five-note pentachord landing on the tonic root", notes: [at(4, 7), at(3, 5), at(2, 4), at(1, 2), at(0, 0)], targetIdx: 4, desc: "Direct five-note scalar descent locking `5`, `3`, and `1` onto strong beats." },
      { id: "cell-arp-pivot", symbol: "1 – 3 – 5 – 7 Chord Arpeggio (Tertian)", subtitle: "Ascending root-position major 7th arpeggio", notes: [at(0, 0), at(2, 4), at(4, 7), at(6, 11)], targetIdx: 3, desc: "Pure tertian `1 – 3 – 5 – 7` arpeggio spelling every chord tone upward." },
    ],
    melody_degree_dictation: [
      { id: "dict-1", symbol: "1 – 2 – 3 – 5 – 3 – 1", subtitle: "Ascending 1–2–3–5 cell returning through the Major 3rd", notes: [at(0, 0), at(1, 2), at(2, 4), at(4, 7), at(2, 4), at(0, 0)], targetIdx: 3, desc: "Outlines `1 – 2 – 3 – 5` and folds cleanly back down the triad `5 – 3 – 1`." },
      { id: "dict-2", symbol: "5 – 6 – 5 – 3 – 2 – 1", subtitle: "Upper-neighbor 6th embellishment descending to tonic", notes: [at(4, 7), at(5, 9), at(4, 7), at(2, 4), at(1, 2), at(0, 0)], targetIdx: 5, desc: "Touches the Major 6th (`6`) above `5` before descending `5 – 3 – 2 – 1`." },
      { id: "dict-3", symbol: "3 – 4 – ♯2 – 3 – 5 – 6", subtitle: "Enclosure around the 3rd launching up to the 6th", notes: [at(2, 4), at(3, 5), at(1, 3), at(2, 4), at(4, 7), at(5, 9)], targetIdx: 3, desc: "Wraps `3` via `4 – ♯2 – 3` and rises through `5` to `6`." },
      { id: "dict-4", symbol: "8 – 7 – 6 – ♭6 – 5 – 3", subtitle: "Major Bebop chromatic passing descent from the octave", notes: [at(7, 12), at(6, 11), at(5, 9), at(5, 8), at(4, 7), at(2, 4)], targetIdx: 4, desc: "Descends from high `8` using the Major Bebop `6 – ♭6 – 5` chromatic passing step so `5` lands cleanly on the beat." },
    ],
  };

  const bank = cellBanks[gen] || cellBanks.melody_enclosures;
  const picked = rng.pick(bank);
  const padQual = picked.id === "cell-357b9" ? "7b9" : "maj7";
  const padV = buildJazzVoicing(keyObj, padQual, "shell_a", { preferFlats: keyObj.preferFlats });

  const buildCellEvs = (c) => [
    chordEvent(0, 0.9, padV.all, 0.52, 12),
    ...melodyEvents(1.0, 0.48, c.notes, 0.84),
  ];

  const rawChoices = bank.map((c) => ({
    id: c.id,
    symbol: c.symbol,
    subtitle: c.subtitle,
    visual: {
      kind: "mini_staff",
      notes: c.notes,
      targetIdx: c.targetIdx,
    },
    previewEvents: buildCellEvs(c),
  }));
  const { choices, correctChoiceId } = makeChoices(rng, rawChoices, picked.id);

  return {
    id: `q-${skill.id}-${seed}`,
    skillId: skill.id,
    moduleId: skill.moduleId,
    topicTitle: skill.title,
    difficulty: diff,
    key: keyObj,
    bpm: 112,
    kind: "melody",
    promptTitle: `Identify the jazz melodic phrase / approach cell in ${keyObj.label}`,
    promptContext: `Key of ${keyObj.label} (${formatChordSymbol(keyObj, padQual)} context chord precedes phrase)`,
    hint: "Listen for half-step enclosures snapping onto a chord tone vs. smooth stepwise or digital `1–2–3–5` leaps.",
    playbackPlan: {
      anchorEvents: [],
      targetEvents: buildCellEvs(picked),
    },
    staffBars: [
      {
        barNumber: 1,
        chordSymbol: formatChordSymbol(keyObj, padQual),
        romanLabel: `${picked.symbol} [${picked.notes.map(formatPitch).join(" ")}]`,
        bassPitches: padV.bass ? [padV.bass] : [],
        trebleChords: [],
        melodyNotes: picked.notes,
        maskedBeforeAnswer: true,
      },
    ],
    highlightPitches: picked.notes,
    guidePitches: [picked.notes[picked.targetIdx]],
    claspProgression: singleChordClaspSpec(`${keyObj.label} Melodic Cell`, keyObj, keyObj, padQual, 112),
    choices,
    correctChoiceId,
    standardExplanation: `In ${keyObj.label}, ${picked.symbol} spells [${picked.notes.map(formatPitch).join(" – ")}]. ${picked.desc}`,
    barryBridgeNote: "Idiomatic jazz vocabulary combines arpeggios ('Chords Up'), 6th-diminished/bebop parity ('Scale Down'), and half-step enclosures into downbeat guide tones.",
  };
}

// ============================================================================
// 5. SESSION DECK BUILDERS (LESSON, CAPSTONE, CUMULATIVE REFRESHER, PRACTICE)
// ============================================================================

/**
 * Build an ordered deck of questions for:
 * - `mode === "lesson"`: specific lesson (`moduleId`, `lessonId`)
 * - `mode === "capstone"`: comprehensive end-of-module exam across all skills in `moduleId`
 * - `mode === "refresher"`: cumulative interleaved refresher across ALL modules `1 .. upToModuleOrder`,
 *   weighting lower-ease / due SM-2 skills first!
 * - `mode === "module_review"`: mixed practice across a completed module
 * - `mode === "skill"`: single Core Skill drill (`skillId`)
 * - `mode === "smart_review"`: SM-2 weak-spot & due-card review across completed skills
 */
export function buildSessionDeck(spec, sm2Cards = {}, baseSeed = Date.now() >>> 0) {
  const rng = createRng(mixSeed(baseSeed));
  const keyId = spec.keyId || "adaptive";

  if (spec.mode === "lesson") {
    const mod = getModuleById(spec.moduleId);
    const lesson = mod.lessons.find((l) => l.id === spec.lessonId) || mod.lessons[0];
    const count = lesson.questionCount || 6;
    const questions = [];
    for (let i = 0; i < count; i++) {
      const skId = lesson.skillIds[i % lesson.skillIds.length];
      questions.push(generateQuestionForSkill(skId, mixSeed(baseSeed + i * 977), { keyId }));
    }
    return {
      mode: "lesson",
      title: `${mod.code} · ${lesson.title}`,
      subtitle: lesson.subtitle,
      moduleId: mod.id,
      lessonId: lesson.id,
      allowHints: true,
      passThreshold: 0.75,
      questions,
    };
  }

  if (spec.mode === "capstone") {
    const mod = getModuleById(spec.moduleId);
    const modSkills = CORE_SKILLS.filter((s) => s.moduleId === mod.id);
    const count = mod.capstoneCount || 10;
    const ordered = rng.shuffle(modSkills);
    const questions = [];
    for (let i = 0; i < count; i++) {
      const sk = ordered[i % ordered.length];
      questions.push(
        generateQuestionForSkill(sk.id, mixSeed(baseSeed + i * 1301), {
          keyId,
          difficulty: Math.max(2, sk.numDiff),
        }),
      );
    }
    return {
      mode: "capstone",
      title: `${mod.code} Capstone Exam — ${mod.title}`,
      subtitle: `${count}-question end-of-module mastery exam (≥ ${Math.round(mod.passThreshold * 100)}% unlocks the next module)`,
      moduleId: mod.id,
      lessonId: null,
      allowHints: false,
      passThreshold: mod.passThreshold,
      questions,
    };
  }

  if (spec.mode === "refresher") {
    const targetMod = getModuleById(spec.moduleId);
    const maxOrder = targetMod.order;
    const includedModIds = new Set(
      ROADMAP_MODULES.filter((m) => m.order <= maxOrder).map((m) => m.id),
    );
    const pool = CORE_SKILLS.filter((s) => includedModIds.has(s.moduleId));
    // Weight due or lower-ease skills higher while ensuring every module up to `maxOrder` is represented!
    const weighted = pool.slice().sort((a, b) => {
      const ca = sm2Cards[a.id];
      const cb = sm2Cards[b.id];
      const ea = ca ? ca.ease : 2.35;
      const eb = cb ? cb.ease : 2.35;
      return ea - eb + (rng.nextFloat() - 0.5) * 0.4;
    });
    const count = targetMod.refresherCount || 12;
    const questions = [];
    // First guarantee at least 1 question from each module 1..maxOrder
    const modsUpTo = ROADMAP_MODULES.filter((m) => m.order <= maxOrder);
    for (let mIdx = 0; mIdx < modsUpTo.length && questions.length < count; mIdx++) {
      const mSkills = pool.filter((s) => s.moduleId === modsUpTo[mIdx].id);
      const picked = rng.pick(mSkills);
      if (picked) {
        questions.push(generateQuestionForSkill(picked.id, mixSeed(baseSeed + mIdx * 1777), { keyId }));
      }
    }
    let wIdx = 0;
    while (questions.length < count && weighted.length > 0) {
      const sk = weighted[wIdx % weighted.length];
      wIdx++;
      questions.push(generateQuestionForSkill(sk.id, mixSeed(baseSeed + (questions.length + 20) * 2027), { keyId }));
    }
    return {
      mode: "refresher",
      title: `Cumulative Refresher (Modules 1–${maxOrder})`,
      subtitle: `Interleaved review across everything from M1 through ${targetMod.code} (${targetMod.title})`,
      moduleId: targetMod.id,
      lessonId: null,
      allowHints: true,
      passThreshold: 0.8,
      questions: rng.shuffle(questions),
    };
  }

  if (spec.mode === "module_review") {
    const mod = getModuleById(spec.moduleId);
    const modSkills = CORE_SKILLS.filter((s) => s.moduleId === mod.id);
    const count = 8;
    const shuffled = rng.shuffle(modSkills);
    const questions = Array.from({ length: count }, (_, i) =>
      generateQuestionForSkill(shuffled[i % shuffled.length].id, mixSeed(baseSeed + i * 881), { keyId }),
    );
    return {
      mode: "module_review",
      title: `${mod.code} Review Practice — ${mod.title}`,
      subtitle: "Fresh randomized review deck keeping your completed module sharp",
      moduleId: mod.id,
      lessonId: null,
      allowHints: true,
      passThreshold: 0.75,
      questions,
    };
  }

  if (spec.mode === "smart_review") {
    const candidateIds = spec.skillIds && spec.skillIds.length > 0
      ? spec.skillIds
      : CORE_SKILLS.slice(0, 6).map((s) => s.id);
    const sorted = candidateIds.slice().sort((a, b) => {
      const ca = sm2Cards[a];
      const cb = sm2Cards[b];
      const scoreA = ca ? ca.ease + (ca.dueAt > Date.now() ? 0.5 : -0.5) : 2.2;
      const scoreB = cb ? cb.ease + (cb.dueAt > Date.now() ? 0.5 : -0.5) : 2.2;
      return scoreA - scoreB;
    });
    const count = 10;
    const questions = Array.from({ length: count }, (_, i) =>
      generateQuestionForSkill(sorted[i % sorted.length], mixSeed(baseSeed + i * 1493), { keyId }),
    );
    return {
      mode: "smart_review",
      title: "SM-2 Weak-Spot & Due Queue Review",
      subtitle: "Spaced-repetition drill targeting due and lower-ease skills across your completed modules",
      moduleId: null,
      lessonId: null,
      allowHints: true,
      passThreshold: 0.75,
      questions,
    };
  }

  // Default: single Core Skill drill (`mode === "skill"`)
  const sk = getSkillById(spec.skillId);
  const count = spec.count || 8;
  const questions = Array.from({ length: count }, (_, i) =>
    generateQuestionForSkill(sk.id, mixSeed(baseSeed + i * 1151), { keyId }),
  );
  return {
    mode: "skill",
    title: `Core Skill #${sk.code} — ${sk.title}`,
    subtitle: `${sk.difficulty} · ${sk.symbols}`,
    moduleId: sk.moduleId,
    skillId: sk.id,
    lessonId: null,
    allowHints: true,
    passThreshold: 0.75,
    questions,
  };
}
