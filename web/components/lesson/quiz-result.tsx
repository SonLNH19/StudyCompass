import Link from "next/link";
import { Button } from "@/components/ui/button";
import type { Attempt } from "@/lib/api";
import { formatPercent } from "@/lib/format";

type Props = {
  attempts: Attempt[];
  total: number;
  onOpenNewSource: () => void;
  onRestart: () => void;
};

/** Kết quả tới lúc này, lý do lộ trình đổi và bước tiếp theo, đều lấy từ phản hồi của API. */
export function QuizResult({ attempts, total, onOpenNewSource, onRestart }: Props) {
  const [first, last] = [attempts[0], attempts[attempts.length - 1]];
  const finished = attempts.length === total;
  const adjustments = attempts.flatMap((a) => a.adjustments);
  const switched = attempts.map((a) => a.decision.switched_source).findLast(Boolean);
  const { next_action: next, mastery, observed } = last;
  const here = next.position === last.position;

  return (
    <section aria-labelledby="ket-qua" className="animate-in space-y-5 rounded-lg border-2 border-primary bg-card p-4 duration-200 fade-in-0 wrap-anywhere sm:p-6">
      <h2 id="ket-qua" className="text-xl font-semibold">
        {finished ? "Kết quả bài" : "Kết quả tới lúc này"}
      </h2>
      <div className="space-y-1">
        <p role="status">
          Đã trả lời {attempts.length}/{total} câu, đúng {attempts.filter((a) => a.result.correct).length} câu.
        </p>
        <p>
          Mức nắm vững “{last.concept.name}” (ước tính): {formatPercent(first.mastery.estimated_before)} →{" "}
          {formatPercent(mastery.estimated_after)}, {mastery.label.toLowerCase()}.
        </p>
        <p>
          Điểm quan sát được: {observed.accuracy_percent.toLocaleString("vi-VN")}% ({observed.correct}/{observed.attempts} lần trả lời đúng).
        </p>
        <details className="text-sm text-muted-foreground">
          <summary className="min-h-11 cursor-pointer py-3">Cách tính</summary>
          <p>{mastery.note}</p>
          <p>{observed.note}</p>
        </details>
      </div>

      <div className="space-y-2">
        <h3 className="font-semibold">Thay đổi của lộ trình</h3>
        {adjustments.length === 0 ? (
          <p>Lộ trình không thêm gì sau các câu này.</p>
        ) : (
          <ul className="list-disc space-y-2 pl-5">
            {adjustments.map((a, i) => (
              <li key={i}>
                {a.reason}
                {a.minutes > 0 && ` (${a.minutes} phút)`}
              </li>
            ))}
          </ul>
        )}
        {attempts.some((a) => a.schedule_recomputed) && (
          <p>
            Lịch đã được xếp lại.{" "}
            <Link href={`/lich?muc-tieu=${last.goal_id}`} prefetch={false} className="inline-flex min-h-11 items-center text-primary underline underline-offset-4">
              Xem lịch
            </Link>
          </p>
        )}
      </div>

      <div className="space-y-3">
        <h3 className="font-semibold">Bước tiếp theo</h3>
        <p>{next.message}</p>
        {/* Lời của lần trả lời cuối, trừ khi nó chỉ lặp lại lý do hoặc bước tiếp theo ở trên. */}
        {!adjustments.length && !last.decision.message.includes(next.message) && <p>{last.decision.message}</p>}
        <div className="flex flex-wrap gap-3">
          {switched ? (
            <Button onClick={onOpenNewSource}>Mở nguồn mới: {switched.citation}</Button>
          ) : here && next.review_id ? (
            <Button asChild>
              <a href={`#on-${next.review_id}`}>Ôn ngay</a>
            </Button>
          ) : !here && next.position !== null ? (
            <Button asChild>
              <Link href={`/lo-trinh/${last.goal_id}/${next.position}`} prefetch={false}>
                Sang bước {next.position}
              </Link>
            </Button>
          ) : next.action === "done" ? (
            <Button asChild>
              <Link href={`/lich?muc-tieu=${last.goal_id}`} prefetch={false}>
                Xem lịch học
              </Link>
            </Button>
          ) : null}
          {finished && (
            <Button variant="outline" onClick={onRestart}>
              Làm lại bài
            </Button>
          )}
        </div>
      </div>
    </section>
  );
}
