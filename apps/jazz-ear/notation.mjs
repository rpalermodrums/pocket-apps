/* SPDX-License-Identifier: MIT */
/**
 * 100% CSP-Safe (`style-src 'self'`, zero inline styles) SVG Grand Staff Engraver
 * and Interactive 3-Octave Jazz Keyboard for Jazz Ear Studio.
 */

import { alterGlyph, midiToSpelledPitch } from "./theory.mjs";

const SVG_NS = "http://www.w3.org/2000/svg";

function svgEl(tag, attrs = {}, text = null) {
  const el = document.createElementNS(SVG_NS, tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (v !== undefined && v !== null) {
      el.setAttribute(k, String(v));
    }
  }
  if (text !== null) {
    el.textContent = String(text);
  }
  return el;
}

// Diatonic step index `octave * 7 + step`:
// Treble bottom line E4 = 4*7 + 2 = 30 (top line F5 = 38)
// Bass bottom line G2 = 2*7 + 4 = 18 (top line A3 = 26)
const TREBLE_BOTTOM_STEP = 30;
const BASS_BOTTOM_STEP = 18;

/**
 * Render a clean Grand Staff SVG into `container` from `staffBars`.
 * Masked bars (`bar.maskedBeforeAnswer && !revealed`) keep target answers hidden during ear prompts.
 */
