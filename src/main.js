import { assemblyCode, assemblyPlan } from "./code-assembly.js";
import { mountAssembly } from "./code-assembly-ui.js";
import { isPlayMode, PLAY_MODES, playMode } from "./play-mode.js";
import { CLOCK_REPLIES, MINE_REPLIES, officeCopy } from "./office-copy.js";
import { dialoguePool, dialogueText, editedScript, loadDialogueOverrides } from "./dialogue-overrides.js";
import { BOSS_LINES, MISSIONS, PASTE_LINES, SCENE_2006, TRAVEL_LINES, WRONG_RUN_LINES } from "./missions.js";
import { DEPARTMENTS, ENDINGS, EPILOGUE } from "./office-content.js";
import { CAST_NAMES, editedScene, officeScene } from "./office-scenes.js";
import {
  CLEANUP_MINUTES, CODE_DELEGATION, CODE_REVIEW_MINUTES, DEBUG_PASS_MOVE, PHASES, RELATION_NAMES, act, canDelegateCode, canPlayMines, canReviewCode,
  completedLessons, canSubmit, codingCost, currentMission, delegateCodeWork, failCodeSubmission, failPracticeRun, firstDayReportSummary, hasDirectAssignments,
  hasAfternoonWork, hasChainedWork, hasFirstOrders, hasLanguageAssignment, hasOfficeClock, hasOptionalWork, hasProblemBank, hasSaturdayShift, hasShortProject, hasWorkContent, isCoding, isFriday, isHalfDay, isTutorial, missionCount,
  markMobileFinish, missionNotice, needsAssignment, newRun, nextAssignment, officeTime, options, overtimeBudgetExhausted, passWorkForDebug, projectDay, recordFor, recordPaste, remainingWorkMinutes, requestCodeReview,
  rushJob, demoInterrupt, submitSolution, submitSpecialWork, deferWork, enableRelaxed, taskIsOpen, useBurst, useInternet,
} from "./office.js";
import { makeWork, WORK_TYPES, workResultRows } from "./work-missions.js";
import { buildWorkBoard } from "./work-ui.js";
import { mountMinesWindow } from "./mines-ui.js";
import { mountIntranet } from "./intranet-ui.js";

import { newCompanionState } from "./comdori-commentary.js";
import { mountOfficeCompanion } from "./comdori-companion.js";
import { SHUFFLED_JOBS_RULESET, RECEIPT_WEEK_RULESET, PROPORTIONAL_TIME_RULESET, DAILY_ASSIGNMENT_RULESET, GUIDED_WORK_RULESET, FIRST_RULESET, METRICS, RULESET, PROJECT_WORKDAYS, TOTAL_DAYS, formatDate, formatMetric, formatMinutes, formatSeconds, internetRecordRows } from "./records-schema.js";
import { SCRUM_REPORTS } from "./scrum.js";
import { initRecords, openRecords, syncRecord } from "./records.js";
import { dialogueLine, initDialogueSound, playDeadlineCue, playFootsteps, typeDialogue } from "./dialogue.js";
import { playIntro } from "./intro.js";
import { nextBankSeed } from "./level-bank.js";
import { STORY_POOLS, recordStoryDraw, storyProblem } from "./shop-bank.js";
import { DEPLOYMENT_WORK, OPENING_WORK, PROJECT_GOAL } from "./project-work.js";
import { LANGUAGES } from "./office-languages.js";
import { mountOfficePresence } from "./office-presence.js";
import { mountWorkTimer } from "./work-timer-ui.js";
import { stagedVitals, healthVisible, stressVisible, stressPenalty, hasFixedTime, hasSurvival, hasWorkFollowup, SURVIVAL } from "./survival.js";
import { mountCodeHighlight } from "./code-highlight.js";

const $ = (id) => document.getElementById(id);
const RUN_KEY = "retro-office-run-v1";
const BEST_KEY = "retro-office-best-v1";
const LOCAL_DEBUG = ["localhost", "127.0.0.1", "[::1]"].includes(location.hostname);
const editor = $("editor");
const paintEditor = mountCodeHighlight(editor, $("editor-highlight"));
const coworkerHelp = $("coworker-help");
const mobileInput = matchMedia("(pointer: coarse) and (hover: none)");
let state;
let draft = null;
let assemblyDraft = null;
let activeAssemblyPlan;
let workDraft = null;
let internetState = { open: false, tabs: {} };
let companionState = newCompanionState();
let presenceSeen = [];
let shownMission;
let shownChallenge;
let readChallenge;
let busy = false;
let idle;
let bossVersion = 0;
let bossTyping;
let clockChecks = 0;
let wrongRunComments = 0;
let clockPeekTimer;
let clockPeekPhase;
let officeLines = [];
let officeLineTimer;
const officeGuide = $("office-guide");
const nextOfficeLine = $("office-dialogue-next");
const officeReducedMotion = matchMedia("(prefers-reduced-motion: reduce)");
const compactOffice = matchMedia("(max-width: 740px), (max-height: 430px)");
// --- 화면 전환 ---
function show(id) {
  hideClockTime();
  stopOfficeScene();
  bossTyping?.abort();
  $("boss-face").dataset.action = "still";
  delete $("office-scene").dataset.speaking;
  document.querySelectorAll(".screen").forEach((s) => s.classList.remove("active"));
  document.getElementById(id).classList.add("active");
  window.scrollTo(0, 0);
  companion.sync(id === "screen-office");
  if (id !== "screen-office") intranet.sync(false);
  taskTimer.sync();
  if (id !== "screen-office" && coworkerHelp.matches(":popover-open")) coworkerHelp.hidePopover();
  minesWindow.sync();
}

// --- 프롤로그: 스크립트 러너 ---
const WHO_LABEL = { me: "나", ai: "컴돌이", boss: "김 과장" };

async function addChatTo(logId, text, who) {
  const log = $(logId);
  const firstDay = logId === "chat-log-2006";
  const div = document.createElement("div");
  div.className = `bubble ${who === "me" ? "player" : who}`;
  let portrait;
  if (who === "ai" || (firstDay && who === "boss")) {
    portrait = document.createElement("span");
    portrait.className = who === "ai" ? "comdori-avatar" : "kim-avatar";
    portrait.dataset.action = "talking";
    portrait.setAttribute("aria-hidden", "true");
    div.classList.add("with-portrait");
    div.append(portrait);
  }
  const copy = document.createElement("div");
  const label = document.createElement("span");
  label.className = "who";
  label.textContent = WHO_LABEL[who] || who;
  copy.append(label);
  div.append(copy);
  log.appendChild(div);
  if (firstDay && who === "boss" && log.childElementCount === 1 && !officeReducedMotion.matches) {
    log.parentElement.animate([
      { transform: "translate(0, 0)" },
      { transform: "translate(-7px, 3px)" },
      { transform: "translate(6px, -2px)" },
      { transform: "translate(-4px, 1px)" },
      { transform: "translate(2px, 0)" },
      { transform: "translate(0, 0)" },
    ], { duration: 320, easing: "ease-out" });
  }
  if (firstDay && who === "me") {
    copy.append(text);
    log.scrollTop = log.scrollHeight;
    return;
  }
  await dialogueLine(copy, text, {
    voice: who,
    ...(firstDay ? { letterMs: 64, maxMs: 2400 } : {}),
    onFrame: () => { log.scrollTop = log.scrollHeight; },
  });
  if (portrait) portrait.dataset.action = "still";
}

const pause = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

async function typeAgentLogs(lines, termId, linePause) {
  const term = $(termId);
  for (const [index, fallback] of lines.entries()) {
    const line = dialogueText("travel." + index, fallback);
    const letters = document.createTextNode("");
    term.append(letters, "\n");
    await typeDialogue(letters, line, {
      voice: "terminal", letterMs: 14, onFrame: () => { term.scrollTop = term.scrollHeight; },
    });
    await pause(linePause);
  }
}

function runScript(steps, logId, btnsId, onDone) {
  let i = 0;
  const box = document.getElementById(btnsId);

  async function next() {
    if (i >= steps.length) { onDone(); return; }
    const step = steps[i++];
    if (step.who === "me") {
      box.innerHTML = "";
      const b = document.createElement("button");
      b.className = "btn";
      if (logId === "chat-log-2006") {
        b.classList.add("scene-reply");
        const reply = document.createElement("span");
        reply.textContent = step.text;
        const action = document.createElement("span");
        action.className = "prologue-cta-action";
        action.textContent = "대답하기";
        const arrow = document.createElement("span");
        arrow.setAttribute("aria-hidden", "true");
        arrow.textContent = " →";
        action.append(arrow);
        b.append(reply, action);
      } else b.textContent = step.text;
      b.onclick = async () => {
        box.innerHTML = "";
        await addChatTo(logId, step.text, "me");
        setTimeout(next, 140);
      };
      box.appendChild(b);
    } else {
      await pause(330);
      await addChatTo(logId, step.text, step.who);
      setTimeout(next, 170);
    }
  }
  next();
}

async function startTravel() {
  show("screen-travel");
  $("travel-log").replaceChildren();
  await typeAgentLogs(TRAVEL_LINES, "travel-log", 300);
  setTimeout(enter2006, 500);
}

function markIntroSeen() {
  try { localStorage.setItem("retro-intro-seen", "1"); } catch { /* 무시 */ }
}

function enter2006() {
  show("screen-2006");
  document.getElementById("chat-log-2006").innerHTML = "";
  runScript(editedScript("wake", SCENE_2006), "chat-log-2006", "buttons-2006", () => {
    markIntroSeen();
    setTimeout(() => show("screen-titlecard"), 900);
  });
}

function loadLocal(key) {
  try { return JSON.parse(localStorage.getItem(key)); } catch { return null; }
}

function saveLocal(key, value) {
  try {
    if (value === null) localStorage.removeItem(key);
    else localStorage.setItem(key, JSON.stringify(value));
  } catch { /* A restricted browser can still play in memory. */ }
}

function checkpoint() {
  if (state && !state.ending) saveLocal(RUN_KEY, { state, draft, assemblyDraft, workDraft, internetState, companionState, presenceSeen });
}

const assembly = mountAssembly(order => {
  resetFirstRun();
  assemblyDraft = { id: currentMission(state).id, order };
  checkpoint();
  renderCoding();
});

const inOffice = () => $("screen-office").classList.contains("active");
function resetFirstRun() {
  if (firstGuidedProblem()) companionState.seen = companionState.seen.filter(id => id !== "first-run:passed" && id !== "first-run:retry");
}
function guidedWork() { return state?.ruleset >= GUIDED_WORK_RULESET; }
function firstGuidedProblem() { return guidedWork() && state.activeWork === OPENING_WORK && !completedLessons(state); }

function readingFirstLesson() {
  if (firstGuidedProblem() && state.task) return !companionState.seen.includes("lesson:started");
  return !!state?.task && currentLesson() === "time" && hasSurvival(state) &&
    !companionState.seen.includes("lesson:started") &&
    ["lesson:time", "lesson:input"].includes(companionState.last?.event);
}

function syncLessonControls() {
  const reading = readingFirstLesson();
  $("coding-panel").inert = reading && !guidedWork();
  if (!reading) {
    $("lesson-next-label").textContent = playMode(state) === "assembly" ? "다음 · 코드 조립" : "다음 · 코드 입력";
    return;
  }
  $("lesson-next").classList.remove("hidden");
  $("lesson-next-label").textContent = "풀이 시작";
}

const taskTimer = mountWorkTimer({
  getState: () => state,
  isActive: inOffice,
  isPaused: () => readingFirstLesson() || busy || document.hidden || !!state?.leisure?.open || !!officeLines.length ||
    (state && overtimeBudgetExhausted(state)) ||
    !!$("office-scene").dataset.speaking || !!document.querySelector("dialog[open]") || coworkerHelp.matches(":popover-open") || $("work-vitals").matches(":popover-open"),
  researching: () => $("desk-internet").contains(document.activeElement),
  save: checkpoint,
  onDefer() {
    taskTimer.flush();
    if (busy || overtimeBudgetExhausted(state) || !deferWork(state)) return;
    if (state.ending) endRun();
    else renderOffice(true);
  },
  onBurst() {
    taskTimer.flush();
    if (busy || !useBurst(state)) return;
    renderOffice();
    companion.emit("burst");
    bossSay(officeCopy("burst"));
  },
  onBudgetChange() {
    renderChoices();
    renderCoding();
    renderWorkChallenge();
  },
  onPhaseChange() {
    if (state.ending) endRun();
    else renderOffice(true);
  },
  onTimeout() {
    hud();
    bossSay(officeCopy("timeout"));
  },
});

const companion = mountOfficeCompanion({
  getState: () => companionState,
  getShift: () => state?.shift ?? 0,
  survival: () => !!state && hasSurvival(state),
  paused: () => officeGuide.open || coworkerHelp.matches(":popover-open") || $("challenge-help").open || !!state?.leisure?.warning,
  onChange: checkpoint,
  onLessonNext() {
    if (readingFirstLesson()) {
      companionState.seen.push("lesson:started");
      companionState.last = null;
      companion.teach(null);
      syncLessonControls();
      renderCoding();
      checkpoint();
      taskTimer.sync();
    } else {
      companion.teach("input");
    }
    (playMode(state) === "assembly" ? $("assembly-title") : editor).focus({ preventScroll: true });
  },
});

