"use client";

import { useRef, useState } from "react";
import { Upload } from "lucide-react";
import { Notice } from "@/components/notice";
import { Button } from "@/components/ui/button";
import type { Source } from "@/lib/api";
import { ApiError, request } from "@/lib/client-api";
import type { UploadLimits } from "@/lib/upload-limits";

const megabytes = (bytes: number) => bytes / 1024 / 1024;

/** Lý do file không gửi được, theo giới hạn API công bố; null khi hợp lệ. */
export function rejection(file: File, { extensions, max_bytes }: UploadLimits): string | null {
  const dot = file.name.lastIndexOf(".");
  // Như os.path.splitext của API: ".pdf" là tên file không có phần mở rộng.
  const extension = dot > 0 ? file.name.slice(dot).toLowerCase() : "";
  if (!extensions.includes(extension)) return `Chỉ nhận file ${extensions.join(", ")}.`;
  if (file.size > max_bytes) return `File vượt quá ${megabytes(max_bytes)} MB.`;
  return null;
}

export function Uploader({ limits, onUploaded }: { limits: UploadLimits; onUploaded: () => void }) {
  const input = useRef<HTMLInputElement>(null);
  const [over, setOver] = useState(false);
  const [sending, setSending] = useState<string | null>(null);
  const [failures, setFailures] = useState<{ name: string; reason: string }[]>([]);
  const busy = sending !== null;

  async function send(files: File[]) {
    if (busy || !files.length) return;
    const failed: typeof failures = [];
    setFailures([]);
    for (const [index, file] of files.entries()) {
      setSending(`Đang tải lên ${file.name} (${index + 1}/${files.length})…`);
      let reason = rejection(file, limits);
      if (!reason) {
        const body = new FormData();
        body.set("file", file);
        try {
          await request<Source>("/sources", { method: "POST", body });
          onUploaded();
        } catch (error) {
          reason = (error as ApiError).message;
        }
      }
      if (reason) failed.push({ name: file.name, reason });
    }
    setFailures(failed);
    setSending(null);
  }

  return (
    <section id="tai-len" tabIndex={-1} aria-label="Tải tài liệu lên" className="space-y-3">
      <div
        data-testid="dropzone"
        onDragOver={(e) => {
          e.preventDefault();
          setOver(true);
        }}
        onDragLeave={(e) => {
          if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setOver(false);
        }}
        onDrop={(e) => {
          e.preventDefault();
          setOver(false);
          send([...e.dataTransfer.files]);
        }}
        className={`flex flex-col items-center gap-3 rounded-lg border-2 border-dashed p-6 text-center transition-colors duration-150 ${over ? "border-primary bg-muted" : "border-input bg-card"}`}
      >
        <span className="grid size-11 place-items-center rounded-full bg-accent text-primary">
          <Upload aria-hidden className="size-5" />
        </span>
        <p>Kéo thả tài liệu vào đây, hoặc</p>
        <Button onClick={() => input.current?.click()} disabled={busy}>
          Chọn file
        </Button>
        <input
          ref={input}
          hidden
          type="file"
          multiple
          accept={limits.extensions.join(",")}
          data-testid="file-input"
          onChange={(e) => {
            const files = [...(e.target.files ?? [])];
            e.target.value = ""; // Chọn lại đúng file vừa lỗi vẫn gửi được.
            send(files);
          }}
        />
        <p className="text-sm text-muted-foreground">
          {limits.extensions.join(", ")}. Mỗi file tối đa {megabytes(limits.max_bytes)} MB.
        </p>
      </div>
      {sending && <Notice kind="info">{sending}</Notice>}
      {failures.length > 0 && (
        <Notice kind="error">
          <p>Chưa tải lên được:</p>
          <ul className="list-disc pl-5">
            {failures.map(({ name, reason }, i) => (
              <li key={i}>
                {name}: {reason}
              </li>
            ))}
          </ul>
        </Notice>
      )}
    </section>
  );
}
