import { Target } from "lucide-react";
import { SectionHeading } from "@/components/section-heading";
import { GoalForm } from "@/components/goals/goal-form";
import { today } from "@/lib/goal-form";
import { GOAL_LIMITS } from "@/lib/goal-limits";
import { requireSession } from "@/lib/session";

export const metadata = { title: "Mục tiêu mới" };

export default async function NewGoalPage() {
  await requireSession();
  return (
    <>
      <SectionHeading title={metadata.title} icon={Target} />
      <GoalForm limits={GOAL_LIMITS} minDeadline={today()} />
    </>
  );
}
