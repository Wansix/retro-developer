// Stable identifiers are part of saved games. Each problem combines an order
// calculation with a settlement policy (levels 1–2) or a reporting query (3–10).
import { DISTINCT_BANK_RULESET } from "./records-schema.js";
import { seededShuffle } from "./seeded.js";

const measures = [
  ["합계", "두 창고의 수량을 더하세요", "a + b", (a, b) => a + b],
  ["상자 총수량", "상자 수 a에 낱개 수 b를 곱하세요", "a * b", (a, b) => a * b],
  ["재고 차이", "두 장부 수량의 차이를 양수 또는 0으로 구하세요", "ABS(a - b)", (a, b) => Math.abs(a - b)],
  ["남는 낱개", "상품 a개를 b개씩 포장한 뒤 남는 낱개 수를 구하세요", "a % b", (a, b) => a % b],
  ["완성 상자", "상품 a개로 b개들이 상자를 몇 개 채울 수 있는지 구하세요", "DIV(a, b)", (a, b) => Math.floor(a / b)],
  [
    "필요 상자",
    "상품 a개를 전부 보낼 때 필요한 b개들이 상자 수를 구하세요",
    "DIV(a + b - 1, b)",
    (a, b) => Math.ceil(a / b),
  ],
  ["세트 재고", "부품 두 종류를 하나씩 묶어 만들 수 있는 세트 수를 구하세요", "MIN(a, b)", (a, b) => Math.min(a, b)],
  ["큰 진열대", "두 진열대 가운데 재고가 많은 쪽의 수량을 구하세요", "MAX(a, b)", (a, b) => Math.max(a, b)],
  ["이중 포장", "냉장품 a개에는 포장재 두 장씩, 상온품 b개에는 한 장씩 잡으세요", "2 * a + b", (a, b) => 2 * a + b],
  [
    "증정품",
    "구매 수량 a에 사은품을 더하세요. b개 구매마다 한 개씩 증정해요",
    "a + DIV(a, b)",
    (a, b) => a + Math.floor(a / b),
  ],
];
const settlements = [
  ["기본 발행", "계산한 수량을 그대로 반환하세요", "v", (v, c) => v],
  ["추가 발주", "추가 주문 c개를 더하세요", "v + c", (v, c) => v + c],
  ["지점 발주", "같은 주문을 지점 c곳에 보낼 총수량을 구하세요", "v * c", (v, c) => v * c],
  ["배차 잔량", "차량당 c개씩 꽉 채운 뒤 남는 수량을 구하세요", "v % c", (v, c) => v % c],
  ["만차 대수", "c개씩 가득 채워 출발할 차량 수를 구하세요", "DIV(v, c)", (v, c) => Math.floor(v / c)],
  [
    "필요 차량",
    "수량 전체를 보내는 데 필요한 적재량 c의 차량 수를 구하세요",
    "DIV(v + c - 1, c)",
    (v, c) => Math.ceil(v / c),
  ],
  ["출고 한도", "오늘은 최대 c개까지만 출고하세요", "MIN(v, c)", (v, c) => Math.min(v, c)],
  ["최소 발주", "발주 수량은 최소 c개로 맞추세요", "MAX(v, c)", (v, c) => Math.max(v, c)],
  ["장부 대조", "장부 c와 계산 수량의 절대 차이를 반환하세요", "ABS(v - c)", (v, c) => Math.abs(v - c)],
  ["긴급 보충", "목표 c까지 부족한 수량을 반환하세요. 충분하면 0이에요", "MAX(c - v, 0)", (v, c) => Math.max(c - v, 0)],
];
const filters = [
  ["전체 접수", "모든 전표", "b > 0", (a, b, c) => true],
  ["복수 주문", "a가 2 이상인 전표", "a >= 2", (a, b, c) => a >= 2],
  ["묶음 단위", "b가 2 이상인 전표", "b >= 2", (a, b, c) => b >= 2],
  ["짝수 주문", "a가 짝수인 전표", "a % 2 == 0", (a, b, c) => a % 2 === 0],
  ["홀수 단위", "b가 홀수인 전표", "b % 2 == 1", (a, b, c) => b % 2 === 1],
  ["짝수 합산", "a+b가 짝수인 전표", "(a + b) % 2 == 0", (a, b, c) => (a + b) % 2 === 0],
  ["홀수 합산", "a+b가 홀수인 전표", "(a + b) % 2 == 1", (a, b, c) => (a + b) % 2 === 1],
  ["대량 접수", "a가 기준 c 이상인 전표", "a >= c", (a, b, c) => a >= c],
  ["합산 기준", "a+b가 기준 c 이상인 전표", "a + b >= c", (a, b, c) => a + b >= c],
  ["일반 라인", "a가 3의 배수가 아닌 전표", "a % 3 != 0", (a, b, c) => a % 3 !== 0],
];

