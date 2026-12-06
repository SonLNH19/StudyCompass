import { ChartNoAxesColumn } from "lucide-react";
import { SectionHeading } from "@/components/section-heading";
import { ProgressScreen } from "@/components/progress/progress-screen";
import { requireSession } from "@/lib/session";

export const metadata = { title: "Tiến độ" };

export default async function ProgressPage() {
  await requireSession();
  return (
    <>
      <SectionHeading title={metadata.title} icon={ChartNoAxesColumn} />
      <ProgressScreen />
    </>
  );
}
