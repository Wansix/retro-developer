import { seedValue } from "../src/seeded.js";
import test from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { levelKey, dailyProblem, nextBankSeed, dayLevels } from "../src/level-bank.js";
import { materializeProblem } from "../src/code-problem-bank.js";
import { assemblyPlan, assemblyCode } from "../src/code-assembly.js";

test("every campaign problem can be dealt; each repeated level has distinct orders", () => {
  const keys = new Set();
  let seed = nextBankSeed(null, () => 0.418);
  for (let turn = 0; turn < 100; turn++) {
    const deck = dayLevels.map((_, i) => dailyProblem(seed, i + 1));
    assert.equal(new Set(deck).size, 12);
    const pickup = dailyProblem(seed, 2, "pickup");
    assert.notEqual(pickup, deck[1]);
    for (const key of [...deck, pickup]) keys.add(key);
    seed = nextBankSeed(seed);
  }
  assert.equal(keys.size, 1000);
});

test("all thousand briefs have runnable assembled answers in all three languages", () => {
  const python = [];
  for (let level = 1; level <= 10; level++)
    for (let index = 0; index < 100; index++) {
      const key = levelKey(level, index);
      for (const lang of ["javascript", "python", "cpp"]) {
        const m = materializeProblem(key, 417, lang),
          plan = assemblyPlan(m, lang, 417);
        const code = assemblyCode(plan, plan.solutionIds);
        assert.equal(code, m.solution, key);
        assert.equal(m.level, level);
        assert.ok(plan.pieces.length > plan.solutionIds.length, key);
        const cases = [...m.check.public, ...m.check.hidden];
        if (lang === "javascript") {
          const run = Function(code + "return process_order;")();
          for (const { args, expected } of cases) assert.equal(run(...args), expected, key);
        }
        if (lang === "python") python.push({ key, code, cases });
      }
    }
  const result = spawnSync(
    "python3",
    [
      "-c",
      `
import json,sys
for job in json.load(sys.stdin):
    ns={}
    exec(job["code"],ns)
    for case in job["cases"]:
        assert ns["process_order"](*case["args"])==case["expected"],job["key"]
`,
    ],
    { input: JSON.stringify(python), encoding: "utf8" },
  );
  assert.equal(result.status, 0, result.stderr);
});

test("all 1,000 assignments differ in output for at least one common input", () => {
  let index = 0;
  const random = (n) => seedValue(712, index++) % n;
  const pairs = Array.from({ length: 700 }, () => [random(25), 1 + random(9), 1 + random(21)]);
  const batches = Array.from({ length: 700 }, () => [
    Array.from({ length: random(12) }, () => [random(15), 1 + random(7)]),
    1 + random(21),
  ]);
  const signatures = new Map();
  for (let level = 1; level <= 10; level++)
    for (let n = 0; n < 100; n++) {
      const key = levelKey(level, n);
      const m = materializeProblem(key, 417, "javascript");
      const run = Function(m.solution + "return process_order;")();
      const signature = (level <= 2 ? pairs : batches).map((args) => run(...args)).join(",");
      assert.ok(!signatures.has(signature), key + " duplicates " + signatures.get(signature));
      signatures.set(signature, key);
    }
});