export function renderGrandStaff(container, staffBars, { revealed = false, guideMidis = new Set() } = {}) {
  container.replaceChildren();
  const bars = Array.isArray(staffBars) && staffBars.length > 0 ? staffBars : [];
  if (bars.length === 0) return;

  const width = 860;
  const height = 188;
  const leftMargin = 58;
  const rightMargin = 18;
  const lineGap = 8;
  const stepPx = lineGap / 2; // 4px per diatonic step
  const trebleTopY = 42;
  const trebleBottomY = trebleTopY + 4 * lineGap; // 74
  const bassTopY = 112;
  const bassBottomY = bassTopY + 4 * lineGap; // 144

  const svg = svgEl("svg", {
    viewBox: `0 0 ${width} ${height}`,
    class: "je-staff-svg",
    role: "img",
    "aria-label": revealed
      ? `Engraved Grand Staff notation: ${bars.map((b) => b.chordSymbol).join(", ")}`
      : "Grand Staff ear-training prompt with tonic anchor and masked mystery measure",
  });

  // 5 Treble + 5 Bass horizontal staff lines
  for (let i = 0; i < 5; i++) {
    const ty = trebleTopY + i * lineGap;
    const by = bassTopY + i * lineGap;
    svg.append(
      svgEl("line", { x1: leftMargin, y1: ty, x2: width - rightMargin, y2: ty, class: "je-svg-staff-line" }),
      svgEl("line", { x1: leftMargin, y1: by, x2: width - rightMargin, y2: by, class: "je-svg-staff-line" }),
    );
  }

  // Left system barline & final double barline
  svg.append(
    svgEl("line", { x1: leftMargin, y1: trebleTopY, x2: leftMargin, y2: bassBottomY, class: "je-svg-brace-line" }),
    svgEl("line", { x1: width - rightMargin - 4, y1: trebleTopY, x2: width - rightMargin - 4, y2: bassBottomY, class: "je-svg-barline" }),
    svgEl("line", { x1: width - rightMargin, y1: trebleTopY, x2: width - rightMargin, y2: bassBottomY, class: "je-svg-brace-line" }),
    svgEl("text", { x: leftMargin - 36, y: trebleBottomY - 3, class: "je-svg-clef-treble" }, "𝄞"),
    svgEl("text", { x: leftMargin - 34, y: bassBottomY - 5, class: "je-svg-clef-bass" }, "𝄢"),
  );

  const usableW = width - leftMargin - rightMargin;
  const barW = usableW / bars.length;

  const drawPitchNote = (pitch, baseX, roleClass, secondOffsetPx = 0, accOffsetPx = -12, drawStem = true) => {
    const pStep = pitch.octave * 7 + pitch.step;
    const useTreble = pitch.midi >= 59; // B3 and above on treble staff
    const refBottomStep = useTreble ? TREBLE_BOTTOM_STEP : BASS_BOTTOM_STEP;
    const bottomY = useTreble ? trebleBottomY : bassBottomY;
    const topY = useTreble ? trebleTopY : bassTopY;
    const ny = bottomY - (pStep - refBottomStep) * stepPx;
    const nx = baseX + secondOffsetPx;

    // Ledger lines below or above the active staff
    if (ny > bottomY + 1) {
      for (let ly = bottomY + lineGap; ly <= ny + 1; ly += lineGap) {
        svg.append(svgEl("line", { x1: nx - 9, y1: ly, x2: nx + 9, y2: ly, class: "je-svg-ledger" }));
      }
    } else if (ny < topY - 1) {
      for (let ly = topY - lineGap; ly >= ny - 1; ly -= lineGap) {
        svg.append(svgEl("line", { x1: nx - 9, y1: ly, x2: nx + 9, y2: ly, class: "je-svg-ledger" }));
      }
    }

    const glyph = alterGlyph(pitch.alter);
    if (glyph) {
      svg.append(
        svgEl("text", { x: baseX + accOffsetPx, y: ny + 4, class: `je-svg-acc ${roleClass}` }, glyph),
      );
    }

    if (drawStem) {
      const stemUp = ny > (topY + bottomY) / 2;
      const sx = stemUp ? nx + 4.8 : nx - 4.8;
      const sy2 = stemUp ? ny - 23 : ny + 23;
      svg.append(svgEl("line", { x1: sx, y1: ny, x2: sx, y2: sy2, class: "je-svg-stem" }));
    }

    svg.append(
      svgEl("ellipse", {
        cx: nx,
        cy: ny,
        rx: 5.3,
        ry: 3.9,
        transform: `rotate(-18 ${nx} ${ny})`,
        class: `je-svg-notehead ${roleClass}`,
      }),
    );
  };

  const drawVerticalStack = (pitches, centerX, defaultRole) => {
    const sorted = pitches.slice().sort((a, b) => a.midi - b.midi);
    let prevStep = null;
    let prevShifted = false;
    let accSlot = 0;

    sorted.forEach((p) => {
      const pStep = p.octave * 7 + p.step;
      // Stagger noteheads on adjacent diatonic steps (2nds) to prevent overlap
      const shiftRight = prevStep !== null && Math.abs(pStep - prevStep) <= 1 && !prevShifted;
      prevStep = pStep;
      prevShifted = shiftRight;

      let accX = -13;
      if (p.alter !== 0) {
        accX = -13 - (accSlot % 2) * 10;
        accSlot++;
      }
      const role = guideMidis.has(p.midi) ? "je-svg-note-guide" : defaultRole;
      drawPitchNote(p, centerX, role, shiftRight ? 9.5 : 0, accX, sorted.length === 1);
    });

    // Shared chord stem when 2+ voices sit in a vertical stack
    if (sorted.length >= 2) {
      const trebleStack = sorted.filter((p) => p.midi >= 59);
      const bassStack = sorted.filter((p) => p.midi < 59);
      for (const [grp, useTreble] of [[trebleStack, true], [bassStack, false]]) {
        if (grp.length < 2) continue;
        const refStep = useTreble ? TREBLE_BOTTOM_STEP : BASS_BOTTOM_STEP;
        const bottomY = useTreble ? trebleBottomY : bassBottomY;
        const lowY = bottomY - (grp[0].octave * 7 + grp[0].step - refStep) * stepPx;
        const highY = bottomY - (grp[grp.length - 1].octave * 7 + grp[grp.length - 1].step - refStep) * stepPx;
        svg.append(svgEl("line", { x1: centerX + 5, y1: lowY, x2: centerX + 5, y2: highY - 21, class: "je-svg-stem" }));
      }
    }
  };

  bars.forEach((bar, idx) => {
    const bx = leftMargin + idx * barW;
    if (idx > 0) {
      svg.append(svgEl("line", { x1: bx, y1: trebleTopY, x2: bx, y2: bassBottomY, class: "je-svg-barline" }));
    }

    const isMasked = Boolean(bar.maskedBeforeAnswer && !revealed);
    const padX = idx === 0 ? 28 : 18;
    const innerW = Math.max(40, barW - padX - 14);

    if (isMasked) {
      // Masked ear-prompt measure
      svg.append(
        svgEl("text", { x: bx + barW / 2, y: 24, "text-anchor": "middle", class: "je-svg-chord-masked" }, "?  Listen & Identify"),
        svgEl("rect", {
          x: bx + 14,
          y: trebleTopY + 6,
          width: Math.max(30, barW - 28),
          height: bassBottomY - trebleTopY - 12,
          rx: 6,
          class: "je-svg-mask-box",
        }),
        svgEl("text", { x: bx + barW / 2, y: (trebleTopY + bassBottomY) / 2 + 5, "text-anchor": "middle", class: "je-svg-mask-glyph" }, "𝄽  ?  𝄽"),
        svgEl("text", { x: bx + barW / 2, y: height - 12, "text-anchor": "middle", class: "je-svg-roman-masked" }, "Notation reveals on answer"),
      );
      return;
    }

    // Chord symbol above staff + Roman numeral / analysis label below staff
    svg.append(
      svgEl("text", { x: bx + padX, y: 24, class: "je-svg-chord-sym" }, bar.chordSymbol || ""),
      svgEl("text", { x: bx + padX, y: height - 12, class: "je-svg-roman-lbl" }, bar.romanLabel || ""),
    );

    const beatOneX = bx + padX + 24;

    if (bar.bassPitches && bar.bassPitches.length > 0) {
      drawVerticalStack(bar.bassPitches, beatOneX, "je-svg-note-bass");
    }

    if (bar.trebleChords && bar.trebleChords.length > 0) {
      bar.trebleChords.forEach((stack, cIdx) => {
        const cx = beatOneX + (cIdx * innerW) / Math.max(1, bar.trebleChords.length);
        drawVerticalStack(stack, cx, "je-svg-note-voice");
      });
    }

    if (bar.melodyNotes && bar.melodyNotes.length > 0) {
      const count = bar.melodyNotes.length;
      bar.melodyNotes.forEach((note, nIdx) => {
        const nx = bx + padX + 18 + (nIdx / Math.max(1, count - 0.35)) * (innerW - 14);
        const role = guideMidis.has(note.midi) ? "je-svg-note-guide" : "je-svg-note-voice";
        drawPitchNote(note, nx, role, 0, -11, true);
      });
    }
  });

  container.append(svg);
}

