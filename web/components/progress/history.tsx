import Link from "next/link";
import type { Progress } from "@/lib/api";
import { formatDateTime } from "@/lib/format";

type Adjustment = Progress["adjustments"][number];

const KINDS: Record<Adjustment["kind"], string> = {
  review_tip: "Thêm lượt ôn mẹo",
  review_prerequisite: "Thêm ôn khái niệm nền",
  review_source: "Thêm lượt đọc lại nguồn",
  switch_source: "Đổi nguồn học",
  need_source: "Cần thêm tài liệu",
};

function state(a: Adjustment) {
  if (a.status === "info") return "Thông báo";
  if (a.status === "done") return a.done_at ? `Đã xong lúc ${formatDateTime(a.done_at)}` : "Đã xong";
  return a.in_current_path ? "Đang chờ ôn" : "Thuộc lộ trình cũ";
}

/** Điều chỉnh theo kết quả làm bài và các lần dựng lộ trình, mới nhất trước. Lý do là nguyên văn của API. */
export function History({ goalId, adjustments, versions }: { goalId: string; adjustments: Adjustment[]; versions: Progress["path_versions"] }) {
  const entries = [
    ...adjustments.map((a) => ({
      id: a.id, at: a.created_at, title: `${KINDS[a.kind]}: ${a.concept_name}`, reason: a.reason, state: state(a),
      position: a.in_current_path ? a.position : null,
    })),
    ...versions.map((v, i) => ({
      id: v.id, at: v.created_at, title: i === versions.length - 1 ? "Dựng lộ trình" : "Dựng lại lộ trình",
      reason: v.reason, state: `${v.step_count} bước`, position: null,
    })),
  ].sort((a, b) => Date.parse(b.at) - Date.parse(a.at));
  if (!entries.length) return <p className="text-muted-foreground">Chưa đủ dữ liệu: chưa có lộ trình.</p>;
  return (
    <ol className="space-y-3">
      {entries.map((e) => (
        <li key={e.id} className="space-y-1 rounded-lg border bg-card p-4 wrap-anywhere">
          <p className="text-sm text-muted-foreground">
            <time dateTime={e.at}>{formatDateTime(e.at)}</time> · {e.state}
          </p>
          <h3 className="font-medium">{e.title}</h3>
          <p>Lý do: {e.reason ?? "Chưa đủ dữ liệu (hệ thống không lưu lý do của lần dựng lại này)"}</p>
          {e.position !== null && (
            <Link
              href={`/lo-trinh/${goalId}/${e.position}`}
              prefetch={false}
              className="inline-flex min-h-11 items-center text-primary underline underline-offset-4"
            >
              Mở bước {e.position}
            </Link>
          )}
        </li>
      ))}
    </ol>
  );
}
