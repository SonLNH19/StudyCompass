"use client";

import Link from "next/link";
import { useState } from "react";
import { Notice } from "@/components/notice";
import { ChunkLink } from "@/components/path/evidence";
import { Button } from "@/components/ui/button";
import type { Review } from "@/lib/api";
import { ApiError, request } from "@/lib/client-api";
import { TipCard } from "./tip-card";

/** Lượt ôn đang chờ của bước, kèm lý do, đoạn cần đọc, mẹo cần ôn. */
export function Reviews({ id, title, goalId, reviews, onDone }: { id: string; title: string; goalId: string; reviews: Review[]; onDone: () => void }) {
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState<string | null>(null);
  if (!reviews.length) return null;

  async function done(id: string) {
    if (busy) return;
    setBusy(true);
    setFailure(null);
    try {
      await request(`/goals/${goalId}/reviews/${id}/done`, { method: "POST" });
      onDone();
    } catch (e) {
      setFailure((e as ApiError).message);
    }
    setBusy(false);
  }

  return (
    <section aria-labelledby={id} className="space-y-4">
      <h2 id={id} className="text-xl font-semibold">
        {title}
      </h2>
      {failure && <Notice kind="error">{failure}</Notice>}
      <ul className="space-y-4">
        {reviews.map((r) => (
          <li key={r.id} id={`on-${r.id}`} tabIndex={-1} className="space-y-3 rounded-lg border border-warn bg-card p-4 wrap-anywhere sm:p-6">
            <p>{r.reason}</p>
            {r.tip && <TipCard tip={r.tip} title={`Mẹo cần ôn: ${r.concept_name}`} />}
            <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
              {r.source && (
                <ChunkLink sourceId={r.source.source_id} chunkId={r.source.chunk_id} label={`Mở đoạn cần ôn: ${r.source.citation}`}>
                  {r.source.citation}
                </ChunkLink>
              )}
              {r.status === "pending" ? (
                <Button variant="outline" disabled={busy} onClick={() => done(r.id)} aria-label={`Đã ôn xong: ${r.concept_name}`}>
                  Đã ôn xong{r.minutes > 0 && ` (dự kiến ${r.minutes} phút)`}
                </Button>
              ) : (
                <Link href="/tai-lieu" prefetch={false} className="inline-flex min-h-11 items-center text-primary underline underline-offset-4">
                  Tải thêm tài liệu
                </Link>
              )}
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
}