/**
 * Render an interactive 3-octave SVG piano keyboard (`C2` = MIDI 36 through `B5` = MIDI 83).
 * Clicking any key auditions that pitch immediately (`onKeyClick(midi)`).
 */
export function renderPianoKeyboard(
  container,
  {
    highlightPitches = [],
    guidePitches = [],
    revealed = false,
    preferFlats = true,
    onKeyClick = null,
  } = {},
) {
  container.replaceChildren();
  const minMidi = 36; // C2
  const maxMidi = 83; // B5
  const whiteOffsets = new Set([0, 2, 4, 5, 7, 9, 11]);

  const highlightByMidi = new Map();
  if (revealed) {
    for (const p of highlightPitches) {
      highlightByMidi.set(p.midi, { pitch: p, kind: p.midi < 48 ? "bass" : "voice" });
    }
    for (const g of guidePitches) {
      highlightByMidi.set(g.midi, { pitch: g, kind: "guide" });
    }
  }

  const whiteKeys = [];
  const blackKeys = [];
  let whiteIdx = 0;
  const whiteW = 28;
  const whiteH = 98;
  const blackW = 17;
  const blackH = 60;

  for (let m = minMidi; m <= maxMidi; m++) {
    const pc = m % 12;
    if (whiteOffsets.has(pc)) {
      whiteKeys.push({ midi: m, x: whiteIdx * whiteW });
      whiteIdx++;
    } else {
      blackKeys.push({ midi: m, x: whiteIdx * whiteW - blackW / 2 });
    }
  }

  const totalW = whiteKeys.length * whiteW;
  const svg = svgEl("svg", {
    viewBox: `0 0 ${totalW} ${whiteH}`,
    class: "je-keyboard-svg",
    role: "group",
    "aria-label": "Interactive 4-octave reference keyboard (click any key to audition pitch)",
  });

  const bindKey = (rect, midi) => {
    if (typeof onKeyClick === "function") {
      rect.addEventListener("click", () => onKeyClick(midi));
    }
  };

  for (const wk of whiteKeys) {
    const hit = highlightByMidi.get(wk.midi);
    const cls = hit
      ? `je-key-white je-key-hit-${hit.kind}`
      : "je-key-white";
    const g = svgEl("g", { class: "je-key-group" });
    const rect = svgEl("rect", {
      x: wk.x + 0.5,
      y: 0.5,
      width: whiteW - 1,
      height: whiteH - 1,
      rx: 3,
      class: cls,
    });
    bindKey(rect, wk.midi);
    g.append(rect);

    if (hit) {
      const lbl = `${hit.pitch.letter}${alterGlyph(hit.pitch.alter)}`;
      g.append(
        svgEl("text", { x: wk.x + whiteW / 2, y: whiteH - 10, "text-anchor": "middle", class: "je-key-label-active" }, lbl),
      );
    } else if (wk.midi % 12 === 0) {
      const oct = Math.floor(wk.midi / 12) - 1;
      g.append(
        svgEl("text", { x: wk.x + whiteW / 2, y: whiteH - 9, "text-anchor": "middle", class: "je-key-label-c" }, `C${oct}`),
      );
    }
    svg.append(g);
  }

  for (const bk of blackKeys) {
    const hit = highlightByMidi.get(bk.midi);
    const cls = hit
      ? `je-key-black je-key-hit-${hit.kind}`
      : "je-key-black";
    const g = svgEl("g", { class: "je-key-group" });
    const rect = svgEl("rect", {
      x: bk.x,
      y: 0.5,
      width: blackW,
      height: blackH,
      rx: 2.5,
      class: cls,
    });
    bindKey(rect, bk.midi);
    g.append(rect);

    if (hit) {
      const sp = hit.pitch || midiToSpelledPitch(bk.midi, preferFlats);
      const lbl = `${sp.letter}${alterGlyph(sp.alter)}`;
      g.append(
        svgEl("text", { x: bk.x + blackW / 2, y: blackH - 8, "text-anchor": "middle", class: "je-key-label-black" }, lbl),
      );
    }
    svg.append(g);
  }

  container.append(svg);
}

