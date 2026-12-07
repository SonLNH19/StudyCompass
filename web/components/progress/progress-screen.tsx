"use client";

import { GoalScreen } from "@/components/goals/goal-screen";
import { GoalProgress } from "./goal-progress";

export function ProgressScreen() {
  return (
    <GoalScreen empty="Bạn chưa có mục tiêu nào. Tạo mục tiêu trước, rồi tải tài liệu và dựng lộ trình.">
      {(goal) => <GoalProgress key={goal.id} goalId={goal.id} />}
    </GoalScreen>
  );
}
