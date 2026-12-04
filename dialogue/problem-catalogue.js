import { FUNDAMENTAL_DAYS } from "../src/code-fundamentals.js";
import { DIFFICULTIES, problemKeys } from "../src/code-problem-bank.js";
import { DEPLOYMENT_WORK, OPENING_WORK, SURVIVAL_WORK_SLOTS, survivalSlotCandidates } from "../src/project-work.js";
import { calendarDayForWorkday, formatDate } from "../src/records-schema.js";
import { SURVIVAL } from "../src/survival.js";
import { makeWork } from "../src/work-missions.js";

export const PROBLEM_GROUPS = {
  beginner: DIFFICULTIES.beginner.label,
  intermediate: DIFFICULTIES.intermediate.label,
  advanced: DIFFICULTIES.advanced.label,
  other: "퀴즈·미니게임",
};

const poolNames = { beginner: "기초 코드 구현", fundamentals: "기초 문법", intermediate: "응용 문제", advanced: "구현·디버깅 문제", knowledge: "개발 퀴즈 또는 코드 리뷰",
  legacy: "데이터 검증 또는 레거시 분석", operations: "서버 복구·화면 비교·UI 위치 수정 중 하나" };
const fixedSlot = (day, key, label) => ({ day, label, keys: [key], fixed: true });
export const WORK_SCHEDULE = [
  fixedSlot(1, "code:order-total", "첫 주문 영수증 · 첫 출근 튜토리얼"),
  ...SURVIVAL_WORK_SLOTS.map(slot => {
    if (slot.day === 2) return { day: 2, label: "전날 선택한 영수증", keys: ["code:demo-discount", "code:pickup-receipt"] };
    if (slot.day === 3) return fixedSlot(3, "code:coupon-shipping", "쿠폰과 무료배송 · 17:45 시연");
    const keys = survivalSlotCandidates(slot);
    return { ...slot, keys, label: slot.key === "qa" ? "주문 화면 차이 찾기" : slot.key === "design" ? "결제 버튼 위치 조정" : poolNames[slot.pool], fixed: keys.length === 1 };
  }),
  fixedSlot(SURVIVAL.deliveryShift, DEPLOYMENT_WORK, `최종 배포 검수 · 선행 업무 ${SURVIVAL_WORK_SLOTS.length + 1}건과 추가 일감 정리 후`),
];

export const workdayLabel = day => `${day}일차 · ${formatDate(calendarDayForWorkday(day, 6))}`;

const keys = new Set([
  ...WORK_SCHEDULE.flatMap(slot => slot.keys),
  OPENING_WORK, "quiz", "review", "memory", "sudoku", "lights", "qa", "design",
  ...FUNDAMENTAL_DAYS.flat(2).map(({ id }) => "code:" + id),
  ...Object.keys(DIFFICULTIES).flatMap(problemKeys),
]);
export const PROBLEM_CATALOGUE = [...keys].map(key => {
  const work = makeWork(key, 417, "python");
  const slots = WORK_SCHEDULE.filter(slot => slot.keys.includes(key));
  const group = work.difficulty ?? (key === OPENING_WORK ? "beginner" : key === DEPLOYMENT_WORK ? "advanced" : "other");
  return { key, group, work, slots };
});