const presence = mountOfficePresence({
  editor,
  active: () => !!state && hasLanguageAssignment(state) && $("screen-office").classList.contains("active") && isCoding(state.phase),
  available: () => !busy && !officeLines.length && !document.querySelector("dialog[open]") && !coworkerHelp.matches(":popover-open") &&
    !state.leisure?.open && !$("office-scene").dataset.speaking,
  read: () => presenceSeen,
  save(kind) { presenceSeen.push(kind); checkpoint(); },
  boss: bossSay,
  companion: companion.emit,
});

const intranet = mountIntranet({
  getUi: () => internetState,
  getRun: () => state,
  getMission: () => state && currentMission(state),
  onChange() { checkpoint(); resetIdle(); },
  spend(action, id) {
    if (busy) return false;
    taskTimer.flush();
    const phase = state.phase;
    const result = useInternet(state, action, id);
    if (!result) return false;
    if (state.ending) {
      endRun();
      return false;
    }
    if (state.phase !== phase || (hasFirstOrders(state) && demoInterrupt(state))) {
      queueMicrotask(() => renderOffice(true));
      return result;
    }
    if (result.minutes) {
      hud();
      const loss = $("internet-time-loss");
      loss.textContent = `−${result.minutes}분`;
      loss.getAnimations().forEach(animation => animation.cancel());
      loss.animate([{ opacity: 1, transform: "translateY(0)" }, { opacity: 0, transform: officeReducedMotion.matches ? "none" : "translateY(-.45rem)" }],
        { duration: 950, fill: "both" });
      renderChoices();
      renderCoding();
    }
    return result;
  },
  onComment: event => companion.emit(`web-${event}`),
});

const MINES_BEST_KEY = "retro-mines-best-v1";
const minesWindow = mountMinesWindow({
  state: () => state,
  active: () => $("screen-office").classList.contains("active"),
  busy: () => busy,
  recordBest(seconds) {
    const best = loadLocal(MINES_BEST_KEY);
    if (seconds && (!best || seconds < best)) {
      saveLocal(MINES_BEST_KEY, seconds);
      return seconds;
    }
    return best;
  },
  onWarning: playFootsteps,
  onChange({ closed, timeChanged, opened }) {
    if (state.ending) return endRun();
    if (closed) {
      renderOffice();
      if (closed === "caught") {
        const index = Math.min(3, state.stats.minesCaught) - 1;
        playOfficeScene(editedScene("mines." + index, MINE_REPLIES[index]));
        companion.emit("scolded");
      }
      if (closed === "expired") bossSay(officeCopy("mineExpired"));
      companion.tick();
    } else {
      if (timeChanged) hud();
      if (opened) {
        resetIdle();
        companion.emit("mines");
      }
      checkpoint();
    }
  },
});

const schedule = [
  ["arrive", "출근"], ["scrum", "데일리 스크럼"], ["assign", "업무 배분"], ["morning", "코딩 미션"],
  ["lunch", "점심시간"], ["negotiate", "코딩·협상"], ["afternoon", "오후 업무"], ["report", "진행 보고"], ["leave", "퇴근"],
];
for (const [key, label] of schedule) {
  const item = document.createElement("li");
  item.dataset.step = key;
  item.textContent = `${PHASES[key][0]}  ${label}`;
  $("schedule").append(item);
}

function replaceList(parent, values) {
  parent.replaceChildren(...values.map((text) => {
    const item = document.createElement("li");
    item.textContent = text;
    return item;
  }));
}

function setOfficePortrait(who, pose) {
  $("office-scene").dataset.speaker = who;
  const manager = $("boss-face");
  const colleague = $("coworker-face");
  manager.classList.toggle("hidden", who !== "boss");
  colleague.classList.toggle("hidden", who === "boss" || who === "me");
  manager.dataset.action = who === "boss" && pose === "talking" ? "talking" : "still";
  if (who === "boss" || who === "me") return;
  const frame = officeReducedMotion.matches ? "portrait" : pose;
  colleague.src = `src/assets/cast/${who}-${frame}.png`;
}

function officeSay(who, line, { source, expression } = {}) {
  bossVersion++;
  bossTyping?.abort();
  bossTyping = new AbortController();
  const { signal } = bossTyping;
  const target = $("boss-line");
  target.replaceChildren();
  $("boss-dialog").scrollTop = 0;
  $("office-speaker").textContent = who === "me" ? "내 생각" : CAST_NAMES[who];
  $("office-scene").dataset.speaking = "true";
  setOfficePortrait(who, "talking");
  return dialogueLine(target, line, { voice: who, letterMs: 34, maxMs: 1150, signal }).then(() => {
    if (signal.aborted) return;
    delete $("office-scene").dataset.speaking;
    setOfficePortrait(who, expression ? "expression" : "idle");
    if (!source) return;
    const tag = document.createElement("span");
    tag.className = "ai-tag";
    tag.textContent = source;
    target.appendChild(tag);
  });
}

function stopOfficeScene() {
  clearTimeout(officeLineTimer);
  officeLines = [];
  nextOfficeLine.classList.add("hidden");
}

function advanceOfficeScene() {
  clearTimeout(officeLineTimer);
  if (!officeLines.length) return;
  const [who, line, expression] = officeLines.shift();
  nextOfficeLine.classList.toggle("hidden", officeLines.length === 0);
  const version = bossVersion + 1;
  officeSay(who, line, { expression }).then(() => {
    if (version === bossVersion && officeLines.length) {
      officeLineTimer = setTimeout(advanceOfficeScene, Math.max(1600, line.length * 48));
    }
  });
}

function playOfficeScene(lines) {
  stopOfficeScene();
  officeLines = [...lines];
  advanceOfficeScene();
}

function bossSay(line, source = null) {
  stopOfficeScene();
  return officeSay("boss", line, { source });
}

async function react(kind) {
  const fallback = dialogueText("boss." + kind, BOSS_LINES[kind]);
  if (Math.random() < .5) return bossSay(fallback);

  stopOfficeScene();
  const version = ++bossVersion;
  let line = fallback;
  let source = null;
  try {
    const res = await fetch("/api/boss-line", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ kind, day: state.day, hp: state.hp, overtime: state.stats.overtime }),
      signal: AbortSignal.timeout(5000),
    });
    if (res.ok) {
      const data = await res.json();
      if (typeof data?.line === "string" && data.line.trim()) {
        line = data.line.trim().slice(0, 120);
        source = data.source === "luna" ? "luna" : "AI";
      }
    }
  } catch { /* Use the scripted line if generation fails. */ }
  if (version === bossVersion) return bossSay(line, source);
}

function resetIdle() {
  clearTimeout(idle);
  if (!state || hasLanguageAssignment(state)) return;
  if (!officeGuide.open && !coworkerHelp.matches(":popover-open") && !$("challenge-help").open && !state?.leisure?.open && !editor.disabled &&
    !$("coding-panel").classList.contains("internet-open") &&
    (!$("coding-panel").classList.contains("hidden") || !$("work-challenge").classList.contains("hidden"))) {
    idle = setTimeout(() => react("idle"), 45000);
  }
}

function syncOfficeSidebar() {
  const sidebar = $("office-sidebar");
  if (!compactOffice.matches && sidebar.matches(":popover-open")) sidebar.hidePopover();
  sidebar.toggleAttribute("popover", compactOffice.matches);
  $("office-sidebar-toggle").classList.toggle("hidden", !compactOffice.matches);
}

const clockPhase = () => `${state.day}:${state.phase}`;

function hideClockTime() {
  clearTimeout(clockPeekTimer);
  clockPeekPhase = null;
  const readout = $("office-clock-time");
  readout.removeAttribute("datetime");
  readout.textContent = "";
  $("compdori-clock-tip").classList.add("hidden");
  $("compdori-clock-tip").textContent = "";
}

function updateClockReadout() {
  const clock = officeTime(state);
  $("office-clock-time").dateTime = clock;
  $("office-clock-time").textContent = clock;
}

function peekAtClock() {
  clearTimeout(clockPeekTimer);
  clockPeekPhase = clockPhase();
  updateClockReadout();
  clockPeekTimer = setTimeout(hideClockTime, 4000);
}

function hud() {
  if (clockPeekPhase && clockPeekPhase !== clockPhase()) hideClockTime();
  else if (clockPeekPhase) updateClockReadout();
  const mode = playMode(state);
  $("hud-play-mode").textContent = PLAY_MODES[mode];
  $("hud-date").textContent = state.phase === "sunday" ? formatDate(state.day) : `${projectDay(state)}일차 · ${formatDate(state.day)}`;
  $("hud-dday").textContent = `D-${projectDay(state, state.deadline) - projectDay(state)}`;
  $("hud-dday").title = hasShortProject(state) ? "남은 근무일 기준" : "남은 날짜 기준";
  $("hud-hp").textContent = state.hp;
  $("bar-hp").style.width = `${state.hp}%`;
  const progress = Math.min(state.progress, missionCount(state));
  const learning = isTutorial(state);
  $("screen-office").classList.toggle("first-order-day", learning && hasFirstOrders(state));
  const beforeFirstWork = learning && ["arrive", "scrum", "assign"].includes(state.phase);
  const solving = learning && isCoding(state.phase) && !!state.task;
  $("screen-office").classList.toggle("first-day-solving", solving);
  $("vitals-open").classList.toggle("hidden", !solving || !healthVisible(state));
  $("work-vitals-values").textContent = `체력 ${state.hp}` + (stressVisible(state) ? ` · 스트레스 ${state.stress}` : "");
  if (!solving && $("work-vitals").matches(":popover-open")) $("work-vitals").hidePopover();
  $("hud-dday").parentElement.classList.toggle("hidden", learning);
  $("hud-hp").parentElement.classList.toggle("hidden", beforeFirstWork || solving || !healthVisible(state));
  $("hud-progress").parentElement.classList.toggle("hidden", learning && !progress);
  $("hud-score").parentElement.classList.toggle("hidden", learning && !progress);
  $("hud-scope").parentElement.classList.toggle("hidden", learning && !state.scope);
  $("hud-progress-label").textContent = hasOptionalWork(state) ? "프로젝트" : hasChainedWork(state) ? "완료 업무" : "기능";
  $("hud-progress").textContent = `${progress}/${missionCount(state)}`;
  $("bar-progress").style.width = `${100 * progress / missionCount(state)}%`;
  $("hud-score").textContent = hasChainedWork(state) && !hasSurvival(state) ? `${state.score}/${PROJECT_GOAL.score}` : state.score;
  $("hud-scope").textContent = `${state.scope}건`;
  $("hud-time-item").classList.toggle("hidden", !isCoding(state.phase));
  $("hud-time").textContent = formatMinutes(remainingWorkMinutes(state));
  $("hud-stress-item").classList.toggle("hidden", !hasWorkContent(state) || beforeFirstWork || !stressVisible(state) || (solving && !stagedVitals(state)));
  $("hud-stress").textContent = state.stress ?? "";
  $("mines-launch").classList.toggle("hidden", !hasWorkContent(state) || !isCoding(state.phase) || (learning && !progress));
  $("scrum-trust").classList.toggle("hidden", !state.scrum || learning);
  $("relation-panel").classList.toggle("hidden", learning);
  $("office-sidebar-toggle").textContent = learning ? "일정" : "일정·관계";
  $("hud-score-label").textContent = hasSurvival(state) ? "사내 평판" : "인사평가";
  if (state.scrum) $("hud-trust").textContent = `${state.stats.reportTrust}/100`;
  $("relations").replaceChildren(...Object.entries(RELATION_NAMES).flatMap(([id, name]) => {
    const dt = document.createElement("dt");
    const dd = document.createElement("dd");
    dt.textContent = name;
    const value = state.relations[id];
    dd.textContent = value > 0 ? `+${value}` : String(value);
    return [dt, dd];
  }));
  const fullDay = hasOfficeClock(state);
  const halfDay = isHalfDay(state);
  const active = state.phase === "overtime" ? "leave" : !fullDay && state.phase === "afternoon" ? "negotiate" : state.phase;
  for (const node of $("schedule").children) {
    const step = node.dataset.step;
    let visible = true;
    if (step === "scrum") visible = !!state.scrum;
    if (step === "morning") node.textContent = learning && state.ruleset >= RECEIPT_WEEK_RULESET ? (state.relaxed ? "10:45" : "11:15") + "  첫 주문" : fullDay && !learning ? "스크럼 후  오전 업무" : hasWorkContent(state) ? "10:00  업무 미션" : "10:00  코딩 미션";
    if (step === "negotiate") node.textContent = fullDay ? "13:00  부서 협상" : hasWorkContent(state) ? "13:00  업무·협상" : "13:00  코딩·협상";
    if (step === "afternoon") {
      node.textContent = learning ? "13:00  오후 업무" : "협상 후  오후 업무";
      visible = fullDay;
    }
    if (step === "report") node.textContent = officeTime(state, "report") +
      (fullDay && isFriday(state.day) ? "  프로젝트 회의" : fullDay && learning ? "  일과 마감 보고" : "  진행 보고");
    if (step === "leave") node.textContent = officeTime(state, "leave") + "  퇴근";
    if (step === "assign") {
      node.textContent = state.scrum ? "스크럼 후  업무 배분" : "09:30  업무 배분";
      visible = state.scrum?.assignment ?? needsAssignment(state);
    }
    if (learning) visible = (fullDay ? ["arrive", "morning", "lunch", "afternoon", "report", "leave"] :
      ["arrive", "morning", "leave"]).includes(step);
    if (halfDay && ["lunch", "negotiate", "afternoon", "report"].includes(step)) visible = false;
    if (state.phase === "sunday") visible = false;
    node.classList.toggle("hidden", !visible);
    if (step === active) node.setAttribute("aria-current", "step");
    else node.removeAttribute("aria-current");
  }
}

