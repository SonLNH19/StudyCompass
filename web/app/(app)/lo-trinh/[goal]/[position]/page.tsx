import { notFound } from "next/navigation";
import { LessonScreen } from "@/components/lesson/lesson-screen";
import { requireSession } from "@/lib/session";
import { isUuid } from "@/lib/uuid";

export const metadata = { title: "Học một bước" };

export default async function LessonPage({ params, searchParams }: PageProps<"/lo-trinh/[goal]/[position]">) {
  const { goal, position } = await params;
  const { ngay } = await searchParams;
  const day = typeof ngay === "string" && /^\d{4}-\d{2}-\d{2}$/.test(ngay) ? ngay : undefined;
  if (!isUuid(goal) || !/^[1-9]\d{0,5}$/.test(position)) notFound();
  await requireSession();
  return <LessonScreen key={`${goal} ${position}`} goalId={goal} position={Number(position)} day={day} />;
}
