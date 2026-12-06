"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { Citation } from "@/components/citation";
import { MathText } from "@/components/passage-text";
import { ListSkeleton } from "@/components/list-skeleton";
import { TipCard } from "@/components/lesson/tip-card";
import { Notice } from "@/components/notice";
import { ChunkLink } from "@/components/path/evidence";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import type { Assessment, AssessmentIn, AssessmentResult } from "@/lib/api";
import { ApiError, request } from "@/lib/client-api";
import { formatDay } from "@/lib/schedule";
import { useApi } from "@/lib/use-api";

const waiting = (view: Assessment) => view.preparation.some((item) => item.status === "generating");
const preparationLabel = {
  not_generated: "Chưa tạo câu hỏi",
  generating: "Đang kiểm chứng câu hỏi…",
  error: "Tạo câu hỏi gặp lỗi",
  insufficient: "Chưa có câu hỏi đủ căn cứ",
};

function scheduleLink(goalId: string, day?: string | null) {
  return `/lich?muc-tieu=${goalId}${day ? `&ngay=${day}#ngay-${day}` : ""}`;
}

export function AssessmentScreen({ goalId, slot }: { goalId: string; slot: string }) {
  const final = slot === "final";
  const base = `/goals/${goalId}/assessments/${slot}`;
  const { data, error, reload } = useApi<Assessment>(base, waiting);
  const [started, setStarted] = useState(false);
  const [latest, setLatest] = useState<AssessmentResult | null>(null);
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState<string | null>(null);
  const resultHeading = useRef<HTMLHeadingElement>(null);
  const result = latest ?? data?.result;
  const nextDay = data?.next_day === slot ? null : data?.next_day;
  const canPrepare = data?.preparation.some((p) => p.status === "not_generated" || p.status === "error");
  useEffect(() => { if (latest) resultHeading.current?.focus(); }, [latest]);

  async function prepare() {
    if (busy || !data) return;
    setBusy(true);
    setFailure(null);
    try {
      for (const item of data.preparation.filter((p) => p.status === "not_generated" || p.status === "error")) {
        await request(`/goals/${goalId}/steps/${item.step}/lesson`, { method: "POST" });
      }
    } catch (e) {
      setFailure((e as ApiError).message);
    } finally {
      reload();
      setBusy(false);
    }
  }

  return (
    <article className="mx-auto max-w-3xl space-y-6">
      <Link href={scheduleLink(goalId, final ? null : slot)} className="inline-flex min-h-11 items-center text-primary underline underline-offset-4">
        Về lịch học
      </Link>
      <header className="space-y-2">
        <h1 className="text-2xl font-semibold">{final ? "Kiểm tra tổng kết" : "Kiểm tra cuối ngày"}</h1>
        {!final && <p className="text-muted-foreground">{formatDay(slot)}</p>}
      </header>
      {!data && !error && <ListSkeleton label="Đang tải bài kiểm tra…" />}
      {error && <Notice kind="error"><p>{error.message}</p><Button variant="outline" onClick={reload}>Thử lại</Button></Notice>}
      {failure && <Notice kind="error">{failure}</Notice>}
      {result && !started && <Result result={result} goalId={goalId} final={final} heading={resultHeading} />}
      {data?.status === "blocked" && (
        <Notice kind="warn">
          <p>{data.message}</p>
          <Link className="inline-flex min-h-11 items-center underline underline-offset-4" href={scheduleLink(goalId, nextDay)}>
            {nextDay ? `Về lịch ngày ${formatDay(nextDay)}` : "Mở lịch học"}
          </Link>
          {!nextDay && <Link className="inline-flex min-h-11 items-center" href={`/tai-lieu?muc-tieu=${goalId}#con-thieu`}>Xem phần tài liệu còn thiếu</Link>}
        </Notice>
      )}
      {data?.status === "preparing" && (
        <section className="space-y-4 rounded-xl border bg-card p-4 sm:p-6">
          <h2 className="text-lg font-semibold">Chuẩn bị câu hỏi</h2>
          <p>{data.message}</p>
          <ul className="divide-y">
            {data.preparation.map((item) => (
              <li key={item.step} className="flex flex-wrap items-center justify-between gap-x-4 py-2">
                <Link className="inline-flex min-h-11 items-center font-medium text-primary underline underline-offset-4" href={`/lo-trinh/${goalId}/${item.step}`}>
                  {item.concept_name}
                </Link>
                <span className="text-sm text-muted-foreground">{preparationLabel[item.status]}</span>
              </li>
            ))}
          </ul>
          {canPrepare && <Button disabled={busy} onClick={prepare}>{busy ? "Đang yêu cầu tạo câu hỏi…" : "Tạo câu hỏi từ tài liệu"}</Button>}
          {data.preparation.some((item) => item.status === "insufficient") && (
            <p>Ở bước học, chọn “Chưa hiểu” để thử đoạn nguồn khác hoặc <Link href="/tai-lieu" className="text-primary underline">bổ sung tài liệu</Link>.</p>
          )}
        </section>
      )}
      {data?.status === "ready" && (final || !latest) && (
        started ? (
          <AssessmentForm
            key={`${data.path_id}:${data.questions.map((q) => q.id).join(",")}`}
            base={base}
            data={data}
            onDone={(graded) => { setLatest(graded); setStarted(false); reload(); }}
            onReload={() => { setStarted(false); reload(); }}
          />
        ) : (
          <section className="space-y-3 rounded-xl border bg-card p-4 sm:p-6">
            <p>{data.questions.length} câu · {final ? "Toàn bộ khái niệm trong lộ trình" : "Chỉ các khái niệm trong ngày này"}</p>
            <p className="text-sm text-muted-foreground">
              {final ? "Đáp án và phần cần ôn sẽ hiện sau khi nộp bài." : "Sau khi học xong nội dung của ngày, làm bài để kiểm tra lại những gì bạn nhớ."}
            </p>
            <Button onClick={() => setStarted(true)}>{result ? "Làm lại bài tổng kết" : "Bắt đầu làm bài"}</Button>
          </section>
        )
      )}
      {result && !started && !final && (
        <div className="flex flex-wrap gap-3">
          {nextDay && <Button asChild><Link href={scheduleLink(goalId, nextDay)}>Xem ngày học tiếp theo</Link></Button>}
          <Button asChild variant={nextDay ? "outline" : "default"}><Link href={`/lich/${goalId}/final`}>Xem bài tổng kết</Link></Button>
        </div>
      )}
    </article>
  );
}

