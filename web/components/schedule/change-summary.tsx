"use client";

import { useEffect, useRef } from "react";
import type { Schedule } from "@/lib/api";
import { formatDate } from "@/lib/format";
import { diffSchedules, lastDay } from "@/lib/schedule";

export type Change = { cause: string; before: Schedule; after: Schedule };

/** Những gì đã đổi sau khi xếp lại. Nhận focus để người dùng bàn phím và trình đọc màn hình tới ngay đây. */
export function ChangeSummary({ change }: { change: Change }) {
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => heading.current?.focus(), [change]);

  const { cause, before, after } = change;
  const day = (schedule: Schedule) => {
    const last = lastDay(schedule);
    return last ? formatDate(last) : "không còn buổi nào";
  };
  const facts = [
    ["Buổi cuối", day(before), day(after)],
    ["Deadline", formatDate(before.deadline), formatDate(after.deadline)],
    ["Ngân sách mỗi tuần", `${before.minutes_per_week} phút`, `${after.minutes_per_week} phút`],
    ["Tổng thời lượng", `${before.total_planned_minutes} phút`, `${after.total_planned_minutes} phút`],
  ].filter(([, a, b]) => a !== b);
  const moved = diffSchedules(before, after);

  return (
    <section aria-labelledby="thay-doi" className="space-y-3 rounded-lg border border-success bg-card p-4 wrap-anywhere">
      <h2 id="thay-doi" ref={heading} tabIndex={-1} className="text-lg font-semibold">
        Lịch đã được xếp lại
      </h2>
      <p>{cause}</p>
      {facts.length > 0 && (
        <dl className="grid gap-x-4 gap-y-1 sm:grid-cols-[auto_minmax(0,1fr)]">
          {facts.map(([name, a, b]) => (
            <div key={name} className="contents">
              <dt className="text-muted-foreground">{name}</dt>
              <dd>
                <Arrow from={a} to={b} />
              </dd>
            </div>
          ))}
        </dl>
      )}
      {moved.length === 0 ? (
        <p>Không có phần việc nào đổi ngày.</p>
      ) : (
        <details open={moved.length <= 5}>
          <summary className="min-h-11 cursor-pointer py-2 font-medium">{moved.length} phần việc thay đổi</summary>
          <ul className="space-y-3">
            {moved.map(({ key, name, before: old, after: now }) => (
              <li key={key}>
                <p className="font-medium">{name}</p>
                <p className="text-sm">
                  <Arrow from={old.join(", ") || "Chưa có trong lịch"} to={now.join(", ") || "Không còn trong lịch"} />
                </p>
              </li>
            ))}
          </ul>
        </details>
      )}
    </section>
  );
}

function Arrow({ from, to }: { from: string; to: string }) {
  return (
    <>
      <span className="sr-only">Trước: </span>
      {from} <span aria-hidden>→</span>
      <span className="sr-only">; sau: </span> {to}
    </>
  );
}
