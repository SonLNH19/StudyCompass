"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { ListSkeleton } from "@/components/list-skeleton";
import { Notice } from "@/components/notice";
import { Button } from "@/components/ui/button";
import type { Goal } from "@/lib/api";
import { never, useApi } from "@/lib/use-api";
import { GoalSummary, goalTitle } from "./goal-summary";

/** Khung của các màn theo mục tiêu: tải danh sách, chọn mục tiêu theo ?muc-tieu=, mặc định là mục tiêu mới nhất. */
export function GoalScreen({ empty, children }: { empty: string; children: (goal: Goal, reload: () => void) => React.ReactNode }) {
  const { data, error, reload } = useApi<Goal[]>("/goals", never);
  const wanted = useSearchParams().get("muc-tieu");
  const failure = error && (
    <Notice kind="error">
      <p>{error.message}</p>
      <Button variant="outline" className="text-foreground" onClick={reload}>
        Thử lại
      </Button>
    </Notice>
  );
  if (!data) return failure ?? <ListSkeleton label="Đang tải các mục tiêu…" />;
  if (!data.length)
    return (
      <div className="space-y-4">
        <p>{empty}</p>
        <Button asChild>
          <Link href="/muc-tieu/moi" prefetch={false}>
            Tạo mục tiêu
          </Link>
        </Button>
      </div>
    );
  // API trả theo thứ tự tạo.
  const goal = wanted ? data.find((g) => g.id === wanted) : data.at(-1);
  return (
    <div className="space-y-6">
      {failure}
      {data.length > 1 && (
        <label className="flex flex-col gap-1 text-sm font-medium sm:max-w-md">
          Mục tiêu
          <select
            className="h-11 w-full min-w-0 rounded-lg border border-input bg-card px-3 text-base font-normal"
            value={goal?.id ?? ""}
            onChange={(e) => window.history.pushState(null, "", `?muc-tieu=${e.target.value}`)}
          >
            {!goal && <option value="">Chọn mục tiêu</option>}
            {data.toReversed().map((g) => (
              <option key={g.id} value={g.id}>
                {goalTitle(g)}
              </option>
            ))}
          </select>
        </label>
      )}
      {goal ? (
        <>
          <section aria-label="Mục tiêu đang xem" className="space-y-2">
            <p className="font-medium wrap-anywhere">{goalTitle(goal)}</p>
            <GoalSummary goal={goal} />
          </section>
          {children(goal, reload)}
        </>
      ) : (
        <Notice kind="neutral">
          <p>Không tìm thấy mục tiêu này.</p>
          <Link href="/muc-tieu" prefetch={false} className="inline-flex min-h-11 items-center underline">
            Xem các mục tiêu của bạn
          </Link>
        </Notice>
      )}
    </div>
  );
}