function phaseStory() {
  const phase = state.phase;
  const [clock, title] = PHASES[phase];
  const events = phase === "arrive" ? isTutorial(state) ? "첫 출근" : state.event.title : title;
  const fullDay = hasOfficeClock(state);
  $("shift-clock").classList.toggle("hidden", fullDay);
  $("shift-clock").textContent = phase === "assign" && state.scrum ? "스크럼 직후" : clock;
  const mission = currentMission(state);
  const puzzle = !state.solvedToday && mission?.type && mission.type !== "code";
  $("shift-title").textContent = puzzle && isCoding(phase) ? title.replace("코딩", "업무") : events;
  if (hasFirstOrders(state)) {
    const demo = state.memory.receiptRoute === "demo";
    const contact = demo ? "김 과장이" : "이 대리가";
    if (state.shift === 2 && phase === "arrive") return !mission && state.finishedOptionalWork.includes(state.workOrder[0].key)
      ? `${contact} 어제 검수를 바탕으로 후속 주문을 준비했다.` : `${contact} 어제 남은 주문을 오늘 업무표 맨 앞에 올렸다.`;
    if (state.shift === 3 && phase === "arrive") return demo
      ? "17:45에 김 과장과 영업팀 시연이 있다. 마감 직전에는 고객의 결제 문의도 처리해야 한다."
      : "이 대리가 수령대 마감 정산을 맡겼다. 17:30에 마지막 전표가 도착하고 18:00에 수령대를 닫는다.";
    if (isTutorial(state) && phase === "morning" && state.workDoneToday > 0)
      return state.memory.demoOffer === "pending"
        ? `남은 오전 ${formatMinutes(state.remaining)} · 김 과장이 오후에 더 어려운 시연 주문을 맡아 보겠냐고 묻는다.`
        : `남은 오전 ${formatMinutes(state.remaining)} · 오후에는 ${demo ? "김 과장의 시연" : "이 대리의 수령대"} 주문을 연다.`;
    if (isTutorial(state) && phase === "afternoon" && !mission)
      return nextAssignment(state)
        ? `${contact} 팩스로 주문을 보냈다. 업무표에서 열면 코드를 바로 작성할 수 있다.`
        : "오늘 접수한 코딩 주문을 마쳤다. 잠깐 쉬거나 오후 업무를 마감한다.";
    if (isTutorial(state) && phase === "leave") return "업무표에 오늘 결과를 남겼다.";
  }
  if (state.ruleset >= RECEIPT_WEEK_RULESET) {
    if (phase === "arrive" && state.shift === 1 && state.language) return "오전에는 출입증을 받고 결제 프로그램을 설치한다. 자리 안내가 끝나면 첫 주문을 받는다.";
    if (phase === "arrive" && state.shift === 2 && state.memory.receiptRoute) return state.memory.receiptRoute === "pickup" ? "어제 배송비를 돌려받은 손님의 영수증이 이 대리 책상에 놓여 있다." : "어제 영업팀에서 부탁한 시연이 업무표에 적혀 있다.";
    if (phase === "arrive" && state.shift === 3) return "손님의 결제 금액을 확인해 달라는 문의가 왔다. 오후 5시 45분에는 영업팀 시연도 있다.";
    if (!hasFirstOrders(state) && state.shift === 1 && phase === "morning" && state.workDoneToday && state.remaining > 3) return state.memory.sawWindow ? "손님이 직접 상자를 들고 간다. 점심시간이 다가온다." : "첫 주문을 마쳤다. 점심까지 시간이 남았다.";
    if (!hasFirstOrders(state) && state.shift === 1 && phase === "afternoon" && (!state.activeWork || state.solvedToday))
      return state.memory.receiptRoute ? state.memory.receiptRoute === "pickup" ? "손님이 500원을 돌려받았다. 내일 이 대리와 수령대 업무를 살펴본다." : "영업팀이 내일 매장 기능을 하나 더 보여 달라고 했다." : "김 과장은 영수증을 보여 주러 가자고 한다. 그때 이 대리가 손님 영수증의 배송비 500원을 가리킨다.";
    if (state.shift === 1 && phase === "leave" && state.memory.receiptRoute) return "오늘 결과를 보고했다. 정시 퇴근하거나 남아서 일할 수 있다.";
    if (state.shift === 3 && state.activeWork === rushJob(state)) {
      if (phase === "morning") return (state.memory.receiptRoute === "pickup" ? "이 대리가 손님 문의를 건넨다. " : "김 과장이 시연대에서 영수증을 가져왔다. ") + "매장에서 보낸 영수증을 모으자. 점심 뒤에는 매장의 최종 주문을 확인한다.";
      if (phase === "afternoon" && state.memory.demoScheduled && !state.memory.demoPlan) return "17:30 · 손님 문의가 도착했다. 17:45 시연까지 15분, 퇴근까지 30분. 무엇을 먼저 할까?";
      if (demoInterrupt(state)) return "17:45 · 영업팀이 도착했다. 작성 중인 초안은 저장됐다.";
    }
  }
  switch (phase) {
    case "sunday": return "오늘은 출근하지 않는다. 월요일에 다시 출입증을 찍기 전까지 어떻게 쉴까?";
    case "arrive": {
      if (isHalfDay(state)) {
        $("shift-title").textContent = hasSurvival(state) && state.shift === SURVIVAL.deliveryShift ? "마지막 토요일 · 최종 납품" : "토요일 오전 근무";
        return `오늘은 12시 퇴근이다. ${state.event.text}`;
      }
      if (!isTutorial(state)) return state.event.text;
      if (hasLanguageAssignment(state) && state.playerName) {
        $("shift-title").textContent = state.language ? `배정 언어 · ${LANGUAGES[state.language].name}` : "신입 기술 스택 조사";
        return state.language ? LANGUAGES[state.language].assignment : "가장 자신 있는 언어를 골라 주세요.";
      }
      return "김 과장이 자리 앞에서 당신을 불러 세웠다.";
    }
    case "scrum": return state.scrum.event?.text ?? "어제 한 일, 오늘 할 일, 막힌 문제만 짧게 공유한다.";
    case "assign": {
      if (!hasWorkContent(state)) return "김 과장이 오늘 업무표를 돌린다. 정 부장이 지켜보고 있고, 박 대리는 이미 볼펜 뚜껑을 열었다.";
      const notice = missionNotice(state);
      $("shift-title").textContent = notice.title;
      return `예상 시간 ${notice.estimate}`;
    }
    case "morning":
    case "afternoon":
    case "overtime": {
      const budget = `남은 업무 시간 ${formatMinutes(state.remaining)}.`;
      if (hasChainedWork(state) && !mission) {
        const offer = nextAssignment(state);
        $("shift-title").textContent = state.workDoneToday ? `오늘 업무 ${state.workDoneToday}건 완료` : "다음 업무";
        if (offer) {
          const missing = codingCost(state, offer) - state.remaining;
          if (missing <= 0) return `${budget} 김 과장이 다음 업무를 가져왔다.`;
          const handoff = isHalfDay(state) ? (hasSurvival(state) ? "정오에 추가 근무를 결정한다." : "월요일에 이어서 배정한다.") :
            phase === "morning" && (fullDay || !isTutorial(state)) ? "점심 이후에 이어서 배정한다." : "배정표에 남겨 뒀다.";
          return `${budget} ‘${offer.notice ?? offer.title}’에 ${formatMinutes(missing)}이 부족하다. ${handoff}`;
        }
        if (fullDay && phase === "morning") {
          if (state.ruleset >= DAILY_ASSIGNMENT_RULESET && isTutorial(state) && state.workDoneToday) return "첫 업무를 마쳤다. 이제 점심을 먹으러 가자.";
          if (isHalfDay(state)) return `${budget} 토요일 배정분을 마쳤다. 정오까지 남은 일정을 정리한다.`;
          if (hasOptionalWork(state)) return `${budget} 지금 남은 시간에 시작할 수 있는 업무가 없다.`;
          if (hasWorkFollowup(state)) return `오전 배정 ${state.workDoneToday}건 완료. 다음 배정이 열릴 때까지 가능한 행동을 고르세요.`;
          if (hasSurvival(state) && isTutorial(state)) {
            const remaining = state.remaining ? " 남은 오전 시간은 오후 시간에 더해지지 않습니다." : "";
            const mines = canPlayMines(state) ? " 점심 전에 상단의 지뢰찾기를 열 수 있습니다." : "";
            return `오전 배정 ${state.workDoneToday}건 완료. 오후 업무는 점심 뒤에 받을 수 있습니다.${remaining}${mines}`;
          }
          return `${budget} 오전 배정분을 마쳤다. ${isTutorial(state) ? "점심을 먹고 오후 업무를 받을 수 있다." : "점심시간까지 남은 일정을 정리한다."}`;
        }
        if (fullDay && phase === "afternoon") {
          return `${budget} 오늘 배정분을 마쳤다.${isTutorial(state) ? "" : " 남은 시간을 넘기고 진행 상황을 보고할 수 있다."}`;
        }
        return `${budget} 오늘 배정분을 마쳤다.${state.shift < projectDay(state, state.deadline) ? " 새 업무는 내일 들어온다." : ""}`;
      }
      if (!mission) return `${budget} 필수 기능 검수가 끝났다. 남은 추가 일감을 정리하고 퇴근하면 배포할 수 있다.`;
      if (state.solvedToday && !hasSurvival(state)) return `${budget} 오늘 배정된 업무는 검수를 통과했다.`;
      if ((!hasSurvival(state) || state.task) && isTutorial(state) && (!hasChainedWork(state) || state.activeWork === OPENING_WORK)) {
        return playMode(state) === "assembly" ? "코드 조각으로 문제를 풀어 보세요. 실행으로 확인한 뒤 업무 제출을 누르면 됩니다." :
          "아래에 코드를 한 줄 입력하세요. 실행으로 결과를 확인하고 업무 제출을 누르면 됩니다.";
      }
      if (hasSurvival(state)) {
        if (state.solvedToday) return `${budget} 업무표에 남겨 두었다. 다음 근무일에 초안부터 이어간다.`;
        if (!state.task) {
          $("shift-title").textContent = mission.notice ?? mission.title;
          if (hasFixedTime(state)) {
            if (mission.id === MISSIONS[0].id) return "Hello, World!를 출력하세요.";
            return mission.requirement ?? mission.prompt ?? mission.title;
          }
          const estimate = missionNotice(state).estimate;
          if (isTutorial(state)) {
            const speed = hasWorkFollowup(state) ? " 빠르게 제출하면 차감 시간이 줄고 속도 평판을 받습니다." : "";
            return `${budget} 게임 속 예상 ${estimate}.${speed} 타이머가 끝나도 남은 업무 시간이 충분하면 제출할 수 있습니다.`;
          }
          return `${budget} 예상 ${estimate}. 김 과장 ‘신입, 이거 얼마나 걸려?’`;
        }
        return `${budget} 남은 업무 시간이 충분하면 제한 시간을 넘겨도 제출할 수 있다.`;
      }
      const needed = codingCost(state);
      if (hasChainedWork(state)) {
        const duration = formatMinutes(needed);
        return `${budget} ${mission.estimate === duration ? `제출에 ${duration} 필요.` :
          `예상 ${mission.estimate} → 실제 ${duration}${state.stress >= 75 ? " (스트레스 +10분 포함)" : ""}.`}`;
      }
      return state.remaining >= needed ? `${budget} 배정 업무와 미션 제출에 ${formatMinutes(needed)}이 필요하다.` : budget;
    }
    case "lunch": return fullDay ? "12시부터 13시까지 점심시간이다. 누구와 먹을지 고른다." : "점심을 같이 먹을 사람을 고를 시간이다.";
    case "negotiate": {
      const team = DEPARTMENTS[state.department];
      $("shift-title").textContent = `${team.name} · ${state.request[0]}`;
      return `현재 관계 ${state.relations[state.department]} · 요청 수락 시 오후 ${formatMinutes(state.request[2])} 소요`;
    }
    case "report":
      if (fullDay && isTutorial(state)) {
        $("shift-title").textContent = "첫날 일과 마감 보고";
        return firstDayReportSummary(state) + ".";
      }
      if (isFriday(state.day)) {
        $("shift-title").textContent = "금요일 전체 프로젝트 회의";
        return "기획팀은 기능 추가, 디자인팀은 시안 수정, 영업팀은 납품일 단축을 요구한다. QA팀은 검수 시간이 필요하다.";
      }
      return hasChainedWork(state) ? `오늘 ${state.workDoneToday}건 완료 · ${projectStatus()}` :
        `기능 ${state.progress}/${missionCount(state)} · 추가 일감 ${state.scope}건. 김 과장이 현황을 묻는다.`;
    case "leave": {
      if (isHalfDay(state)) return hasSurvival(state) ?
        state.deliverySubmitted ? "검수 합격. 고객사에 납품 메일을 보냈다." :
          "11시 55분. 김 과장이 점심 얘기를 꺼냈다. 오전에 돌아갈지, 남아서 일을 끝낼지 고른다." :
        "토요일 오전 근무를 마쳤다. 남은 업무는 월요일에 이어서 한다.";
      if (isTutorial(state)) return "정시 퇴근할지, 남아서 야근할지 고른다.";
      return hasChainedWork(state) ? projectStatus() : "김 과장이 벽시계를 한 번 보고 자리에 앉는다.";
    }
  }
}

