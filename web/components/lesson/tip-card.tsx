"use client";

import { useState } from "react";
import { Lightbulb } from "lucide-react";
import { Citation } from "@/components/citation";
import { MathText } from "@/components/passage-text";
import { ConfirmButton } from "@/components/confirm-button";
import { Notice } from "@/components/notice";
import { Button } from "@/components/ui/button";
import type { Tip, TipFeedbackIn } from "@/lib/api";
import { ApiError, request } from "@/lib/client-api";

type Rating = TipFeedbackIn["rating"];

const KINDS: Record<Tip["kind"], string> = {
  analogy: "Ẩn dụ",
  example: "Ví dụ",
  mnemonic: "Câu ghi nhớ",
  distinction: "Mẹo phân biệt",
};

/** Một mẹo đã kiểm chứng: nội dung, giới hạn của ẩn dụ, căn cứ, và nút đánh giá. */
export function TipCard({ tip, title }: { tip: Tip; title: string }) {
  const [rating, setRating] = useState<Rating | null>(tip.my_feedback?.rating ?? null);
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState<string | null>(null);

  async function rate(next: Rating) {
    if (busy) return;
    setBusy(true);
    setFailure(null);
    try {
      await request(`/tips/${tip.id}/feedback`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ rating: next } satisfies TipFeedbackIn),
      });
      setRating(next);
    } catch (e) {
      setFailure((e as ApiError).message);
    }
    setBusy(false);
  }

  if (rating === "wrong")
    return (
      <p role="status" className="text-muted-foreground">
        Bạn đã báo mẹo này sai nên mẹo bị ẩn.
      </p>
    );
  return (
    <section aria-label={`${title}: ${KINDS[tip.kind]}`} className="space-y-4 rounded-lg border bg-card p-4 sm:p-6">
      <div className="flex flex-wrap items-center gap-2">
        <Lightbulb aria-hidden className="size-5 text-primary" />
        <h3 className="font-semibold">{title}</h3>
        <span className="rounded-md bg-neutral-bg px-2 py-0.5 text-sm text-neutral">{KINDS[tip.kind]}</span>
      </div>
      <p className="max-w-[65ch] text-lg leading-[1.7] wrap-anywhere whitespace-pre-line"><MathText text={tip.text} /></p>
      {tip.limits && (
        <div className="space-y-3 wrap-anywhere">
          <dl className="grid gap-3 sm:grid-cols-2">
            <div className="rounded-lg border p-3">
              <dt className="font-semibold">Giống ở điểm nào</dt>
              <dd><MathText text={tip.limits.holds} /></dd>
            </div>
            <div className="rounded-lg border border-warn p-3">
              <dt className="font-semibold">Giới hạn: khác ở điểm nào</dt>
              <dd><MathText text={tip.limits.breaks} /></dd>
            </div>
          </dl>
          <p className="text-sm text-muted-foreground">{tip.limits.note}</p>
        </div>
      )}
      {tip.mnemonic && tip.mnemonic.length > 0 && (
        <ol className="list-decimal space-y-1 pl-6 wrap-anywhere">
          {tip.mnemonic.map(({ cue, term }, i) => (
            <li key={i}>
              <strong>{cue}</strong> gợi nhớ <MathText text={term} />
            </li>
          ))}
        </ol>
      )}
      <Citation quote={tip.quote} citation={tip.citation} />
      {tip.other_concept && (
        <div className="space-y-2">
          <p className="font-medium wrap-anywhere">{tip.other_concept.name}</p>
          <Citation quote={tip.other_concept.quote} citation={tip.other_concept.citation ?? "Đoạn nguồn không còn"} />
        </div>
      )}
      <div role="group" aria-label={`Đánh giá ${title.toLowerCase()}`} className="flex flex-wrap gap-2">
        <Button variant="outline" aria-pressed={rating === "helpful"} disabled={busy} onClick={() => rate("helpful")} className="aria-pressed:border-primary aria-pressed:text-primary">
          Mẹo này giúp mình
        </Button>
        <Button variant="outline" aria-pressed={rating === "confusing"} disabled={busy} onClick={() => rate("confusing")} className="aria-pressed:border-primary aria-pressed:text-primary">
          Khó hiểu
        </Button>
        <ConfirmButton
          variant="outline"
          disabled={busy}
          title="Báo mẹo này sai?"
          description="Mẹo sẽ bị ẩn khỏi trang học của bạn."
          confirm="Báo mẹo sai"
          cancel="Giữ mẹo"
          onConfirm={() => rate("wrong")}
        >
          Mẹo sai
        </ConfirmButton>
      </div>
      {rating && (
        <p role="status" className="text-sm text-muted-foreground">
          Đã ghi đánh giá của bạn.
        </p>
      )}
      {failure && <Notice kind="error">{failure}</Notice>}
    </section>
  );
}