const quantities = [
  "a와 b의 합을", "a와 b의 곱을", "a와 b의 절대 차이를", "a를 b로 나눈 나머지를",
  "a개를 b개씩 꽉 채운 상자 수를", "a개를 모두 담는 데 필요한 b개들이 상자 수를",
  "a와 b 중 작은 수를", "a와 b 중 큰 수를", "냉장품 a개에 두 장씩, 상온품 b개에 한 장씩 쓴 포장재 수를",
  "구매 수량 a에 b개당 사은품 한 개를 더한 수량을",
];
const settlementResults = [
  "계산값을 그대로", "추가 주문 c개를 더한 수량을", "지점 c곳에 보낼 총수량을",
  "차량당 c개씩 싣고 남은 수량을", "c개씩 꽉 채운 차량 수를", "전량을 싣는 데 필요한 적재량 c의 차량 수를",
  "출고 한도 c 이하로 제한한 수량을", "최소 c개를 보장한 수량을", "장부 c와의 절대 차이를",
  "목표 c까지 부족한 수량을(충분하면 0)",
];

// The independent result functions below also serve as the oracle for hidden cases.
const total = (arr) => arr.reduce((a, b) => a + b, 0);
const queries = {
  3: ["마감 합산", "남은 전표의 계산값을 모두 더하세요.", total],
  4: [
    "최대 전표 찾기",
    "남은 전표 중 계산값이 가장 큰 첫 전표의 순번을 반환하세요. 순번은 1부터, 전표가 없으면 0입니다.",
    (a) => (a.length ? a.indexOf(Math.max(...a)) + 1 : 0),
  ],
  5: [
    "연속 증가",
    "계산값이 직전 값보다 계속 커지는 가장 긴 구간의 전표 수를 구하세요. 빈 목록은 0입니다.",
    (a) => {
      let best = 0,
        n = 0;
      a.forEach((x, i) => {
        n = i && x > a[i - 1] ? n + 1 : 1;
        best = Math.max(best, n);
      });
      return best;
    },
  ],
  6: [
    "연속 세 건",
    "연속된 세 전표의 합 중 가장 큰 값을 반환하세요. 세 건 미만이면 전체 합을 반환하세요.",
    (a) => (a.length < 3 ? total(a) : Math.max(...a.slice(2).map((_, i) => total(a.slice(i, i + 3))))),
  ],
  7: [
    "최소 출고 구간",
    "합이 목표 c 이상인 가장 짧은 연속 구간의 길이를 반환하세요. 없으면 0입니다.",
    (a, c) => {
      for (let n = 1; n <= a.length; n++)
        for (let i = 0; i + n <= a.length; i++) if (total(a.slice(i, i + n)) >= c) return n;
      return 0;
    },
  ],
  8: [
    "교대 검수",
    "서로 이웃한 두 전표는 함께 고를 수 없어요. 고른 전표들의 계산값 합을 최대로 만드세요.",
    (a) => {
      function best(i) {
        return i >= a.length ? 0 : Math.max(best(i + 1), a[i] + best(i + 2));
      }
      return best(0);
    },
  ],
  9: [
    "검수 동선",
    "처음과 마지막 전표는 반드시 검사해요. 한 번에 한 칸 또는 두 칸 이동할 때 검사한 계산값 합의 최솟값을 구하세요. 빈 목록은 0입니다.",
    (a) => {
      function cost(i) {
        return i === a.length - 1 ? a[i] : a[i] + Math.min(cost(i + 1), i + 2 < a.length ? cost(i + 2) : Infinity);
      }
      return a.length ? cost(0) : 0;
    },
  ],
  10: [
    "납품 삼분할",
    "전표 순서를 유지해 비어 있지 않은 세 묶음으로 나누세요. 가장 큰 묶음 합을 가능한 한 작게 만드세요. 세 건 미만이면 전체 합을 반환하세요.",
    (a) => {
      if (a.length < 3) return total(a);
      let best = Infinity;
      for (let i = 1; i < a.length - 1; i++)
        for (let j = i + 1; j < a.length; j++)
          best = Math.min(best, Math.max(total(a.slice(0, i)), total(a.slice(i, j)), total(a.slice(j))));
      return best;
    },
  ],
};
function expression(source, lang) {
  const math = lang === "javascript" ? "Math." : "";
  return source
    .replace(/DIV\(([^,]+), ([^)]+)\)/g, (_, a, b) =>
      lang === "javascript"
        ? "Math.floor((" + a + ") / " + b + ")"
        : "((" + a + ") " + (lang === "python" ? "//" : "/") + " " + b + ")",
    )
    .replace(/MIN|MAX|ABS/g, (op) => math + op.toLowerCase());
}

