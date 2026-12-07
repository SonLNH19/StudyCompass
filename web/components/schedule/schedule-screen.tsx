"use client";

import { GoalScreen } from "@/components/goals/goal-screen";
import { GoalPlan } from "./goal-plan";

export function ScheduleScreen() {
  return (
    <GoalScreen empty="Bạn chưa có mục tiêu nào. Tạo mục tiêu trước, rồi dựng lộ trình và xếp lịch học.">
      {(goal, reload) => <GoalPlan key={goal.id} goal={goal} onGoalChange={reload} />}
    </GoalScreen>
  );
}
