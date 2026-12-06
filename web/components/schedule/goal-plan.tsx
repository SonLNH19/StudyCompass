"use client";

import { useState } from "react";
import Link from "next/link";
import { ListSkeleton } from "@/components/list-skeleton";
import { Notice } from "@/components/notice";
import { Button } from "@/components/ui/button";
import type { Goal, LearningPath } from "@/lib/api";
import { ApiError, request } from "@/lib/client-api";
import { never, useApi } from "@/lib/use-api";
import { GoalSchedule } from "./goal-schedule";
import { TopicEditor } from "./topic-editor";

const LINK = "text-primary underline underline-offset-4";

/** Lịch học của một mục tiêu: dựng lộ trình (thứ tự tiên quyết), rồi lịch theo ngày từ lộ trình đó.
 * Đặt key={goal.id} ở nơi dùng: lỗi của mục tiêu trước không được hiện ở mục tiêu sau. */
export function GoalPlan({ goal, onGoalChange }: { goal: Goal; onGoalChange: () => void }) {
  const url = `/goals/${goal.id}/path`;
  const materials = `/tai-lieu?muc-tieu=${goal.id}`;
  const { data, error, reload } = useApi<LearningPath>(url, never);
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState<string | null>(null);

  async function build() {
    setBusy(true);
    setFailure(null);
    try {
      await request<LearningPath>(url, { method: "POST" });
      reload();
    } catch (e) {
      setFailure((e as ApiError).message);
    }
    setBusy(false);
  }

  // Mục tiêu có thật nên 404 ở đây là chưa dựng lộ trình.
  const unbuilt = error?.status === 404 && !data;
  if (!data && !error) return <ListSkeleton label="Đang tải lộ trình…" />;
  return (
    <div className="space-y-8">
      {failure && <Notice kind="error">{failure}</Notice>}
      {error && !unbuilt && (
        <Notice kind="error">
          <p>{error.message}</p>
          <Button variant="outline" className="text-foreground" onClick={reload}>
            Thử lại
          </Button>
        </Notice>
      )}
      {unbuilt && (
        <p>
          Mục tiêu này chưa có lộ trình. Lộ trình sắp các khái niệm theo thứ tự tiên quyết từ các đoạn bạn đã trích khái niệm,
          không gọi model. Nếu bạn bật tự tìm tài liệu trên web, theo dõi tiến độ ở{" "}
          <Link href={materials} prefetch={false} className={LINK}>
            Tài liệu
          </Link>
          .
        </p>
      )}
      {(data || unbuilt) && (
        <div className="space-y-4">
          {data?.message && <Notice kind="warn">{data.message}</Notice>}
          <Button variant={data && !data.stale ? "outline" : "default"} onClick={build} disabled={busy}>
            {busy ? "Đang dựng…" : data ? "Dựng lại lộ trình" : "Dựng lộ trình"}
          </Button>
          {data && data.missing.length > 0 && (
            <p>
              <Link href={`${materials}#con-thieu`} prefetch={false} className={`inline-flex min-h-11 items-center ${LINK}`}>
                Còn thiếu tài liệu cho {data.missing.length} phần
              </Link>
            </p>
          )}
        </div>
      )}
      {data &&
        (data.steps.length === 0 ? (
          <>
            <Notice kind="neutral">
              <p>Chưa có bước nào: chủ đề của mục tiêu chưa khớp khái niệm nào đã trích, nên chưa có buổi nào để vào học.</p>
              <Link href={`${materials}#con-thieu`} prefetch={false} className="inline-flex min-h-11 items-center underline underline-offset-4">
                Xem tài liệu còn thiếu
              </Link>
            </Notice>
            <TopicEditor
              goal={goal}
              onSaved={() => {
                reload();
                onGoalChange();
              }}
            />
          </>
        ) : (
          // Lộ trình dựng lại thì đọc lại lịch, để thấy lịch đã cũ.
          <GoalSchedule key={data.id} goalId={goal.id} onGoalChange={onGoalChange} />
        ))}
    </div>
  );
}
