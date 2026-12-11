import assert from "node:assert/strict";
import test from "node:test";
import { assemblyPlan } from "../src/code-assembly.js";
import {
  act, canSubmit, currentMission, deferWork, demoInterrupt, failPracticeRun, missionCount, newRun, nextAssignment, officeTime,
  options, overtimeBudgetExhausted, recordFor, recordTaskTime, replayProgress, replayRun, rushJob, submitSolution,
} from "../src/office.js";
import { OPENING_WORK, projectReady } from "../src/project-work.js";
import { DISTINCT_BANK_RULESET, RULESET } from "../src/records-schema.js";
import { normalizeCheckpoint } from "../src/run-checkpoint.js";

function choose(run, ...ids) {
  for (const id of ids) assert.ok(act(run, id), `day ${run.shift} ${run.phase}: ${id}`);
}

function opening(mode = "real_coding", ruleset = RULESET) {
  const run = newRun(417, undefined, ruleset, mode);
  choose(run, "stack-python", "arrive", "promise-standard");
  return run;
}

function solve(run, seconds) {
  assert.ok(recordTaskTime(run, seconds));
  assert.ok(submitSolution(run));
}

function closeFirstDay(run) {
  choose(run, "next", "reportBrief", "leave", "arrive", "scrumQuick");
}

function startDayThree(run) {
  choose(run, "finish-morning", "rest");
  const negotiate = options(run).find(({ id, disabled }) => id === "document" && !disabled);
  if (negotiate) choose(run, negotiate.id);
  choose(run, "next", "reportBrief", "leave", "arrive");
  choose(run, options(run)[0].id);
  if (run.phase === "assign") choose(run, "receiveWork");
  assert.equal(run.activeWork, rushJob(run));
  choose(run, "read-orders", "rest");
  assert.equal(officeTime(run), "17:30");
}

test("spending all overtime leaves a single shift exit and reports the completed or carried order", () => {
  const run = opening("assembly");
  solve(run, 8);
  choose(run, "accept-demo", "finish-morning", "rest", "nextWork");
  solve(run, 8);
  closeFirstDay(run);
  choose(run, "promise-standard");
  solve(run, 8);
  startDayThree(run);
  choose(run, "move-demo", "promise-standard");
  assert.ok(recordTaskTime(run, 31));
  choose(run, "close-orders", "stay", "promise-standard");
  assert.ok(recordTaskTime(run, run.task.limit + 1));
  assert.equal(overtimeBudgetExhausted(run), false);
  assert.ok(canSubmit(run));
  assert.ok(recordTaskTime(run, 359 - run.task.elapsed));
  const pending = replayProgress(run);
  const order = run.activeWork;
  assert.ok(submitSolution(run));
  assert.equal(failPracticeRun(pending), 180);

  for (const [route, count] of [[run, 1], [pending, 0]]) {
    assert.equal(overtimeBudgetExhausted(route), true);
    assert.equal(officeTime(route), "21:00");
    const exit = options(route).filter(({ disabled }) => !disabled);
    assert.deepEqual(exit.map(({ id }) => id), ["next"]);
    assert.equal(exit[0].detail.includes("초안을 보관"), count === 0);
    const overnightHealth = route.hp;
    choose(route, "next", "arrive", "scrumQuick");
    assert.equal(route.stats.overtimeMinutes, 180);
    assert.equal(route.hp, overnightHealth);
    assert.equal(route.scrum.yesterday.workCount, count);
    assert.equal(route.scrum.yesterday.workAttempts, 1);
    assert.equal(route.scrum.yesterday.workMinutes, 180);
    assert.equal(route.activeWork === order, count === 0);
    assert.deepEqual(replayProgress(route), route);
  }
});

test("the same opening save offers only a fast solver the harder route and preserves time and score on either answer", () => {
  for (const mode of ["assembly", "real_coding"]) {
    const shared = opening(mode);
    const fast = replayProgress(shared);
    const regular = replayProgress(shared);
    solve(fast, 9);
    solve(regular, 37);
    assert.equal(fast.workResult.spent, 5);
    assert.equal(regular.workResult.spent, 19);
    assert.ok(fast.score > regular.score);
    assert.deepEqual(options(fast).map(({ id }) => id), ["accept-demo", "decline-demo"]);
    assert.equal(act(regular, "accept-demo"), false);
    assert.equal(regular.memory.receiptRoute, "pickup");

    const declined = replayProgress(fast);
    const before = { remaining: fast.remaining, score: fast.score, result: { ...fast.workResult } };
    choose(fast, "accept-demo");
    choose(declined, "decline-demo");
    for (const run of [fast, declined]) {
      assert.equal(run.remaining, before.remaining);
      assert.equal(run.score, before.score);
      assert.deepEqual(run.workResult, before.result);
      assert.deepEqual(replayProgress(run), run);
      choose(run, "finish-morning", "rest");
    }
    assert.equal(nextAssignment(fast).level, 2);
    assert.equal(nextAssignment(declined).level, 1);
    assert.notEqual(nextAssignment(declined).id, currentMission(shared).id);
  }
});

