import { ExternalLink } from "lucide-react";

/** Link gốc của trang do tự research tìm được hoặc người học dán. API chỉ lưu địa chỉ http(s) đã tải được. */
export function WebLink({ url }: { url: string }) {
  return (
    <a
      href={url}
      target="_blank"
      rel="noopener noreferrer nofollow"
      className="inline-flex min-h-11 min-w-0 items-center gap-1.5 text-sm text-primary underline underline-offset-4 wrap-anywhere"
    >
      <ExternalLink aria-hidden className="size-4 shrink-0" />
      <span className="min-w-0">
        Trang gốc: {new URL(url).hostname}
        <span className="sr-only"> (mở thẻ mới)</span>
      </span>
    </a>
  );
}
