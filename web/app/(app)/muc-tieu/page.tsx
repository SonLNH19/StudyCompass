import { Target } from "lucide-react";
import { SectionHeading } from "@/components/section-heading";
import Link from "next/link";
import { GoalList } from "@/components/goals/goal-list";
import { Button } from "@/components/ui/button";
import { requireSession } from "@/lib/session";

export const metadata = { title: "Mục tiêu" };

export default async function GoalsPage() {
  await requireSession();
  return (
    <>
      <SectionHeading title={metadata.title} icon={Target}>
        <Button asChild className="bg-white text-slate-900 hover:bg-slate-100 focus-visible:outline-white">
          <Link href="/muc-tieu/moi" prefetch={false}>
            Mục tiêu mới
          </Link>
        </Button>
      </SectionHeading>
      <GoalList />
    </>
  );
}
