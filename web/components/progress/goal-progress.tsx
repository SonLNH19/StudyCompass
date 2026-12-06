"use client";

import Link from "next/link";
import { ListSkeleton } from "@/components/list-skeleton";
import { Notice } from "@/components/notice";
import { ChunkLink } from "@/components/path/evidence";
import { Button } from "@/components/ui/button";
import type { Progress, UpcomingReview } from "@/lib/api";
import { formatPercent100 } from "@/lib/format";
import { formatDay } from "@/lib/schedule";
import { never, useApi } from "@/lib/use-api";
import { Bar } from "./bar";
import { History } from "./history";
import { MasteryList } from "./mastery-list";

const LINK = "inline-flex min-h-11 items-center text-primary underline underline-offset-4 wrap-anywhere";
const NO_DATA = "Chưa đủ dữ liệu";

/** Đặt key={goal.id} ở nơi dùng. Mọi số đọc từ GET /goals/{id}/progress, không tính lại ở trình duyệt. */
export function GoalProgress({ goalId }: { goalId: string }) {
  const { data, error, reload } = useApi<Progress>(`/goals/${goalId}/progress`, never);
  const failure = error && (
    <Notice kind="error">
      <p>{error.message}</p>
      <Button variant="outline" className="text-foreground" onClick={reload}>
        Thử lại
      </Button>
    </Notice>
  );
  if (!data) return failure ?? <ListSkeleton label="Đang tải tiến độ…" />;
  return (
    <div className="space-y-8">
      {failure}
      {data.path_message && (
        <Notice kind="warn">
          <p>{data.path_message}</p>
          <Link href={`/lich?muc-tieu=${goalId}`} prefetch={false} className={LINK}>
            Mở lịch học
          </Link>
        </Notice>
      )}
      <NextStep goalId={goalId} next={data.next_action} />
      <Overview goalId={goalId} progress={data} />
      <section aria-labelledby="nam-vung" className="space-y-4">
        <h2 id="nam-vung" className="text-lg font-semibold">
          Mức nắm vững theo khái niệm
        </h2>
        {data.steps.length ? (
          <MasteryList goalId={goalId} steps={data.steps} />
        ) : (
          <p className="text-muted-foreground">{NO_DATA}: lộ trình chưa có bước nào.</p>
        )}
      </section>
      <section aria-labelledby="luot-on" className="space-y-4">
        <h2 id="luot-on" className="text-lg font-semibold">
          Lượt ôn sắp tới
        </h2>
        <Reviews goalId={goalId} progress={data} />
      </section>
      <section aria-labelledby="lich-su" className="space-y-4">
        <h2 id="lich-su" className="text-lg font-semibold">
          Lịch sử đổi lộ trình
        </h2>
        <History goalId={goalId} adjustments={data.adjustments} versions={data.path_versions} />
      </section>
      <details className="text-sm text-muted-foreground">
        <summary className="min-h-11 cursor-pointer py-3 underline underline-offset-4">Cách tính các con số</summary>
        <ul className="list-disc space-y-2 pl-5">
          <li>{data.definitions.completion}</li>
          <li>{data.definitions.estimated_mastery}</li>
          <li>{data.definitions.observed_score}</li>
          <li>{data.definitions.sessions}</li>
        </ul>
      </details>
    </div>
  );
}

