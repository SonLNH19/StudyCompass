"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { Globe } from "lucide-react";
import { Notice } from "@/components/notice";
import { StatusBadge } from "@/components/sources/status";
import { WebLink } from "@/components/sources/web-link";
import { Button } from "@/components/ui/button";
import type { Research } from "@/lib/api";
import { ApiError, request } from "@/lib/client-api";
import { useApi } from "@/lib/use-api";

const active = (status?: Research["status"]) => status === "searching" || status === "reading" || status === "analyzing";
const running = (r: Research) => active(r.status);

function progress(r: Research) {
  if (r.status === "searching") return "Đang tìm và tải trang web phù hợp với mục tiêu…";
  if (r.status === "reading") return `Đang đọc ${r.sources.length} trang đã tải…`;
  const finished = r.analyses.done + r.analyses.error;
  return `Đang trích khái niệm: ${finished}/${r.analyses.total} đoạn. Xong sẽ tự dựng lại lộ trình.`;
}

/** Tự research cho mục tiêu (mục 6.2): trạng thái, trang tìm được, trang bị bỏ kèm lý do, chạy lại. */
export function ResearchPanel({ goalId, onDone }: { goalId: string; onDone: () => void }) {
  const url = `/goals/${goalId}/research`;
  const { data, error, reload, replace } = useApi<Research>(url, running);
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState<string | null>(null);
  const status = data?.status;
  const previous = useRef(status);

  // Lượt research vừa xong thì lộ trình đã được dựng lại ở máy chủ.
  useEffect(() => {
    if (active(previous.current) && status === "done") onDone();
    previous.current = status;
  }, [status, onDone]);

  async function start() {
    setBusy(true);
    setFailure(null);
    try {
      replace(await request<Research>(url, { method: "POST" }));
      reload();
    } catch (e) {
      setFailure((e as ApiError).message);
    }
    setBusy(false);
  }

  const none = error?.status === 404 && !data;
  if (!data && !none) {
    return error ? <Notice kind="error">{error.message}</Notice> : null;
  }
  const action = (label: string, variant: "default" | "outline") => (
    <Button variant={variant} onClick={start} disabled={busy} className={variant === "outline" ? "text-foreground" : ""}>
      {busy ? "Đang bắt đầu…" : label}
    </Button>
  );

  return (
    <section aria-labelledby="tu-research" className="space-y-4 rounded-lg border bg-card p-4 sm:p-6">
      <h2 id="tu-research" className="flex items-center gap-2 text-lg font-semibold">
        <Globe aria-hidden className="size-5 text-primary" />
        Tài liệu tìm trên web
      </h2>
      {failure && <Notice kind="error">{failure}</Notice>}
      {none && (
        <>
          <p>Chưa tìm tài liệu trên web cho mục tiêu này. StudyCompass có thể tự tìm trang giải thích các chủ đề, lưu thành tài liệu và dựng lộ trình. Việc này gọi model nên tốn phí OpenAI.</p>
          {action("Tìm tài liệu trên web", "default")}
        </>
      )}
      {data && running(data) && <Notice kind="info">{progress(data)}</Notice>}
      {data?.status === "error" && (
        <Notice kind="error">
          <p>{data.error}</p>
          {action("Thử lại", "outline")}
        </Notice>
      )}
      {data?.message && <Notice kind="warn">{data.message}</Notice>}
      {data && data.sources.length > 0 && (
        <ul className="space-y-3">
          {data.sources.map((s) => (
            <li key={s.source_id} className="space-y-1 rounded-lg border p-3">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <Link
                  href={`/tai-lieu/${s.source_id}`}
                  prefetch={false}
                  className="inline-flex min-h-11 min-w-0 items-center font-medium text-primary underline underline-offset-4 wrap-anywhere"
                >
                  {s.title || s.filename}
                </Link>
                <StatusBadge status={s.status} />
              </div>
              {s.topic && <p className="text-sm text-muted-foreground">Cho chủ đề: {s.topic}</p>}
              <WebLink url={s.url} />
            </li>
          ))}
        </ul>
      )}
      {data && data.rejected.length > 0 && (
        <details className="rounded-lg border p-3">
          <summary className="min-h-11 cursor-pointer content-center">{data.rejected.length} trang bị bỏ</summary>
          <ul className="mt-2 space-y-1 text-sm">
            {data.rejected.map((r, i) => (
              <li key={i} className="wrap-anywhere">
                <span className="text-muted-foreground">{r.url ?? "(không có địa chỉ)"}</span>: {r.reason}
              </li>
            ))}
          </ul>
        </details>
      )}
      {data?.status === "done" && (
        <div className="flex flex-wrap items-center gap-3">
          {action("Tìm lại", "outline")}
          <Link href="/tai-lieu" prefetch={false} className="inline-flex min-h-11 items-center text-primary underline underline-offset-4">
            Tải thêm tài liệu của bạn
          </Link>
        </div>
      )}
    </section>
  );
}
