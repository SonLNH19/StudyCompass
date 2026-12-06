"use client";

import { useEffect, useRef, useState } from "react";
import { CircleCheck, CircleX } from "lucide-react";
import { Citation } from "@/components/citation";
import { Notice } from "@/components/notice";
import { MathText } from "@/components/passage-text";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import type { Attempt, Question } from "@/lib/api";
import { attemptBody, settleAttempt } from "@/lib/attempts";
import { ApiError, request } from "@/lib/client-api";
import { TipCard } from "./tip-card";

type Props = { goalId: string; position: number; number: number; question: Question; onAnswered: (attempt: Attempt) => void };

const APPEAR = "animate-in fade-in-0 duration-200";

export function QuestionCard({ goalId, position, number, question, onAnswered }: Props) {
  const [choice, setChoice] = useState<number | null>(null);
  const [text, setText] = useState("");
  const [sending, setSending] = useState(false);
  const [failure, setFailure] = useState<string | null>(null);
  const [attempt, setAttempt] = useState<Attempt | null>(null);
  // state đổi sau khi vẽ lại, nên cú bấm thứ hai trong cùng nhịp chỉ ref mới chặn được.
  const lock = useRef(false);
  const verdict = useRef<HTMLParagraphElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  const isChoice = question.kind === "multiple_choice";
  const frozen = sending || attempt !== null;
  const id = `cau-${question.id}`;

  useEffect(() => {
    if (attempt) verdict.current?.focus();
  }, [attempt]);
  useEffect(() => {
    if (failure) button.current?.focus();
  }, [failure]);

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    if (lock.current) return;
    if (isChoice ? choice === null : !text.trim()) {
      setFailure(isChoice ? "Hãy chọn một đáp án." : "Hãy nhập câu trả lời.");
      return;
    }
    lock.current = true;
    setSending(true);
    setFailure(null);
    try {
      const body = attemptBody({ question_id: question.id, ...(isChoice ? { choice } : { answer: text.trim() }) });
      const result = await request<Attempt>(`/goals/${goalId}/steps/${position}/attempts`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      settleAttempt(question.id);
      setAttempt(result);
      onAnswered(result);
    } catch (e) {
      const error = e as ApiError;
      // Máy chủ từ chối hẳn thì lần sau dùng khóa mới; chưa rõ kết quả thì giữ khóa để không bị tính hai lần.
      if (error.status >= 400 && error.status < 500 && error.status !== 401) settleAttempt(question.id);
      setFailure(error.message);
      lock.current = false;
    }
    setSending(false);
  }

  const result = attempt?.result;
  const chosenWrong = result && !result.correct ? choice : null;
  const heading = result && (
    <p
      ref={verdict}
      tabIndex={-1}
      className={`flex items-start gap-2 font-semibold wrap-anywhere ${result.correct ? "text-success" : "text-error"}`}
    >
      {result.correct ? <CircleCheck aria-hidden className="mt-1 size-5 shrink-0" /> : <CircleX aria-hidden className="mt-1 size-5 shrink-0" />}
      <span className="min-w-0">{result.message}</span>
    </p>
  );

  return (
    <form onSubmit={submit} noValidate aria-busy={sending} className="space-y-4 rounded-lg border bg-card p-4 sm:p-6">
      <fieldset className="min-w-0 space-y-4">
        <legend className="max-w-[65ch] text-lg leading-[1.6] font-semibold wrap-anywhere">
          Câu {number}. <MathText text={question.question} />
        </legend>
        {isChoice ? (
          <ul className="space-y-2">
            {question.options.map((option, i) => {
              const right = result && option === result.correct_answer;
              const wrong = chosenWrong === i;
              return (
                <li key={i} className="space-y-3">
                  <label
                    className={`flex min-h-11 items-start gap-3 rounded-lg border px-3 py-2.5 text-lg leading-[1.5] transition-colors duration-150 ${
                      right ? "border-success bg-success-bg" : wrong ? "border-error bg-error-bg" : "border-input has-checked:border-primary has-checked:bg-muted"
                    } ${frozen ? "" : "cursor-pointer hover:bg-muted"}`}
                  >
                    <input
                      type="radio"
                      name={id}
                      value={i}
                      checked={choice === i}
                      disabled={frozen}
                      onChange={() => setChoice(i)}
                      className="mt-1 size-5 shrink-0 accent-primary"
                    />
                    <span className="min-w-0 wrap-anywhere">
                      <MathText text={option} />
                      {right && <span className="block text-sm font-medium text-success">Đáp án đúng</span>}
                      {wrong && <span className="block text-sm font-medium text-error">Bạn đã chọn</span>}
                    </span>
                  </label>
                  {wrong && result && (
                    <div className={`space-y-3 pl-4 ${APPEAR}`}>
                      {heading}
                      {result.misconception?.why_wrong && <p className="max-w-[65ch] wrap-anywhere"><MathText text={result.misconception.why_wrong} /></p>}
                      {result.tip && <TipCard tip={result.tip} title="Phân biệt ngay chỗ vừa nhầm" />}
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
        ) : question.kind === "fill_blank" ? (
          <label className="block space-y-1">
            <span className="text-sm font-medium">Điền vào chỗ trống</span>
            <Input className="text-lg" value={text} maxLength={2000} disabled={frozen} autoComplete="off" onChange={(e) => setText(e.target.value)} />
          </label>
        ) : (
          <label className="block space-y-1">
            <span className="text-sm font-medium">
              Trả lời ngắn{question.points ? `, cần đủ ${question.points} ý` : ""}
            </span>
            <Textarea className="text-lg" value={text} maxLength={2000} disabled={frozen} onChange={(e) => setText(e.target.value)} />
          </label>
        )}
      </fieldset>
      {failure && <Notice kind="error">{failure}</Notice>}
      {!attempt && (
        <Button ref={button} type="submit" disabled={sending}>
          {sending ? "Đang gửi…" : "Trả lời"}
        </Button>
      )}
      <span role="status" className="sr-only">
        {sending ? "Đang gửi câu trả lời…" : ""}
      </span>
      {result && (
        <div className={`space-y-4 ${APPEAR}`}>
          {chosenWrong === null && heading}
          {!isChoice && !result.correct && question.kind === "fill_blank" && (
            <p className="wrap-anywhere">
              Đáp án: <strong><MathText text={result.correct_answer} /></strong>
            </p>
          )}
          {result.explanation_verified && <p className="max-w-[65ch] leading-[1.7] wrap-anywhere"><MathText text={result.explanation} /></p>}
          {result.points_met || result.points_missing ? (
            <>
              <Points title="Ý đã đạt" points={result.points_met} />
              <Points title="Ý còn thiếu" points={result.points_missing} />
            </>
          ) : (
            <div className="space-y-2">
              <p className="text-sm font-medium">Có căn cứ trong tài liệu</p>
              <Citation quote={result.quote} citation={result.citation} />
            </div>
          )}
          {attempt.duplicate && (
            <p className="text-sm text-muted-foreground">Câu trả lời này đã được ghi từ lần gửi trước, không tính thêm.</p>
          )}
        </div>
      )}
    </form>
  );
}

function Points({ title, points }: { title: string; points: Attempt["result"]["points_met"] }) {
  if (!points?.length) return null;
  return (
    <div className="space-y-2">
      <p className="font-medium">{title}</p>
      <ul className="space-y-3">
        {points.map((p, i) => (
          <li key={i} className="space-y-1">
            <p className="wrap-anywhere"><MathText text={p.point} /></p>
            <Citation quote={p.quote} citation={p.citation} />
          </li>
        ))}
      </ul>
    </div>
  );
}
