"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { Notice } from "@/components/notice";
import { Button } from "@/components/ui/button";
import type { Schedule, StudySession } from "@/lib/api";
import { formatDate, formatMinutes } from "@/lib/format";
import { today } from "@/lib/goal-form";
import { addDays, groupWeeks, weekdayOf } from "@/lib/schedule";
import type { MissedChoice } from "./missed-dialog";
import { SessionCard } from "./session-card";

/** Lịch học theo ngày, nhóm theo tuần để thấy số giờ đã xếp so với số giờ mỗi tuần. */
export function DayList({ schedule, busy, onMissed }: {
  schedule: Schedule;
  busy: boolean;
  onMissed: (session: StudySession, choice: MissedChoice) => void;
}) {
  const weeks = useMemo(() => groupWeeks(schedule), [schedule]);
  const [now] = useState(today);
  const budget = schedule.minutes_per_week;
  const short = (iso: string) => formatDate(iso).slice(0, 5);

  // Liên kết "#ngay-…" (từ trang học, bài cuối ngày): danh sách chỉ có sau khi tải xong, nên tự đưa tới.
  useEffect(() => {
    if (window.location.hash.startsWith("#ngay-")) document.getElementById(window.location.hash.slice(1))?.scrollIntoView?.();
  }, []);

  if (!weeks.length) return null;
  return (
    <div className="space-y-8">
      {weeks.map((week, index) => (
        <section key={week.key} aria-labelledby={`tuan-${week.key}`} className="space-y-4">
          <div>
            <h2 id={`tuan-${week.key}`} className="text-lg font-semibold">
              Tuần {short(week.start)} – {formatDate(addDays(week.start, 6))}
            </h2>
            <p className="text-sm text-muted-foreground">
              Tuần {index + 1}/{weeks.length} · đã xếp {formatMinutes(week.minutes)} trên {formatMinutes(budget)}
            </p>
          </div>
          {week.minutes > budget && (
            <Notice kind="warn">
              Tuần này nhiều hơn số giờ bạn đặt {formatMinutes(week.minutes - budget)}, vì có buổi đã xếp từ trước khi bạn giảm số giờ học.
            </Notice>
          )}
          <ol className="space-y-4">
            {week.days.filter(({ date, sessions }) => sessions.length || date === now).map(({ date, sessions }) => (
              <li id={`ngay-${date}`} key={date} data-testid="ngay" className="scroll-mt-4 space-y-3 rounded-xl border bg-card p-4 sm:p-5">
                <h3 className="font-semibold">
                  {weekdayOf(date)} <span className="font-normal">{formatDate(date)}</span>
                  {date === now && <span className="ml-2 rounded-md bg-info-bg px-1.5 py-0.5 text-sm text-info">Hôm nay</span>}
                </h3>
                {sessions.length ? (
                  sessions.map((session) => (
                    <SessionCard key={session.id} goalId={schedule.goal_id} session={session} busy={busy} stale={schedule.stale} onMissed={onMissed} />
                  ))
                ) : (
                  <p className="text-sm text-muted-foreground">Không có buổi học</p>
                )}
                {!schedule.stale && sessions.some((s) => s.status !== "missed") && (
                  <Button asChild variant={sessions.some((s) => s.status === "planned") ? "default" : "outline"}>
                    <Link href={`/lich/${schedule.goal_id}/${date}`} prefetch={false}>
                      {sessions.some((s) => s.status === "planned") ? "Kiểm tra cuối ngày" : "Xem kết quả cuối ngày"}
                    </Link>
                  </Button>
                )}
              </li>
            ))}
          </ol>
        </section>
      ))}
    </div>
  );
}