function firstDayLesson() {
  if (!isTutorial(state)) return null;
  if (hasOfficeClock(state) && state.phase === "lunch") {
    if (!hasWorkFollowup(state)) return officeCopy("firstLunch");
    if (state.activeWork && state.solvedToday) return officeCopy("firstLunchDeferred");
    return officeCopy(state.activeWork && !state.solvedToday ? "firstLunchResume" : hasAfternoonWork(state) ? "firstLunchOffer" : "firstLunchDone");
  }
  if (hasOfficeClock(state) && (state.phase === "afternoon" || state.phase === "report") &&
      state.workDoneToday > 0 && !state.activeWork && !nextAssignment(state) && !state.scope) {
    return officeCopy(state.phase === "afternoon" ? "firstAfternoonComplete" : "firstReportComplete");
  }
  if (state.phase === "leave") return officeCopy("firstLeave");
  if (state.phase === "overtime" && state.moves.at(-1) === "stay") {
    return officeCopy("firstOvertime");
  }
  if (state.phase !== "morning") return null;
  const lastMove = state.moves.at(-1);
  if (lastMove === "midday-report") {
    return state.reportedWork === 1 ? officeCopy("firstMorningReport") :
      officeCopy("morningReportUpdate", { count: state.reportedWork });
  }
  if (lastMove === "coffee") return officeCopy("morningCoffee");
  if (state.activeWork && state.solvedToday) return officeCopy("firstDeferred");
  if (state.solvedToday && (state.workDoneToday ?? 1) === 1) {
    if (state.moves.at(-1) === "code-delegate") return officeCopy("firstDelegated");
    if (state.ruleset >= DAILY_ASSIGNMENT_RULESET) return officeCopy("firstShiftDone");
    return officeCopy(hasWorkFollowup(state) && nextAssignment(state) ? "firstPassedOffer" :
      hasSurvival(state) ? "firstPassedLunch" : "firstPassed");
  }
  if (state.hint && state.moves.at(-1) === "tutorialHelp") return officeCopy("firstHint");
  if (currentMission(state)?.id === "code:order-total" && !state.solvedToday) return "첫 주문인데 영수증 금액이 비었네. 상품값에 배송비도 더해서 찍어 줘.";
  if (currentMission(state)?.id === MISSIONS[0].id && !state.solvedToday) {
    return officeCopy("firstTask");
  }
  return null;
}

function currentLesson() {
  if (isTutorial(state)) {
    if (stagedVitals(state) && ["leave", "overtime"].includes(state.phase)) return null;
    if (state.phase === "leave") return "health";
    if (state.phase === "overtime") return "stress";
    if (state.phase === "morning") {
      const mission = currentMission(state);
      if (state.solvedToday && (state.workDoneToday ?? 1) === 1) return "score";
      if (mission && (mission.id === MISSIONS[0].id || state.activeWork === OPENING_WORK) && !state.solvedToday) {
        if (taskIsOpen(state)) return "time";
        if (state.remaining >= codingCost(state, mission)) return hasFixedTime(state) ? "fixedTime" : "estimate";
      }
      if (mission?.fundamentals && taskIsOpen(state)) return "practice";
    }
  } else if (state.shift === 2) {
    if (state.phase === "scrum" && hasChainedWork(state)) return "firstReport";
    return { scrum: "trust", negotiate: "scope", report: "deadline" }[state.phase];
  }
}

function projectStatus() {
  if (hasSurvival(state)) return `필수 업무 ${state.progress}/${missionCount(state)}건 · 추가 일감 ${state.scope}건 · ${state.deliverySubmitted ? "배포 검수 완료" : "두 번째 토요일 최종 검수"}`;
  const delivery = state.deliverySubmitted ? "배포 검수 완료" : state.shift < PROJECT_GOAL.deploymentDay ?
    `배포 검수 ${PROJECT_GOAL.deploymentDay}일차부터` :
    state.progress < PROJECT_GOAL.work - 1 ? `업무 ${PROJECT_GOAL.work - 1}건 완료 시 배포 검수` : "배포 검수 대기";
  const backlog = state.scope ? `${state.scope}건 (직접 정리 ${formatMinutes(state.scope * CLEANUP_MINUTES)})` : "0건";
  return `업무 ${Math.min(state.progress, PROJECT_GOAL.work)}/${PROJECT_GOAL.work}건 · 평가 ${state.score}/${PROJECT_GOAL.score} · 추가 일감 ${backlog} · ${delivery}`;
}

function renderScrum() {
  const active = state.phase === "scrum";
  $("scrum-panel").classList.toggle("hidden", !active);
  if (!active) {
    $("scrum-history").open = false;
    return;
  }
  const { yesterday, previousPromise, history } = state.scrum;
  let recap = "오늘이 첫 출근이다.";
  if (yesterday) {
    const outcome = yesterday.workDelegated ? "이 대리가 인수해 완료" : yesterday.completed ? "검수 통과" : "미완료";
    recap = yesterday.mission ? `${yesterday.mission} · ${outcome}` : "필수 기능 검수가 끝난 상태였다.";
    if (hasChainedWork(state)) {
      recap = `업무 ${yesterday.workCount}건 완료 · 검수 ${yesterday.workAttempts}회 · 검수에 쓴 시간 ${formatMinutes(yesterday.workMinutes)}`;
      if (yesterday.workDelegated) recap += " · 이 대리에게 인계한 건 포함";
    } else if (yesterday.workType) recap += ` · ${WORK_TYPES[yesterday.workType]} ${formatMinutes(yesterday.workMinutes)} (${yesterday.workAttempts}회 시도)`;
  }
  $("scrum-yesterday").textContent = recap;
  const totals = yesterday && !(hasDirectAssignments(state) && state.shift === 2) ? [
    ["코딩", formatMinutes(yesterday.coding)], ["기획 협의", formatMinutes(yesterday.planning)],
    ["자료 조사", formatMinutes(yesterday.research)], ["QA 발견", `${yesterday.bugs}건`],
  ] : [];
  $("scrum-totals").replaceChildren(...totals.map(([label, value]) => {
    const item = document.createElement("div");
    const dt = document.createElement("dt");
    const dd = document.createElement("dd");
    dt.textContent = label;
    dd.textContent = value;
    item.append(dt, dd);
    return item;
  }));
  const prior = history.at(-1);
  const reportLabel = SCRUM_REPORTS.find(({ id }) => id === prior?.kind)?.label ?? "짧게 보고했다";
  $("scrum-previous").textContent = prior ? `어제 보고 · ${reportLabel} · ${formatMinutes(prior.minutes)}` : "";
  const plan = missionNotice(state)?.title ?? "남은 추가 일감과 검수";
  $("scrum-today").textContent = `오늘 할 일 · ${plan}${needsAssignment(state) && !hasChainedWork(state) ? " · 스크럼 뒤 업무 배분" : ""}`;
  const promises = history.flatMap(({ promise }) =>
    promise ? [`${promise.day}일차 · ${promise.mission} 점심 전 배포 · ${promise.result ?? "확인 대기"}`] : []);
  $("scrum-history").classList.toggle("hidden", !promises.length);
  $("scrum-history").open = !!previousPromise;
  replaceList($("scrum-promises"), promises.reverse());
}

function submissionNextAction(choices) {
  if (!taskIsOpen(state) || !isCoding(state.phase) || !currentMission(state) || state.solvedToday ||
      (!overtimeBudgetExhausted(state) && state.remaining >= codingCost(state))) return;
  const prepare = choices.find(({ id, disabled }) => id === "prepare" && !disabled);
  return state.phase !== "overtime" && prepare ? prepare : choices.find(({ id }) => id === "next" || id === "work-log" || id === "finish-morning");
}

function takeOfficeAction(id) {
  const previousPhase = state.phase;
  const previousMeetings = state.stats.meetings;
  const previousTask = state.task;
  taskTimer.flush();
  if (busy) return;
  if (mobileInput.matches && (id === "leave" || (id === "next" && state.phase === "overtime"))) markMobileFinish(state);
  if (!act(state, id)) return;
  if (state.ending) {
    endRun();
    return;
  }
  if (id.startsWith("stack-")) preloadCpp();
  const morningCoffee = isTutorial(state) && state.phase === "morning";
  renderOffice(true, { reaction: id === "coffee" && !morningCoffee ? "coffee" : null });
  if (state.phase !== previousPhase || id === "send-lee") $("office-main").scrollTop = 0;
  if (hasFirstOrders(state) && isTutorial(state) && (state.phase !== previousPhase || state.task !== previousTask)) {
    $("work-panel").scrollTop = 0;
  }
  if (id === "tutorialHelp") intranet.openHome();
  if (id === "stay" || id === "saturday-meal") companion.emit("overtime");
  if (id === "leave") companion.emit("leave");
  if (state.stats.meetings - previousMeetings >= 40) companion.emit("meetingLong");
  else if (state.phase !== previousPhase && (state.phase === "scrum" || state.phase === "report")) companion.emit("meeting");
  if ((id === "nextWork" || state.phase !== previousPhase) && !state.solvedToday && isCoding(state.phase) && currentMission(state)?.type === "code") {
    companion.emit("coding");
  }
}

function renderChoices() {
  const naming = isTutorial(state) && state.phase === "arrive" && !state.playerName;
  $("name-form").classList.toggle("hidden", !naming);
  $("player-name-submit").textContent = hasLanguageAssignment(state) ? "이름 알려주기" : "첫 업무 시작";
  const choices = options(state);
  const inline = submissionNextAction(choices);
  const offer = choices.some(({ id }) => id === "nextWork") ? missionNotice(state) : null;
  const actions = choice => offer && ["nextWork", "next", "midday-report", "coffee"].includes(choice.id);
  const result = state.workResult;
  const showResult = !!result && (isCoding(state.phase) || state.phase === "lunch");
  const firstResult = showResult && (!!offer || hasFirstOrders(state)) && isTutorial(state) && state.workDoneToday === 1 && state.phase === "morning";
  function actionButton({ id, label, detail, disabled, promiseTime }) {
    if (id === "nextWork" && firstResult && offer) detail = offer.title;
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "act-btn";
    if (id.startsWith("ticket-")) btn.classList.add("ticket-choice");
    if (id.startsWith("promise-")) btn.classList.add("promise-choice");
    if (id === "nextWork") btn.classList.add("next-work-choice", "work-offer-accept");
    if (offer && id === "next") btn.classList.add("work-offer-advance");
    if (id === "midday-report") btn.classList.add("midday-report-choice");
    if (id === "coffee") btn.classList.add("coffee-break-choice");
    const heading = document.createElement("span");
    heading.className = "choice-label";
    if (promiseTime && !promiseTime.inspection) heading.classList.add("promise-game-time");
    heading.textContent = label;
    btn.append(heading);
    btn.disabled = busy || disabled;
    if (promiseTime || detail && (id !== "nextWork" || firstResult || offer?.optional)) {
      const description = document.createElement("span");
      description.className = "cost";
      if (promiseTime) {
        const parts = [
          ["promise-real-time", promiseTime.timer],
          ["promise-inspection", promiseTime.inspection],
          ["promise-game-time", promiseTime.inspection && promiseTime.schedule],
          ["", promiseTime.effect],
        ];
        for (const [className, text] of parts) {
          if (!text) continue;
          if (description.childNodes.length) description.append(" · ");
          const part = document.createElement("span");
          part.className = className;
          part.textContent = text;
          description.append(part);
        }
      } else description.textContent = detail;
      btn.append(description);
    }
    btn.addEventListener("click", () => takeOfficeAction(id));
    return btn;
  }
  const list = $("choices");
  list.dataset.phase = state.phase;
  list.classList.toggle("hidden", naming);
  list.classList.toggle("promise-choices", choices.some(({ id }) => id.startsWith("promise-")));
  list.replaceChildren(...choices.filter(choice => choice.id !== inline?.id && !actions(choice)).map(actionButton));
  const offerPanel = $("work-offer");
  offerPanel.dataset.phase = state.phase;
  offerPanel.classList.toggle("hidden", !offer);
  if (offer) {
    $("work-offer-title").textContent = offer.title;
    $("work-offer-estimate").textContent = `예상 ${offer.estimate}`;
    $("work-offer-remaining").textContent = `남은 근무 시간 ${formatMinutes(state.remaining)}`;
  }
  $("work-offer-actions").replaceChildren(...choices.filter(actions).map(actionButton));
  $("screen-office").classList.toggle("first-work-result", firstResult);
  $("work-result-title").textContent = firstResult ? "첫 업무 완료" : "업무 완료";
  const details = $("work-result-details");
  if (firstResult && details.parentElement === $("work-result")) offerPanel.after(details);
  if (!firstResult && details.parentElement !== $("work-result")) $("work-result").append(details);
  if (!showResult) details.open = false;
  $("work-result").classList.toggle("hidden", !showResult);
  const breakdown = $("work-result-cost");
  breakdown.classList.toggle("hidden", !showResult || result?.base == null);
  if (showResult) {
    const speedScore = result.speedBonus < 0 ? `−${-result.speedBonus}` : `+${result.speedBonus}`;
    if (state.ruleset >= PROPORTIONAL_TIME_RULESET && result.elapsed != null) {
      $("work-result-summary").textContent = `풀이 ${formatSeconds(result.elapsed)} · 근무 ${formatMinutes(result.spent)} 사용 · 속도 평판 ${speedScore}` +
        (hasFirstOrders(state) && firstResult ? ` · 오전 ${formatMinutes(result.remaining)} 남음` : "");
    } else {
      $("work-result-summary").textContent = firstResult ? `속도 평판 ${speedScore} · 오전 ${formatMinutes(state.remaining)}` : `속도 평판 ${speedScore} · ${formatMinutes(result.spent)} 차감 · ${formatMinutes(result.remaining ?? state.remaining)} 남음`;
    }
    $("work-result-elapsed").textContent = result.elapsed == null ? "—" : formatSeconds(result.elapsed);
    $("work-result-bonus").textContent = speedScore;
    $("work-result-spent").textContent = formatMinutes(result.spent);
    $("work-result-remaining").textContent = formatMinutes(result.remaining ?? state.remaining);
    if (result.base != null) breakdown.textContent = state.ruleset >= PROPORTIONAL_TIME_RULESET
      ? `누적 풀이 ${formatSeconds(result.elapsed)} · 이번 제출에 근무 ${formatMinutes(result.spent)} 사용` :
      `기본 차감 ${formatMinutes(result.base)} − 속도 절약 ${formatMinutes(result.saved)} = 최종 차감 ${formatMinutes(result.spent)}`;
  }
}

