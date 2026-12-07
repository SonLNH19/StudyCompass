import { CalendarDays } from "lucide-react";
import { SectionHeading } from "@/components/section-heading";
import { ScheduleScreen } from "@/components/schedule/schedule-screen";
import { requireSession } from "@/lib/session";

export const metadata = { title: "Lịch học" };

export default async function SchedulePage() {
  await requireSession();
  return (
    <>
      <SectionHeading title={metadata.title} icon={CalendarDays} />
      <ScheduleScreen />
    </>
  );
}
