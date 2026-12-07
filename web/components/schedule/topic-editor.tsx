"use client";

import { useEffect, useState } from "react";
import { useTopics } from "@/components/goals/topic-hints";
import { Notice } from "@/components/notice";
import { Button } from "@/components/ui/button";
import { Field, FieldDescription, FieldError, FieldLabel } from "@/components/ui/field";
import { Textarea } from "@/components/ui/textarea";
import type { Goal } from "@/lib/api";
import { ApiError, request } from "@/lib/client-api";
import { goalFieldErrors, today, validateGoal } from "@/lib/goal-form";
import { GOAL_LIMITS } from "@/lib/goal-limits";

/** Chọn lại chủ đề khi lộ trình chưa có bước nào. Lưu thì API cập nhật mục tiêu và dựng lại lộ trình. */
export function TopicEditor({ goal, onSaved }: { goal: Goal; onSaved: () => void }) {
  const { topics, setTopics, lines, suggest, hints } = useTopics(goal.topics.join("\n"));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [failure, setFailure] = useState<string | null>(null);

  // Gợi ý theo tiêu đề mục tiêu ngay khi mở; mỗi tiêu đề chỉ hỏi một lần.
  useEffect(() => {
    suggest(goal.title);
  }, [goal.title]); // eslint-disable-line react-hooks/exhaustive-deps

  async function save(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    setFailure(null);
    // Chỉ kiểm tra ô chủ đề, theo cùng giới hạn với form tạo mục tiêu.
    const invalid = validateGoal({ ...goal, topics: lines, research: false }, GOAL_LIMITS, today()).topics;
    setError(invalid ?? null);
    if (invalid) return;
    setBusy(true);
    try {
      await request<Goal>(`/goals/${goal.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ topics: lines }),
      });
      onSaved();
    } catch (e) {
      const { detail, message } = e as ApiError;
      const field = goalFieldErrors(detail, GOAL_LIMITS).topics;
      if (field) setError(field);
      else setFailure(message);
    }
    setBusy(false);
  }

  return (
    <form onSubmit={save} noValidate aria-busy={busy} className="space-y-4 rounded-xl border bg-card p-4 sm:p-6">
      <h2 className="text-lg font-semibold">Chọn lại chủ đề cần đạt</h2>
      {failure && <Notice kind="error">{failure}</Notice>}
      <Field data-invalid={!!error}>
        <FieldLabel htmlFor="sua-chu-de">Chủ đề cần đạt</FieldLabel>
        <Textarea
          id="sua-chu-de"
          value={topics}
          onChange={(e) => setTopics(e.target.value)}
          aria-invalid={!!error}
          aria-describedby={error ? "sua-chu-de-error" : "sua-chu-de-help"}
        />
        {!error && (
          <FieldDescription id="sua-chu-de-help">
            Mỗi dòng một chủ đề. Chọn từ khái niệm trong tài liệu của bạn để lộ trình có bước học.
          </FieldDescription>
        )}
        <FieldError id="sua-chu-de-error">{error}</FieldError>
        {hints}
      </Field>
      <Button type="submit" aria-disabled={busy}>
        {busy ? "Đang lưu…" : "Lưu chủ đề và dựng lại lộ trình"}
      </Button>
      {/* Nằm ngoài nút: role="status" bên trong làm nút mất tên. */}
      <span role="status" className="sr-only">
        {busy ? "Đang lưu…" : ""}
      </span>
    </form>
  );
}