function renderCodingSupport(mission) {
  const fromBank = !!mission.fromBank;
  const reviewed = fromBank && state.reviewedProblem === mission.id;
  const count = completedLessons(state);
  $("reopen-lee-material").classList.toggle("hidden", guidedWork() || !state.hint || state.activeWork !== OPENING_WORK);
  $("internet-toggle").classList.toggle("hidden", guidedWork() && count < 1);
  $("coworker-help-open").classList.toggle("hidden", !hasProblemBank(state) || (guidedWork() && count < 2));
  $("coworker-reference").classList.toggle("hidden", !guidedWork());
  $("coworker-reference").textContent = mission.hint ?? mission.requirement;
  $("coworker-help-open").textContent = guidedWork() && companionState.seen.includes("help:" + mission.id) ? "이 대리 자료 다시 보기" : "이 대리 도움";
  $("coworker-help-open").disabled = busy;
  $("mission-review-code").classList.toggle("hidden", !fromBank || reviewed);
  $("mission-review-code").disabled = busy || !canReviewCode(state);
  $("mission-review-code").textContent = `이 대리에게 검토받기 · ${formatMinutes(CODE_REVIEW_MINUTES)}`;
  $("mission-solution").classList.toggle("hidden", !reviewed);
  $("mission-solution").textContent = reviewed ? mission.solution : "";
  $("mission-delegate").disabled = busy || !canDelegateCode(state);
  const { minutes, score, trust, relation } = CODE_DELEGATION;
  $("mission-delegation-cost").textContent =
    `${hasSurvival(state) ? "지금까지 쓴 시간 + " : "업무 시간 최대 "}${formatMinutes(minutes)} · ${hasSurvival(state) ? "평판" : "인사평가"} −${score} · 보고 신뢰도 −${trust} · 이 대리 관계 −${relation}.`;
}

function renderCoding() {
  const mission = currentMission(state);
  const visible = !demoInterrupt(state) && taskIsOpen(state) && isCoding(state.phase) && mission && (!mission.type || mission.type === "code") && !state.solvedToday;
  $("coding-panel").classList.toggle("hidden", !visible);
  const challengeSearch = !demoInterrupt(state) && guidedWork() && completedLessons(state) >= 1 && taskIsOpen(state) && isCoding(state.phase) && mission && !state.solvedToday;
  intranet.sync(!!visible || !!challengeSearch);
  if ((!visible || shownMission !== mission.id) && coworkerHelp.matches(":popover-open")) coworkerHelp.hidePopover();
  if (!visible) {
    clearTimeout(idle);
    return;
  }
  const assembling = playMode(state) === "assembly";
  $("code-assembly").classList.toggle("hidden", !assembling);
  editor.parentElement.classList.toggle("hidden", assembling);
  $("editor-file").htmlFor = assembling ? "" : "editor";
  if (shownMission !== mission.id) {
    shownMission = mission.id;
    $("mission-title").textContent = mission.level ? mission.notice : mission.title;
    $("mission-req").textContent = assembling && mission.id === MISSIONS[0].id ?
      "Hello, World!가 출력되도록 코드 조각을 골라 배치하세요." : mission.instruction ?? mission.requirement;
    $("mission-constraints").textContent = mission.inputConstraints ?? "";
    $("mission-constraints").classList.toggle("hidden", !mission.inputConstraints);
    $("mission-example-label").textContent = mission.publicExamples?.length ? "입력 → 출력" : "기대 출력";
    $("mission-examples").classList.toggle("hidden", !mission.publicExamples?.length && !mission.expectedOut);
    $("mission-example-values").replaceChildren(...(mission.publicExamples ?? [mission.expectedOut]).map(example => {
      const row = document.createElement("li");
      const code = document.createElement("code");
      code.textContent = example;
      row.append(code);
      return row;
    }));
    const language = state.language ?? "python";
    $("editor-file").textContent = LANGUAGES[language].file;
    $("mission-delegation-options").open = false;
    if (assembling) {
      activeAssemblyPlan = assemblyPlan(mission, language, state.seed);
      assembly.setup(activeAssemblyPlan, assemblyDraft?.id === mission.id ? assemblyDraft.order : []);
    } else {
      editor.value = draft?.id === mission.id ? draft.code : mission.starter;
      editor.scrollTop = 0;
      editor.scrollLeft = 0;
      paintEditor(language);
    }
    $("paste-warning").textContent = "";
    $("internet-open-status").textContent = "";
    $("code-output-panel").classList.add("hidden");
    $("submit-time-guide").open = false;
  }
  renderCodingSupport(mission);
  const cost = codingCost(state);
  const overtimeEnded = overtimeBudgetExhausted(state);
  $("code-submit-cost").textContent = `근무 시간 ${formatMinutes(cost)} 사용`;
  $("code-submit-cost").classList.toggle("hidden", overtimeEnded);
  const needsPieces = assembling && !assembly.order().length;
  $("btn-submit").disabled = busy || overtimeEnded || needsPieces || !canSubmit(state);
  $("code-debug-pass").disabled = busy || overtimeEnded || !canSubmit(state);
  const missing = cost - state.remaining;
  const firstTask = hasSurvival(state) && isTutorial(state) && state.activeWork === OPENING_WORK;
  if (firstTask) $("submit-time-description").textContent = state.ruleset >= PROPORTIONAL_TIME_RULESET
    ? "풀이 타이머 2초마다 근무 1분을 씁니다. 홀수 초는 1분 단위로 올려요. 제한 시간을 넘겨도 같은 비율이고, 초과 평판은 따로 적용돼요."
    : "제한 시간의 절반이 지나면 제출에 더 오래 걸려요. 제한 시간을 넘기면 근무 시간 10분이 더 들어요.";
  const choices = options(state);
  const closeOrders = missing > 0 && choices.find(({ id }) => id === "close-orders");
  const next = submissionNextAction(choices);
  const followup = next?.id === "finish-morning" ? "오전을 마무리하면 점심 뒤에 작성한 코드로 이어갈 수 있어요."
    : next?.id === "next" && isTutorial(state) && state.phase === "afternoon" ? next.detail
    : next?.id === "work-log" ? next.detail
    : isHalfDay(state) ? (hasSurvival(state) ? "정오 퇴근 준비에서 추가 근무를 고를 수 있어요." : "정오에 퇴근한 뒤 월요일에 이어서 할 수 있어요.")
    : isTutorial(state) && !hasOfficeClock(state) && state.phase === "morning"
    ? "퇴근 준비 후 야근을 선택하거나 다음 출근에 이어서 할 수 있어요."
    : next?.id === "prepare"
    ? state.phase === "morning" ? "지금 조사한 만큼 오후에 필요한 시간이 줄어요." : "지금 조사해 두면 야근에서 이어서 할 수 있어요."
    : { morning: "점심을 넘기고 오후 업무 시간에 다시 제출할 수 있어요.", afternoon: "보고를 마친 뒤 야근을 선택하면 오늘 업무를 이어서 할 수 있어요.", overtime: "퇴근하면 풀이 시간을 정산하고 초안을 보관해요." }[state.phase];
  $("submit-time-guide").classList.toggle("hidden", !firstTask);
  $("submit-help").classList.toggle("hidden", !busy && !overtimeEnded && missing <= 0 && !firstTask);
  $("submit-help").classList.toggle("overtime-exit", state.phase === "overtime" && next?.id === "next" && !busy);
  $("submit-status").textContent = busy
    ? `${LANGUAGES[state.language ?? "python"].name} 실행 중이에요. 결과가 나올 때까지 기다려 주세요.`
    : overtimeEnded ? "야근 업무 시간을 모두 썼어요. 퇴근하면 초안을 보관하고 다음 출근에 이어서 할 수 있어요."
    : closeOrders ? `제출 시간이 부족해요. ‘${closeOrders.label}’를 누르면 초안을 보관하고 정시 퇴근 또는 야근을 고를 수 있어요.`
    : missing > 0 ? `업무 시간이 부족해요. 남은 시간 ${formatMinutes(state.remaining)} · 제출에 ${formatMinutes(cost)} 필요 · ${formatMinutes(missing)} 부족. ${followup}`
    : firstTask ? "코드를 실행해 기대 결과와 맞으면 업무를 제출하세요." : "";
  const nextButton = $("submit-next");
  nextButton.classList.toggle("hidden", !next || busy);
  nextButton.textContent = next?.id === "prepare" ? `사전 조사 · ${formatMinutes(Math.min(state.cost, state.remaining))}` : next?.label ?? "";
  nextButton.onclick = next ? () => takeOfficeAction(next.id) : null;
  $("btn-run").disabled = busy || overtimeEnded || needsPieces;
  editor.disabled = busy || overtimeEnded || assembling;
  assembly.setBusy(busy || overtimeEnded);
  renderGuidedSteps(mission, assembling);
  resetIdle();
}

function toolTip(count) {
  if (count === 1) return "컴돌이 · 막힐 때는 ‘인터넷 검색’으로 이 업무의 자료를 찾아보세요.";
  if (count === 2) return "컴돌이 · 이번에는 이 대리에게도 물어볼 수 있어요. 읽은 도움말은 다시 열 수 있어요.";
  return "";
}

function renderGuidedSteps(mission, assembling) {
  let step = "";
  let tip = "";
  if (firstGuidedProblem()) {
    const entered = assembling ? assembly.order().length > 0 : editor.value.trim() && editor.value !== mission.starter;
    step = readingFirstLesson() ? "read" : !entered ? "answer" : companionState.seen.includes("first-run:passed") ? "submit" : "run";
    if (entered && companionState.seen.includes("first-run:retry")) step = "retry";
    tip = {read: "", retry: assembling
      ? "컴돌이 · 배치한 조각을 눌러 빼고, Hello, World!와 쉼표·대소문자까지 같은 조각을 골라 보세요."
      : "컴돌이 · 편집기에서 Hello, World!의 쉼표와 대소문자, 따옴표를 확인하고 다시 실행해 보세요.",
      answer: assembling ? "컴돌이 · 출력할 문장과 똑같은 코드 조각을 고르세요." : "컴돌이 · 편집기에 첫인사를 출력하는 코드를 써 보세요.",
      run: "컴돌이 · ‘코드 실행’을 눌러 어떤 결과가 나오는지 확인하세요.", submit: "컴돌이 · 출력이 맞았어요. ‘업무 제출’을 누르세요."}[step];
    if (state.ruleset >= SHUFFLED_JOBS_RULESET && state.activeWork === OPENING_WORK && mission.id !== "code:order-total") {
      if (step === "answer" || step === "retry") tip = "컴돌이 · " + mission.hint;
    } else if (mission.id === "code:order-total") {
      if (step === "answer") tip = assembling ? "컴돌이 · 상품값과 배송비를 더하는 조각을 골라 보세요." : "컴돌이 · 편집기에서 두 금액을 더하는 식을 써 보세요.";
      if (step === "retry") tip = assembling ? "컴돌이 · 놓은 조각을 눌러 빼고 두 금액을 더해 보세요." : "컴돌이 · 편집기에서 상품값에 배송비를 더했는지 확인해 보세요.";
    }
  } else if (guidedWork()) tip = toolTip(completedLessons(state));
  $("coding-panel").dataset.guideStep = step;
  const body = tip.replace(/^컴돌이 · /, "");
  if ($("code-tip-body").textContent !== body) $("code-tip-body").textContent = body;
  $("code-step-tip").classList.toggle("hidden", !tip);
}

