"use client";

import Link from "next/link";
import { useState } from "react";
import { FileText } from "lucide-react";
import { ConfirmButton } from "@/components/confirm-button";
import { ListSkeleton } from "@/components/list-skeleton";
import { Notice } from "@/components/notice";
import { Button } from "@/components/ui/button";
import type { Source } from "@/lib/api";
import { ApiError, request } from "@/lib/client-api";
import type { UploadLimits } from "@/lib/upload-limits";
import { useApi } from "@/lib/use-api";
import { SourceNotices, StatusBadge } from "./status";
import { LinkImport } from "./link-import";
import { Uploader } from "./uploader";
import { WebLink } from "./web-link";

const processing = (sources: Source[]) => sources.some((s) => s.status === "processing");

export function Library({ limits }: { limits: UploadLimits }) {
  const { data, error, reload } = useApi<Source[]>("/sources", processing);
  const count = (status: Source["status"]) => data?.filter((s) => s.status === status).length ?? 0;
  const [removal, setRemoval] = useState<{ id: string; error: string } | null>(null);

  async function remove(source: Source) {
    setRemoval(null);
    try {
      await request(`/sources/${source.id}`, { method: "DELETE" });
      reload();
    } catch (e) {
      setRemoval({ id: source.id, error: (e as ApiError).message });
    }
  }

  return (
    <div className="space-y-6">
      <div className="grid gap-4 lg:grid-cols-[1.15fr_1fr]">
        <Uploader limits={limits} onUploaded={reload} />
        <div className="grid min-w-0 items-center rounded-xl border bg-card p-4 sm:p-6">
          <LinkImport onAdded={reload} />
        </div>
      </div>
      {error && (
        <Notice kind="error">
          <p>{error.message}</p>
          <Button variant="outline" className="text-foreground" onClick={reload}>
            Thử lại
          </Button>
        </Notice>
      )}
      {!data && !error && <ListSkeleton label="Đang tải danh sách tài liệu…" />}
      {data?.length === 0 && (
        <div className="py-8 text-center">
          <FileText aria-hidden className="mx-auto mb-3 size-8 text-muted-foreground" />
          <p className="font-medium">Bạn chưa có tài liệu nào.</p>
          <p className="text-muted-foreground">Tải file đầu tiên ở khung phía trên để bắt đầu.</p>
        </div>
      )}
      {data && data.length > 0 && (
        <section aria-labelledby="ds-tai-lieu">
          <h2 id="ds-tai-lieu" className="mb-3 text-lg font-semibold">
            Tài liệu của bạn
          </h2>
          {/* Một vùng đọc duy nhất khi trạng thái đổi, thay cho thông báo ở từng dòng. */}
          <p role="status" className="sr-only">
            {`${count("processing")} đang xử lý, ${count("done")} hoàn tất, ${count("error")} lỗi.`}
          </p>
          <ul className="space-y-3">
            {data.toReversed().map((source) => (
              <li key={source.id} className="space-y-3 rounded-lg border bg-card p-4">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <Link
                    href={`/tai-lieu/${source.id}`}
                    prefetch={false}
                    className="inline-flex min-h-11 min-w-0 items-center font-medium text-primary underline underline-offset-4 wrap-anywhere"
                  >
                    {source.filename}
                  </Link>
                  <StatusBadge status={source.status} />
                </div>
                <p className="text-sm text-muted-foreground">
                  {source.url ? "Tìm trên web" : "Tải lên"}{" "}
                  {new Date(source.created_at).toLocaleString("vi-VN", { timeZone: "Asia/Ho_Chi_Minh" })}
                </p>
                {source.url && (
                  <div>
                    <WebLink url={source.url} />
                  </div>
                )}
                <SourceNotices source={source} onChange={reload} />
                {removal?.id === source.id && <Notice kind="error">{removal.error}</Notice>}
                <ConfirmButton
                  variant="outline"
                  aria-label={`Loại ${source.filename}`}
                  title={`Loại "${source.filename}"?`}
                  description="Nguồn, các đoạn, khái niệm đã trích và bài học từ nguồn này sẽ bị xóa. Lộ trình dùng nguồn này sẽ cần dựng lại. Không hoàn tác được."
                  confirm="Loại nguồn"
                  cancel="Giữ lại"
                  onConfirm={() => remove(source)}
                >
                  Loại nguồn
                </ConfirmButton>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