type Answers = AssessmentIn["answers"];

function AssessmentForm({ base, data, onDone, onReload }: {
  base: string;
  data: Assessment;
  onDone: (result: AssessmentResult) => void;
  onReload: () => void;
}) {
  const [answers, setAnswers] = useState<Record<string, number | string>>({});
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<ApiError | null>(null);
  const [pending, setPending] = useState<AssessmentIn | null>(null);
  const lock = useRef(false);
  const count = data.questions.filter((q) => typeof answers[q.id] === "number" || String(answers[q.id] ?? "").trim()).length;

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    if (lock.current || count !== data.questions.length) return;
    lock.current = true;
    setSending(true);
    setError(null);
    const entries: Answers = data.questions.map((q) => {
      const answer = answers[q.id];
      return typeof answer === "number" ? { question_id: q.id, choice: answer } : { question_id: q.id, answer: answer.trim() };
    });
    const body = pending ?? { id: crypto.randomUUID(), path_id: data.path_id, answers: entries };
    setPending(body);
    try {
      onDone(await request<AssessmentResult>(base, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      }));
    } catch (e) {
      const failure = e as ApiError;
      if (failure.status >= 400 && failure.status < 500) setPending(null);
      setError(failure);
      lock.current = false;
    } finally {
      setSending(false);
    }
  }

  return (
    <form onSubmit={submit} aria-busy={sending} className="space-y-5">
      {data.questions.map((q, i) => (
        <fieldset key={q.id} disabled={sending || pending !== null} className="min-w-0 space-y-3 rounded-xl border bg-card p-4 sm:p-6">
          <legend className="px-1 text-sm font-medium text-muted-foreground">Câu {i + 1}</legend>
          <p id={`hoi-${q.id}`} className="font-medium wrap-anywhere"><MathText text={q.question} /></p>
          {q.kind === "multiple_choice" ? q.options.map((choice, index) => (
            <label key={index} className="flex cursor-pointer items-start gap-3 rounded-lg border p-3 has-checked:border-primary">
              <input className="mt-1 accent-primary" type="radio" name={q.id} checked={answers[q.id] === index}
                onChange={() => setAnswers((old) => ({ ...old, [q.id]: index }))} />
              <span className="wrap-anywhere"><MathText text={choice} /></span>
            </label>
          )) : (
            <Textarea aria-labelledby={`hoi-${q.id}`} placeholder={q.points ? `Trả lời đủ ${q.points} ý` : "Nhập câu trả lời"} maxLength={2000}
              value={String(answers[q.id] ?? "")} onChange={(e) => setAnswers((old) => ({ ...old, [q.id]: e.target.value }))} />
          )}
        </fieldset>
      ))}
      {error && <Notice kind="error"><p>{error.message}</p>{error.status === 409 && <Button type="button" variant="outline" onClick={onReload}>Tải lại bài</Button>}</Notice>}
      <div className="flex flex-wrap items-center gap-4 rounded-xl border bg-card p-4">
        <Button type="submit" disabled={sending || count !== data.questions.length}>{sending ? "Đang chấm bài…" : "Nộp bài"}</Button>
        <span role="status" className="text-sm text-muted-foreground">Đã trả lời {count}/{data.questions.length} câu</span>
      </div>
    </form>
  );
}