function renderWorkChallenge() {
  const mission = currentMission(state);
  const visible = taskIsOpen(state) && isCoding(state.phase) && mission?.type && mission.type !== "code" && !state.solvedToday;
  $("work-challenge").classList.toggle("hidden", !visible);
  if (!visible) return;
  const count = completedLessons(state);
  $("challenge-search").classList.toggle("hidden", !guidedWork() || count < 1);
  $("challenge-help-open").classList.toggle("hidden", guidedWork() && count < 2);
  $("challenge-help-open").textContent = !guidedWork() ? "힌트" : companionState.seen.includes("help:" + mission.id) ? "이 대리 자료 다시 보기" : "이 대리 도움";
  const tip = guidedWork() ? toolTip(count) : "";
  const body = tip.replace(/^컴돌이 · /, "");
  if ($("challenge-tip-body").textContent !== body) $("challenge-tip-body").textContent = body;
  $("challenge-tool-tip").classList.toggle("hidden", !body);
  if (shownChallenge !== mission.id) {
    shownChallenge = mission.id;
    $("challenge-type").textContent = WORK_TYPES[mission.type];
    $("challenge-title").textContent = mission.level ? mission.notice : mission.title;
    $("challenge-brief").textContent = mission.brief;
    $("challenge-hint").textContent = mission.hint;
    $("challenge-feedback").textContent = "";
    readChallenge = buildWorkBoard($("challenge-board"), mission, workDraft, {
      save(value) { workDraft = value; checkpoint(); resetIdle(); },
      mistake: submitChallenge,
    });
  }
  const cost = codingCost(state);
  $("challenge-submit").textContent = `업무 제출 · ${formatMinutes(cost)}`;
  $("challenge-submit").disabled = !canSubmit(state);
  $("challenge-debug-pass").disabled = !canSubmit(state);
  const next = submissionNextAction(options(state));
  $("challenge-status").textContent = state.remaining < cost ?
    `남은 시간 ${formatMinutes(state.remaining)} · 제출에 ${formatMinutes(cost)} 필요` +
      (next?.id === "finish-morning" ? ". 오전을 마무리하면 점심 뒤에 이 답안으로 이어갈 수 있어요." : next?.id === "work-log" || (next?.id === "next" && isTutorial(state) && state.phase === "afternoon") ? `. ${next.detail}` : "") : "";
  $("challenge-next").classList.toggle("hidden", !next);
  $("challenge-next").textContent = next?.label ?? "";
  $("challenge-next").onclick = next ? () => takeOfficeAction(next.id) : null;
  resetIdle();
}

function submitChallenge(answer) {
  taskTimer.flush();
  if (answer == null) {
    $("challenge-feedback").textContent = "먼저 업무 화면에서 답을 완성해 주세요.";
    return;
  }
  const phase = state.phase;
  const result = submitSpecialWork(state, answer);
  if (!result) {
    if (!canSubmit(state)) $("challenge-feedback").textContent = "업무 시간이 부족해요. 다음 근무 시간에 이어서 할 수 있어요.";
    return;
  }
  if (result.passed) workDraft = null;
  if (state.ending) return endRun();
  if (state.phase !== phase) return renderOffice(true);
  if (result.passed) {
    renderOffice(true);
    if (!(hasFixedTime(state) && state.workResult) && !isTutorial(state)) bossSay(officeCopy("puzzlePassed"));
  } else {
    $("challenge-feedback").textContent = `검수 실패 · 업무 시간 ${result.minutes}분 사용. ${guidedWork() && completedLessons(state) < 2 ? "인터넷 검색에서 업무 자료를 확인할 수 있어요." : "이 대리의 힌트를 참고해 다시 해 보세요."}`;
    hud();
    renderChoices();
    renderWorkChallenge();
    minesWindow.sync();
    checkpoint();
  }
}

const STORY_HISTORY_KEY = "retro-shop-draw-history-v1";
let lastDrawRecorded;
function rememberOpenedProblem() {
  if (state.ruleset !== SHUFFLED_JOBS_RULESET || !state.task) return;
  const stamp = state.id + "/" + state.activeWork;
  if (lastDrawRecorded === stamp) return;
  lastDrawRecorded = stamp;
  const id = state.activeWork === OPENING_WORK ? storyProblem(state.seed, "opening")
    : state.activeWork === DEPLOYMENT_WORK ? storyProblem(state.seed, "final") : state.activeWork;
  const stage = Object.keys(STORY_POOLS).find(group => STORY_POOLS[group].includes(id));
  if (!stage) return;
  const history = loadLocal(STORY_HISTORY_KEY) || {};
  const next = recordStoryDraw(history, stage, id, state.id);
  if (next !== history) saveLocal(STORY_HISTORY_KEY, next);
}

function renderOffice(focus = false, { reaction } = {}) {
  rememberOpenedProblem();
  bossVersion++;
  hud();
  $("shift-story").textContent = phaseStory();
  replaceList($("shift-effects"), state.effects);
  renderScrum();
  renderChoices();
  renderCoding();
  renderWorkChallenge();
  const activePane = $("coding-panel").classList.contains("hidden")
    ? $("work-challenge").classList.contains("hidden") ? null : "challenge-title"
    : "mission-title";
  $("screen-office").classList.toggle("office-active-work", !!activePane);
  minesWindow.sync();
  const topic = currentLesson();
  // A transferred save retains lesson history but drops the last spoken line.
  if (readingFirstLesson() && guidedWork() && companionState.last?.event !== "lesson:time") {
    companionState.seen = companionState.seen.filter(id => id !== "lesson:time");
  }
  let copyTopic = topic;
  if (stagedVitals(state) && topic === "time") {
    copyTopic = playMode(state) === "assembly" ? "firstAssembly" : "firstEditor";
    if (guidedWork()) copyTopic = "readProblem";
  }
  companion.teach(topic, copyTopic);
  syncLessonControls();
  taskTimer.sync();
  checkpoint();
  if (focus) {
    let target = $("name-form").classList.contains("hidden") ? activePane ?? "shift-title" : "player-name";
    if ($("screen-office").classList.contains("first-work-result")) {
      target = "work-result-title";
      $("work-panel").scrollTop = 0;
    }
    if (target === "mission-title" && $("mission-panel").inert) target = "internet-view";
    if (readingFirstLesson()) target = "lesson-next";
    $(target).focus({ preventScroll: true });
  }
  showVitalsLesson();
  const lastMove = state.moves.at(-1);
  if (state.ruleset >= RECEIPT_WEEK_RULESET && isTutorial(state) && state.phase === "leave" && state.memory.receiptRoute) {
    officeSay("me", state.memory.receiptRoute === "pickup"
      ? "화면의 숫자가 달라지면 손님이 내는 돈도 달라지는구나."
      : "영업팀 앞에서 내가 만든 계산을 설명해야 한다니. 내일은 경계값부터 확인해 둬야겠다.");
    return;
  }
  if (hasFirstOrders(state) && state.memory.demoOffer === "pending") {
    bossSay("벌써 끝냈네. 오후엔 시연 주문도 해 볼래?");
    return;
  }
  if (hasFirstOrders(state) && ["accept-demo", "decline-demo"].includes(lastMove)) {
    const demo = lastMove === "accept-demo";
    officeSay(demo ? "boss" : "lee", demo
      ? "점심 먹고 시연대 주문을 열어 봐. 오전엔 남은 시간 써도 돼."
      : "그럼 점심 먹고 수령대 주문을 열어 봐요. 오전은 여유 있게 마무리해요.");
    return;
  }
  if (hasFixedTime(state) && state.workResult && isCoding(state.phase) && (lastMove === "solve" || lastMove?.[0] === "work")) {
    const count = completedLessons(state);
    const bonus = state.workResult.speedBonus;
    let line;
    if (bonus < 0) line = "workLate";
    else if (count === 1 && lastMove === "solve" && isTutorial(state)) line = bonus >= 3 ? "firstFast" : "firstPassedOnTime";
    else if (bonus >= 3) line = count % 2 ? "workFastA" : "workFastB";
    else line = count % 2 ? "workOnTimeA" : "workOnTimeB";
    bossSay(officeCopy(line));
    return;
  }
  if (reaction) {
    react(reaction);
    return;
  }
  const lesson = firstDayLesson();
  const scene = officeScene(state, isFriday(state.day));
  if (isTutorial(state) && state.phase === "arrive") {
    if (!state.playerName || !hasLanguageAssignment(state)) bossSay(officeCopy("name"));
    else if (!state.language) bossSay(officeCopy("languageAsk", { name: state.playerName }));
    else bossSay(state.familiarLanguage === "none"
      ? officeCopy("languageNone", { language: LANGUAGES[state.language].name })
      : officeCopy("languageOther", { language: LANGUAGES[state.language].name }));
  } else if (hasFirstOrders(state) && state.shift === 2 && state.phase === "morning" && !state.task && !state.solvedToday && currentMission(state)) {
    const pickup = state.memory.receiptRoute === "pickup";
    const backlog = currentMission(state).optional;
    officeSay(pickup ? "lee" : "boss", backlog
      ? "어제 업무표에 남겨 둔 주문부터 열어 봐. 마치면 오늘 새 주문도 확인해 줘."
      : pickup ? "어제 주문 검수했지? 오늘 들어온 수령대 전표도 확인해 줘." : "어제 검수한 기능으로 시연을 이어 가자. 오늘 쓸 새 주문이 업무표에 있어.");
  } else if (!hasFirstOrders(state) && state.ruleset >= RECEIPT_WEEK_RULESET && state.shift === 2 && state.phase === "morning" && !state.task && !state.solvedToday && state.activeWork === state.workOrder.find(entry => entry.day === 2)?.key) {
    if (state.memory.receiptRoute === "pickup") officeSay("lee", "어제 수령대에서 봤던 일 기억나? 오늘 들어온 주문 두 건도 한번 봐 줘.");
    else bossSay("어제 영수증 반응 좋더라. 오늘 시연할 기능도 업무표에 적어 뒀어.");
  } else if (!hasFirstOrders(state) && state.ruleset >= RECEIPT_WEEK_RULESET && isTutorial(state) && state.phase === "afternoon" && (!state.activeWork || state.solvedToday)) {
    if (state.memory.receiptRoute === "pickup") officeSay("lee", "영수증이랑 500원, 여기요. 내일 수령대 주문도 같이 한 번 봐 줘.");
    else bossSay(state.memory.receiptRoute ? "영업팀에서 다른 기능도 보고 싶대. 내일 한번 해 보자." : "영업팀이 기다리는데, 영수증 보여 주러 같이 갈래?");
  } else if (demoInterrupt(state)) {
    stopOfficeScene();
    officeSay("me", "한 줄만 더 보면 될 것 같은데. 과장님이 벌써 일어나셨네.");
  } else if (lesson) {
    bossSay(lesson);
  } else if (state.phase === "sunday") {
    officeSay("me", officeCopy("sunday"));
    companion.emit("sunday");
  } else if (isHalfDay(state) && state.phase === "leave") {
    bossSay(hasSurvival(state) ? (state.deliverySubmitted ? officeCopy("satDelivered") :
      officeCopy("satLunch")) : officeCopy("satLeaveOld"));
  } else if (state.shift === 2 && state.phase === "morning" && state.memory?.metLeeAtLunch &&
      state.moves.at(-1) === "scrumQuick" && !state.task && currentMission(state) && completedLessons(state) === 1) {
    officeSay("lee", officeCopy("morningAfterLunch"));
  } else if (hasSurvival(state) && !state.task && !state.solvedToday && isCoding(state.phase) && currentMission(state)) {
    bossSay(hasFixedTime(state) ? (currentMission(state).request ?? "업무 내용을 확인하고 시작해.") : officeCopy("estimate"));
  } else if (scene) {
    playOfficeScene(scene);
  } else if (state.phase === "arrive") {
    bossSay(state.day === 1
      ? officeCopy("arrivalFirst")
      : officeCopy("arrival"));
  } else if (isCoding(state.phase) && currentMission(state) && !state.solvedToday) {
    const mission = currentMission(state);
    const missionLine = mission.id.startsWith("code:") ? officeCopy("bankMission", { title: mission.title }) :
      mission.type && mission.type !== "code" ? officeCopy("miniMission", { title: mission.notice }) :
        dialogueText("mission." + mission.id, mission.boss);
    bossSay(isTutorial(state) && state.playerName ? `${state.playerName}, ${missionLine.replace(/^신입, /, "")}` : missionLine);
  } else {
    bossSay(({
      scrum: hasDirectAssignments(state) && state.shift === 2
        ? officeCopy("scrumFirst")
        : officeCopy("scrum"),
      assign: hasWorkContent(state) ? officeCopy("assign") : officeCopy("assignOld"),
      report: officeCopy("report"),
      leave: dialogueText("boss.leave", BOSS_LINES.leave),
    })[state.phase] ?? officeCopy("officeFallback"));
  }
}

