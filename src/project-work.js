import { hasSurvival, hasWorkFollowup, SURVIVAL } from "./survival.js";
import { dailyProblem } from "./level-bank.js";
import { storyProblem } from "./shop-bank.js";
import { FIRST_ORDERS_RULESET, LEVEL_BANK_RULESET, SHUFFLED_JOBS_RULESET, RECEIPT_WEEK_RULESET, CODE_SHIFT_RULESET, DAILY_ASSIGNMENT_RULESET } from "./records-schema.js";
import { problemDeck, problemKeys } from "./code-problem-bank.js";
import { FUNDAMENTAL_DAYS } from "./code-fundamentals.js";
import { seedValue, seededShuffle } from "./seeded.js";

export const OPENING_WORK = "story:opening";
export const DEPLOYMENT_WORK = "story:deployment";
export const PROJECT_GOAL = { work: 16, score: 270, deploymentDay: 8 };

const WORK_POOLS = {
  knowledge: ["quiz", "review"],
  legacy: ["sudoku", "memory"],
  operations: ["lights", "qa", "design"],
};
const fundamentalsForDay = (day, index) => FUNDAMENTAL_DAYS[day - 1][index].map(problem => "code:" + problem.id);

const LEGACY_WORK_SLOTS = [
  { day: 1, pool: "knowledge", index: 0, afterLunch: true },
  { day: 2, pool: "fundamentals", index: 0 },
  { day: 2, pool: "fundamentals", index: 1 },
  { day: 3, pool: "fundamentals", index: 0 },
  { day: 3, pool: "fundamentals", index: 1 },
  { day: 4, pool: "intermediate", index: 0 },
  { day: 4, pool: "legacy", index: 0 },
  { day: 5, pool: "legacy", index: 1 },
  { day: 6, pool: "knowledge", index: 1 },
  { day: 7, pool: "intermediate", index: 1 },
  { day: 8, pool: "operations", index: 0 },
  { day: 9, pool: "advanced", index: 0 },
  { day: 10, pool: "operations", index: 1 },
  { day: 11, pool: "advanced", index: 1 },
];

// The opening and final deployment are assigned separately on days 1 and 12.
const DAILY_WORK_SLOTS = [
  { day: 2, pool: "fundamentals", index: 0 },
  { day: 3, pool: "fundamentals", index: 1 },
  { day: 4, pool: "beginner", index: 0 },
  { day: 5, pool: "intermediate", index: 0 },
  { day: 6, key: "qa" },
  { day: 7, pool: "intermediate", index: 1 },
  { day: 8, pool: "intermediate", index: 2 },
  { day: 9, pool: "advanced", index: 0 },
  { day: 10, key: "design" },
  { day: 11, pool: "advanced", index: 1 },
];

export const SURVIVAL_WORK_SLOTS = DAILY_WORK_SLOTS.map(slot => {
  if (slot.day === 6) return { day: 6, pool: "beginner", index: 1 };
  if (slot.day === 10) return { day: 10, pool: "intermediate", index: 3 };
  return slot;
});

export const projectWorkGoal = state => state.ruleset >= DAILY_ASSIGNMENT_RULESET
  ? SURVIVAL_WORK_SLOTS.length + 2 : PROJECT_GOAL.work;

export function receiptOrders(seed, ruleset, route = "pickup") {
  const pickup = route === "pickup";
  return [
    { day: 1, key: pickup ? dailyProblem(seed, 1, route, ruleset, 50) : dailyProblem(seed, 2, route, ruleset, 12), afterLunch: true, optional: true },
    { day: 1, key: dailyProblem(seed, 2, route, ruleset, 25), afterLunch: true, optional: true, afternoonOnly: true },
    { day: 2, key: dailyProblem(seed, 2, route, ruleset) },
    { day: 3, key: dailyProblem(seed, 3, route, ruleset, pickup ? 25 : 0) },
  ];
}

export function survivalSlotCandidates({ day, pool, index, key }) {
  if (key) return [key];
  if (pool === "fundamentals") return fundamentalsForDay(day, index);
  return WORK_POOLS[pool] ?? problemKeys(pool);
}

