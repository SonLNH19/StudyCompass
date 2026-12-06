"use client";

import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import { Notice } from "@/components/notice";
import { Button } from "@/components/ui/button";
import { Field, FieldDescription, FieldError, FieldGroup, FieldLabel, FieldLegend, FieldSet } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import type { Goal } from "@/lib/api";
import { ApiError, request } from "@/lib/client-api";
import { GOAL_FIELDS, goalFieldErrors, readGoal, today, validateGoal, WEEKDAYS, type GoalErrors } from "@/lib/goal-form";
import type { GoalLimits } from "@/lib/goal-limits";
import { useTopics } from "./topic-hints";

export function GoalForm({ limits, minDeadline }: { limits: GoalLimits; minDeadline: string }) {
  const router = useRouter();
  const form = useRef<HTMLFormElement>(null);
  const [busy, setBusy] = useState(false);
  const [errors, setErrors] = useState<GoalErrors>({});
  const [failure, setFailure] = useState<string | null>(null);
  const { topics, setTopics, suggest, hints } = useTopics();

  function show(found: GoalErrors) {
    setErrors(found);
    const first = GOAL_FIELDS.find((f) => found[f]);
    if (first) form.current?.querySelector<HTMLElement>(`[name=${first}]`)?.focus();
    return !first;
  }

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    const goal = readGoal(new FormData(event.currentTarget));
    setFailure(null);
    if (!show(validateGoal(goal, limits, today()))) return;
    setBusy(true);
    try {
      const { id } = await request<Goal>("/goals", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(goal),
      });
      // Đang tự tìm tài liệu thì tới màn Tài liệu để theo dõi; xong mới có lộ trình theo ngày.
      router.push(goal.research ? `/tai-lieu?muc-tieu=${id}` : `/lich?muc-tieu=${id}`);
    } catch (error) {
      const { detail, message } = error as ApiError;
      if (show(goalFieldErrors(detail, limits))) setFailure(message);
      setBusy(false);
    }
  }

  /** Thuộc tính nối ô nhập với lời giải thích hoặc lỗi của nó. */
  const field = (name: keyof GoalErrors, help?: string) => ({
    "aria-invalid": !!errors[name],
    "aria-describedby": errors[name] ? `${name}-error` : help,
  });

  return (
    <form ref={form} noValidate onSubmit={submit} aria-busy={busy} className="max-w-2xl">
      <FieldGroup>
        {failure && <Notice kind="error">{failure}</Notice>}
        <Field data-invalid={!!errors.title}>
          <FieldLabel htmlFor="title">Mục tiêu của bạn</FieldLabel>
          <Input id="title" name="title" required autoComplete="off" onBlur={(e) => suggest(e.target.value)} {...field("title", "title-help")} />
          {!errors.title && (
            <FieldDescription id="title-help">Viết bằng lời của bạn, ví dụ: Nắm vững logarit trước kỳ thi. Nhập xong, StudyCompass gợi ý chủ đề bên dưới.</FieldDescription>
          )}
          <FieldError id="title-error">{errors.title}</FieldError>
        </Field>
        <Field data-invalid={!!errors.topics}>
          <FieldLabel htmlFor="topics">Chủ đề cần đạt</FieldLabel>
          <Textarea id="topics" name="topics" required value={topics} onChange={(e) => setTopics(e.target.value)} {...field("topics", "topics-help")} />
          {!errors.topics && (
            <FieldDescription id="topics-help">
              Mỗi dòng một chủ đề, dùng đúng tên khái niệm trong tài liệu. Tối đa {limits.topics.maxItems} chủ đề.
            </FieldDescription>
          )}
          <FieldError id="topics-error">{errors.topics}</FieldError>
          {hints}
        </Field>
        <FieldSet aria-describedby={errors.study_days ? "study_days-error" : undefined}>
          <FieldLegend variant="label">Ngày học trong tuần</FieldLegend>
          <div className="flex flex-wrap gap-2">
            {WEEKDAYS.map((name, i) => (
              <label
                key={name}
                className="flex min-h-11 cursor-pointer items-center gap-2 rounded-lg border border-input bg-card px-3 has-checked:border-primary has-checked:bg-muted"
              >
                <input
                  type="checkbox"
                  name="study_days"
                  value={i + 1}
                  aria-invalid={!!errors.study_days}
                  className="size-5 accent-primary"
                />
                {name}
              </label>
            ))}
          </div>
          <FieldError id="study_days-error">{errors.study_days}</FieldError>
        </FieldSet>
        <Field data-invalid={!!errors.hours_per_week}>
          <FieldLabel htmlFor="hours_per_week">Số giờ học mỗi tuần</FieldLabel>
          <Input
            id="hours_per_week"
            name="hours_per_week"
            type="number"
            inputMode="decimal"
            step="any"
            min={0}
            max={limits.hours_per_week.maximum}
            required
            {...field("hours_per_week")}
          />
          <FieldError id="hours_per_week-error">{errors.hours_per_week}</FieldError>
        </Field>
        <Field data-invalid={!!errors.deadline}>
          <FieldLabel htmlFor="deadline">Deadline</FieldLabel>
          <Input id="deadline" name="deadline" type="date" min={minDeadline} required {...field("deadline")} />
          <FieldError id="deadline-error">{errors.deadline}</FieldError>
        </Field>
        <Field orientation="horizontal">
          <input
            id="research"
            name="research"
            type="checkbox"
            defaultChecked
            aria-describedby="research-help"
            className="mt-1 size-5 shrink-0 accent-primary"
          />
          <div className="space-y-1">
            <FieldLabel htmlFor="research">Tự tìm tài liệu trên web cho mục tiêu này</FieldLabel>
            <FieldDescription id="research-help">
              StudyCompass tìm trang giải thích các chủ đề, lưu thành tài liệu, trích khái niệm và dựng lộ trình. Việc này
              gọi model nên tốn phí OpenAI. Bạn vẫn tải thêm tài liệu của mình được.
            </FieldDescription>
          </div>
        </Field>
        <Button type="submit" aria-disabled={busy} className="sm:self-start">
          {busy ? "Đang lưu…" : "Tạo mục tiêu"}
        </Button>
        {/* Nằm ngoài nút: role="status" bên trong làm nút mất tên. */}
        <span role="status" className="sr-only">
          {busy ? "Đang lưu…" : ""}
        </span>
      </FieldGroup>
    </form>
  );
}
