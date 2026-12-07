import { CalendarPlus, CircleX, TriangleAlert } from "lucide-react";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { formatMinutes } from "@/lib/format";
import type { StudySession } from "@/lib/api";
import { MissedDialog, type MissedChoice } from "./missed-dialog";

const BADGE = "inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-sm";

export function SessionCard({ goalId, session, busy, stale, onMissed }: {
  goalId: string;
  session: StudySession;
  busy: boolean;
  stale: boolean;
  onMissed: (session: StudySession, choice: MissedChoice) => void;
}) {
  const missed = session.status === "missed";
  const completed = session.status === "completed";
  return (
    <div data-testid="session" className={`space-y-3 rounded-lg border p-3 ${missed ? "bg-muted" : "bg-card"}`}>
      <p className="font-medium">{formatMinutes(session.minutes)}{completed && " · Đã làm bài cuối ngày"}</p>
      {session.makeup && (
        <p className={`${BADGE} bg-info-bg text-info`}>
          <CalendarPlus aria-hidden className="size-4 shrink-0" />
          Buổi bù
        </p>
      )}
      {missed && (
        <p className={`${BADGE} bg-error-bg text-error`}>
          <CircleX aria-hidden className="size-4 shrink-0" />
          Đã lỡ
        </p>
      )}
      {!missed && session.after_deadline && (
        <p className={`${BADGE} bg-warn-bg text-warn`}>
          <TriangleAlert aria-hidden className="size-4 shrink-0" />
          Sau deadline
        </p>
      )}
      <ol className="list-decimal space-y-3 pl-5 marker:text-muted-foreground">
        {session.items.map((item, i) => (
          <li key={i} className="wrap-anywhere">
            <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
              <div className="min-w-0">
                <p className="font-medium">{item.concept_name}</p>
                <p className="text-sm text-muted-foreground">
                  {formatMinutes(item.minutes)}
                  {item.part !== undefined && item.parts !== undefined && item.parts > 1 && ` · phần ${item.part}/${item.parts}`}
                </p>
                {!item.source_id && <p className="text-sm text-muted-foreground">Đoạn nguồn không còn</p>}
              </div>
              {/* Lượt ôn mang mã "on-…", không phải số bước; buổi đã lỡ chỉ là lịch sử. */}
              {typeof item.step === "number" && !missed && !stale && (
                <Button asChild size="sm">
                  <Link
                    href={`/lo-trinh/${goalId}/${item.step}?ngay=${session.date}`}
                    prefetch={false}
                    aria-label={`Vào học: ${item.concept_name}`}
                    className="min-h-11"
                  >
                    Vào học
                  </Link>
                </Button>
              )}
            </div>
          </li>
        ))}
      </ol>
      {!missed && !completed && <MissedDialog session={session} busy={busy} onMissed={(choice) => onMissed(session, choice)} />}
    </div>
  );
}
