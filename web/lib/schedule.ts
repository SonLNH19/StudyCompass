import type { Schedule, StudySession } from "./api";
import { formatDate } from "./format";
import { WEEKDAYS } from "./goal-form";

// Ngày của API là YYYY-MM-DD; tính bằng UTC để không lệch múi giờ, so sánh bằng thứ tự chuỗi.
const utc = (iso: string) => new Date(`${iso}T00:00:00Z`);
const weekdayIndex = (iso: string) => (utc(iso).getUTCDay() + 6) % 7;

export const addDays = (iso: string, days: number) =>
  new Date(utc(iso).getTime() + days * 86_400_000).toISOString().slice(0, 10);
export const weekdayOf = (iso: string) => WEEKDAYS[weekdayIndex(iso)];
export const formatDay = (iso: string) => `${weekdayOf(iso)} ${formatDate(iso)}`;

export type Week = { key: string; start: string; minutes: number; days: { date: string; sessions: StudySession[] }[] };

/** Các tuần có buổi học, mỗi tuần đủ bảy ngày. Tổng phút là số của API; tuần chỉ có buổi lỡ thì API không liệt kê, tức 0. */
export function groupWeeks({ sessions, weeks }: Schedule): Week[] {
  const totals = new Map(weeks.map((w) => [w.week, w.minutes]));
  const found = new Map<string, Week>();
  for (const session of sessions) {
    const start = addDays(session.date, -weekdayIndex(session.date));
    const week = found.get(session.week) ?? {
      key: session.week,
      start,
      minutes: totals.get(session.week) ?? 0,
      days: WEEKDAYS.map((_, i) => ({ date: addDays(start, i), sessions: [] })),
    };
    week.days[weekdayIndex(session.date)].sessions.push(session);
    found.set(session.week, week);
  }
  return [...found.values()].sort((a, b) => (a.start < b.start ? -1 : 1));
}


export const planned = ({ sessions }: Schedule) => sessions.filter((s) => s.status === "planned");
export const lastDay = (schedule: Schedule) => planned(schedule).at(-1)?.date ?? null;

export type Moved = { key: string; name: string; before: string[]; after: string[] };

/** Phần việc đổi ngày hoặc đổi thời lượng. So theo khái niệm (hoặc lượt ôn) vì API tạo buổi mới với id mới khi xếp lại. */
export function diffSchedules(before: Schedule, after: Schedule): Moved[] {
  const slots = (schedule: Schedule) => {
    const found = new Map<string, { name: string; slots: string[] }>();
    for (const session of planned(schedule))
      for (const item of session.items) {
        const key = item.review_id ?? item.concept_key;
        const entry = found.get(key) ?? { name: item.concept_name, slots: [] };
        entry.slots.push(`${formatDay(session.date)} (${item.minutes} phút)`);
        found.set(key, entry);
      }
    return found;
  };
  const old = slots(before);
  const now = slots(after);
  return [...new Set([...now.keys(), ...old.keys()])]
    .map((key) => ({ key, name: (now.get(key) ?? old.get(key))!.name, before: old.get(key)?.slots ?? [], after: now.get(key)?.slots ?? [] }))
    .filter((m) => m.before.join() !== m.after.join());
}