// Reference implementations use only integer arithmetic and ordered lists.
const algorithms = {
  3: ["return sum(values)", "var result = 0;\nfor (var i = 0; i < values.length; i++) result += values[i];\nreturn result;"],
  4: [
    "if not values:\n    return 0\nreturn values.index(max(values)) + 1",
    "if (!values.length) return 0;\nvar best = 0;\nfor (var i = 1; i < values.length; i++) {\n    if (values[i] > values[best]) best = i;\n}\nreturn best + 1;",
  ],
  5: [
    "best = run = 0\nfor i, value in enumerate(values):\n    run = run + 1 if i and value > values[i-1] else 1\n    best = max(best, run)\nreturn best",
    "var best = 0, run = 0;\nfor (var i = 0; i < values.length; i++) {\n    run = i && values[i] > values[i-1] ? run+1 : 1;\n    best = Math.max(best, run);\n}\nreturn best;",
  ],
  6: [
    "if len(values) < 3:\n    return sum(values)\nreturn max(sum(values[i:i+3]) for i in range(len(values)-2))",
    "var best = 0, sum = 0;\nfor (var i = 0; i < values.length; i++) {\n    sum += values[i];\n    if (i >= 3) sum -= values[i-3];\n    best = Math.max(best, sum);\n}\nreturn best;",
  ],
  7: [
    "best = len(values) + 1\nleft = amount = 0\nfor right, value in enumerate(values):\n    amount += value\n    while amount >= c:\n        best = min(best, right-left+1)\n        amount -= values[left]\n        left += 1\nreturn 0 if best > len(values) else best",
    "var best = values.length+1, left = 0, amount = 0;\nfor (var right = 0; right < values.length; right++) {\n    amount += values[right];\n    while (amount >= c) {\n        best = Math.min(best, right-left+1);\n        amount -= values[left++];\n    }\n}\nreturn best > values.length ? 0 : best;",
  ],
  8: [
    "older = last = 0\nfor value in values:\n    older, last = last, max(last, older + value)\nreturn last",
    "var older = 0, last = 0;\nfor (var i = 0; i < values.length; i++) {\n    var next = Math.max(last, older + values[i]);\n    older = last;\n    last = next;\n}\nreturn last;",
  ],
  9: [
    "if not values:\n    return 0\nolder = last = values[0]\nfor i in range(1, len(values)):\n    older, last = last, values[i] + min(older, last)\nreturn last",
    "if (!values.length) return 0;\nvar older = values[0], last = older;\nfor (var i = 1; i < values.length; i++) {\n    var next = values[i] + Math.min(older, last);\n    older = last;\n    last = next;\n}\nreturn last;",
  ],
  10: [
    "amount = sum(values)\nbest = amount\nleft = 0\nfor i in range(len(values)-2):\n    left += values[i]\n    middle = 0\n    for j in range(i+1, len(values)-1):\n        middle += values[j]\n        best = min(best, max(left, middle, amount-left-middle))\nreturn best",
    "var amount = 0;\nfor (var v = 0; v < values.length; v++) amount += values[v];\nvar best = amount, left = 0;\nfor (var i = 0; i+2 < values.length; i++) {\n    left += values[i];\n    var middle = 0;\n    for (var j = i+1; j+1 < values.length; j++) {\n        middle += values[j];\n        best = Math.min(best, Math.max(left, Math.max(middle, amount-left-middle)));\n    }\n}\nreturn best;",
  ],
};
function solution(level, measure, policy, lang) {
  const py = lang === "python",
    cpp = lang === "cpp";
  const calc = expression(measure[2], lang),
    rule = expression(policy[2], lang);
  if (level <= 2) {
    const lines = [];
    if (level === 2) lines.push(...(py ? ["if not (" + rule + "):", "    return -1"] : ["if (!(" + rule + ")) return -1;"]));
    const decl = py ? "" : cpp ? "int " : "var ";
    lines.push(decl + "v = " + calc + (py ? "" : ";"), "return " + (level === 1 ? rule : "v") + (py ? "" : ";"));
    return lines;
  }
  if (py)
    return [
      "values = []",
      "for a, b in rows:",
      "    if " + rule + ":",
      "        values.append(" + calc + ")",
      ...algorithms[level][0].split("\n"),
    ];
  const body = algorithms[level][1];
  return [
    cpp ? "vector<int> values;" : "var values = [];",
    cpp ? "for (const auto& row : rows) {" : "for (var r = 0; r < rows.length; r++) {",
    cpp ? "    int a = row[0], b = row[1];" : "    var a = rows[r][0], b = rows[r][1];",
    "    if (" + rule + ") values." + (cpp ? "push_back" : "push") + "(" + calc + ");",
    "}",
    ...(cpp
      ? body.replaceAll("var ", "int ").replaceAll("Math.", "").replaceAll("values.length", "int(values.size())")
      : body
    ).split("\n"),
  ];
}
const revised = new Set(["3-32", "7-17", "7-77", "7-87", "7-88", "7-97"]);
export function levelKey(level, index, ruleset = DISTINCT_BANK_RULESET) {
  const slot = level + "-" + index;
  return "code:orderbook-" + slot + (ruleset >= DISTINCT_BANK_RULESET && revised.has(slot) ? "-b" : "");
}
export function levelTemplate(key) {
  const match = /^code:orderbook-(10|[1-9])-(0|[1-9]\d?)(-b)?$/.exec(key);
  if (!match) return;
  const level = Number(match[1]),
    index = Number(match[2]);
  const measure = measures[Math.floor(index / 10)];
  if (match[3] && !revised.has(level + "-" + index)) return;
  let policy =
    level === 2 && index % 10 === 0
      ? ["소량 접수", "a가 기준 c 이하인 전표", "a <= c", (a, b, c) => a <= c]
      : (level === 1 ? settlements : filters)[index % 10];
  if (match[3]) {
    policy =
      index % 10 === 8
        ? ["세 칸 선반", "b가 3의 배수인 전표", "b % 3 == 0", (a, b) => b % 3 === 0]
        : ["묶음 배송", "b가 3 이상인 전표", "b >= 3", (a, b) => b >= 3];
  }
  const title = [level === 2 ? (index < 50 ? "시연대" : "수령대") : null, measure[0], policy[0], queries[level]?.[0]]
    .filter(Boolean)
    .join(" · ");
  const contract =
    level === 1
      ? measure[1] + ". " + policy[1] + "."
      : level === 2
        ? policy[1] + "만 접수합니다. 접수하면 " + measure[1] + ". 나머지는 -1을 반환하세요."
        : "rows의 각 행은 [a, b]입니다. " +
          policy[1] +
          "만 남기고 순서대로 처리합니다. 각 행에서 " +
          measure[1] +
          ". " +
          queries[level][1];
  const args = level <= 2 ? "a, b, c" : "rows, c";
  const value = quantities[Math.floor(index / 10)];
  const instruction = level === 1
    ? `${value} 구한 뒤 ${settlementResults[index % 10]} 반환하세요.`
    : level === 2
    ? `${policy[1]}는 ${value}, 그 외에는 -1을 반환하세요.`
    : level === 3
    ? `rows의 [a, b] 가운데 ${policy[1]}만 골라 각 전표에서 ${value} 구하고 합계를 반환하세요.`
    : null;
  return {
    id: key.slice(5),
    level,
    title,
    brief: contract,
    contract: contract + " a는 0 이상, b와 c는 1 이상입니다.",
    instruction,
    inputConstraints: "a ≥ 0, b ≥ 1, c ≥ 1",
    signature: "process_order(" + args + ")",
    difficulty: level < 4 ? "beginner" : level < 8 ? "intermediate" : "advanced",
    minutes: level === 1 ? 30 : level <= 3 ? 35 : 40 + level * 3,
    tags: ["난이도 " + level, measure[0]],
    hint:
      level <= 2
        ? measure[1] + ". 공개 예시의 숫자를 식에 대입해 보세요."
        : "작은 예시에서 남는 전표와 각 계산값부터 적어 보세요.",
    solution: solution(level, measure, policy, "python"),
    variants: {
      javascript: { solution: solution(level, measure, policy, "javascript") },
      cpp: {
        headers: ["vector", "algorithm", "cstdlib"],
        args: level <= 2 ? ["int", "int", "int"] : ["vector<vector<int>>", "int"],
        result: "int",
        solution: solution(level, measure, policy, "cpp"),
      },
    },
    generate(random) {
      const pair = () => [random(0, 21), random(1, 9)];
      const cases =
        level <= 2
          ? [
              [4, 2, 3],
              [7, 3, 2],
              [0, 1, 1],
              [1, 2, 3],
              [6, 3, 6],
              [13, 4, 7],
              ...Array.from({ length: 10 }, () => [...pair(), random(1, 12)]),
            ]
          : [
              [
                [
                  [4, 2],
                  [1, 3],
                  [7, 2],
                  [2, 5],
                ],
                3,
              ],
              [
                [
                  [3, 4],
                  [8, 3],
                  [2, 2],
                ],
                5,
              ],
              [[], 1],
              [[[0, 1]], 1],
              [Array.from({ length: 9 }, (_, i) => [i + 1, 2]), 4],
              ...Array.from({ length: 10 }, () => [Array.from({ length: random(4, 12) }, pair), random(2, 15)]),
            ];
      const scored = cases.map((args) => {
        const [a, b, c] = args;
        const expected =
          level === 1
            ? policy[3](measure[3](a, b), c)
            : level === 2
              ? policy[3](a, b, c)
                ? measure[3](a, b)
                : -1
              : queries[level][2](
                  a.filter(([x, y]) => policy[3](x, y, b)).map(([x, y]) => measure[3](x, y)),
                  b,
                );
        return { args, expected };
      });
      // Show a contrast in the public examples when the first two totals coincide.
      if (scored[1].expected === scored[0].expected) {
        const other = scored.findIndex((test) => test.expected !== scored[0].expected);
        if (other > 1) [scored[1], scored[other]] = [scored[other], scored[1]];
      }
      return { public: scored.slice(0, 2), hidden: scored.slice(2) };
    },
  };
}

