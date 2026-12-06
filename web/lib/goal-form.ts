import type { GoalIn, ValidationError } from "./api";
import type { GoalLimits } from "./goal-limits";

/** Theo thứ tự trên form, để biết ô sai đầu tiên. */
export const GOAL_FIELDS = ["title", "topics", "study_days", "hours_per_week", "deadline"] as const;
export type GoalErrors = Partial<Record<(typeof GOAL_FIELDS)[number], string>>;

export const WEEKDAYS = ["Thứ Hai", "Thứ Ba", "Thứ Tư", "Thứ Năm", "Thứ Sáu", "Thứ Bảy", "Chủ Nhật"];

/** "Hôm nay" của API tính theo giờ Việt Nam. sv-SE cho dạng YYYY-MM-DD. */
export const today = () => new Date().toLocaleDateString("sv-SE", { timeZone: "Asia/Ho_Chi_Minh" });

export function readGoal(data: FormData): GoalIn {
  const text = (name: string) => String(data.get(name) ?? "").trim();
  return {
    title: text("title"),
    topics: text("topics").split(/\r?\n/).map((t) => t.trim()).filter(Boolean),
    study_days: data.getAll("study_days").map(Number),
    // Ô trống là NaN chứ không phải 0.
    hours_per_week: text("hours_per_week") ? Number(text("hours_per_week")) : NaN,
    deadline: text("deadline"),
    research: data.get("research") === "on",
  };
}

// API đếm ký tự theo điểm mã Unicode, không theo UTF-16.
const length = (text: string) => [...text].length;

function messages({ title, topics, study_days, hours_per_week }: GoalLimits): Required<GoalErrors> {
  return {
    title: `Nhập mục tiêu, từ ${title.minLength} tới ${title.maxLength} ký tự.`,
    topics: `Nhập từ ${topics.minItems} tới ${topics.maxItems} chủ đề, mỗi dòng một chủ đề, mỗi chủ đề tối đa ${topics.items.maxLength} ký tự.`,
    study_days: `Chọn ít nhất ${study_days.minItems} ngày học.`,
    hours_per_week: `Nhập số giờ mỗi tuần, từ ${Math.round(hours_per_week.minimum * 60)} phút tới ${hours_per_week.maximum} giờ. Ví dụ: 2.`,
    deadline: "Chọn deadline từ hôm nay trở đi.",
  };
}

export function validateGoal(goal: GoalIn, limits: GoalLimits, now: string): GoalErrors {
  const { title, topics, study_days, hours_per_week: hours } = limits;
  const valid: Record<keyof Required<GoalErrors>, boolean> = {
    title: length(goal.title) >= title.minLength && length(goal.title) <= title.maxLength,
    topics:
      goal.topics.length >= topics.minItems &&
      goal.topics.length <= topics.maxItems &&
      goal.topics.every((t) => length(t) <= topics.items.maxLength),
    study_days: goal.study_days.length >= study_days.minItems,
    hours_per_week: goal.hours_per_week >= hours.minimum && goal.hours_per_week <= hours.maximum,
    // Ô ngày của trình duyệt cho phép năm sáu chữ số, API thì không.
    deadline: /^\d{4}-\d{2}-\d{2}$/.test(goal.deadline) && goal.deadline >= now,
  };
  const all = messages(limits);
  return Object.fromEntries(GOAL_FIELDS.filter((f) => !valid[f]).map((f) => [f, all[f]]));
}

/** Lỗi 422 của API → lỗi cạnh từng ô. */
export function goalFieldErrors(detail: unknown, limits: GoalLimits): GoalErrors {
  const items = Array.isArray(detail) ? (detail as NonNullable<ValidationError["detail"]>) : [];
  const all = messages(limits);
  return Object.fromEntries(GOAL_FIELDS.filter((f) => items.some(({ loc }) => loc[1] === f)).map((f) => [f, all[f]]));
}