function Result({ result, goalId, final, heading }: {
  result: AssessmentResult;
  goalId: string;
  final: boolean;
  heading: React.Ref<HTMLHeadingElement>;
}) {
  const weak = result.marks.filter((mark) => !mark.result.correct).sort((a, b) => a.result.score - b.result.score);
  return (
    <section className="space-y-5">
      <div className="space-y-3 rounded-xl border border-primary bg-card p-5">
        <h2 ref={heading} tabIndex={-1} className="text-xl font-semibold">{final ? "Kết quả tổng kết" : "Kết quả cuối ngày"}</h2>
        <p role="status" className="text-2xl font-semibold">{result.score_percent.toLocaleString("vi-VN")}%</p>
        <p>{result.correct}/{result.marks.length} câu đúng hoàn toàn. Điểm bài là trung bình điểm các câu, gồm cả điểm từng ý tự luận.</p>
        {weak.length === 0 ? <p>Bạn trả lời đúng tất cả câu hỏi trong bài này.</p> : (
          <>
            <h3 className="mt-4 font-semibold">Phần cần ôn lại</h3>
            <ul className="list-disc space-y-1 pl-5">
              {weak.map((mark) => (
                <li key={mark.question.id}>
                  <a className="inline-flex min-h-11 items-center text-primary underline underline-offset-4" href={`#cau-${mark.question.id}`}>{mark.question.concept_name}</a>
                </li>
              ))}
            </ul>
          </>
        )}
      </div>
      {result.marks.map(({ question, answer, result: marked, chunk_id, source_id, review_reasons }, index) => (
        <details id={`cau-${question.id}`} open={!marked.correct} key={question.id} className="space-y-3 rounded-xl border bg-card p-4 sm:p-5">
          <summary className="min-h-11 cursor-pointer font-semibold">Câu {index + 1} · {question.concept_name} · {marked.correct ? "Đúng" : "Cần ôn"}</summary>
          <p className="font-medium wrap-anywhere"><MathText text={question.question} /></p>
          <p className="wrap-anywhere">Bạn trả lời {answer.choice == null ? answer.answer : <MathText text={question.options[answer.choice]} />}</p>
          <p className="wrap-anywhere">{marked.message}</p>
          {question.kind !== "short_answer" && !marked.correct && <p className="wrap-anywhere">Đáp án đúng là <strong><MathText text={marked.correct_answer} /></strong>.</p>}
          {marked.explanation_verified && <p className="wrap-anywhere"><MathText text={marked.explanation} /></p>}
          {marked.tip && <TipCard tip={marked.tip} title="Phân biệt chỗ vừa nhầm" />}
          {marked.points_missing?.map((point, i) => (
            <div key={i} className="space-y-2"><p className="font-medium">Ý cần bổ sung · <MathText text={point.point} /></p><Citation quote={point.quote} citation={point.citation} /></div>
          ))}
          {!marked.points_missing?.length && <Citation quote={marked.quote} citation={marked.citation} />}
          {review_reasons.map((reason) => <p key={reason} className="wrap-anywhere text-muted-foreground">{reason}</p>)}
          <div className="flex flex-wrap items-center gap-x-4">
            <ChunkLink sourceId={source_id} chunkId={chunk_id} label={`Đọc lại đoạn nguồn của ${question.concept_name}`}>Đọc lại đoạn nguồn</ChunkLink>
            {!marked.correct && <Button variant="outline" asChild><Link href={`/lo-trinh/${goalId}/${question.step}`}>Ôn và luyện lại</Link></Button>}
          </div>
        </details>
      ))}
    </section>
  );
}
