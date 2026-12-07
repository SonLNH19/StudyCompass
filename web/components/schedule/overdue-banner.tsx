import { TriangleAlert } from "lucide-react";
import { ConfirmButton } from "@/components/confirm-button";
import type { Schedule } from "@/lib/api";
import { formatDate, formatHours } from "@/lib/format";
import { formatDay } from "@/lib/schedule";

export type OptionName = Schedule["deadline_check"]["options"][number]["option"];

const NAMES: [OptionName, string][] = [
  ["scope", "Đổi phạm vi"],
  ["hours", "Tăng giờ học"],
  ["deadline", "Lùi deadline"],
];

/** Câu mô tả dựng từ số liệu của lựa chọn do API tính. */
function effect(schedule: Schedule, name: OptionName) {
  const option = schedule.deadline_check.options.find((o) => o.option === name);
  switch (option?.option) {
    case "scope":
      return `Giữ: ${option.keep_topics.join(", ")}. Bỏ: ${option.drop_topics.join(", ")}.`;
    case "hours":
      return `Từ ${schedule.minutes_per_week} lên ${option.minutes_per_week} phút (${formatHours(option.hours_per_week)}) mỗi tuần, giữ nguyên ngày học.`;
    case "deadline":
      return `Từ ${formatDate(schedule.deadline)} tới ${formatDay(option.deadline)}.`;
  }
}

export function OverdueBanner({ schedule, busy, onAdjust }: {
  schedule: Schedule;
  busy: boolean;
  onAdjust: (option: OptionName, cause: string) => void;
}) {
  const { shortfall_minutes } = schedule.deadline_check;
  return (
    <section aria-labelledby="qua-han" className="space-y-4 rounded-lg border-2 border-warn bg-warn-bg p-4">
      <div className="text-warn" role="alert">
        <h2 id="qua-han" className="flex items-start gap-2 text-lg font-semibold">
          <TriangleAlert aria-hidden className="mt-1 size-5 shrink-0" />
          Không kịp deadline {formatDate(schedule.deadline)}
        </h2>
        <p>
          Vượt {shortfall_minutes} phút ({formatHours(shortfall_minutes / 60)}) sau deadline. Chọn một cách điều chỉnh:
        </p>
      </div>
      <ul className="grid gap-3 md:grid-cols-3">
        {NAMES.map(([name, label]) => {
          const text = effect(schedule, name);
          return (
            <li key={name} className="flex flex-col gap-3 rounded-lg border bg-card p-4">
              <div className="grow space-y-1 wrap-anywhere">
                <h3 className="font-semibold">{label}</h3>
                <p>{text ?? "Với lịch hiện tại, cách này không giúp kịp deadline."}</p>
              </div>
              {text && (
                <ConfirmButton
                  variant="outline"
                  disabled={busy}
                  title={`${label}?`}
                  description={`${text} Lịch được xếp lại ngay${name === "scope" ? ", lộ trình được dựng lại theo chủ đề còn giữ" : ""}.`}
                  confirm={label}
                  cancel="Để sau"
                  onConfirm={() => onAdjust(name, `${label}: ${text}`)}
                >
                  {label}
                </ConfirmButton>
              )}
            </li>
          );
        })}
      </ul>
    </section>
  );
}
