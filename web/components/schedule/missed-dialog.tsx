"use client";

import { useState } from "react";
import { ListSkeleton } from "@/components/list-skeleton";
import { Notice } from "@/components/notice";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import type { MissedIn, MissedOptions, StudySession } from "@/lib/api";
import { formatDate } from "@/lib/format";
import { formatDay } from "@/lib/schedule";
import { never, useApi } from "@/lib/use-api";

export type MissedChoice = { body: MissedIn; cause: string };
type Pick = (choice: MissedChoice) => void;
type Longer = Extract<MissedOptions["options"][number], { option: "longer" }>;
type Extra = Extract<MissedOptions["options"][number], { option: "extra" }>;

/** Nút "Lỡ buổi này": hỏi người học muốn bù bằng cách nào rồi mới đánh dấu. */
export function MissedDialog({ session, busy, onMissed }: { session: StudySession; busy: boolean; onMissed: Pick }) {
  return (
    <AlertDialog>
      <AlertDialogTrigger asChild>
        <Button
          variant="outline"
          className="h-auto w-full px-2 text-sm whitespace-normal"
          disabled={busy}
          aria-label={`Lỡ buổi này: ${formatDay(session.date)}`}
        >
          Lỡ buổi này
        </Button>
      </AlertDialogTrigger>
      <AlertDialogContent>
        <AlertDialogTitle>Lỡ buổi {formatDay(session.date)}?</AlertDialogTitle>
        <AlertDialogDescription>
          Bạn muốn bù {session.minutes} phút của buổi này thế nào? Không hoàn tác được.
        </AlertDialogDescription>
        {/* Chỉ gắn khi hộp mở, nên mỗi lần mở đều tính lại theo lịch mới nhất. */}
        <Choices sessionId={session.id} onPick={onMissed} />
        <AlertDialogFooter>
          <AlertDialogCancel>Giữ buổi này</AlertDialogCancel>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}

function Choices({ sessionId, onPick }: { sessionId: string; onPick: Pick }) {
  const { data, error, reload } = useApi<MissedOptions>(`/sessions/${sessionId}/missed`, never);
  if (error && !data)
    return (
      <Notice kind="error">
        <p>{error.message}</p>
        <Button variant="outline" className="text-foreground" onClick={reload}>
          Thử lại
        </Button>
      </Notice>
    );
  if (!data) return <ListSkeleton label="Đang tính các cách bù…" />;
  const longer = data.options.find((o): o is Longer => o.option === "longer");
  const extra = data.options.find((o): o is Extra => o.option === "extra");
  return (
    <div className="space-y-3">
      <section aria-labelledby="tang-thoi-gian" className="space-y-3 rounded-lg border p-4">
        <h3 id="tang-thoi-gian" className="font-semibold">
          Tăng thời gian các buổi còn lại
        </h3>
        {longer ? (
          <LongerChoice data={data} option={longer} onPick={onPick} />
        ) : (
          <p>
            {data.remaining === 0
              ? "Không còn buổi nào sau buổi này để kéo dài."
              : `Kéo dài các buổi còn lại vẫn không học xong trước ngày ${formatDate(data.planned_end)} như dự kiến.`}
          </p>
        )}
      </section>
      <section aria-labelledby="buoi-bu" className="space-y-3 rounded-lg border p-4">
        <h3 id="buoi-bu" className="font-semibold">
          Thêm một buổi bù
        </h3>
        {extra ? <ExtraChoice option={extra} onPick={onPick} /> : <p>Không còn ngày trống nào để bù trong ngân sách của bạn.</p>}
      </section>
    </div>
  );
}

function Late({ meetsDeadline }: { meetsDeadline: boolean }) {
  return meetsDeadline ? null : <p className="text-sm text-warn">Vẫn muộn hơn deadline của mục tiêu.</p>;
}

function LongerChoice({ data, option, onPick }: { data: MissedOptions; option: Longer; onPick: Pick }) {
  const grows = option.minutes_per_week > data.minutes_per_week;
  return (
    <>
      <p>
        {grows
          ? `Mỗi buổi tối đa ${data.minutes_per_study_day} → ${option.minutes_per_study_day} phút, mỗi tuần ${data.minutes_per_week} → ${option.minutes_per_week} phút.`
          : "Các buổi còn lại đủ chỗ cho phần việc này, không cần tăng ngân sách tuần."}{" "}
        {data.remaining} buổi còn lại được xếp lại, học xong ngày {formatDate(option.ends_on)}.
      </p>
      <Late meetsDeadline={option.meets_deadline} />
      <AlertDialogAction onClick={() => onPick({ body: { option: "longer" }, cause: "Đã tăng thời gian các buổi còn lại." })}>
        Tăng thời gian
      </AlertDialogAction>
    </>
  );
}

function ExtraChoice({ option, onPick }: { option: Extra; onPick: Pick }) {
  const [day, setDay] = useState(option.days[0].day);
  const chosen = option.days.find((d) => d.day === day) ?? option.days[0];
  return (
    <>
      <label className="flex flex-col gap-1 text-sm font-medium">
        Ngày bù
        <select
          className="h-11 w-full min-w-0 rounded-lg border border-input bg-card px-3 text-base font-normal"
          value={chosen.day}
          onChange={(e) => setDay(e.target.value)}
        >
          {option.days.map((d) => (
            <option key={d.day} value={d.day}>
              {formatDay(d.day)}
              {d.at_end ? " (cuối lịch)" : ""}
            </option>
          ))}
        </select>
      </label>
      <p>
        {chosen.at_end
          ? `Dồn phần việc về cuối lịch, trong các ngày học sẵn có; học xong ngày ${formatDate(chosen.ends_on)}.`
          : `Buổi bù ${chosen.minutes} phút, ngoài các ngày học thường lệ; học xong ngày ${formatDate(chosen.ends_on)}. Ngân sách tuần giữ nguyên.`}
      </p>
      <Late meetsDeadline={chosen.meets_deadline} />
      <AlertDialogAction
        onClick={() =>
          onPick({
            body: { option: "extra", day: chosen.day },
            cause: chosen.at_end ? "Đã dồn phần việc về cuối lịch." : `Đã thêm buổi bù ${formatDay(chosen.day)}.`,
          })
        }
      >
        Thêm buổi bù
      </AlertDialogAction>
    </>
  );
}
