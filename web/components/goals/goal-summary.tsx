import type { Goal } from "@/lib/api";
import { formatDate, formatHours } from "@/lib/format";
import { WEEKDAYS } from "@/lib/goal-form";

export const goalTitle = (goal: Goal) => goal.title.trim() || "Mục tiêu không tên";

export function GoalSummary({ goal }: { goal: Goal }) {
  return (
    <dl className="grid gap-x-4 gap-y-1 text-sm wrap-anywhere sm:grid-cols-[auto_minmax(0,1fr)] [&_dt]:text-muted-foreground">
      <dt>Chủ đề</dt>
      <dd>{goal.topics.join(", ")}</dd>
      <dt>Lịch học</dt>
      <dd>
        {goal.study_days.map((d) => WEEKDAYS[d - 1]).join(", ")}; {formatHours(goal.hours_per_week)} mỗi tuần
      </dd>
      <dt>Deadline</dt>
      <dd>{formatDate(goal.deadline)}</dd>
    </dl>
  );
}
