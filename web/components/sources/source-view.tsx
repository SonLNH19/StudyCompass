"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { ArrowLeft, Download } from "lucide-react";
import { ListSkeleton } from "@/components/list-skeleton";
import { Notice } from "@/components/notice";
import { Button } from "@/components/ui/button";
import type { SourceChunks } from "@/lib/api";
import { useApi } from "@/lib/use-api";
import { ChunkDetail } from "./chunk-detail";
import { SourceNotices, StatusBadge } from "./status";

// Một nguồn có thể có tới 10.000 đoạn.
const PAGE = 50;
const processing = (source: SourceChunks) => source.status === "processing";

export function SourceView({ id }: { id: string }) {
  const { data, error, reload } = useApi<SourceChunks>(`/sources/${id}/chunks`, processing);
  const selectedId = useSearchParams().get("doan");
  const [shown, setShown] = useState(PAGE);
  const heading = useRef<HTMLHeadingElement>(null);
  const moveFocus = useRef(false);
  const selected = data?.chunks.find((c) => c.id === selectedId);

  useEffect(() => {
    if (moveFocus.current && selected) heading.current?.focus();
    moveFocus.current = false;
  }, [selected]);

  function open(event: React.MouseEvent<HTMLAnchorElement>) {
    if (event.metaKey || event.ctrlKey || event.shiftKey) return; // Mở ở thẻ mới như liên kết thường.
    event.preventDefault();
    moveFocus.current = true;
    window.history.pushState(null, "", event.currentTarget.href);
  }

  const back = (
    <Link href="/tai-lieu" prefetch={false} className="inline-flex min-h-11 items-center gap-2 text-primary underline underline-offset-4">
      <ArrowLeft aria-hidden className="size-4" />
      Tất cả tài liệu
    </Link>
  );

  if (!data)
    return (
      <div className="space-y-4">
        {back}
        <h1 className="text-2xl font-semibold">Tài liệu</h1>
        {error ? (
          <Notice kind="error">
            <p>{error.message}</p>
            {error.status !== 404 && (
              <Button variant="outline" className="text-foreground" onClick={reload}>
                Thử lại
              </Button>
            )}
          </Notice>
        ) : (
          <ListSkeleton label="Đang tải các đoạn…" />
        )}
      </div>
    );

  return (
    <div className="space-y-4">
      {back}
      <div className="flex flex-wrap items-start justify-between gap-2">
        <h1 className="min-w-0 text-2xl font-semibold wrap-anywhere">{data.filename}</h1>
        <StatusBadge status={data.status} />
      </div>
      <a
        href={`/api/backend/sources/${id}/file`}
        download
        className="inline-flex min-h-11 items-center gap-2 text-primary underline underline-offset-4"
      >
        <Download aria-hidden className="size-4" />
        Tải file gốc
      </a>
      {error && <Notice kind="error">{error.message}</Notice>}
      <SourceNotices source={data} onChange={reload} />
      {data.status === "processing" && <Notice kind="info">Đang đọc tài liệu… Trang tự cập nhật khi xong.</Notice>}
      {data.chunks.length === 0 && data.status === "done" && (
        <Notice kind="neutral">Tài liệu này không có đoạn chữ nào đọc được. Hãy tải một file khác.</Notice>
      )}
      {selectedId && !selected && data.status !== "processing" && (
        <Notice kind="neutral">Đoạn nguồn không còn. Hãy chọn một đoạn khác trong danh sách.</Notice>
      )}
      {data.chunks.length > 0 && (
        <div className="grid gap-6 lg:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]">
          <section aria-labelledby="ds-doan" className={selected ? "hidden lg:block" : undefined}>
            <h2 id="ds-doan" className="mb-3 text-lg font-semibold">
              {data.chunks.length} đoạn
            </h2>
            <ol className="space-y-2">
              {data.chunks.slice(0, shown).map((chunk) => (
                <li key={chunk.id}>
                  <a
                    href={`/tai-lieu/${id}?doan=${chunk.id}`}
                    onClick={open}
                    aria-current={chunk.id === selected?.id ? "true" : undefined}
                    className="block min-h-11 rounded-lg border bg-card p-3 transition-colors duration-150 hover:bg-muted aria-[current=true]:border-primary aria-[current=true]:bg-muted"
                  >
                    <span className="block text-sm font-medium text-muted-foreground wrap-anywhere">{chunk.citation}</span>
                    <span className="line-clamp-2 font-source wrap-anywhere">{chunk.text}</span>
                  </a>
                </li>
              ))}
            </ol>
            {shown < data.chunks.length && (
              <Button variant="outline" className="mt-3 w-full" onClick={() => setShown(shown + PAGE)}>
                Hiện thêm đoạn ({shown}/{data.chunks.length})
              </Button>
            )}
          </section>
          <section aria-labelledby="doan-chon" className="min-w-0">
            {selected ? (
              <>
                <a
                  href={`/tai-lieu/${id}`}
                  onClick={open}
                  className="mb-2 inline-flex min-h-11 items-center gap-2 text-primary underline underline-offset-4 lg:hidden"
                >
                  <ArrowLeft aria-hidden className="size-4" />
                  Danh sách đoạn
                </a>
                <h2 id="doan-chon" ref={heading} tabIndex={-1} className="mb-3 text-lg font-semibold">
                  Đoạn {selected.position}/{data.chunks.length}
                </h2>
                <ChunkDetail key={selected.id} chunk={selected} />
              </>
            ) : (
              <h2 id="doan-chon" className="hidden text-base font-normal text-muted-foreground lg:block">
                Chọn một đoạn để đọc và trích khái niệm.
              </h2>
            )}
          </section>
        </div>
      )}
    </div>
  );
}