export function projectWorkDeck(seed, fundamentals = false, fullFirstDay = false, survival = false, ruleset = 0) {
  const [beginner, intermediate, advanced] = problemDeck(seed);
  const [first, second] = seededShuffle(WORK_POOLS.knowledge, seed, 746);
  const [third, fourth] = seededShuffle(WORK_POOLS.legacy, seed, 747);
  const [fifth, sixth, seventh] = seededShuffle(WORK_POOLS.operations, seed, 748);
  if (survival) {
    const selections = { beginner, knowledge: [first, second], legacy: [third, fourth], operations: [fifth, sixth, seventh], intermediate, advanced };
    const slots = ruleset >= CODE_SHIFT_RULESET ? SURVIVAL_WORK_SLOTS : ruleset >= DAILY_ASSIGNMENT_RULESET ? DAILY_WORK_SLOTS : LEGACY_WORK_SLOTS;
    const orders = ruleset >= FIRST_ORDERS_RULESET ? receiptOrders(seed, ruleset) : [];
    return [...orders, ...slots.filter(({ day }) => !orders.length || day > 3).map(({ day, pool, index, afterLunch, key: fixedKey }) => {
      if (ruleset >= LEVEL_BANK_RULESET) return { day, key: dailyProblem(seed, day, undefined, ruleset) };
      if (ruleset >= SHUFFLED_JOBS_RULESET && (day === 2 || day === 3)) return { day, key: storyProblem(seed, day === 2 ? "demo" : "rush") };
      if (ruleset >= RECEIPT_WEEK_RULESET && day === 2) return { day, key: "code:demo-discount" };
      if (ruleset >= RECEIPT_WEEK_RULESET && day === 3) return { day, key: "code:coupon-shipping" };
      if (fixedKey) return { day, key: fixedKey };
      const choices = pool === "fundamentals" ? fundamentalsForDay(day, index) : selections[pool];
      const key = pool === "fundamentals" ? choices[seedValue(seed, 874 + (day - 1) * 3 + index) % choices.length] : choices[index];
      return { day, key, ...(afterLunch ? { afterLunch: true } : {}) };
    })];
  }
  const early = fundamentals
    ? FUNDAMENTAL_DAYS.map((slots, day) => [day + 1, slots.map((pool, slot) =>
      "code:" + pool[seedValue(seed, 874 + day * 3 + slot) % pool.length].id)])
    : [[1, [beginner[0], first]], [2, [beginner[1], second]], [3, beginner.slice(2)]];
  if (fundamentals) (fullFirstDay ? early[0] : early[2])[1].push(first);
  const fourthDay = fundamentals ? [beginner[0], intermediate[0], third, beginner[1], intermediate[1]] :
    [intermediate[0], third, intermediate[1]];
  return [
    ...early,
    [4, fourthDay],
    [5, [fourth, intermediate[2], ...(fundamentals ? beginner.slice(2, 4) : [])]],
    [6, [...intermediate.slice(3), ...(fundamentals ? [second, beginner[4]] : [])]],
    [7, [advanced[0], fifth]],
    [8, [advanced[1], sixth]],
    [9, [advanced[2], seventh, advanced[3]]],
    [10, [advanced[4]]],
  ].reverse().flatMap(([day, jobs]) => jobs.map(key => ({
    day, key, ...(fullFirstDay && key === first ? { afterLunch: true } : {}),
  })));
}

export function nextProjectWork(state) {
  if (hasSurvival(state)) {
    if (state.progress >= projectWorkGoal(state) - 1) {
      return !state.deliverySubmitted && state.shift === SURVIVAL.deliveryShift && !state.scope ? DEPLOYMENT_WORK : null;
    }
  } else if (!state.deliverySubmitted && state.shift >= PROJECT_GOAL.deploymentDay && state.progress >= projectWorkGoal(state) - 1) {
    return DEPLOYMENT_WORK;
  }
  const openingDone = hasWorkFollowup(state) && state.shift === 1 && state.phase === "morning" && state.finishedWork.includes(OPENING_WORK);
  if (state.ruleset >= FIRST_ORDERS_RULESET) {
    return state.workOrder.find(({ day, key, optional, afterLunch, afternoonOnly }) => {
      if (day > state.shift || (optional ? state.finishedOptionalWork : state.finishedWork).includes(key)) return false;
      if (!afterLunch) return true;
      if (!state.finishedWork.includes(OPENING_WORK)) return false;
      if (afternoonOnly) return state.shift === 1 && state.phase === "afternoon";
      return state.shift === 1 ? state.phase === "afternoon" : state.shift === 2;
    })?.key ?? null;
  }
  return state.workOrder.find(({ day, key, afterLunch }) => day <= state.shift && !state.finishedWork.includes(key) &&
    (!afterLunch || openingDone || day < state.shift || ["afternoon", "report", "leave", "overtime"].includes(state.phase)))?.key ?? null;
}

export function projectReady(state, score = state.score) {
  return state.deliverySubmitted && state.progress >= projectWorkGoal(state) && (hasSurvival(state) ? state.hp > 0 : score >= PROJECT_GOAL.score) && state.scope === 0;
}
