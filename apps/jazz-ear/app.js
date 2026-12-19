/* SPDX-License-Identifier: MIT */
import { ClaspClient } from "/clasp/v1/client.mjs";
import { JazzAudioEngine } from "./audio.mjs";
import {
  CORE_SKILLS,
  ROADMAP_MODULES,
  SKILL_TOPICS,
  buildSessionDeck,
  generateQuestionForSkill,
  getModuleById,
  getSkillById,
} from "./curriculum.mjs";
import { renderChoiceVisual, renderGrandStaff, renderPianoKeyboard } from "./notation.mjs";
import { CHORD_QUALITIES, JAZZ_SCALES, UPPER_STRUCTURE_TRIADS, mixSeed, updateSm2Card } from "./theory.mjs";

const STORAGE_KEY = "pocket.jazz-ear.progress/v1";

const clasp = ClaspClient.fromDocument();
const audio = new JazzAudioEngine();

function defaultPersistedState() {
  return {
    schema: "pocket.jazz-ear.progress/v1",
    prefs: {
      timbre: "rhodes",
      keyScope: "adaptive",
      unlockMode: "linear",
      autoPlay: "on",
      groupByTopic: true,
    },
    stats: {
      streak: 0,
      bestStreak: 0,
      totalAnswered: 0,
      totalCorrect: 0,
      refreshersCompleted: 0,
    },
    lessons: {}, // lessonId -> { completed, bestScore, attempts, lastAt }
    modules: {}, // moduleId -> { completed, bestCapstoneScore, attempts, completedAt }
    skills: {},  // skillId  -> { mastered, bestScore, starred, sm2: { ease, intervalDays, reps, attempts, correctCount, dueAt } }
  };
}

function loadPersistedState() {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return defaultPersistedState();
    const parsed = JSON.parse(raw);
    const base = defaultPersistedState();
    return {
      ...base,
      ...parsed,
      prefs: { ...base.prefs, ...(parsed.prefs || {}) },
      stats: { ...base.stats, ...(parsed.stats || {}) },
      lessons: parsed.lessons || {},
      modules: parsed.modules || {},
      skills: parsed.skills || {},
    };
  } catch {
    return defaultPersistedState();
  }
}

function savePersistedState() {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state.persisted));
  } catch {
    // Ignore storage quota errors in private browsing
  }
}

const state = {
  persisted: loadPersistedState(),
  activeView: "roadmap",
  selectedModuleId: ROADMAP_MODULES[0].id,
  previousOriginView: "roadmap",
  session: null,
  sessionCounter: 0,
  claspConnected: false,
  claspWorkspace: null,
  claspRenderSeq: 0,
  claspRenderInFlightSeq: 0,
  claspState: {
    questionToken: null,
    candidates: [],
    selectedIdx: 0,
    comparisonHandle: null,
    storeRoot: "jazz-ear-store",
  },
};

const els = {
  error: document.getElementById("error-banner"),
  tabRoadmap: document.getElementById("tab-roadmap"),
  tabPractice: document.getElementById("tab-practice"),
  tabReview: document.getElementById("tab-review"),
  tabSession: document.getElementById("tab-session"),
  kpiModules: document.getElementById("kpi-modules"),
  kpiSkills: document.getElementById("kpi-skills"),
  kpiStreak: document.getElementById("kpi-streak"),
  kpiClasp: document.getElementById("kpi-clasp"),
  prefTimbre: document.getElementById("pref-timbre"),
  prefKey: document.getElementById("pref-key"),
  prefUnlock: document.getElementById("pref-unlock"),
  prefAutoplay: document.getElementById("pref-autoplay"),

  viewRoadmap: document.getElementById("view-roadmap"),
  viewPractice: document.getElementById("view-practice"),
  viewReview: document.getElementById("view-review"),
  viewSession: document.getElementById("view-session"),

  nextEyebrow: document.getElementById("next-eyebrow"),
  nextTitle: document.getElementById("next-title"),
  nextSubtitle: document.getElementById("next-subtitle"),
  continuePathBtn: document.getElementById("continue-path-btn"),
  globalRefresherBtn: document.getElementById("global-refresher-btn"),
  roadmapTrack: document.getElementById("roadmap-track"),
  drawerTier: document.getElementById("drawer-tier"),
  drawerStatus: document.getElementById("drawer-status"),
  drawerTitle: document.getElementById("drawer-title"),
  drawerDesc: document.getElementById("drawer-desc"),
  drawerProgressLabel: document.getElementById("drawer-progress-label"),
  drawerProgressBar: document.getElementById("drawer-progress-bar"),
  drawerLessons: document.getElementById("drawer-lessons"),
  drawerExams: document.getElementById("drawer-exams"),
  drawerNomenclature: document.getElementById("drawer-nomenclature"),

  statTotalMastered: document.getElementById("stat-total-mastered"),
  meterTotalMastered: document.getElementById("meter-total-mastered"),
  statEasyMastered: document.getElementById("stat-easy-mastered"),
  meterEasyMastered: document.getElementById("meter-easy-mastered"),
  statMedMastered: document.getElementById("stat-med-mastered"),
  meterMedMastered: document.getElementById("meter-med-mastered"),
  statHardMastered: document.getElementById("stat-hard-mastered"),
  meterHardMastered: document.getElementById("meter-hard-mastered"),
  statLifetimeAcc: document.getElementById("stat-lifetime-acc"),
  statTotalAnswered: document.getElementById("stat-total-answered"),
  groupByTopicBtn: document.getElementById("group-by-topic-btn"),
  flatTableBtn: document.getElementById("flat-table-btn"),
  randomSkillBtn: document.getElementById("random-skill-btn"),
  skillSearch: document.getElementById("skill-search"),
  skillTopicFilter: document.getElementById("skill-topic-filter"),
  skillDiffFilter: document.getElementById("skill-diff-filter"),
  skillStatusFilter: document.getElementById("skill-status-filter"),
  practiceCatalogBody: document.getElementById("practice-catalog-body"),

  smartReviewBtn: document.getElementById("smart-review-btn"),
  reviewCumulativeBtn: document.getElementById("review-cumulative-btn"),
  revModCount: document.getElementById("rev-mod-count"),
  revLessonCount: document.getElementById("rev-lesson-count"),
  revDueCount: document.getElementById("rev-due-count"),
  revRefresherCount: document.getElementById("rev-refresher-count"),
  resetProgressBtn: document.getElementById("reset-progress-btn"),
  completedModulesGrid: document.getElementById("completed-modules-grid"),
  referenceGlossary: document.getElementById("reference-glossary"),

  exitSessionBtn: document.getElementById("exit-session-btn"),
  sessionModeEyebrow: document.getElementById("session-mode-eyebrow"),
  sessionTitle: document.getElementById("session-title"),
  sessionCounterPill: document.getElementById("session-counter-pill"),
  sessionScorePill: document.getElementById("session-score-pill"),
  sessionRetryPill: document.getElementById("session-retry-pill"),
  sessionProgress: document.getElementById("session-progress"),
  questionStage: document.getElementById("question-stage"),
  qTopicPill: document.getElementById("q-topic-pill"),
  qKeyPill: document.getElementById("q-key-pill"),
  qPromptTitle: document.getElementById("q-prompt-title"),
  qPromptContext: document.getElementById("q-prompt-context"),
  playPromptBtn: document.getElementById("play-prompt-btn"),
  playSlowBtn: document.getElementById("play-slow-btn"),
  playAnchorBtn: document.getElementById("play-anchor-btn"),
  toggleHintBtn: document.getElementById("toggle-hint-btn"),
  qHintBox: document.getElementById("q-hint-box"),
  staffCaption: document.getElementById("staff-caption"),
  staffContainer: document.getElementById("staff-container"),
  keyboardContainer: document.getElementById("keyboard-container"),
  choiceAuditionHint: document.getElementById("choice-audition-hint"),
  choicesGrid: document.getElementById("choices-grid"),
  feedbackBox: document.getElementById("feedback-box"),
  feedbackVerdict: document.getElementById("feedback-verdict"),
  feedbackSm2Pill: document.getElementById("feedback-sm2-pill"),
  feedbackStandard: document.getElementById("feedback-standard"),
  feedbackBarry: document.getElementById("feedback-barry"),
  nextQuestionBtn: document.getElementById("next-question-btn"),

  claspDrawer: document.getElementById("clasp-drawer"),
  claspWsSelect: document.getElementById("clasp-ws-select"),
  claspStoreRoot: document.getElementById("clasp-store-root"),
  claspActor: document.getElementById("clasp-actor"),
  claspRenderBtn: document.getElementById("clasp-render-btn"),
  claspRenderStatus: document.getElementById("clasp-render-status"),
  claspPreviewArea: document.getElementById("clasp-preview-area"),
  claspCandidatesRow: document.getElementById("clasp-candidates-row"),
  claspAudio: document.getElementById("clasp-audio"),
  claspFbNote: document.getElementById("clasp-fb-note"),
  claspFbConfirm: document.getElementById("clasp-fb-confirm"),
  claspSaveFbBtn: document.getElementById("clasp-save-fb-btn"),
  claspFbStatus: document.getElementById("clasp-fb-status"),

  sessionSummary: document.getElementById("session-summary"),
  sumEyebrow: document.getElementById("sum-eyebrow"),
  sumHeading: document.getElementById("sum-heading"),
  sumMessage: document.getElementById("sum-message"),
  sumAccuracy: document.getElementById("sum-accuracy"),
  sumTotal: document.getElementById("sum-total"),
  sumVerdict: document.getElementById("sum-verdict"),
  sumNextBtn: document.getElementById("sum-next-btn"),
  sumRetryBtn: document.getElementById("sum-retry-btn"),
  sumBackBtn: document.getElementById("sum-back-btn"),
};

