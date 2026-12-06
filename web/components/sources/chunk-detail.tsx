"use client";

import { useState } from "react";
import { Citation } from "@/components/citation";
import { ListSkeleton } from "@/components/list-skeleton";
import { Notice } from "@/components/notice";
import { Button } from "@/components/ui/button";
import type { Analysis, Chunk } from "@/lib/api";
import { ApiError, request } from "@/lib/client-api";
import { PassageText } from "@/components/passage-text";
import { useApi } from "@/lib/use-api";
import { ChunkLocation } from "./chunk-location";

const queued = (analysis: Analysis) => analysis.status === "queued";

/** Đặt key={chunk.id} ở nơi dùng: lỗi của đoạn trước không được hiện ở đoạn sau. */
export function ChunkDetail({ chunk }: { chunk: Chunk }) {
  const path = `/chunks/${chunk.id}/analysis`;
  const { data, error, reload } = useApi<Analysis>(path, queued);
  const [sending, setSending] = useState(false);
  const [failure, setFailure] = useState<string | null>(null);

  async function extract() {
    setSending(true);
    setFailure(null);
    try {
      await request<Analysis>(path, { method: "POST" });
      reload();
    } catch (e) {
      setFailure((e as ApiError).message);
    }
    setSending(false);
  }

  // 404: đoạn chưa được yêu cầu trích bao giờ.
  const missing = error?.status === 404 && !data;
  const busy = sending || data?.status === "queued";
  const concepts = data?.status === "done" ? data.concepts : [];
  const quotes = concepts.flatMap((c) => [c.quote, ...c.prerequisites.map((p) => p.quote)]);

  return (
    <div className="space-y-5">
      <ChunkLocation chunk={chunk} />
      <PassageText text={chunk.text} quotes={quotes} />

      {!data && !error && <ListSkeleton label="Đang tải kết quả trích khái niệm…" />}
      {error && !missing && (
        <Notice kind="error">
          <p>{error.message}</p>
          <Button variant="outline" className="text-foreground" onClick={reload}>
            Tải lại kết quả
          </Button>
        </Notice>
      )}
      {failure && <Notice kind="error">{failure}</Notice>}
      {!failure && data?.status === "error" && <Notice kind="error">{data.error}</Notice>}
      {busy && <Notice kind="info">Đang trích khái niệm… Bạn có thể rời trang, kết quả vẫn được lưu.</Notice>}
      {(missing || data?.status === "error") && !busy && (
        <div className="space-y-2">
          <Button onClick={extract}>{missing ? "Trích khái niệm" : "Thử trích lại"}</Button>
          <p className="text-sm text-muted-foreground">
            Gửi đoạn này tới model và dùng một lượt gọi trong ngày. Nếu đã có kết quả, hệ thống dùng lại.
          </p>
        </div>
      )}

      {data?.status === "done" && (
        <section aria-labelledby="khai-niem" className="space-y-4">
          <h3 id="khai-niem" className="text-lg font-semibold">
            Khái niệm trong đoạn
          </h3>
          {concepts.length === 0 && (
            <Notice kind="warn">
              Không có khái niệm nào đủ căn cứ trong đoạn này. Hãy chọn đoạn khác hoặc tải thêm tài liệu.
            </Notice>
          )}
          {concepts.length > 0 && (
            <ul className="space-y-4">
              {concepts.map((concept) => (
                <li key={concept.name} className="grid gap-3 rounded-lg border bg-card p-4 sm:grid-cols-[minmax(0,1fr)_minmax(0,2fr)]">
                  <div className="space-y-1 wrap-anywhere">
                    <h4 className="font-semibold">{concept.name}</h4>
                    {concept.aliases.length > 0 && <p className="text-sm">Còn gọi: {concept.aliases.join(", ")}</p>}
                    <p className="text-sm text-muted-foreground">
                      {concept.defined_here ? "Được giải thích trong đoạn" : "Chỉ được nhắc tới trong đoạn"}
                    </p>
                  </div>
                  <div className="space-y-4">
                    <Citation quote={concept.quote} citation={data.chunk.citation} />
                    {concept.prerequisites.map((p) => (
                      <div key={p.name} className="space-y-2">
                        <p className="text-sm">
                          Cần biết trước: <strong>{p.name}</strong>
                        </p>
                        <Citation quote={p.quote} citation={data.chunk.citation} />
                      </div>
                    ))}
                  </div>
                </li>
              ))}
            </ul>
          )}
          {data.rejected.length > 0 && (
            <details className="text-sm">
              <summary className="min-h-11 cursor-pointer py-3 underline underline-offset-4">
                {data.rejected.length} đề xuất của model bị loại
              </summary>
              <ul className="list-disc space-y-1 pl-5 wrap-anywhere">
                {data.rejected.map(({ item, reason }, i) => (
                  <li key={i}>
                    {itemName(item)}: {reason}
                  </li>
                ))}
              </ul>
            </details>
          )}
        </section>
      )}
    </div>
  );
}

// item là đầu ra thô của model nên có thể mang bất kỳ kiểu nào.
function itemName(item: unknown): string {
  const name = item && typeof item === "object" && "name" in item ? item.name : null;
  return typeof name === "string" && name ? name : "Mục không tên";
}