test("afternoon opens real seeded work in one action, offers a bounded queue, and leaves the required delivery count intact", () => {
  const run = opening();
  solve(run, 37);
  choose(run, "finish-morning", "rest");
  for (let order = 0; order < 2; order++) {
    const offered = nextAssignment(run);
    assert.equal(offered.optional, true);
    choose(run, "nextWork");
    assert.equal(run.task.id, offered.id);
    solve(run, 8);
  }
  assert.deepEqual(run.finishedWork, [OPENING_WORK]);
  assert.equal(run.finishedOptionalWork.length, 2);
  assert.equal(run.progress, 1);
  assert.equal(missionCount(run), 12);
  assert.deepEqual(options(run).map(({ id }) => id), ["coffee", "next"]);
  choose(run, "coffee");
  assert.deepEqual(options(run).map(({ id }) => id), ["next"]);
  closeFirstDay(run);
  assert.equal(currentMission(run).optional, undefined);
  assert.equal(run.activeWork, run.workOrder.find(({ day }) => day === 2).key);
  assert.deepEqual(replayProgress(run), run);
  assert.equal(projectReady(run), false);
});

test("day two assigns the carried order or a new follow-up, and day three interrupts only the demo route", () => {
  const demo = opening("assembly");
  solve(demo, 8);
  const pickup = replayProgress(demo);
  choose(demo, "accept-demo", "finish-morning", "rest", "nextWork");
  solve(demo, 8);
  choose(pickup, "decline-demo", "finish-morning", "rest");
  closeFirstDay(demo);
  closeFirstDay(pickup);

  assert.match(currentMission(demo).title, /^시연대/);
  assert.equal(currentMission(demo).optional, undefined);
  assert.equal(currentMission(pickup).optional, true);
  choose(demo, "promise-standard");
  solve(demo, 8);
  choose(pickup, "promise-standard");
  solve(pickup, 8);
  choose(pickup, "nextWork");
  assert.match(currentMission(pickup).title, /^수령대/);
  solve(pickup, 8);
  assert.equal(demo.progress, pickup.progress);

  startDayThree(demo);
  startDayThree(pickup);
  assert.notEqual(demo.activeWork, pickup.activeWork);
  const rescheduled = replayProgress(demo);
  const meetingsBefore = rescheduled.stats.meetings;
  assert.match(options(rescheduled).find(({ id }) => id === "move-demo").detail,
    /오늘 조율 15분 · 주문 수정 15분 · 다음 출근에 시연 15분/);
  choose(rescheduled, "move-demo", "promise-standard");
  assert.equal(rescheduled.remaining, 15);
  assert.equal(rescheduled.stats.meetings - meetingsBefore, 15);
  solve(rescheduled, 8);
  assert.match(options(rescheduled).find(({ id }) => id === "close-orders").detail,
    /정시 퇴근 또는 야근 선택/);
  choose(rescheduled, "close-orders");
  assert.equal(officeTime(rescheduled), "18:00");
  assert.deepEqual(options(rescheduled).map(({ id }) => id), ["leave", "stay"]);
  choose(rescheduled, "leave", "arrive");
  assert.equal(rescheduled.stats.meetings - meetingsBefore, 30);
  assert.equal(officeTime(rescheduled), "09:45");

  choose(demo, "fix-and-demo", "promise-standard");
  choose(pickup, "promise-standard");
  assert.ok(recordTaskTime(demo, 30));
  assert.ok(recordTaskTime(pickup, 30));
  assert.equal(demoInterrupt(demo), true);
  assert.equal(deferWork(demo), false);
  assert.equal(demoInterrupt(pickup), false);
  assert.equal(officeTime(demo), "17:45");
  assert.equal(officeTime(pickup), "17:45");

  const mission = currentMission(demo);
  const plan = assemblyPlan(mission, demo.language, demo.seed);
  const order = [plan.pieces[0].id];
  choose(demo, "attend-demo", "leave");
  const saved = normalizeCheckpoint({ state: demo, assemblyDraft: { id: mission.id, order } });
  assert.equal(saved.state.shift, 4);
  assert.equal(currentMission(saved.state).id, mission.id);
  assert.deepEqual(saved.assemblyDraft, { id: mission.id, order });
  assert.ok(submitSolution(pickup));
  choose(pickup, "close-orders", "leave");
  assert.equal(pickup.activeWork, null);
  assert.equal(pickup.progress, 3);
  assert.deepEqual(replayProgress(pickup), pickup);
});

test("a ruleset 25 proof keeps its original route choices and assignment table", () => {
  const old = opening("real_coding", DISTINCT_BANK_RULESET);
  solve(old, 8);
  assert.deepEqual(options(old).map(({ id }) => id), ["look-window", "finish-morning"]);
  choose(old, "finish-morning", "rest", "follow-demo");
  assert.deepEqual(replayProgress(old), old);
  assert.equal(old.workOrder.length, 10);
});

test("both routes can finish the campaign with exactly twelve required deliveries", () => {
  const preference = [
    "promise-standard", "nextWork", "receiveWork", "arrive", "scrumQuick", "scrumHonest",
    "fix-and-demo", "show-fix", "read-orders", "finish-morning", "rest",
    "document", "scope-agreement", "cleanup", "close-orders", "next",
    "trim", "reportBrief", "leave", "sunday-rest",
  ];
  for (const route of ["accept-demo", "decline-demo"]) {
    const run = opening();
    solve(run, 6);
    choose(run, route);
    for (let turn = 0; turn < 250 && !run.ending; turn++) {
      if (canSubmit(run)) solve(run, 6);
      else {
        const available = options(run).filter(({ disabled }) => !disabled);
        choose(run, preference.find(id => available.some(choice => choice.id === id)));
      }
    }
    assert.equal(projectReady(run), true);
    assert.equal(run.progress, 12);
    assert.equal(run.finishedWork.length, 12);
    assert.equal(run.finishedOptionalWork.length, 2);
    assert.equal(recordFor(run).projectDelivered, true);
    assert.deepEqual(replayRun(run), recordFor(run));
  }
});
