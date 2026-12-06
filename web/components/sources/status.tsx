"use client";

import { useState } from "react";
import { CircleAlert, CircleCheck, LoaderCircle } from "lucide-react";
import { Notice } from "@/components/notice";
import { Button } from "@/components/ui/button";
import type { Source } from "@/lib/api";
import { ApiError, request } from "@/lib/client-api";

const STATUS = {
  processing: { text: "Đang xử lý", style: "bg-info-bg text-info", Icon: LoaderCircle },
  done: { text: "Hoàn tất", style: "bg-success-bg text-success", Icon: CircleCheck },
  error: { text: "Lỗi", style: "bg-error-bg text-error", Icon: CircleAlert },
};

export function StatusBadge({ status }: { status: Source["status"] }) {
  const { text, style, Icon } = STATUS[status];
  return (
    <span className={`inline-flex shrink-0 items-center gap-1.5 rounded-md px-2 py-1 text-sm font-medium ${style}`}>
      <Icon aria-hidden className={`size-4 ${status === "processing" ? "animate-spin" : ""}`} />
      {text}
    </span>
  );
}

/** Lý do lỗi và phần chưa đọc được, nguyên văn từ API, kèm thao tác tiếp theo. */
export function SourceNotices({ source, onChange }: { source: Source; onChange: () => void }) {
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState<string | null>(null);

  async function reprocess() {
    setBusy(true);
    setFailure(null);
    try {
      await request(`/sources/${source.id}/reprocess`, { method: "POST" });
      onChange();
    } catch (error) {
      setFailure((error as ApiError).message);
    }
    setBusy(false);
  }

  return (
    <>
      {source.status === "error" && (
        <Notice kind="error">
          <p>{source.error}</p>
          <Button variant="outline" className="text-foreground" onClick={reprocess} disabled={busy}>
            {busy ? "Đang gửi…" : "Xử lý lại"}
          </Button>
        </Notice>
      )}
      {failure && <Notice kind="error">{failure}</Notice>}
      {source.warning && <Notice kind="warn">{source.warning}</Notice>}
    </>
  );
}
