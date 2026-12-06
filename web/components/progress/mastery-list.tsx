import Link from "next/link";
import { CircleCheck, CircleDashed, CircleDot } from "lucide-react";
import type { Progress } from "@/lib/api";
import { formatPercent, formatPercent100 } from "@/lib/format";
import { Bar } from "./bar";

type Step = Progress["steps"][number];

const STATUS: Record<Step["status"], { style: string; Icon: typeof CircleCheck }> = {
  "Chưa làm bài": { style: "bg-neutral-bg text-neutral", Icon: CircleDashed },
  "Đang học": { style: "bg-info-bg text-info", Icon: CircleDot },
  "Đã nắm": { style: "bg-success-bg text-success", Icon: CircleCheck },
};

/** Ước tính của mô hình và điểm quiz quan sát được ghi riêng; chưa có lần trả lời thì không vẽ thanh. */
export function MasteryList({ goalId, steps }: { goalId: string; steps: Step[] }) {
  return (
    <ol className="space-y-3">
      {steps.map(({ position, concept, status, estimated_mastery: mastery, observed }) => {
        const { style, Icon } = STATUS[status];
        return (
          <li key={position} className="space-y-2 rounded-lg border bg-card p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="min-w-0 wrap-anywhere">
                <Link
                  href={`/lo-trinh/${goalId}/${position}`}
                  prefetch={false}
                  className="inline-flex min-h-11 items-center font-semibold text-primary underline underline-offset-4"
                >
                  {position}. {concept.name}
                </Link>
              </h3>
              <span className={`inline-flex shrink-0 items-center gap-1.5 rounded-md px-2 py-1 text-sm font-medium ${style}`}>
                <Icon aria-hidden className="size-4" />
                {status}
              </span>
            </div>
            {mastery.value !== null ? (
              <>
                <Bar share={mastery.value} />
                <p>
                  Mức nắm vững ước tính: {formatPercent(mastery.value)}, {mastery.label.toLowerCase()}
                </p>
              </>
            ) : (
              <p>Mức nắm vững ước tính: Chưa đủ dữ liệu ({mastery.label.toLowerCase()})</p>
            )}
            <p className="text-sm text-muted-foreground">
              Điểm quiz quan sát được:{" "}
              {observed.accuracy_percent !== null
                ? `${formatPercent100(observed.accuracy_percent)} (${observed.correct}/${observed.attempts} lần trả lời đúng)`
                : (observed.label ?? "Chưa đủ dữ liệu")}
            </p>
          </li>
        );
      })}
    </ol>
  );
}
