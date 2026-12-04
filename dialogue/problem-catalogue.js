import { dayLevels, levelKey, levelTemplate } from "../src/level-bank.js";
import { calendarDayForWorkday, formatDate } from "../src/records-schema.js";

export const PROBLEM_GROUPS = Object.fromEntries(Array.from({ length: 10 }, (_, i) => [i + 1, "난이도 " + (i + 1)]));
export const WORK_SCHEDULE = dayLevels.map((level, i) => ({
  day: i + 1,
  label: "난이도 " + level + " 코딩 업무",
  keys: Array.from({ length: 100 }, (_, index) => levelKey(level, index)),
}));
export const workdayLabel = (day) => day + "일차 · " + formatDate(calendarDayForWorkday(day, 6));
export const PROBLEM_CATALOGUE = Object.keys(PROBLEM_GROUPS).flatMap((group) =>
  Array.from({ length: 100 }, (_, index) => {
    const key = levelKey(Number(group), index),
      work = levelTemplate(key);
    return { key, group, work, slots: WORK_SCHEDULE.filter((slot) => slot.keys.includes(key)) };
  }),
);