export const dayLevels = [1, 2, 3, 3, 4, 5, 5, 6, 7, 8, 9, 10];
const orders = new Map();
export function dailyProblem(seed, day, route = "demo", ruleset = DISTINCT_BANK_RULESET, orderOffset = 0) {
  const level = dayLevels[day - 1],
    series = Math.floor(seed / 100),
    turn = seed % 100;
  // Both shifts at the same level draw distinct offsets from one permutation.
  const key = series + ":" + level;
  if (!orders.has(key)) {
    if (orders.size >= 128) orders.clear();
    orders.set(
      key,
      seededShuffle(
        Array.from({ length: 100 }, (_, i) => i),
        series,
        3700 + level * 101,
      ),
    );
  }
  if (day === 2) {
    const half = orders.get(key).filter((index) => (route === "pickup" ? index >= 50 : index < 50));
    return levelKey(level, half[(turn + orderOffset) % 50], ruleset);
  }
  const offset = dayLevels.indexOf(level) === day - 1 ? 0 : 50;
  return levelKey(level, orders.get(key)[(turn + offset + orderOffset) % 100], ruleset);
}
export function nextBankSeed(previous, random) {
  if (Number.isInteger(previous) && previous >= 0 && previous < 4294967200)
    return Math.floor(previous / 100) * 100 + (((previous % 100) + 1) % 100);
  return Math.floor(random() * 42949672) * 100 + Math.floor(random() * 100);
}
