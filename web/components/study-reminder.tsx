"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { goalTitle } from "@/components/goals/goal-summary";
import { Notice } from "@/components/notice";
import type { Dashboard } from "@/lib/api";
import { formatMinutes } from "@/lib/format";
import { today } from "@/lib/goal-form";
import { never, useApi } from "@/lib/use-api";

export type Reminder = { goalId: string; title: string; overdue: number; todayMinutes: number | null };

/**
 * Buổi chưa hoàn thành theo dữ liệu đã lưu: buổi trước hôm nay vẫn "planned" (chưa làm bài cuối ngày, chưa đánh dấu lỡ)
 * và buổi hôm nay chưa làm bài cuối ngày. API chỉ trả buổi "planned" ở next_session.
 */
export function reminders(dashboard: Dashboard, day: string): Reminder[] {
  return dashboard.goals.flatMap(({ goal, schedule }) => {
    if (!schedule) return [];
    const next = schedule.next_session;
    const todayMinutes = next?.date === day ? next.minutes : null;
    const overdue = schedule.sessions.past;
    return overdue || todayMinutes ? [{ goalId: goal.id, title: goalTitle(goal), overdue, todayMinutes }] : [];
  });
}

/** Nhắc ở đầu mọi trang khi còn buổi học chưa hoàn thành. Đọc lại mỗi lần đổi trang, để vừa học xong là hết nhắc. */
export function StudyReminder() {
  return <Reminders key={usePathname()} />;
}

function Reminders() {
  const { data } = useApi<Dashboard>("/dashboard", never);
  // Lỗi tải thì không nhắc: màn đang mở tự báo lỗi của nó.
  const found = data ? reminders(data, today()) : [];
  if (!found.length) return null;
  return (
    <div className="mb-5">
      <Notice kind="warn">
        <p className="font-medium">Bạn còn buổi học chưa hoàn thành</p>
        <ul className="space-y-1">
          {found.map((r) => (
            <li key={r.goalId}>
              <span className="font-medium">{r.title}</span>:{" "}
              {[
                r.todayMinutes !== null && `buổi hôm nay (${formatMinutes(r.todayMinutes)}) chưa xong`,
                r.overdue > 0 && `${r.overdue} buổi đã qua chưa hoàn thành`,
              ].filter(Boolean).join(", ")}
              .{" "}
              <Link href={`/lich?muc-tieu=${r.goalId}`} prefetch={false} className="inline-flex min-h-11 items-center underline underline-offset-4">
                Mở lịch học
              </Link>
            </li>
          ))}
        </ul>
        <p className="text-sm">Một buổi hoàn thành khi bạn làm bài cuối ngày. Buổi đã lỡ thì đánh dấu ở Lịch học để xếp lại.</p>
      </Notice>
    </div>
  );
}