// ============================================================================
// ERROR HELPERS & PROGRESSION GATES
// ============================================================================

function showError(err) {
  els.error.hidden = false;
  els.error.replaceChildren();
  const title = document.createElement("strong");
  title.textContent = err.code ? `${err.code}: ${err.message}` : String(err.message || err);
  els.error.append(title);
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

function isFreeRoam() {
  return state.persisted.prefs.unlockMode === "unlocked";
}

function isModuleCompleted(moduleId) {
  return Boolean(state.persisted.modules[moduleId]?.completed);
}

function isLessonCompleted(lessonId) {
  return Boolean(state.persisted.lessons[lessonId]?.completed);
}

function isModuleUnlocked(mod) {
  if (isFreeRoam() || mod.order === 1) return true;
  const prev = ROADMAP_MODULES.find((m) => m.order === mod.order - 1);
  return prev ? isModuleCompleted(prev.id) : true;
}

function isLessonUnlocked(mod, lesson) {
  if (!isModuleUnlocked(mod)) return false;
  if (isFreeRoam() || lesson.order === 1) return true;
  const prev = mod.lessons.find((l) => l.order === lesson.order - 1);
  return prev ? isLessonCompleted(prev.id) : true;
}

function isCapstoneUnlocked(mod) {
  if (!isModuleUnlocked(mod)) return false;
  if (isFreeRoam()) return true;
  return mod.lessons.every((l) => isLessonCompleted(l.id));
}

function isRefresherUnlocked(mod) {
  if (mod.order < 2) return false;
  if (isFreeRoam()) return true;
  return isModuleUnlocked(mod);
}

function getAllSm2Map() {
  const out = {};
  for (const [skId, rec] of Object.entries(state.persisted.skills)) {
    if (rec && rec.sm2) out[skId] = rec.sm2;
  }
  return out;
}

function getSkillStatus(skId) {
  const rec = state.persisted.skills[skId];
  if (!rec || !rec.sm2 || !rec.sm2.attempts) return "todo";
  if (rec.mastered) return "mastered";
  return "attempted";
}

function isSkillDue(skId) {
  const rec = state.persisted.skills[skId];
  if (!rec || !rec.sm2 || !rec.sm2.dueAt) return false;
  return rec.sm2.dueAt <= Date.now() || rec.sm2.ease < 2.1;
}

function computeHighestRefresherModule() {
  if (isFreeRoam()) {
    const sel = getModuleById(state.selectedModuleId);
    return sel.order >= 2 ? sel : ROADMAP_MODULES[1];
  }
  const unlocked = ROADMAP_MODULES.filter((m) => m.order >= 2 && isModuleUnlocked(m));
  if (unlocked.length > 0) return unlocked[unlocked.length - 1];
  return null;
}

function computeNextRecommendedAction() {
  for (const mod of ROADMAP_MODULES) {
    if (!isModuleUnlocked(mod)) break;
    for (const lesson of mod.lessons) {
      if (!isLessonCompleted(lesson.id)) {
        return {
          mode: "lesson",
          moduleId: mod.id,
          lessonId: lesson.id,
          eyebrow: `Next in ${mod.code} · Lesson ${lesson.order} of ${mod.lessons.length}`,
          title: `${mod.code} · ${lesson.title}`,
          subtitle: lesson.subtitle,
        };
      }
    }
    if (!isModuleCompleted(mod.id)) {
      return {
        mode: "capstone",
        moduleId: mod.id,
        eyebrow: `${mod.code} Lessons Complete · Ready for Capstone`,
        title: `${mod.code} Capstone Exam — ${mod.title}`,
        subtitle: `Pass this ${mod.capstoneCount}-question exam (≥ 80%) to complete ${mod.code} and unlock the next module.`,
      };
    }
  }
  const lastMod = ROADMAP_MODULES[ROADMAP_MODULES.length - 1];
  return {
    mode: "refresher",
    moduleId: lastMod.id,
    eyebrow: "All 8 Modules Completed!",
    title: "Full-Suite Cumulative Refresher (Modules 1–8)",
    subtitle: "Interleaved spaced-repetition refresher across every harmonic, melodic, and voicing skill.",
  };
}

// ============================================================================
// VIEW SWITCHING & GLOBAL KPIs
// ============================================================================

function switchView(viewName) {
  state.activeView = viewName;
  if (viewName !== "session") {
    audio.stopAll();
  }
  els.viewRoadmap.hidden = viewName !== "roadmap";
  els.viewPractice.hidden = viewName !== "practice";
  els.viewReview.hidden = viewName !== "review";
  els.viewSession.hidden = viewName !== "session";

  for (const [btn, v] of [
    [els.tabRoadmap, "roadmap"],
    [els.tabPractice, "practice"],
    [els.tabReview, "review"],
    [els.tabSession, "session"],
  ]) {
    btn.setAttribute("aria-pressed", String(viewName === v));
  }

  renderGlobalKpis();
  if (viewName === "roadmap") renderRoadmapView();
  if (viewName === "practice") renderPracticeView();
  if (viewName === "review") renderReviewView();
}

function renderGlobalKpis() {
  const completedMods = ROADMAP_MODULES.filter((m) => isModuleCompleted(m.id)).length;
  const masteredSkills = CORE_SKILLS.filter((s) => getSkillStatus(s.id) === "mastered").length;
  els.kpiModules.textContent = `${completedMods} / ${ROADMAP_MODULES.length} modules`;
  els.kpiSkills.textContent = `${masteredSkills} / ${CORE_SKILLS.length} core skills`;
  els.kpiStreak.textContent = `Streak: ${state.persisted.stats.streak}`;
  els.tabSession.hidden = !state.session;
}

// ============================================================================
// VIEW 1: PROGRESSIVE ROADMAP & MODULE DRAWER
// ============================================================================

function renderRoadmapView() {
  const nextAct = computeNextRecommendedAction();
  els.nextEyebrow.textContent = nextAct.eyebrow;
  els.nextTitle.textContent = nextAct.title;
  els.nextSubtitle.textContent = nextAct.subtitle;
  els.continuePathBtn.onclick = () => {
    state.previousOriginView = "roadmap";
    startSession(nextAct);
  };

  const refMod = computeHighestRefresherModule();
  els.globalRefresherBtn.disabled = !refMod;
  els.globalRefresherBtn.textContent = refMod
    ? `Cumulative Refresher (M1–${refMod.code})`
    : "Cumulative Refresher (Unlocks at M2)";
  els.globalRefresherBtn.onclick = () => {
    if (!refMod) return;
    state.previousOriginView = "roadmap";
    startSession({ mode: "refresher", moduleId: refMod.id });
  };

  // Group modules into their 4 sequential tiers
  const tiers = [];
  for (const mod of ROADMAP_MODULES) {
    let grp = tiers.find((t) => t.tier === mod.tier);
    if (!grp) {
      grp = { tier: mod.tier, tierLabel: mod.tierLabel, modules: [] };
      tiers.push(grp);
    }
    grp.modules.push(mod);
  }

  els.roadmapTrack.replaceChildren();
  tiers.forEach((tGrp, tIdx) => {
    if (tIdx > 0) {
      const conn = document.createElement("div");
      conn.className = "je-tier-connector";
      conn.textContent = "↓  Linear Roadmap Progression  ↓";
      els.roadmapTrack.append(conn);
    }

    const block = document.createElement("div");
    block.className = "je-tier-block";

    const header = document.createElement("div");
    header.className = "je-tier-header";
    const hTitle = document.createElement("strong");
    hTitle.textContent = tGrp.tierLabel;
    const tierDone = tGrp.modules.filter((m) => isModuleCompleted(m.id)).length;
    const hBadge = document.createElement("span");
    hBadge.className = tierDone === tGrp.modules.length ? "pk-pill pk-pill-measurement" : "pk-pill";
    hBadge.textContent = `${tierDone} / ${tGrp.modules.length} completed`;
    header.append(hTitle, hBadge);

    const grid = document.createElement("div");
    grid.className = "je-tier-nodes";

    for (const mod of tGrp.modules) {
      const unlocked = isModuleUnlocked(mod);
      const completed = isModuleCompleted(mod.id);
      const lessonsDone = mod.lessons.filter((l) => isLessonCompleted(l.id)).length;
      const unitsDone = lessonsDone + (completed ? 1 : 0);
      const totalUnits = mod.lessons.length + 1;

      const card = document.createElement("button");
      card.type = "button";
      card.className = [
        "je-node-card",
        completed ? "je-node-completed" : "",
        !unlocked ? "je-node-locked" : "",
      ].filter(Boolean).join(" ");
      card.setAttribute("aria-selected", String(state.selectedModuleId === mod.id));

      const top = document.createElement("div");
      top.className = "je-node-top";
      const code = document.createElement("span");
      code.className = "je-node-code";
      code.textContent = mod.code;

      const status = document.createElement("span");
      status.className = completed
        ? "pk-pill pk-pill-measurement"
        : unlocked
          ? "pk-pill pk-pill-authored"
          : "pk-pill";
      status.textContent = completed
        ? `✓ ${Math.round((state.persisted.modules[mod.id]?.bestCapstoneScore || 1) * 100)}%`
        : unlocked
          ? `${unitsDone}/${totalUnits} units`
          : "Locked";
      top.append(code, status);

      const title = document.createElement("span");
      title.className = "je-node-title";
      title.textContent = mod.title;

      const syms = document.createElement("span");
      syms.className = "je-node-symbols mono";
      syms.textContent = mod.badgeSymbols;

      const meter = document.createElement("progress");
      meter.className = completed ? "pk-meter pk-meter-measurement" : "pk-meter";
      meter.max = totalUnits;
      meter.value = unitsDone;

      card.append(top, title, syms, meter);
      card.addEventListener("click", () => {
        state.selectedModuleId = mod.id;
        renderRoadmapView();
      });
      grid.append(card);
    }

    block.append(header, grid);
    els.roadmapTrack.append(block);
  });

  renderModuleDrawer(getModuleById(state.selectedModuleId));
}

function renderModuleDrawer(mod) {
  const unlocked = isModuleUnlocked(mod);
  const completed = isModuleCompleted(mod.id);
  const lessonsDone = mod.lessons.filter((l) => isLessonCompleted(l.id)).length;
  const totalUnits = mod.lessons.length + 1;
  const unitsDone = lessonsDone + (completed ? 1 : 0);

  els.drawerTier.textContent = mod.tierLabel;
  els.drawerStatus.className = completed
    ? "pk-pill pk-pill-measurement"
    : unlocked
      ? "pk-pill pk-pill-authored"
      : "pk-pill";
  els.drawerStatus.textContent = completed
    ? "Completed ✓"
    : unlocked
      ? "Unlocked"
      : `Pass M${mod.order - 1} Capstone to Unlock`;
  els.drawerTitle.textContent = `${mod.code} · ${mod.title}`;
  els.drawerDesc.textContent = mod.subtitle;
  els.drawerProgressLabel.textContent = `${unitsDone} / ${totalUnits} units`;
  els.drawerProgressBar.max = totalUnits;
  els.drawerProgressBar.value = unitsDone;

  // Render 4 sequential lessons
  els.drawerLessons.replaceChildren(
    ...mod.lessons.map((lesson) => {
      const lDone = isLessonCompleted(lesson.id);
      const lUnlocked = isLessonUnlocked(mod, lesson);
      const rec = state.persisted.lessons[lesson.id];

      const row = document.createElement("div");
      row.className = lDone ? "je-unit-row je-unit-row-done" : "je-unit-row";

      const info = document.createElement("div");
      info.className = "je-unit-info";
      const strong = document.createElement("strong");
      strong.textContent = `${mod.order}.${lesson.order} ${lesson.title}`;
      const sub = document.createElement("span");
      sub.textContent = rec
        ? `${lesson.subtitle} · Best: ${Math.round(rec.bestScore * 100)}%`
        : `${lesson.subtitle} · ${lesson.questionCount} questions`;
      info.append(strong, sub);

      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = lDone ? "pk-btn pk-btn-secondary pk-btn-sm" : "pk-btn pk-btn-sm";
      btn.disabled = !lUnlocked;
      btn.textContent = lDone ? "Practice" : lUnlocked ? "Start" : "Locked";
      btn.addEventListener("click", () => {
        state.previousOriginView = "roadmap";
        startSession({ mode: "lesson", moduleId: mod.id, lessonId: lesson.id });
      });

      row.append(info, btn);
      return row;
    }),
  );

  // Render Capstone Exam + Cumulative Refresher
  const examNodes = [];
  const capUnlocked = isCapstoneUnlocked(mod);
  const modRec = state.persisted.modules[mod.id];

  const capRow = document.createElement("div");
  capRow.className = completed ? "je-unit-row je-unit-row-done" : "je-unit-row je-unit-row-exam";
  const capInfo = document.createElement("div");
  capInfo.className = "je-unit-info";
  const capTitle = document.createElement("strong");
  capTitle.textContent = `${mod.code} Capstone Quiz (${mod.capstoneCount} Questions)`;
  const capSub = document.createElement("span");
  capSub.textContent = modRec?.bestCapstoneScore !== undefined
    ? `Best: ${Math.round(modRec.bestCapstoneScore * 100)}% · Pass ≥ 80% (no hints)`
    : "End-of-module mastery exam across all 4 lessons (≥ 80% unlocks next module)";
  capInfo.append(capTitle, capSub);

  const capBtn = document.createElement("button");
  capBtn.type = "button";
  capBtn.className = completed ? "pk-btn pk-btn-secondary pk-btn-sm" : "pk-btn pk-btn-sm";
  capBtn.disabled = !capUnlocked;
  capBtn.textContent = completed ? "Retake" : capUnlocked ? "Take Quiz" : "Finish Lessons";
  capBtn.addEventListener("click", () => {
    state.previousOriginView = "roadmap";
    startSession({ mode: "capstone", moduleId: mod.id });
  });
  capRow.append(capInfo, capBtn);
  examNodes.push(capRow);

  if (mod.order >= 2) {
    const refUnlocked = isRefresherUnlocked(mod);
    const refRow = document.createElement("div");
    refRow.className = "je-unit-row je-unit-row-refresher";
    const refInfo = document.createElement("div");
    refInfo.className = "je-unit-info";
    const refTitle = document.createElement("strong");
    refTitle.textContent = `Cumulative Refresher (M1–${mod.code} · ${mod.refresherCount} Q)`;
    const refSub = document.createElement("span");
    refSub.textContent = `Interleaved review across Modules 1 through ${mod.order} weighted by SM-2 ease`;
    refInfo.append(refTitle, refSub);

    const refBtn = document.createElement("button");
    refBtn.type = "button";
    refBtn.className = "pk-btn pk-btn-secondary pk-btn-sm";
    refBtn.disabled = !refUnlocked;
    refBtn.textContent = refUnlocked ? "Refresher" : "Locked";
    refBtn.addEventListener("click", () => {
      state.previousOriginView = "roadmap";
      startSession({ mode: "refresher", moduleId: mod.id });
    });
    refRow.append(refInfo, refBtn);
    examNodes.push(refRow);
  }
  els.drawerExams.replaceChildren(...examNodes);

  // Standard Nomenclature Cheat Sheet
  els.drawerNomenclature.replaceChildren();
  for (const [sym, meaning] of mod.nomenclatureSheet || []) {
    const dt = document.createElement("dt");
    dt.className = "mono";
    dt.textContent = sym;
    const dd = document.createElement("dd");
    dd.textContent = meaning;
    els.drawerNomenclature.append(dt, dd);
  }
}

// ============================================================================
// VIEW 2: PRACTICE — CORE SKILLS TABLE (NEETCODE CORE SKILLS STYLE)
// ============================================================================

function getFilteredCoreSkills() {
  const q = els.skillSearch.value.trim().toLowerCase();
  const topic = els.skillTopicFilter.value;
  const diff = els.skillDiffFilter.value;
  const statusFilter = els.skillStatusFilter.value;

  return CORE_SKILLS.filter((sk) => {
    if (topic && sk.topicId !== topic) return false;
    if (diff && sk.difficulty !== diff) return false;
    const st = getSkillStatus(sk.id);
    const rec = state.persisted.skills[sk.id];
    if (statusFilter === "mastered" && st !== "mastered") return false;
    if (statusFilter === "attempted" && st !== "attempted") return false;
    if (statusFilter === "todo" && st !== "todo") return false;
    if (statusFilter === "due" && !isSkillDue(sk.id)) return false;
    if (statusFilter === "starred" && !rec?.starred) return false;
    if (q) {
      const hay = `${sk.code} ${sk.title} ${sk.symbols} ${sk.difficulty}`.toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });
}

function buildSkillTable(skills) {
  const table = document.createElement("table");
  table.className = "pk-table";
  const thead = document.createElement("thead");
  const headRow = document.createElement("tr");
  for (const col of ["Status", "★", "#", "Core Skill (Standard Nomenclature)", "Symbols", "Difficulty", "Mastery / SM-2", "Action"]) {
    const th = document.createElement("th");
    th.textContent = col;
    headRow.append(th);
  }
  thead.append(headRow);

  const tbody = document.createElement("tbody");
  for (const sk of skills) {
    const tr = document.createElement("tr");
    const st = getSkillStatus(sk.id);
    const rec = state.persisted.skills[sk.id] || {};

    // Status dot
    const tdStatus = document.createElement("td");
    const dot = document.createElement("span");
    dot.className = [
      "je-status-dot",
      st === "mastered" ? "je-status-mastered" : st === "attempted" ? "je-status-attempted" : "",
    ].filter(Boolean).join(" ");
    dot.textContent = st === "mastered" ? "✓" : st === "attempted" ? "◐" : "○";
    dot.title = st === "mastered" ? "Mastered" : st === "attempted" ? "In progress" : "Unattempted";
    tdStatus.append(dot);

    // Star bookmark
    const tdStar = document.createElement("td");
    const starBtn = document.createElement("button");
    starBtn.type = "button";
    starBtn.className = "je-star-btn";
    starBtn.setAttribute("aria-pressed", String(Boolean(rec.starred)));
    starBtn.setAttribute("aria-label", `Star ${sk.title}`);
    starBtn.textContent = rec.starred ? "★" : "☆";
    starBtn.addEventListener("click", () => {
      const cur = state.persisted.skills[sk.id] || {};
      state.persisted.skills[sk.id] = { ...cur, starred: !cur.starred };
      savePersistedState();
      renderPracticeView();
    });
    tdStar.append(starBtn);

    // Code
    const tdCode = document.createElement("td");
    tdCode.className = "mono pk-muted";
    tdCode.textContent = sk.code;

    // Title
    const tdTitle = document.createElement("td");
    const titleStrong = document.createElement("strong");
    titleStrong.textContent = sk.title;
    tdTitle.append(titleStrong);

    // Symbols
    const tdSyms = document.createElement("td");
    const symCode = document.createElement("code");
    symCode.textContent = sk.symbols;
    tdSyms.append(symCode);

    // Difficulty pill
    const tdDiff = document.createElement("td");
    const diffPill = document.createElement("span");
    diffPill.className =
      sk.difficulty === "Foundation"
        ? "pk-pill pk-pill-measurement"
        : sk.difficulty === "Intermediate"
          ? "pk-pill pk-pill-hypothesis"
          : "pk-pill pk-pill-warn";
    diffPill.textContent = sk.difficulty;
    tdDiff.append(diffPill);

    // Mastery & SM-2
    const tdSm2 = document.createElement("td");
    tdSm2.className = "mono pk-muted";
    if (rec.sm2 && rec.sm2.attempts > 0) {
      const bestPct = Math.round((rec.bestScore || (rec.sm2.correctCount / rec.sm2.attempts)) * 100);
      const dueTag = isSkillDue(sk.id) ? " · DUE" : "";
      tdSm2.textContent = `${bestPct}% · E${rec.sm2.ease.toFixed(2)}${dueTag}`;
    } else {
      tdSm2.textContent = "—";
    }

    // Practice button
    const tdAct = document.createElement("td");
    const actBtn = document.createElement("button");
    actBtn.type = "button";
    actBtn.className = st === "mastered" ? "pk-btn pk-btn-secondary pk-btn-sm" : "pk-btn pk-btn-sm";
    actBtn.textContent = "Practice";
    actBtn.addEventListener("click", () => {
      state.previousOriginView = "practice";
      startSession({ mode: "skill", skillId: sk.id, count: 8 });
    });
    tdAct.append(actBtn);

    tr.append(tdStatus, tdStar, tdCode, tdTitle, tdSyms, tdDiff, tdSm2, tdAct);
    tbody.append(tr);
  }
  table.append(thead, tbody);
  return table;
}

function renderPracticeView() {
  // Update top breakdown counters
  const byDiff = (d) => {
    const all = CORE_SKILLS.filter((s) => s.difficulty === d);
    const done = all.filter((s) => getSkillStatus(s.id) === "mastered");
    return [done.length, all.length];
  };
  const [easyDone, easyAll] = byDiff("Foundation");
  const [medDone, medAll] = byDiff("Intermediate");
  const [hardDone, hardAll] = byDiff("Advanced");
  const totalDone = easyDone + medDone + hardDone;

  els.statTotalMastered.textContent = `${totalDone} / ${CORE_SKILLS.length}`;
  els.meterTotalMastered.max = CORE_SKILLS.length;
  els.meterTotalMastered.value = totalDone;

  els.statEasyMastered.textContent = `${easyDone} / ${easyAll}`;
  els.meterEasyMastered.max = easyAll;
  els.meterEasyMastered.value = easyDone;

  els.statMedMastered.textContent = `${medDone} / ${medAll}`;
  els.meterMedMastered.max = medAll;
  els.meterMedMastered.value = medDone;

  els.statHardMastered.textContent = `${hardDone} / ${hardAll}`;
  els.meterHardMastered.max = hardAll;
  els.meterHardMastered.value = hardDone;

  const { totalAnswered, totalCorrect } = state.persisted.stats;
  els.statLifetimeAcc.textContent = totalAnswered > 0
    ? `${Math.round((totalCorrect / totalAnswered) * 100)}%`
    : "—";
  els.statTotalAnswered.textContent = `${totalAnswered} question${totalAnswered === 1 ? "" : "s"} graded`;

  const grouped = Boolean(state.persisted.prefs.groupByTopic);
  els.groupByTopicBtn.setAttribute("aria-pressed", String(grouped));
  els.flatTableBtn.setAttribute("aria-pressed", String(!grouped));

  const filtered = getFilteredCoreSkills();
  els.practiceCatalogBody.replaceChildren();

  if (filtered.length === 0) {
    const empty = document.createElement("div");
    empty.className = "pk-notice";
    empty.textContent = "No core skills match the active search/filter criteria.";
    els.practiceCatalogBody.append(empty);
    return;
  }

  if (!grouped) {
    els.practiceCatalogBody.append(buildSkillTable(filtered));
    return;
  }

  for (const topic of SKILL_TOPICS) {
    const matching = filtered.filter((s) => s.topicId === topic.id);
    if (matching.length === 0) continue;
    const allInTopic = CORE_SKILLS.filter((s) => s.topicId === topic.id);
    const doneInTopic = allInTopic.filter((s) => getSkillStatus(s.id) === "mastered").length;

    const details = document.createElement("details");
    details.className = "je-topic-group";
    details.open = true;

    const summary = document.createElement("summary");
    const left = document.createElement("span");
    left.textContent = topic.title;

    const right = document.createElement("div");
    right.className = "je-topic-meter-wrap";
    const countLbl = document.createElement("span");
    countLbl.className = "pk-muted mono";
    countLbl.textContent = `${doneInTopic} / ${allInTopic.length}`;
    const meter = document.createElement("progress");
    meter.className = "pk-meter pk-meter-measurement";
    meter.max = allInTopic.length;
    meter.value = doneInTopic;
    right.append(countLbl, meter);

    summary.append(left, right);
    details.append(summary, buildSkillTable(matching));
    els.practiceCatalogBody.append(details);
  }
}

// ============================================================================
// VIEW 3: REVIEW & COMPLETED MODULES + NOMENCLATURE GLOSSARY
// ============================================================================

function renderReviewView() {
  const completedMods = ROADMAP_MODULES.filter((m) => isModuleCompleted(m.id));
  const passedLessons = ROADMAP_MODULES.flatMap((m) => m.lessons).filter((l) => isLessonCompleted(l.id));
  const practicedSkills = CORE_SKILLS.filter((s) => (state.persisted.skills[s.id]?.sm2?.attempts || 0) > 0);
  const dueSkills = practicedSkills.filter((s) => isSkillDue(s.id));

  els.revModCount.textContent = `${completedMods.length} / ${ROADMAP_MODULES.length}`;
  els.revLessonCount.textContent = `${passedLessons.length} / 32`;
  els.revDueCount.textContent = String(dueSkills.length);
  els.revRefresherCount.textContent = String(state.persisted.stats.refreshersCompleted || 0);

  els.smartReviewBtn.onclick = () => {
    state.previousOriginView = "review";
    const poolIds = practicedSkills.length > 0
      ? practicedSkills.map((s) => s.id)
      : CORE_SKILLS.slice(0, 6).map((s) => s.id);
    startSession({ mode: "smart_review", skillIds: poolIds });
  };

  const highestCompleted = completedMods.length >= 2
    ? completedMods[completedMods.length - 1]
    : computeHighestRefresherModule() || ROADMAP_MODULES[1];
  els.reviewCumulativeBtn.onclick = () => {
    state.previousOriginView = "review";
    startSession({ mode: "refresher", moduleId: highestCompleted.id });
  };

  // Modules with either completion OR at least 1 completed lesson
  const reviewableModules = ROADMAP_MODULES.filter(
    (m) => isModuleCompleted(m.id) || m.lessons.some((l) => isLessonCompleted(l.id)),
  );

  els.completedModulesGrid.replaceChildren();
  if (reviewableModules.length === 0) {
    const notice = document.createElement("div");
    notice.className = "pk-notice";
    notice.textContent = "Complete your first lesson or module in the Roadmap to populate your personal review deck — or click 'Practice SM-2 Weak-Spot & Due Queue' above to launch an immediate review session.";
    els.completedModulesGrid.append(notice);
  } else {
    for (const mod of reviewableModules) {
      const done = isModuleCompleted(mod.id);
      const lDoneCount = mod.lessons.filter((l) => isLessonCompleted(l.id)).length;
      const modSkills = CORE_SKILLS.filter((s) => s.moduleId === mod.id);
      const modDue = modSkills.filter((s) => isSkillDue(s.id));
      const bestCap = state.persisted.modules[mod.id]?.bestCapstoneScore;

      const card = document.createElement("div");
      card.className = "pk-panel je-review-card";

      const top = document.createElement("div");
      top.className = "pk-stack";

      const head = document.createElement("div");
      head.className = "pk-between";
      const badge = document.createElement("span");
      badge.className = done ? "pk-pill pk-pill-measurement" : "pk-pill pk-pill-hypothesis";
      badge.textContent = done
        ? `Completed · Capstone ${Math.round((bestCap || 1) * 100)}%`
        : `In Progress · ${lDoneCount}/${mod.lessons.length} lessons`;
      const duePill = document.createElement("span");
      duePill.className = modDue.length > 0 ? "pk-pill pk-pill-warn" : "pk-pill";
      duePill.textContent = modDue.length > 0 ? `${modDue.length} due` : "Fresh";
      head.append(badge, duePill);

      const h3 = document.createElement("h3");
      h3.textContent = `${mod.code} · ${mod.title}`;
      const sub = document.createElement("p");
      sub.className = "pk-muted pk-no-margin";
      sub.textContent = mod.subtitle;

      const lessonChips = document.createElement("div");
      lessonChips.className = "pk-row";
      for (const lesson of mod.lessons) {
        if (!isLessonCompleted(lesson.id) && !done) continue;
        const lBtn = document.createElement("button");
        lBtn.type = "button";
        lBtn.className = "pk-btn pk-btn-ghost pk-btn-sm";
        lBtn.textContent = `↻ ${mod.order}.${lesson.order} ${lesson.title}`;
        lBtn.addEventListener("click", () => {
          state.previousOriginView = "review";
          startSession({ mode: "lesson", moduleId: mod.id, lessonId: lesson.id });
        });
        lessonChips.append(lBtn);
      }

      top.append(head, h3, sub, lessonChips);

      const actions = document.createElement("div");
      actions.className = "pk-row";
      const mixBtn = document.createElement("button");
      mixBtn.type = "button";
      mixBtn.className = "pk-btn pk-btn-sm";
      mixBtn.textContent = "Practice Module Mix";
      mixBtn.addEventListener("click", () => {
        state.previousOriginView = "review";
        startSession({ mode: "module_review", moduleId: mod.id });
      });

      const capBtn = document.createElement("button");
      capBtn.type = "button";
      capBtn.className = "pk-btn pk-btn-secondary pk-btn-sm";
      capBtn.textContent = "Retake Capstone";
      capBtn.addEventListener("click", () => {
        state.previousOriginView = "review";
        startSession({ mode: "capstone", moduleId: mod.id });
      });

      actions.append(mixBtn, capBtn);
      if (mod.order >= 2) {
        const refBtn = document.createElement("button");
        refBtn.type = "button";
        refBtn.className = "pk-btn pk-btn-secondary pk-btn-sm";
        refBtn.textContent = `Refresher (M1–${mod.code})`;
        refBtn.addEventListener("click", () => {
          state.previousOriginView = "review";
          startSession({ mode: "refresher", moduleId: mod.id });
        });
        actions.append(refBtn);
      }

      card.append(top, actions);
      els.completedModulesGrid.append(card);
    }
  }
}

function populateReferenceGlossary() {
  const entries = [
    ...Object.values(CHORD_QUALITIES)
      .filter((q) => ["6", "m6", "maj7", "m7b5", "dim7", "m_maj7", "7b9", "7s11", "13b9", "7alt"].includes(q.id))
      .map((q) => ({
        sym: `C${q.suffix}`,
        name: q.fullName,
        bridge: q.barryNote,
      })),
    ...UPPER_STRUCTURE_TRIADS.slice(0, 4).map((u) => ({
      sym: u.ustLabel,
      name: `Yields V${u.resultQuality} (${u.tensions})`,
      bridge: u.barrySource,
    })),
    ...["dorian", "lydian_dominant", "altered", "half_whole_dim"].map((id) => ({
      sym: JAZZ_SCALES[id].name,
      name: `Degrees: ${JAZZ_SCALES[id].formula}`,
      bridge: JAZZ_SCALES[id].barryBridge,
    })),
  ];

  els.referenceGlossary.replaceChildren(
    ...entries.map((e) => {
      const box = document.createElement("div");
      box.className = "je-glossary-item";
      const st = document.createElement("strong");
      st.textContent = e.sym;
      const nm = document.createElement("span");
      nm.className = "pk-muted mono";
      nm.textContent = e.name;
      const br = document.createElement("span");
      br.className = "pk-muted";
      br.textContent = e.bridge;
      box.append(st, nm, br);
      return box;
    }),
  );
}

// ============================================================================
// VIEW 4: INTERACTIVE EAR-TRAINING SESSION PLAYER
// ============================================================================

function startSession(spec) {
  clearError();
  const keyId = state.persisted.prefs.keyScope || "adaptive";
  const deck = buildSessionDeck({ ...spec, keyId }, getAllSm2Map(), (Date.now() ^ (Math.random() * 1e9)) >>> 0);

  state.session = {
    sessionToken: ++state.sessionCounter,
    spec,
    deck,
    index: 0,
    initialCount: deck.questions.length,
    firstTryCorrect: 0,
    firstTryGraded: 0,
    answered: false,
    pickedChoiceId: null,
    hintShown: false,
    questionStartedAt: Date.now(),
  };

  resetClaspPreviewForQuestion();
  switchView("session");
  renderActiveQuestion();
}

function currentQuestion() {
  if (!state.session) return null;
  return state.session.deck.questions[state.session.index] || null;
}

function renderActiveQuestion() {
  const sess = state.session;
  if (!sess) return;
  const q = currentQuestion();
  if (!q) {
    renderSessionSummary();
    return;
  }

  els.questionStage.hidden = false;
  els.sessionSummary.hidden = true;

  const modeLabels = {
    lesson: "Guided Lesson",
    capstone: "Module Capstone Exam (No Hints)",
    refresher: "Cumulative Interleaved Refresher",
    module_review: "Completed Module Review",
    smart_review: "SM-2 Spaced-Repetition Queue",
    skill: "Core Skills Practice",
  };
  els.sessionModeEyebrow.textContent = modeLabels[sess.deck.mode] || "Ear-Training Drill";
  els.sessionTitle.textContent = sess.deck.title;

  const isRetry = Boolean(q.isRetry);
  els.sessionRetryPill.hidden = !isRetry;
  els.sessionCounterPill.textContent = isRetry
    ? `Missed-Concept Retry (${sess.index + 1} / ${sess.deck.questions.length})`
    : `Question ${Math.min(sess.index + 1, sess.initialCount)} of ${sess.initialCount}`;
  els.sessionScorePill.textContent = `First-try: ${sess.firstTryCorrect} / ${sess.firstTryGraded}`;
  els.sessionProgress.max = sess.deck.questions.length;
  els.sessionProgress.value = sess.index;

  els.qTopicPill.textContent = q.topicTitle;
  els.qKeyPill.textContent = `Concert ${q.key.label} · ${q.bpm} BPM`;
  els.qPromptTitle.textContent = q.promptTitle;
  els.qPromptContext.textContent = q.promptContext;

  sess.answered = false;
  sess.pickedChoiceId = null;
  sess.hintShown = false;
  sess.questionStartedAt = Date.now();

  els.toggleHintBtn.hidden = !sess.deck.allowHints;
  els.qHintBox.hidden = true;
  els.qHintBox.textContent = q.hint;

  els.feedbackBox.hidden = true;
  els.choiceAuditionHint.hidden = true;
  els.staffCaption.textContent = "Tonic anchor shown · Mystery measure unmasks after you answer";

  renderNotationAndKeyboard(q, false);
  renderQuestionChoices(q);
  resetClaspPreviewForQuestion();

  if (state.persisted.prefs.autoPlay === "on") {
    audio.playQuestion(q, "normal");
  }
}

function renderNotationAndKeyboard(q, revealed) {
  const guideMidis = new Set((q.guidePitches || []).map((p) => p.midi));
  renderGrandStaff(els.staffContainer, q.staffBars, { revealed, guideMidis });
  renderPianoKeyboard(els.keyboardContainer, {
    highlightPitches: q.highlightPitches || [],
    guidePitches: q.guidePitches || [],
    revealed,
    preferFlats: q.key.preferFlats,
    onKeyClick: (midi) => audio.playSingleMidi(midi),
  });
}

function renderQuestionChoices(q) {
  const sess = state.session;
  const choiceLabelEl = document.getElementById("choices-heading-label");
  if (choiceLabelEl) {
    choiceLabelEl.textContent = `Select Standard Symbol / Analysis (Keys 1–${q.choices.length})`;
  }
  els.choicesGrid.replaceChildren(
    ...q.choices.map((ch, idx) => {
      const card = document.createElement("div");
      let cls = "je-choice-card";
      if (sess.answered) {
        if (ch.id === q.correctChoiceId) cls += " je-choice-correct";
        else if (ch.id === sess.pickedChoiceId) cls += " je-choice-wrong";
      }
      card.className = cls;

      const selBtn = document.createElement("button");
      selBtn.type = "button";
      selBtn.className = "je-choice-select-btn";
      selBtn.disabled = sess.answered;

      const keyBadge = document.createElement("span");
      keyBadge.className = "je-choice-key mono";
      keyBadge.textContent = String(idx + 1);

      const copy = document.createElement("div");
      copy.className = "je-choice-copy";
      const sym = document.createElement("span");
      sym.className = "je-choice-symbol";
      sym.textContent = ch.symbol;
      const sub = document.createElement("span");
      sub.className = "je-choice-sub";
      sub.textContent = ch.subtitle || "";
      copy.append(sym, sub);

      const visualEl = ch.visual ? renderChoiceVisual(ch.visual) : null;
      if (visualEl && ch.visual.kind !== "stack") {
        copy.append(visualEl);
      }

      selBtn.append(keyBadge, copy);
      if (visualEl && ch.visual.kind === "stack") {
        selBtn.append(visualEl);
      }
      selBtn.addEventListener("click", () => submitChoice(ch.id));
      card.append(selBtn);

      if (sess.answered && Array.isArray(ch.previewEvents) && ch.previewEvents.length > 0) {
        const hearBtn = document.createElement("button");
        hearBtn.type = "button";
        hearBtn.className = "pk-btn pk-btn-secondary pk-btn-sm";
        hearBtn.textContent = "▶ Hear";
        hearBtn.title = `Audition ${ch.symbol}`;
        hearBtn.addEventListener("click", () => {
          audio.playEvents(ch.previewEvents, q.bpm);
        });
        card.append(hearBtn);
      }

      return card;
    }),
  );
}

function submitChoice(choiceId) {
  const sess = state.session;
  const q = currentQuestion();
  if (!sess || !q || sess.answered) return;

  sess.answered = true;
  sess.pickedChoiceId = choiceId;
  const correct = choiceId === q.correctChoiceId;
  const elapsedMs = Date.now() - sess.questionStartedAt;

  if (!q.isRetry) {
    sess.firstTryGraded += 1;
    if (correct) sess.firstTryCorrect += 1;
  }

  // Update lifetime stats & streak
  state.persisted.stats.totalAnswered += 1;
  if (correct) {
    state.persisted.stats.totalCorrect += 1;
    state.persisted.stats.streak += 1;
    if (state.persisted.stats.streak > state.persisted.stats.bestStreak) {
      state.persisted.stats.bestStreak = state.persisted.stats.streak;
    }
  } else {
    state.persisted.stats.streak = 0;
  }

  // Update SM-2 spaced-repetition card for this skill
  const prevSkill = state.persisted.skills[q.skillId] || {};
  const nextSm2 = updateSm2Card(prevSkill.sm2, correct, elapsedMs);
  state.persisted.skills[q.skillId] = {
    ...prevSkill,
    sm2: nextSm2,
  };

  // Duolingo-style retry loop in guided lessons if missed on first pass!
  if (!correct && !q.isRetry && sess.deck.mode === "lesson") {
    const retryQ = generateQuestionForSkill(
      q.skillId,
      mixSeed(Date.now() + sess.deck.questions.length * 3571),
      { keyId: state.persisted.prefs.keyScope || "adaptive" },
    );
    retryQ.isRetry = true;
    sess.deck.questions.push(retryQ);
  }

  savePersistedState();
  renderGlobalKpis();

  // Reveal full Grand Staff notation & interactive keyboard highlights
  els.staffCaption.textContent = "Full spelled Grand Staff engraving & voice-leading revealed";
  els.choiceAuditionHint.hidden = false;
  renderNotationAndKeyboard(q, true);
  renderQuestionChoices(q);

  const correctChoice = q.choices.find((c) => c.id === q.correctChoiceId);
  els.feedbackBox.hidden = false;
  els.feedbackBox.className = correct ? "je-feedback-box" : "je-feedback-box je-feedback-wrong";
  els.feedbackVerdict.textContent = correct
    ? `✓ Correct — ${correctChoice ? correctChoice.symbol : ""}`
    : `Not quite — target was ${correctChoice ? correctChoice.symbol : ""}`;
  els.feedbackSm2Pill.textContent = `SM-2 Ease ${nextSm2.ease.toFixed(2)} · Next ${nextSm2.intervalDays}d`;
  els.feedbackStandard.textContent = `Standard Analysis: ${q.standardExplanation}`;
  els.feedbackBarry.textContent = `6th-Diminished / Symmetric Lens: ${q.barryBridgeNote}`;
  els.sessionScorePill.textContent = `First-try: ${sess.firstTryCorrect} / ${sess.firstTryGraded}`;
}

function advanceQuestion() {
  const sess = state.session;
  if (!sess || !sess.answered) return;
  audio.stopAll();
  sess.index += 1;
  if (sess.index >= sess.deck.questions.length) {
    renderSessionSummary();
  } else {
    renderActiveQuestion();
  }
}

function renderSessionSummary() {
  const sess = state.session;
  if (!sess) return;
  resetClaspPreviewForQuestion();
  els.questionStage.hidden = true;
  els.sessionSummary.hidden = false;
  els.sessionProgress.max = sess.deck.questions.length;
  els.sessionProgress.value = sess.deck.questions.length;

  const accuracy = sess.initialCount > 0 ? sess.firstTryCorrect / sess.initialCount : 0;
  const pct = Math.round(accuracy * 100);
  const passed = accuracy >= (sess.deck.passThreshold || 0.75);

  // Record completion according to session mode
  if (sess.deck.mode === "lesson" && sess.deck.lessonId) {
    const prev = state.persisted.lessons[sess.deck.lessonId] || { bestScore: 0, attempts: 0 };
    // Completing a lesson (including clearing any retry queue!) or hitting ≥ 75% unlocks the next lesson
    state.persisted.lessons[sess.deck.lessonId] = {
      completed: true,
      bestScore: Math.max(prev.bestScore || 0, accuracy),
      attempts: (prev.attempts || 0) + 1,
      lastAt: Date.now(),
    };
    if (accuracy >= 0.8) {
      const mod = getModuleById(sess.deck.moduleId);
      const lesson = mod.lessons.find((l) => l.id === sess.deck.lessonId);
      for (const skId of lesson?.skillIds || []) {
        const cur = state.persisted.skills[skId] || {};
        state.persisted.skills[skId] = { ...cur, mastered: true, bestScore: Math.max(cur.bestScore || 0, accuracy) };
      }
    }
  } else if (sess.deck.mode === "capstone" && sess.deck.moduleId) {
    const prev = state.persisted.modules[sess.deck.moduleId] || { bestCapstoneScore: 0, attempts: 0 };
    const nowCompleted = Boolean(prev.completed || passed);
    state.persisted.modules[sess.deck.moduleId] = {
      completed: nowCompleted,
      bestCapstoneScore: Math.max(prev.bestCapstoneScore || 0, accuracy),
      attempts: (prev.attempts || 0) + 1,
      completedAt: nowCompleted ? (prev.completedAt || Date.now()) : null,
    };
    if (passed) {
      const mod = getModuleById(sess.deck.moduleId);
      for (const l of mod.lessons) {
        const lp = state.persisted.lessons[l.id] || {};
        state.persisted.lessons[l.id] = { ...lp, completed: true, bestScore: Math.max(lp.bestScore || 0, accuracy) };
      }
      for (const sk of CORE_SKILLS.filter((s) => s.moduleId === mod.id)) {
        const sp = state.persisted.skills[sk.id] || {};
        state.persisted.skills[sk.id] = { ...sp, mastered: true, bestScore: Math.max(sp.bestScore || 0, accuracy) };
      }
      const nextMod = ROADMAP_MODULES.find((m) => m.order === mod.order + 1);
      if (nextMod) state.selectedModuleId = nextMod.id;
    }
  } else if (sess.deck.mode === "refresher") {
    if (passed) {
      state.persisted.stats.refreshersCompleted = (state.persisted.stats.refreshersCompleted || 0) + 1;
    }
  } else if (sess.deck.mode === "skill" && sess.deck.skillId) {
    const prev = state.persisted.skills[sess.deck.skillId] || {};
    state.persisted.skills[sess.deck.skillId] = {
      ...prev,
      mastered: Boolean(prev.mastered || accuracy >= 0.8),
      bestScore: Math.max(prev.bestScore || 0, accuracy),
    };
  }

  savePersistedState();
  renderGlobalKpis();

  els.sumEyebrow.textContent = sess.deck.title;
  els.sumAccuracy.textContent = `${pct}%`;
  els.sumTotal.textContent = `${sess.deck.questions.length} (${sess.firstTryCorrect}/${sess.initialCount} first-try)`;

  if (sess.deck.mode === "capstone") {
    els.sumVerdict.textContent = passed ? "Capstone Passed ✓" : "Below 80% Pass Mark";
    els.sumHeading.textContent = passed
      ? `${pct}% — Module Completed & Next Module Unlocked!`
      : `${pct}% — Score 80% or Higher to Pass Capstone`;
    els.sumMessage.textContent = passed
      ? "Your module mastery is recorded, its Core Skills are marked mastered, and the next Roadmap module + cumulative refresher are ready."
      : "Review the lessons or try a fresh Capstone seed to lock in 80%+ mastery.";
  } else {
    els.sumVerdict.textContent = passed ? "Unit Complete ✓" : "Completed with Retries";
    els.sumHeading.textContent = `${pct}% First-Try Accuracy — Session Finished!`;
    els.sumMessage.textContent = "All SM-2 spaced-repetition intervals have been updated in your local practice log.";
  }

  const nextAct = computeNextRecommendedAction();
  els.sumNextBtn.textContent = state.previousOriginView === "practice"
    ? "Back to Core Skills Catalog"
    : `Next: ${nextAct.title} →`;
  els.sumNextBtn.onclick = () => {
    if (state.previousOriginView === "practice") {
      state.session = null;
      switchView("practice");
    } else {
      startSession(nextAct);
    }
  };

  els.sumRetryBtn.onclick = () => startSession(sess.spec);
  els.sumBackBtn.onclick = () => {
    const dest = state.previousOriginView || "roadmap";
    state.session = null;
    switchView(dest);
  };
}

// ============================================================================
// POCKET CLASP REFERENCE SYNTH & HUMAN LISTENING BRIDGE (pocket.clasp/v1)
// ============================================================================

function activeQuestionToken() {
  const sess = state.session;
  const q = currentQuestion();
  if (!sess || !q || !els.sessionSummary.hidden) return null;
  return `${sess.sessionToken}:${sess.index}:${q.id}`;
}

function resetClaspPreviewForQuestion() {
  state.claspRenderSeq += 1;
  state.claspRenderInFlightSeq = 0;
  state.claspState.questionToken = null;
  state.claspState.candidates = [];
  state.claspState.selectedIdx = 0;
  state.claspState.comparisonHandle = null;
  els.claspCandidatesRow.replaceChildren();
  els.claspAudio.removeAttribute("src");
  els.claspPreviewArea.hidden = true;
  els.claspRenderBtn.disabled = false;
  els.claspRenderStatus.textContent = "";
  els.claspFbStatus.textContent = "";
  els.claspFbNote.value = "";
  els.claspFbConfirm.checked = false;
}

function selectClaspCandidate(idx) {
  state.claspState.selectedIdx = idx;
  const cand = state.claspState.candidates[idx];
  if (!cand) return;
  for (const btn of els.claspCandidatesRow.querySelectorAll("button")) {
    btn.setAttribute("aria-pressed", String(Number(btn.dataset.index) === idx));
  }
  els.claspAudio.src = clasp.mediaUrl(cand.previewAudioRelPath, state.claspWorkspace);
}

async function renderClaspReferenceForQuestion() {
  clearError();
  const q = currentQuestion();
  const expectedToken = activeQuestionToken();
  if (!q || !q.claspProgression || !expectedToken) return;
  if (!state.claspConnected) {
    showError({
      code: "clasp_unavailable",
      message: "Mount Jazz Ear Studio through `pocket clasp` to synthesize workspace reference WAVs and store human listening reports.",
    });
    return;
  }

  const reqSeq = ++state.claspRenderSeq;
  state.claspRenderInFlightSeq = reqSeq;
  const isStale = () => state.claspRenderSeq !== reqSeq || activeQuestionToken() !== expectedToken;

  const prog = q.claspProgression;
  const storeRoot = els.claspStoreRoot.value.trim() || "jazz-ear-store";
  const actor = els.claspActor.value.trim() || "Musician";
  const attr = { actor, actor_kind: "human", statement: prog.label, uncertainty: [] };

  let cursor = 0;
  const spans = prog.spans.map((sp, i) => {
    const start = cursor;
    cursor += sp.beats;
    const chordObj = {
      kind: "chord",
      root: sp.root,
      quality: sp.quality,
    };
    if (sp.extensions && sp.extensions.length > 0) chordObj.extensions = sp.extensions;
    if (sp.alterations && sp.alterations.length > 0) chordObj.alterations = sp.alterations;
    const spanObj = {
      span_id: `je-sp-${i + 1}`,
      start_qn: { n: start, d: 1 },
      end_qn: { n: cursor, d: 1 },
      chord: chordObj,
      basis: "authored",
      attribution: attr,
    };
    if (sp.func) spanObj.function_label = sp.func;
    return spanObj;
  });

  els.claspRenderBtn.disabled = true;
  els.claspRenderStatus.textContent = "Synthesizing deterministic reference WAVs via Clasp…";

  try {
    const progRes = await clasp.call(
      "harmony_progression_create",
      {
        store_root: storeRoot,
        request_id: clasp.newRequestId("je-prog"),
        definition: {
          label: prog.label,
          clock: { space: "arrangement_qn", length_qn: { n: cursor, d: 1 }, pickup_qn: { n: 0, d: 1 } },
          key_regions: [
            {
              id: "kr-1",
              span_qn: [{ n: 0, d: 1 }, { n: cursor, d: 1 }],
              key: { tonic: prog.tonic, mode: prog.mode || "major" },
              basis: "authored",
              attribution: attr,
            },
          ],
          spans,
        },
      },
      { workspace: state.claspWorkspace, actorKind: "human" },
    );
    if (isStale()) return;

    const propRes = await clasp.call(
      "harmony_voicing_propose",
      {
        store_root: storeRoot,
        request_id: clasp.newRequestId("je-voicing"),
        definition: {
          label: `${prog.label} reference`,
          progression: progRes.artifacts.progression,
          voicing_profiles: ["shell_3_7_plus_bass/v1", "rootless_type_a_b/v1"],
          alt_voicing_rule: "b9_b13",
          register_bounds: { bass_midi: [36, 55], comp_midi: [48, 76] },
        },
      },
      { workspace: state.claspWorkspace },
    );
    if (isStale()) return;

    const tmRes = await clasp.call(
      "musical_time",
      {
        operation: "create",
        store_root: storeRoot,
        request_id: clasp.newRequestId("je-tm"),
        definition: {
          source_context: {
            schema: "pocket.time-context/v1",
            context_id: `jazz-ear-${prog.bpm}`,
            attribution: `Jazz Ear Studio ${prog.bpm} BPM`,
          },
          domain_qn: { start: { n: 0, d: 1 }, end: { n: cursor, d: 1 } },
          tempo: [{ at_qn: { n: 0, d: 1 }, bpm: { n: prog.bpm, d: 1 }, interpolation: "step" }],
          host_origin: { arrangement_qn: { n: 0, d: 1 }, host_seconds: { n: 0, d: 1 } },
        },
      },
      { workspace: state.claspWorkspace },
    );
    if (isStale()) return;

    const built = [];
    const cleanStore = storeRoot.replace(/\/+$/, "");
    for (const cand of propRes.candidates) {
      const renderRes = await clasp.call(
        "midi_reference_render",
        {
          store_root: storeRoot,
          request_id: clasp.newRequestId("je-ren"),
          material: cand.material,
          time_map: tmRes.artifacts.time_map,
          sample_rate: 44100,
          channels: 2,
          label: cand.variant_label,
        },
        { workspace: state.claspWorkspace },
      );
      if (isStale()) return;
      const prevRes = await clasp.call(
        "practice_preview",
        {
          store_root: storeRoot,
          request_id: clasp.newRequestId("je-prev"),
          render: renderRes.artifacts.render,
          profile: "browser-pcm16-original-rate/v1",
        },
        { workspace: state.claspWorkspace },
      );
      if (isStale()) return;
      built.push({
        ...cand,
        renderHandle: renderRes.artifacts.render,
        previewHandle: prevRes.artifacts.preview,
        previewAudioRelPath: `${cleanStore}/${prevRes.artifacts.audio.artifact_uri}`,
        previewFrames: prevRes.change_summary.frames,
      });
    }

    const compRes = await clasp.call(
      "midi_reference_compare",
      {
        store_root: storeRoot,
        request_id: clasp.newRequestId("je-comp"),
        question: `Ear-training reference for ${prog.label}`,
        baseline_render: built[0].renderHandle,
        candidate_renders: built.slice(1).map((b) => b.renderHandle),
        attribution: attr,
      },
      { workspace: state.claspWorkspace, actorKind: "human" },
    );
    if (isStale()) return;

    state.claspState = {
      questionToken: expectedToken,
      candidates: built,
      selectedIdx: 0,
      comparisonHandle: compRes.artifacts.comparison,
      storeRoot,
    };

    els.claspCandidatesRow.replaceChildren(
      ...built.map((c, idx) => {
        const btn = document.createElement("button");
        btn.type = "button";
        btn.className = "pk-btn pk-btn-secondary pk-btn-sm";
        btn.dataset.index = String(idx);
        btn.setAttribute("aria-pressed", String(idx === 0));
        const l1 = c.measurements?.total_l1_semitones ?? "—";
        btn.textContent = `${c.voicing_profile} (L1: ${l1} st)`;
        btn.addEventListener("click", () => selectClaspCandidate(idx));
        return btn;
      }),
    );

    els.claspPreviewArea.hidden = false;
    selectClaspCandidate(0);
    els.claspRenderStatus.textContent = `Rendered ${built.length} reference WAVs @ 44.1 kHz.`;
  } catch (err) {
    if (!isStale()) {
      showError(err);
      els.claspRenderStatus.textContent = "Refused — see error banner above.";
    }
  } finally {
    if (state.claspRenderInFlightSeq === reqSeq) {
      state.claspRenderInFlightSeq = 0;
      els.claspRenderBtn.disabled = false;
    }
  }
}

async function saveClaspListeningReport() {
  clearError();
  const expectedToken = activeQuestionToken();
  const cand = state.claspState.candidates[state.claspState.selectedIdx];
  if (!cand || !state.claspState.comparisonHandle || !expectedToken || state.claspState.questionToken !== expectedToken) {
    showError({ code: "invalid_request", message: "Synthesize Clasp reference WAVs for the current question before saving a listening report." });
    return;
  }
  const actor = els.claspActor.value.trim();
  const note = els.claspFbNote.value.trim();
  if (!actor || !note) {
    showError({ code: "invalid_arguments", message: "Enter your listener name and listening observation." });
    return;
  }
  if (!els.claspFbConfirm.checked) {
    showError({ code: "invalid_request", message: "Confirm that you listened to the Clasp preview before saving." });
    return;
  }

  els.claspSaveFbBtn.disabled = true;
  try {
    const res = await clasp.call(
      "practice_feedback",
      {
        store_root: state.claspState.storeRoot,
        request_id: clasp.newRequestId("je-fb"),
        comparison: state.claspState.comparisonHandle,
        render: cand.renderHandle,
        interval_frames: [0, cand.previewFrames],
        actor,
        actor_kind: "human",
        note,
        decision: "keep",
        preview: cand.previewHandle,
      },
      { workspace: state.claspWorkspace, actorKind: "human" },
    );
    if (activeQuestionToken() === expectedToken) {
      els.claspFbNote.value = "";
      els.claspFbConfirm.checked = false;
      els.claspFbStatus.textContent = `Saved pocket.practice-feedback/v2 (${res.artifacts.feedback.sha256.slice(0, 12)}…)`;
    }
  } catch (err) {
    if (activeQuestionToken() === expectedToken) {
      showError(err);
    }
  } finally {
    els.claspSaveFbBtn.disabled = false;
  }
}

// ============================================================================
// EVENT WIRING & INITIALIZATION
// ============================================================================

for (const btn of [els.tabRoadmap, els.tabPractice, els.tabReview, els.tabSession]) {
  btn.addEventListener("click", () => switchView(btn.dataset.view));
}

els.prefTimbre.addEventListener("change", () => {
  state.persisted.prefs.timbre = els.prefTimbre.value;
  audio.setTimbre(els.prefTimbre.value);
  savePersistedState();
});

els.prefKey.addEventListener("change", () => {
  state.persisted.prefs.keyScope = els.prefKey.value;
  savePersistedState();
});

els.prefUnlock.addEventListener("change", () => {
  state.persisted.prefs.unlockMode = els.prefUnlock.value;
  savePersistedState();
  if (state.activeView === "roadmap") renderRoadmapView();
});

els.prefAutoplay.addEventListener("change", () => {
  state.persisted.prefs.autoPlay = els.prefAutoplay.value;
  savePersistedState();
});

// Practice catalog filters
for (const el of [els.skillSearch, els.skillTopicFilter, els.skillDiffFilter, els.skillStatusFilter]) {
  el.addEventListener("input", renderPracticeView);
  el.addEventListener("change", renderPracticeView);
}

els.groupByTopicBtn.addEventListener("click", () => {
  state.persisted.prefs.groupByTopic = true;
  savePersistedState();
  renderPracticeView();
});

els.flatTableBtn.addEventListener("click", () => {
  state.persisted.prefs.groupByTopic = false;
  savePersistedState();
  renderPracticeView();
});

els.randomSkillBtn.addEventListener("click", () => {
  const pool = getFilteredCoreSkills();
  const targetPool = pool.length > 0 ? pool : CORE_SKILLS;
  const pick = targetPool[Math.floor(Math.random() * targetPool.length)];
  state.previousOriginView = "practice";
  startSession({ mode: "skill", skillId: pick.id, count: 8 });
});

els.resetProgressBtn.addEventListener("click", () => {
  if (window.confirm("Reset all local Jazz Ear Studio lesson, capstone, and SM-2 mastery records?")) {
    const keepPrefs = { ...state.persisted.prefs };
    state.persisted = defaultPersistedState();
    state.persisted.prefs = keepPrefs;
    savePersistedState();
    renderGlobalKpis();
    renderReviewView();
  }
});

// Session transport & navigation buttons
els.exitSessionBtn.addEventListener("click", () => {
  const dest = state.previousOriginView || "roadmap";
  state.session = null;
  switchView(dest);
});

els.playPromptBtn.addEventListener("click", () => {
  const q = currentQuestion();
  if (q) audio.playQuestion(q, "normal");
});

els.playSlowBtn.addEventListener("click", () => {
  const q = currentQuestion();
  if (q) audio.playQuestion(q, "arpeggio");
});

els.playAnchorBtn.addEventListener("click", () => {
  const q = currentQuestion();
  if (q) audio.playQuestion(q, "anchor_only");
});

els.toggleHintBtn.addEventListener("click", () => {
  if (!state.session || !state.session.deck.allowHints) return;
  state.session.hintShown = !state.session.hintShown;
  els.qHintBox.hidden = !state.session.hintShown;
});

els.nextQuestionBtn.addEventListener("click", advanceQuestion);

// Clasp drawer actions
els.claspWsSelect.addEventListener("change", () => {
  state.claspWorkspace = els.claspWsSelect.value;
});
els.claspRenderBtn.addEventListener("click", renderClaspReferenceForQuestion);
els.claspSaveFbBtn.addEventListener("click", saveClaspListeningReport);

// Keyboard shortcuts in active session
document.addEventListener("keydown", (ev) => {
  if (state.activeView !== "session" || !state.session) return;
  const tag = (ev.target && ev.target.tagName) ? ev.target.tagName.toLowerCase() : "";
  if (tag === "input" || tag === "textarea" || tag === "select") return;

  const q = currentQuestion();
  if (!q) return;

  if (ev.key === " " || ev.key === "r" || ev.key === "R") {
    ev.preventDefault();
    audio.playQuestion(q, "normal");
  } else if (ev.key === "s" || ev.key === "S") {
    ev.preventDefault();
    audio.playQuestion(q, "arpeggio");
  } else if (ev.key === "t" || ev.key === "T") {
    ev.preventDefault();
    audio.playQuestion(q, "anchor_only");
  } else if ((ev.key === "h" || ev.key === "H") && state.session.deck.allowHints) {
    ev.preventDefault();
    els.toggleHintBtn.click();
  } else if (["1", "2", "3", "4"].includes(ev.key) && !state.session.answered) {
    const idx = Number(ev.key) - 1;
    if (q.choices[idx]) {
      ev.preventDefault();
      submitChoice(q.choices[idx].id);
    }
  } else if (ev.key === "Enter" && state.session.answered) {
    ev.preventDefault();
    advanceQuestion();
  }
});

async function init() {
  // Restore preferences into controls
  const { prefs } = state.persisted;
  els.prefTimbre.value = prefs.timbre;
  els.prefKey.value = prefs.keyScope;
  els.prefUnlock.value = prefs.unlockMode;
  els.prefAutoplay.value = prefs.autoPlay;
  audio.setTimbre(prefs.timbre);

  // Populate Topic filter options
  for (const t of SKILL_TOPICS) {
    const opt = document.createElement("option");
    opt.value = t.id;
    opt.textContent = t.title;
    els.skillTopicFilter.append(opt);
  }

  populateReferenceGlossary();
  renderGlobalKpis();
  renderRoadmapView();

  // Connect to Pocket Clasp gateway (non-blocking if inspected offline)
  try {
    const info = await clasp.info();
    state.claspConnected = true;
    state.claspWorkspace = info.default_workspace;
    els.claspWsSelect.replaceChildren(
      ...info.workspaces.map((ws) => {
        const opt = document.createElement("option");
        opt.value = ws.alias;
        opt.textContent = ws.read_only ? `${ws.alias} (read-only)` : ws.alias;
        return opt;
      }),
    );
    els.claspWsSelect.value = state.claspWorkspace;
    els.kpiClasp.textContent = `Clasp: ${state.claspWorkspace}`;
  } catch {
    state.claspConnected = false;
    els.kpiClasp.textContent = "Web Audio Synth Active";
  }
}

init();
