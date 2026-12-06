"use client";

import Link from "next/link";
import { useState } from "react";
import { ConfirmButton } from "@/components/confirm-button";
import { ListSkeleton } from "@/components/list-skeleton";
import { Notice } from "@/components/notice";
import { Button } from "@/components/ui/button";
import type { Schedule, StudySession } from "@/lib/api";
import { ApiError, request } from "@/lib/client-api";
import { formatDate, formatMinutes } from "@/lib/format";
import { formatDay, lastDay, planned } from "@/lib/schedule";
import { never, useApi } from "@/lib/use-api";
import { ChangeSummary, type Change } from "./change-summary";
import type { MissedChoice } from "./missed-dialog";
import { OverdueBanner, type OptionName } from "./overdue-banner";
import { DayList } from "./day-list";

/** Đặt key={goal.id} ở nơi dùng: lỗi và thay đổi của mục tiêu trước không được hiện ở mục tiêu sau. */
export function GoalSchedule({ goalId, onGoalChange }: { goalId: string; onGoalChange: () => void }) {
  const url = `/goals/${goalId}/schedule`;
  const { data, error, reload, replace } = useApi<Schedule>(url, never);
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState<string | null>(null);
  const [change, setChange] = useState<Change | null>(null);

  async function act(path: string, cause: string, body?: unknown) {
    if (busy) return;
    setBusy(true);
    setFailure(null);
    setChange(null);
    try {
      const after = await request<Schedule>(path, {
        method: "POST",
        ...(body !== undefined && { body: JSON.stringify(body), headers: { "Content-Type": "application/json" } }),
      });
      replace(after);
      if (data) setChange({ cause, before: data, after });
      onGoalChange();
    } catch (e) {
      setFailure((e as ApiError).message);
      // Lịch có thể đã đổi ở nơi khác (ví dụ buổi đã được đánh dấu lỡ): lấy lại bản mới.
      if (data) reload();
    }
    setBusy(false);
  }

  const build = () => act(url, "Đã xếp lại lịch từ đầu.", {});
  const miss = (session: StudySession, { body, cause }: MissedChoice) =>
    act(`/sessions/${session.id}/missed`, `Đã đánh dấu lỡ buổi ${formatDay(session.date)}. ${cause}`, body);
  const adjust = (option: OptionName, cause: string) => act(`${url}/adjust`, cause, { option });

  // Mục tiêu có thật nên 404 ở đây là chưa xếp lịch.
  const unbuilt = error?.status === 404 && !data;
  if (!data && !error) return <ListSkeleton label="Đang tải lịch học…" />;
  return (
    <div className="space-y-6">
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
        <div className="space-y-4">
          <p>Lộ trình chưa được xếp theo ngày. StudyCompass xếp các bước theo thứ tự tiên quyết vào ngày học và số giờ bạn đã chọn, bắt đầu từ hôm nay.</p>
          <Button onClick={build} disabled={busy}>
            {busy ? "Đang xếp…" : "Xếp lịch"}
          </Button>
        </div>
      )}
      {busy && data && <Notice kind="info">Đang xếp lại lịch…</Notice>}
      {change && <ChangeSummary change={change} />}
      {data && (
        <>
          {data.stale && (
            <Notice kind="warn">
              <p>Lịch không còn khớp với lộ trình hoặc ngày học hiện tại.</p>
              <ConfirmButton
                variant="outline"
                className="text-foreground"
                disabled={busy}
                title="Xếp lại lịch từ đầu?"
                description="Các buổi chưa hoàn thành sẽ được xếp lại từ hôm nay. Điểm các bài đã làm được lưu theo phiên bản lộ trình."
                confirm="Xếp lại từ đầu"
                cancel="Giữ lịch hiện tại"
                onConfirm={build}
              >
                Xếp lại từ đầu
              </ConfirmButton>
            </Notice>
          )}
          {!data.deadline_check.feasible && <OverdueBanner schedule={data} busy={busy} onAdjust={adjust} />}
          <Overview schedule={data} />
          <DayList schedule={data} busy={busy} onMissed={miss} />
          <section className="space-y-3 rounded-xl border bg-card p-4 sm:p-5" aria-labelledby="tong-ket">
            <h2 id="tong-ket" className="text-lg font-semibold">Kiểm tra tổng kết</h2>
            <p className="text-sm text-muted-foreground">Sau các ngày học chính, làm bài tổng kết để biết khái niệm nào cần ôn lại.</p>
            <Button asChild variant="outline">
              <Link href={`/lich/${goalId}/final`} prefetch={false}>Mở bài tổng kết</Link>
            </Button>
          </section>
        </>
      )}
    </div>
  );
}

function Overview({ schedule }: { schedule: Schedule }) {
  const last = lastDay(schedule);
  if (!last)
    return <Notice kind="neutral">Không còn buổi học nào đang chờ trong lịch.</Notice>;
  return (
    <div className="space-y-1">
      <p>
        Còn {planned(schedule).length} buổi học, tổng {formatMinutes(schedule.total_planned_minutes)}. Buổi cuối vào ngày{" "}
        {formatDate(last)}. Mỗi tuần học tối đa {formatMinutes(schedule.minutes_per_week)}, mỗi ngày tối đa{" "}
        {formatMinutes(schedule.minutes_per_study_day)}.
      </p>
      <p className="text-sm text-muted-foreground">{schedule.estimate_note}</p>
    </div>
  );
}
