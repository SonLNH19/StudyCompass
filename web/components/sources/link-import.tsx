"use client";

import { useState } from "react";
import { Link2 } from "lucide-react";
import { Notice } from "@/components/notice";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import type { Source } from "@/lib/api";
import { ApiError, request } from "@/lib/client-api";

/** Dán link trang web hoặc PDF; API tải trang qua bộ tải cô lập rồi đọc như file tải lên. */
export function LinkImport({ onAdded }: { onAdded: () => void }) {
  const [url, setUrl] = useState("");
  const [sending, setSending] = useState(false);
  const [failure, setFailure] = useState<string | null>(null);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (sending || !url.trim()) return;
    setSending(true);
    setFailure(null);
    try {
      await request<Source>("/sources/url", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ url: url.trim() }),
      });
      setUrl("");
      onAdded();
    } catch (error) {
      setFailure((error as ApiError).message);
    }
    setSending(false);
  }

  return (
    <form onSubmit={submit} aria-label="Thêm tài liệu từ link" className="space-y-2">
      <Label htmlFor="source-url">Hoặc dán link tài liệu</Label>
      <div className="flex flex-col gap-2 sm:flex-row">
        <Input
          id="source-url"
          type="url"
          inputMode="url"
          required
          placeholder="https://…"
          autoComplete="off"
          value={url}
          onChange={(e) => setUrl(e.target.value)}
          aria-describedby="source-url-help"
          disabled={sending}
        />
        <Button type="submit" disabled={sending || !url.trim()} className="shrink-0">
          <Link2 aria-hidden />
          {sending ? "Đang lấy…" : "Lấy tài liệu"}
        </Button>
      </div>
      <p id="source-url-help" className="text-sm text-muted-foreground">
        Trang web hoặc file PDF công khai. Việc tải có thể mất tới vài chục giây.
      </p>
      {sending && <Notice kind="info">Đang tải trang từ link…</Notice>}
      {failure && <Notice kind="error">{failure}</Notice>}
    </form>
  );
}