function NextStep({ goalId, next }: { goalId: string; next: Progress["next_action"] }) {
  const target =
    next.position !== null
      ? { href: `/lo-trinh/${goalId}/${next.position}${next.review_id ? `#on-${next.review_id}` : ""}`, label: next.review_id ? "Ôn ngay" : "Vào học" }
      : { href: `/lich?muc-tieu=${goalId}`, label: next.action === "create_path" ? "Dựng lộ trình" : "Xem lịch học" };
  return (
    <section aria-labelledby="tiep-theo" className="space-y-3 rounded-lg border-2 border-primary bg-card p-4 wrap-anywhere sm:p-6">
      <h2 id="tiep-theo" className="text-lg font-semibold">
        Bước tiếp theo
      </h2>
      <p>{next.message}</p>
      <Button asChild>
        <Link href={target.href} prefetch={false}>
          {target.label}
        </Link>
      </Button>
    </section>
  );
}

function Overview({ goalId, progress: { completion, observed, schedule } }: { goalId: string; progress: Progress }) {
  return (
    <section aria-labelledby="tong-quan" className="space-y-4">
      <h2 id="tong-quan" className="text-lg font-semibold">
        Tổng quan
      </h2>
      <div className="grid gap-4 lg:grid-cols-3">
        <Card title="Hoàn thành lộ trình">
          {completion?.percent != null ? (
            <>
              <p className="text-2xl font-semibold">{formatPercent100(completion.percent)}</p>
              <Bar share={completion.percent / 100} />
              <p>{completion.text} đã nắm (ước tính)</p>
            </>
          ) : (
            <p>{NO_DATA}</p>
          )}
        </Card>
        <Card title="Buổi học">
          {schedule ? (
            <>
              <dl className="space-y-1">
                <Row name="Đã học" value={schedule.sessions.studied ?? schedule.sessions.studied_label ?? "Chưa đo"} />
                <Row name="Còn lại" value={`${schedule.sessions.remaining} buổi, ${schedule.sessions.remaining_minutes} phút`} />
                <Row name="Đã qua ngày, không rõ có học" value={`${schedule.sessions.past} buổi`} />
                <Row name="Đã báo lỡ" value={`${schedule.sessions.missed} buổi`} />
                {schedule.next_session && <Row name="Buổi tới" value={`${formatDay(schedule.next_session.date)}, ${schedule.next_session.minutes} phút`} />}
              </dl>
              {!schedule.deadline_check.feasible && <p className="text-warn">{schedule.deadline_check.message}</p>}
              <Link href={`/lich?muc-tieu=${goalId}`} prefetch={false} className={LINK}>
                Xem lịch
              </Link>
            </>
          ) : (
            <>
              <p>{NO_DATA}: chưa xếp lịch.</p>
              <Link href={`/lich?muc-tieu=${goalId}`} prefetch={false} className={LINK}>
                Xếp lịch
              </Link>
            </>
          )}
        </Card>
        <Card title="Điểm quiz quan sát được">
          {observed?.accuracy_percent != null ? (
            <>
              <p className="text-2xl font-semibold">{formatPercent100(observed.accuracy_percent)}</p>
              <p>
                {observed.correct}/{observed.attempts} lần trả lời đúng
              </p>
            </>
          ) : (
            <p>{observed?.label ?? NO_DATA}</p>
          )}
        </Card>
      </div>
    </section>
  );
}

function Card({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="space-y-2 rounded-lg border bg-card p-4">
      <h3 className="font-medium text-muted-foreground">{title}</h3>
      {children}
    </div>
  );
}

function Row({ name, value }: { name: string; value: React.ReactNode }) {
  return (
    <div className="flex flex-wrap justify-between gap-x-4">
      <dt className="text-muted-foreground">{name}</dt>
      <dd className="ml-auto whitespace-nowrap">{value}</dd>
    </div>
  );
}

function Reviews({ goalId, progress }: { goalId: string; progress: Progress }) {
  if (!progress.path_id) return <p className="text-muted-foreground">{NO_DATA}: chưa có lộ trình.</p>;
  if (!progress.upcoming_reviews.length) return <p className="text-muted-foreground">Không có lượt ôn nào đang chờ.</p>;
  return (
    <ol className="space-y-3">
      {progress.upcoming_reviews.map((r) => (
        <ReviewItem key={r.id} goalId={goalId} review={r} scheduled={progress.schedule !== null} />
      ))}
    </ol>
  );
}

function ReviewItem({ goalId, review: r, scheduled }: { goalId: string; review: UpcomingReview; scheduled: boolean }) {
  return (
    <li className="space-y-2 rounded-lg border bg-card p-4 wrap-anywhere">
      <p className="font-medium">
        {r.date ? formatDay(r.date) : scheduled ? "Chưa nằm trong buổi nào sắp tới" : "Chưa xếp lịch"} · {r.concept_name} · dự kiến {r.minutes} phút
      </p>
      <p>{r.reason}</p>
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
        <Button asChild variant="outline">
          <Link href={`/lo-trinh/${goalId}/${r.position}#on-${r.id}`} prefetch={false} aria-label={`Ôn: ${r.concept_name}`}>
            Ôn
          </Link>
        </Button>
        {r.source && (
          <ChunkLink sourceId={r.source.source_id} chunkId={r.source.chunk_id} label={`Mở đoạn cần ôn: ${r.source.citation}`}>
            {r.source.citation}
          </ChunkLink>
        )}
      </div>
    </li>
  );
}