/**
 * Render a compact, CSP-safe visual notation snippet inside an ear-training answer card:
 * - `leadsheet`: transposed real chord-symbol strip with Roman numerals underneath
 * - `polychord`: stacked jazz polychord fraction (`Triad / Dom7`) + UST label
 * - `stack`: vertical voicing degree stack (soprano highlighted on top)
 * - `scale_badges`: degree pill row highlighting chromatic alterations (`♭`, `♯`, `°`)
 * - `mini_staff`: compact 1-bar treble-clef SVG showing melodic contour & target note
 */
export function renderChoiceVisual(visual) {
  if (!visual || !visual.kind) return null;

  if (visual.kind === "leadsheet" && Array.isArray(visual.chords)) {
    const strip = document.createElement("div");
    strip.className = "je-ls-strip";
    visual.chords.forEach((ch, idx) => {
      const cell = document.createElement("div");
      cell.className = idx === 0 ? "je-ls-cell je-ls-first" : "je-ls-cell";
      const sym = document.createElement("span");
      sym.className = "je-ls-sym";
      sym.textContent = ch.symbol;
      const rom = document.createElement("span");
      rom.className = "je-ls-rom";
      rom.textContent = ch.roman;
      cell.append(sym, rom);
      strip.append(cell);
    });
    return strip;
  }

  if (visual.kind === "polychord") {
    const wrap = document.createElement("div");
    wrap.className = "je-poly-wrap";

    const frac = document.createElement("div");
    frac.className = "je-poly-frac";
    const top = document.createElement("span");
    top.className = "je-poly-top";
    top.textContent = visual.top;
    const bar = document.createElement("span");
    bar.className = "je-poly-bar";
    const bot = document.createElement("span");
    bot.className = "je-poly-bot";
    bot.textContent = visual.bottom;
    frac.append(top, bar, bot);

    const meta = document.createElement("div");
    meta.className = "je-poly-meta";
    const tag = document.createElement("strong");
    tag.textContent = visual.tag;
    const res = document.createElement("span");
    res.className = "pk-muted";
    res.textContent = `→ ${visual.result}`;
    meta.append(tag, res);

    wrap.append(frac, meta);
    return wrap;
  }

  if (visual.kind === "stack" && Array.isArray(visual.degrees)) {
    const col = document.createElement("div");
    col.className = "je-stack-col";
    col.setAttribute("aria-label", `Top to bottom voicing degrees: ${visual.degrees.join(", ")}`);
    visual.degrees.forEach((deg, idx) => {
      const chip = document.createElement("span");
      chip.className = idx === (visual.sopranoIdx ?? 0)
        ? "je-stack-chip je-stack-soprano"
        : idx === visual.degrees.length - 1
          ? "je-stack-chip je-stack-bass"
          : "je-stack-chip";
      chip.textContent = deg;
      col.append(chip);
    });
    return col;
  }

  if (visual.kind === "scale_badges" && Array.isArray(visual.tokens)) {
    const row = document.createElement("div");
    row.className = "je-deg-row";
    for (const tok of visual.tokens) {
      const badge = document.createElement("span");
      badge.className = tok.altered ? "je-deg-badge je-deg-alt" : "je-deg-badge";
      badge.textContent = tok.text;
      row.append(badge);
    }
    return row;
  }

  if (visual.kind === "mini_staff" && Array.isArray(visual.notes) && visual.notes.length > 0) {
    const w = 220;
    const h = 62;
    const leftX = 30;
    const rightX = w - 8;
    const gap = 6.5;
    const stepPx = gap / 2;
    const topY = 17;
    const bottomY = topY + 4 * gap; // 43

    const svg = svgEl("svg", {
      viewBox: `0 0 ${w} ${h}`,
      class: "je-mini-staff-svg",
      "aria-hidden": "true",
    });

    for (let i = 0; i < 5; i++) {
      const y = topY + i * gap;
      svg.append(svgEl("line", { x1: 6, y1: y, x2: rightX, y2: y, class: "je-svg-staff-line" }));
    }
    svg.append(
      svgEl("line", { x1: 6, y1: topY, x2: 6, y2: bottomY, class: "je-svg-barline" }),
      svgEl("line", { x1: rightX, y1: topY, x2: rightX, y2: bottomY, class: "je-svg-barline" }),
      svgEl("text", { x: 9, y: bottomY - 2, class: "je-mini-clef" }, "𝄞"),
    );

    const n = visual.notes.length;
    visual.notes.forEach((p, idx) => {
      const nx = leftX + 10 + (idx / Math.max(1, n - 1)) * (rightX - leftX - 24);
      const pStep = p.octave * 7 + p.step;
      const ny = bottomY - (pStep - TREBLE_BOTTOM_STEP) * stepPx;

      if (ny > bottomY + 1) {
        for (let ly = bottomY + gap; ly <= ny + 1; ly += gap) {
          svg.append(svgEl("line", { x1: nx - 6.5, y1: ly, x2: nx + 6.5, y2: ly, class: "je-svg-ledger" }));
        }
      } else if (ny < topY - 1) {
        for (let ly = topY - gap; ly >= ny - 1; ly -= gap) {
          svg.append(svgEl("line", { x1: nx - 6.5, y1: ly, x2: nx + 6.5, y2: ly, class: "je-svg-ledger" }));
        }
      }

      const glyph = alterGlyph(p.alter);
      if (glyph) {
        svg.append(svgEl("text", { x: nx - 9.5, y: ny + 3, class: "je-mini-acc" }, glyph));
      }

      const isTarget = idx === visual.targetIdx;
      svg.append(
        svgEl("ellipse", {
          cx: nx,
          cy: ny,
          rx: 4.1,
          ry: 3.0,
          transform: `rotate(-18 ${nx} ${ny})`,
          class: isTarget ? "je-svg-notehead je-svg-note-guide" : "je-svg-notehead je-svg-note-voice",
        }),
      );
      if (isTarget) {
        svg.append(svgEl("circle", { cx: nx, cy: ny, r: 6.2, class: "je-mini-target-ring" }));
      }
    });
    return svg;
  }

  return null;
}