function showVitalsLesson() {
  if ((!stagedVitals(state) && !(state.ruleset >= RECEIPT_WEEK_RULESET && state.shift <= 3)) || !inOffice() || !healthVisible(state)) return;
  const key = !companionState.seen.includes("vitals:health") ? "vitals:health" :
    stressVisible(state) && !companionState.seen.includes("vitals:stress") ? "vitals:stress" : null;
  const dialog = $("vitals-lesson");
  if (!key || dialog.open) return;
  const health = key === "vitals:health";
  const extra = stressPenalty(state.stress);
  $("vitals-lesson-title").textContent = health ? `첫 업무 완료 · 체력 ${state.hp}/100` : `오후 근무 · 스트레스 ${state.stress}/100`;
  $("vitals-lesson-text").textContent = health
    ? "업무를 하면 체력을 써요. 체력은 커피나 정시 퇴근으로 회복해요. 0이 되면 병원에 실려 가고 이번 회차는 끝나요."
    : state.ruleset >= RECEIPT_WEEK_RULESET ? "약속이 겹치거나 시간이 촉박하면 스트레스가 올라요. 60부터 작업에 5분이 더 듭니다. 휴식하거나 정시에 퇴근하면 내려가요."
    : `오늘은 업무를 끝낼 때마다 스트레스가 쌓여요. ${extra ? `지금은 스트레스 때문에 기본 제출 시간이 ${extra}분 늘어요.` : "스트레스가 60이 되면 기본 제출 시간이 5분 늘어요."} 커피를 마시면 스트레스가 12 내려가요.`;
  const acknowledge = () => {
    if (!companionState.seen.includes(key)) companionState.seen.push(key);
    checkpoint();
  };
  dialog.querySelector("form").onsubmit = acknowledge;
  dialog.oncancel = acknowledge;
  dialog.onclose = () => taskTimer.sync();
  dialog.showModal();
}

function showOfficeGuide() {
  for (const id of ["guide-health-label", "guide-health-copy"]) $(id).classList.toggle("hidden", !healthVisible(state));
  $("guide-stress-label").classList.toggle("hidden", !hasWorkContent(state) || !stressVisible(state));
  $("guide-stress-copy").classList.toggle("hidden", !hasWorkContent(state) || !stressVisible(state));
  const survival = hasSurvival(state);
  $("burst-setting").classList.toggle("hidden", !survival);
  $("guide-score-label").textContent = survival ? "사내 평판" : "인사평가";
  $("guide-score-copy").textContent = survival ? "평판이 높으면 배정 순서와 동료 협조에 유리해요. 에이스에게는 급한 일도 몰려요." : "업무 성과와 선택에 따라 바뀌고, 엔딩에도 영향을 줘요.";
  $("guide-stress-copy").textContent = survival ? "60 이상이면 제출 +5분, 75 이상 +10분, 90 이상 +20분이에요. 휴식도 업무 시간을 써요." :
    "75 이상이면 제출에 10분이 더 걸려요. 지뢰찾기는 업무 시간을 써서 스트레스를 낮춰요.";
  $("guide-deadline-copy").textContent = survival ?
    `3월 6~19일, ${SURVIVAL.calendarDays}일 동안 ${SURVIVAL.workdays}일 근무합니다. 3월 18일 토요일에 업무 ${missionCount(state)}건과 추가 일감을 정리하고 최종 배포 검수를 통과하세요. D-2부터 체력을 써서 한 번 초집중할 수 있어요.` : hasChainedWork(state)
    ? `10근무일 안에 업무 ${PROJECT_GOAL.work}건(배포 검수 포함)과 평가 ${PROJECT_GOAL.score}점을 채우고 추가 일감을 0건으로 만드세요.${hasSaturdayShift(state) ? " 토요일 오전도 근무일에 포함돼요." : ""}`
    : hasShortProject(state)
    ? `주말을 빼고 근무일 ${PROJECT_WORKDAYS}일 안에 프로젝트를 끝내세요.`
    : `${TOTAL_DAYS}일 안에 프로젝트를 끝내면 2026년으로 돌아가요.`;
  taskTimer.flush();
  officeGuide.showModal();
  resetIdle();
}

function enterOffice(resume = false, fallbackRun, transferred) {
  const saved = transferred ?? (resume ? loadLocal(RUN_KEY) : null);
  state = saved?.state ?? fallbackRun ?? newRun();
  draft = saved?.draft ?? null;
  assemblyDraft = saved?.assemblyDraft ?? null;
  activeAssemblyPlan = null;
  workDraft = saved?.workDraft ?? null;
  internetState = saved?.internetState ?? { open: false, tabs: {} };
  companionState = saved?.companionState ?? newCompanionState();
  presenceSeen = saved?.presenceSeen ?? [];
  presence.reset();
  clockChecks = 0;
  wrongRunComments = 0;
  $("player-name").value = state.playerName ?? "";
  if (saved?.state) {
    state.ruleset ??= FIRST_RULESET;
    // Older saves store the current day's event and its narrative text verbatim.
    const rename = (text) => text.replaceAll("김 책임", "김 과장").replaceAll("책임님, 커피", "과장님, 커피")
      .replaceAll("선임이었다", "대리였다").replaceAll("선임이", "대리가")
      .replaceAll("선임은", "대리는").replaceAll("선임과", "대리와")
      .replaceAll("선임", "대리").replaceAll("수석", "부장");
    state.event.title = rename(state.event.title);
    state.event.text = rename(state.event.text);
    state.effects = state.effects.map(rename);
    for (const ticket of state.tickets) ticket.reveal = rename(ticket.reveal);
  }
  shownMission = null;
  shownChallenge = null;
  show("screen-office");
  stopWorker({ unavailable: true });
  preloadCpp();
  renderOffice(true);
}

function output(text, kind = "") {
  $("code-output-panel").classList.remove("hidden");
  $("output").textContent = text.length > 4000 ? text.slice(0, 4000) + "\n… (출력 잘림)" : text;
  $("output").className = kind;
}

let runner;
let pending;
let jobId = 0;
const RUNNERS = {
  python: ["pyworker.js?v=6", false, 25000, 8000],
  javascript: ["javascript-worker.js", true, 25000, 8000],
  cpp: ["cpp-worker.js?v=2", true, 60000, 12000],
};

function preloadCpp() {
  if (state.language !== "cpp") return;
  try { prepareWorker("cpp", true); }
  catch { /* 실행을 누르면 일반 경로로 다시 시작한다. */ }
}

function stopWorker(result) {
  runner?.worker.terminate();
  runner = null;
  if (pending) completeJob(result);
}

function completeJob(result) {
  const job = pending;
  pending = null;
  clearTimeout(job.timer);
  job.resolve(result);
}

function prepareWorker(language, prewarm = false) {
  if (runner?.language === language) return runner;
  stopWorker({ unavailable: true });
  const [script, module, startupMs, executionMs] = RUNNERS[language];
  const worker = new Worker("src/" + script, module ? { type: "module" } : undefined);
  runner = { worker, language, startupMs, executionMs, ready: false };
  worker.onmessage = ({ data }) => {
    if (runner?.worker !== worker) return;
    if (data.type === "ready" && prewarm && !pending) {
      worker.postMessage({ type: "warmup" });
    } else if (data.type === "ready" || data.type === "warmed") {
      runner.ready = true;
      if (pending) sendJob();
    } else if (data.type === "unavailable") {
      stopWorker({ unavailable: true });
    } else if (pending && data.jobId === pending.id) completeJob(data);
  };
  worker.onerror = () => {
    if (runner?.worker === worker) stopWorker({ unavailable: true });
  };
  return runner;
}

function sendJob() {
  clearTimeout(pending.timer);
  pending.timer = setTimeout(() => stopWorker({ timeout: true }), runner.executionMs);
  runner.worker.postMessage({ code: pending.code, check: pending.check, verify: pending.verify, jobId: pending.id });
}

function runCode(language, code, check, verify) {
  return new Promise((resolve) => {
    const interpreter = prepareWorker(language);
    pending = { id: ++jobId, code, check, verify, resolve, timer: setTimeout(() => stopWorker({ unavailable: true }), interpreter.startupMs) };
    if (interpreter.ready) sendJob();
  });
}

async function handleCode(submit) {
  taskTimer.flush();
  if (busy || overtimeBudgetExhausted(state) || demoInterrupt(state) || !isCoding(state.phase) ||
      !taskIsOpen(state) || (submit && !canSubmit(state))) return;
  presence.work();
  busy = true;
  taskTimer.sync();
  minesWindow.sync();
  renderChoices();
  renderCoding();
  $("office-title").disabled = true;
  $("office-guide-open").disabled = true;
  const mission = currentMission(state);
  const language = state.language ?? "python";
  const label = LANGUAGES[language].name;
  output(runner?.ready ? `${label} 실행 중…` : `${label} 실행기를 준비하고 있어요. 첫 실행은 조금 더 걸려요.`);
  const code = playMode(state) === "assembly" ? assemblyCode(activeAssemblyPlan, assembly.order()) : editor.value;
  const result = await runCode(language, code, mission.check, submit).catch(() => ({ unavailable: true }));
  busy = false;
  taskTimer.sync();
  const wrongRun = !submit && result.ok && result.passed === false;
  const failed = !result.unavailable && (!result.ok || result.passed === false);
  const phase = state.phase;
  const retryMinutes = failed ? (submit ? failCodeSubmission(state) : failPracticeRun(state)) : false;
  $("office-title").disabled = false;
  $("office-guide-open").disabled = false;
  if (state.ending) return endRun();
  if (state.phase !== phase || (hasFirstOrders(state) && demoInterrupt(state))) return renderOffice(true);
  if (result.unavailable) output(`${label} 실행기를 불러오지 못했습니다. 연결을 확인한 뒤 다시 실행하세요.`, "error");
  else if (result.timeout) output("실행 제한 시간에 도달했어요. 반복문의 종료 조건을 확인하세요.", "error");
  else if (!result.ok) output(result.error || "실행 오류가 발생했습니다.", "error");
  else if (mission.fromBank) {
    const lines = [result.stdout.trimEnd(), `공개 테스트 ${result.publicPassed}/${result.publicTotal} 통과`];
    if (submit) lines.push(`숨겨진 테스트 ${result.hiddenPassed}/${result.hiddenTotal} 통과`);
    output(lines.filter(Boolean).join("\n"), result.passed ? "ok" : "error");
  }
  else if (submit && !result.passed) output(`${result.stdout.trimEnd()}\n\n검수 실패. 출력과 변수, 그리고 경계값 조건을 다시 확인하세요.`.trimStart(), "error");
  else output(result.stdout || "(출력 없음)", wrongRun ? "error" : "ok");
  if (retryMinutes) {
    output(`${$("output").textContent}\n재시도 업무 시간 −${retryMinutes}분`, "error");
    hud();
    if (overtimeBudgetExhausted(state)) {
      $("shift-story").textContent = phaseStory();
      taskTimer.sync();
    }
    checkpoint();
  }
  if (submit && result.passed) {
    submitSolution(state);
    draft = null;
    assemblyDraft = null;
    if (state.ending) return endRun();
    const internetComment = state.web?.jobs[mission.id]?.assisted;
    renderOffice(true, { reaction: state.scope > 0 && state.phase === "morning" ? "success" : null });
    companion.emit(internetComment ? "web-solved" : "success");
  } else {
    if (!submit && firstGuidedProblem() && (result.passed || failed)) {
      resetFirstRun();
      companionState.seen.push(result.passed ? "first-run:passed" : "first-run:retry");
      checkpoint();
    }
    renderChoices();
    renderCoding();
    minesWindow.sync();
    if (!firstGuidedProblem() && !submit && result.passed && isTutorial(state) && mission.id === MISSIONS[0].id) companion.teach("submit");
    if (wrongRun) {
      const lines = dialoguePool("boss.wrongRun", WRONG_RUN_LINES);
      bossSay(lines[wrongRunComments++ % lines.length]);
    }
    else {
      if (result.timeout || (!result.ok && !result.unavailable)) react("error");
      if (!result.unavailable && (result.timeout || !result.ok || result.passed === false)) companion.emit("error");
    }
  }
}

function blockInsertion(event) {
  event.preventDefault();
  const count = recordPaste(state);
  if (!count) return;
  const index = Math.min(count - 1, PASTE_LINES.length - 1);
  const line = dialogueText("paste." + index, PASTE_LINES[index]);
  bossSay(line);
  companion.emit("scolded");
  $("paste-warning").textContent = count === 3 ? `김 과장 · ${line}  [업적 달성]` : `김 과장 · ${line}`;
  checkpoint();
}

editor.addEventListener("paste", blockInsertion);
editor.addEventListener("dragover", (event) => event.preventDefault());
editor.addEventListener("drop", blockInsertion);
editor.addEventListener("beforeinput", (event) => {
  if (["insertFromPaste", "insertFromPasteAsQuotation", "insertFromDrop"].includes(event.inputType)) blockInsertion(event);
});
editor.addEventListener("input", () => {
  resetFirstRun();
  draft = { id: currentMission(state).id, code: editor.value };
  if (firstGuidedProblem()) renderGuidedSteps(currentMission(state), false);
  if (state.burst?.remaining && $("burst-effects").checked) playDeadlineCue("typing");
  checkpoint();
  resetIdle();
});
editor.addEventListener("keydown", (e) => {
  if (e.key === "Tab" && !e.shiftKey) {
    e.preventDefault();
    editor.setRangeText("    ", editor.selectionStart, editor.selectionEnd, "end");
    editor.dispatchEvent(new Event("input"));
  }
  if (e.key === "Escape") $("btn-run").focus();
});

let lastRecord;
let syncVersion = 0;

function bestKeyFor(mode) {
  return mode === "assembly" ? BEST_KEY + ":assembly" : BEST_KEY;
}

function bestLabel(record) {
  return record.timeMode ? `최단 납품 ${formatMetric(record.deliveryMinute, "시각")}` : `최단 완료 ${record.completedDay}일차`;
}

