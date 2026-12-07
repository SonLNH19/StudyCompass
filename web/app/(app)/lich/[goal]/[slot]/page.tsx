import { notFound } from "next/navigation";
import { AssessmentScreen } from "@/components/schedule/assessment-screen";
import { requireSession } from "@/lib/session";
import { isUuid } from "@/lib/uuid";

export const metadata = { title: "Bài kiểm tra" };

export default async function AssessmentPage({ params }: PageProps<"/lich/[goal]/[slot]">) {
  const { goal, slot } = await params;
  if (!isUuid(goal) || (slot !== "final" && !/^\d{4}-\d{2}-\d{2}$/.test(slot))) notFound();
  await requireSession();
  return <AssessmentScreen key={`${goal}/${slot}`} goalId={goal} slot={slot} />;
}
