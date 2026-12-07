"use client";

import Link from "next/link";
import { ArrowRight, Target } from "lucide-react";
import { ListSkeleton } from "@/components/list-skeleton";
import { Notice } from "@/components/notice";
import { Button } from "@/components/ui/button";
import type { Goal } from "@/lib/api";
import { never, useApi } from "@/lib/use-api";
import { GoalSummary, goalTitle } from "./goal-summary";

export function GoalList() {
  const { data, error, reload } = useApi<Goal[]>("/goals", never);
  if (error)
    return (
      <Notice kind="error">
        <p>{error.message}</p>
        <Button variant="outline" className="text-foreground" onClick={reload}>
          Thử lại
        </Button>
      </Notice>
    );
  if (!data) return <ListSkeleton label="Đang tải các mục tiêu…" />;
  if (!data.length)
    return (
      <div className="rounded-xl border bg-card px-5 py-12 text-center sm:py-16">
        <span className="mx-auto mb-4 grid size-16 place-items-center rounded-full bg-accent text-primary ring-8 ring-accent/40">
          <Target aria-hidden className="size-8" strokeWidth={1.5} />
        </span>
        <p className="mt-5 text-lg font-semibold">Bạn chưa có mục tiêu nào.</p>
        <p className="mx-auto mt-2 max-w-md text-muted-foreground">Tạo mục tiêu đầu tiên để hệ thống dựng lộ trình từ tài liệu của bạn.</p>
      </div>
    );
  return (
    <ul className="grid gap-4 lg:grid-cols-2">
      {data.toReversed().map((goal) => (
        <li key={goal.id} className="flex min-w-0 flex-col gap-4 rounded-xl border bg-card p-4 sm:p-6">
          <p className="text-lg font-semibold wrap-anywhere">{goalTitle(goal)}</p>
          <GoalSummary goal={goal} />
          <Link
            href={`/lich?muc-tieu=${goal.id}`}
            prefetch={false}
            aria-label={`Xem lịch học: ${goalTitle(goal)}`}
            className="mt-auto inline-flex min-h-11 items-center justify-between gap-2 border-t pt-3 font-medium text-primary hover:underline"
          >
            Xem lịch học <ArrowRight aria-hidden className="size-4" />
          </Link>
        </li>
      ))}
    </ul>
  );
}