function showResult(record) {
  show("screen-ending");
  const ending = ENDINGS[record.ending];
  $("ending-title").textContent = ending.title;
  $("ending-sub").textContent = "미래소프트™ 개발자 생활 결산표";
  $("ending-desc").textContent = ending.text;
  if (record.ending === "deadline" && "projectDelivered" in record && !record.deliverySubmitted) {
    const nextAttempt = [];
    const unfinished = Math.max(0, record.missionTotal - 1 - record.progress);
    if (unfinished) nextAttempt.push(`필수 업무 ${unfinished}건을 더 끝내세요.`);
    if (record.scope) nextAttempt.push(`남은 추가 일감 ${record.scope}건을 정리하거나 담당자와 범위에서 제외하세요.`);
    nextAttempt.push("마지막 토요일에는 퇴근 전에 배포 검수를 제출하세요.");
    $("ending-desc").append(document.createElement("br"), "다음 입사 때는 " + nextAttempt.join(" "));
  }
  const rows = METRICS.filter(([key]) => key in record).map(([key, label, unit]) => [
    label,
    key === "completedDay"
      ? record[key] === null ? "미완료" : `입사 ${record[key]}일차 · ${formatDate(record.completedCalendarDay ?? record[key])}`
      : formatMetric(record[key], unit),
  ]);
  rows.push([record.workResults ? "완료한 업무 미션" : "완료한 코딩 미션",
    record.scoreGoal ? `${record.progress}건 · 목표 ${record.missionTotal}건` : `${record.progress}/${record.missionTotal ?? MISSIONS.length}`]);
  if (record.language) rows.push(["배정 언어", LANGUAGES[record.language].name]);
  if (record.scoreGoal) rows.push(["최종 인사평가", `${record.score} / ${record.scoreGoal}점`],
    ["배포 검수", record.deliverySubmitted ? "완료" : "미완료"], ["남은 추가 일감", `${record.scope}건`]);
  if ("projectDelivered" in record) rows.push(["배포 검수", record.deliverySubmitted ? "완료" : "미완료"], ["남은 추가 일감", `${record.scope}건`]);
  rows.push(...internetRecordRows(record), ...workResultRows(record));
  document.querySelector("#ending-table tbody").replaceChildren(...rows.map(([label, value]) => {
    const row = document.createElement("tr");
    const header = document.createElement("th");
    const cell = document.createElement("td");
    header.scope = "row";
    header.textContent = label;
    cell.textContent = value;
    row.append(header, cell);
    return row;
  }));
  replaceList($("ending-award"), record.achievements.map((title) => `업적 · ${title}`));
  const best = loadLocal(bestKeyFor(record.mode));
  $("ending-best").textContent = best ? `이 브라우저 · ${PLAY_MODES[record.mode]} ${bestLabel(best)}` : "";
}

function endRun() {
  clearTimeout(idle);
  stopWorker({ unavailable: true });
  bossVersion++;
  saveLocal(RUN_KEY, null);
  const record = recordFor(state);
  const debug = state.moves.includes(DEBUG_PASS_MOVE);
  lastRecord = debug ? null : record;
  $("ending-sync").textContent = debug ? "디버그 회차는 기록에 저장되지 않습니다." : "";
  const version = ++syncVersion;
  if (!debug) {
    const bestKey = bestKeyFor(record.mode);
    const best = loadLocal(bestKey);
    if (record.timeMode !== "완화" && record.completedDay &&
        (!best || (record.timeMode ? best.deliveryMinute == null || record.deliveryMinute < best.deliveryMinute :
          !best.timeMode && record.completedDay < best.completedDay))) saveLocal(bestKey, record);
    syncRecord(record, { ruleset: state.ruleset, id: state.id, seed: state.seed, moves: state.moves, mode: state.mode }).then((message) => {
      if (version === syncVersion) $("ending-sync").textContent = message;
    });
  }
  if (!ENDINGS[record.ending].cleared) return showResult(record);

  $("chat-log-twist").replaceChildren();
  $("buttons-twist").replaceChildren();
  show("screen-twist");
  runScript(editedScript("epilogue", EPILOGUE), "chat-log-twist", "buttons-twist", () => {
    const end = document.createElement("p");
    end.className = "credits-end";
    end.textContent = "THE END";
    const quote = document.createElement("p");
    quote.className = "line dim";
    quote.textContent = "코딩은 컴퓨터와 하는 일이지만, 개발은 사람과 하는 일이었다.";
    const next = document.createElement("p");
    next.className = "line dim";
    next.textContent = "《최후의 개발자》에서 계속";
    const button = document.createElement("button");
    button.className = "btn primary";
    button.textContent = "결산표 보기";
    button.onclick = () => showResult(record);
    $("buttons-twist").replaceChildren(end, quote, next, button);
  });
}

function title() {
  taskTimer.flush();
  clearTimeout(idle);
  stopWorker({ unavailable: true });
  bossVersion++;
  show("screen-title");
  const saved = loadLocal(RUN_KEY);
  $("btn-resume").classList.toggle("hidden", !saved);
  try {
    $("btn-skip-intro").classList.toggle("hidden", !localStorage.getItem("retro-intro-seen"));
  } catch { /* A restricted browser can still play the intro. */ }
  const bests = Object.entries(PLAY_MODES).flatMap(([mode, label]) => {
    const best = loadLocal(bestKeyFor(mode));
    return best ? [`${label} ${bestLabel(best)}`] : [];
  });
  const legacy = loadLocal("retro-best");
  $("title-best").textContent = bests.length ? bests.join(" · ") :
    legacy ? `이전 10일판 최고 기록 · ${legacy.score}점 · ${legacy.ending}` : "";
}

$("btn-start").onclick = async () => {
  const thought = $("intro-thought-line");
  const startAgent = $("intro-start-agent");
  thought.replaceChildren();
  startAgent.classList.add("hidden");
  show("screen-intro-thought");
  $("intro-thought-time").focus({ preventScroll: true });
  await dialogueLine(thought, officeCopy("openingThought"), {
    voice: "me", letterMs: 42, maxMs: 1250,
  });
  startAgent.classList.remove("hidden");
};
$("intro-start-agent").onclick = () => {
  show("screen-intro");
  $("intro-title").focus({ preventScroll: true });
  playIntro(startTravel);
};
let modeSpeech;

function showModePicker() {
  $("mode-form").reset();
  $("mode-confirm").disabled = true;
  for (const field of $("mode-form").elements) if (field.type === "radio") field.disabled = false;
  show("screen-mode");
  $("mode-title").focus({ preventScroll: true });
  $("mode-dialogue").replaceChildren();
  modeSpeech?.abort();
  modeSpeech = new AbortController();
  dialogueLine($("mode-dialogue"), officeCopy("modeAsk"), { voice: "ai", signal: modeSpeech.signal });
}

$("mode-form").onchange = () => { $("mode-confirm").disabled = false; };
$("mode-form").onsubmit = async event => {
  event.preventDefault();
  if ($("mode-confirm").disabled) return;
  const mode = new FormData(event.currentTarget).get("mode");
  if (!isPlayMode(mode)) return;
  $("mode-confirm").disabled = true;
  for (const field of event.currentTarget.elements) if (field.type === "radio") field.disabled = true;
  const drawKey = "retro-level-bank-seed-v1";
  const seed = nextBankSeed(loadLocal(drawKey), () => crypto.getRandomValues(new Uint32Array(1))[0] / 2 ** 32);
  saveLocal(drawKey, seed);
  const run = newRun(seed, undefined, RULESET, mode);
  if ($("relaxed-timer").checked) enableRelaxed(run);
  saveLocal(RUN_KEY, { state: run });
  modeSpeech?.abort();
  $("mode-dialogue").replaceChildren();
  await dialogueLine($("mode-dialogue"), officeCopy(mode === "assembly" ? "modeAssembly" : "modeReal"), { voice: "ai" });
  if (Math.random() < .3) {
    await pause(350);
    $("mode-dialogue").replaceChildren();
    await dialogueLine($("mode-dialogue"), officeCopy("modeCommon"), { voice: "ai" });
  }
  await pause(500);
  enterOffice(true, run);
};
$("btn-gotowork").onclick = showModePicker;
$("btn-skip-intro").onclick = showModePicker;
$("btn-resume").onclick = () => enterOffice(true);
$("btn-restart").onclick = showModePicker;
$("name-form").onsubmit = (event) => {
  event.preventDefault();
  const input = $("player-name");
  const name = input.value.trim();
  if (!name) {
    input.setCustomValidity("이름을 입력해 주세요.");
    input.reportValidity();
    return;
  }
  state.playerName = name;
  if (hasLanguageAssignment(state)) renderOffice(true);
  else takeOfficeAction("arrive");
};
$("player-name").oninput = (event) => event.currentTarget.setCustomValidity("");
nextOfficeLine.onclick = advanceOfficeScene;
$("office-guide-open").onclick = showOfficeGuide;
officeGuide.onclose = () => {
  resetIdle();
  companion.tick();
};
function clockLine() {
  const lines = dialoguePool("boss.clock", CLOCK_REPLIES);
  return lines[clockChecks++ % lines.length];
}

function clockReaction(firstUse) {
  if (!isTutorial(state)) return clockLine();
  if (state.phase === "arrive") {
    if (!state.playerName) return officeCopy("clockFirst");
    if (hasLanguageAssignment(state) && !state.language) return officeCopy("languageAsk", { name: state.playerName });
    return officeCopy("clockFirstReady");
  }
  if (state.phase === "morning" && state.activeWork === OPENING_WORK && !state.solvedToday && !taskIsOpen(state)) {
    return hasFixedTime(state) ? "오늘 첫 주문이야. 준비되면 업무를 열어 봐." : officeCopy("clockFirstEstimate");
  }
  return firstUse ? officeCopy("clockFirstAtWork") : clockLine();
}

$("office-clock").onclick = () => {
  peekAtClock();
  if (state.phase === "sunday") return;
  const clockLesson = "lesson:clock";
  const firstUse = isTutorial(state) && !companionState.seen.includes(clockLesson);
  if (firstUse) {
    companionState.seen.push(clockLesson);
    const tip = $("compdori-clock-tip");
    tip.classList.remove("hidden");
    tip.textContent = officeCopy("clockHelp");
    checkpoint();
  }
  bossSay(clockReaction(firstUse));
  resetIdle();
};
$("office-title").onclick = title;
$("ending-title-link").onclick = title;
$("btn-run").onclick = () => handleCode(false);
$("btn-submit").onclick = () => handleCode(true);
$("challenge-submit").onclick = () => submitChallenge(readChallenge?.());
if (LOCAL_DEBUG) {
  for (const id of ["code-debug-pass", "challenge-debug-pass"]) {
    const button = $(id);
    button.classList.remove("hidden");
    button.onclick = () => {
      taskTimer.flush();
      if (busy || !passWorkForDebug(state)) return;
      draft = null;
      assemblyDraft = null;
      workDraft = null;
      if (state.ending) endRun();
      else renderOffice(true);
    };
  }
}
$("mission-review-code").onclick = () => {
  taskTimer.flush();
  if (busy || !requestCodeReview(state)) return;
  if (state.ending) return endRun();
  hud();
  renderChoices();
  renderCoding();
  checkpoint();
};
$("mission-delegate").onclick = () => {
  taskTimer.flush();
  if (busy || !delegateCodeWork(state)) return;
  if (state.ending) return endRun();
  coworkerHelp.hidePopover();
  draft = null;
  assemblyDraft = null;
  renderOffice(true);
};
function renderHelpHistory(container) {
  const list = container.querySelector("ul");
  list.replaceChildren();
  for (const work of [...state.workOrder, ...(state.finishedOptionalWork ?? [])]) {
    const mission = makeWork(work, state.seed, state.language);
    if (!mission || mission.id === currentMission(state)?.id || !companionState.seen.includes("help:" + mission.id)) continue;
    const entry = document.createElement("li");
    entry.textContent = mission.title + " · " + (mission.hint ?? mission.requirement);
    list.append(entry);
  }
  container.open = false;
  container.classList.toggle("hidden", !list.childElementCount);
}

function rememberHelp() {
  if (!guidedWork()) return;
  const key = "help:" + currentMission(state).id;
  if (!companionState.seen.includes(key)) companionState.seen.push(key);
  checkpoint();
}
$("challenge-search").onclick = () => intranet.reopen();
$("reopen-lee-material").onclick = () => intranet.reopen();
$("coworker-help-open").addEventListener("click", () => {
  rememberHelp();
  if (guidedWork()) renderHelpHistory($("coworker-history"));
  renderCodingSupport(currentMission(state));
});
$("challenge-help-open").onclick = () => {
  rememberHelp();
  if (guidedWork()) renderHelpHistory($("challenge-history"));
  renderWorkChallenge();
  $("challenge-help").showModal();
  resetIdle();
};
$("challenge-help").onclose = resetIdle;
coworkerHelp.ontoggle = resetIdle;
compactOffice.addEventListener("change", syncOfficeSidebar);
syncOfficeSidebar();

$("title-records").onclick = () => openRecords(lastRecord, title);
$("ending-records").onclick = () => openRecords(lastRecord, () => showResult(lastRecord));
initRecords(show, (message) => { $("ending-sync").textContent = message; }, {
  get: () => loadLocal(RUN_KEY),
  resume: saved => enterOffice(true, undefined, saved),
});
initDialogueSound();
await loadDialogueOverrides();
title();
