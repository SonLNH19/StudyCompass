import type { GraphEdge, RemovedEdge } from "@/lib/api";
import { formatScore } from "@/lib/format";
import { Evidence, type ChunkSources } from "./evidence";

const SIGNALS: [keyof GraphEdge["signals"], string][] = [
  ["llm", "Model nêu quan hệ, có câu trích đã kiểm tra"],
  ["order", "Thứ tự xuất hiện trong tài liệu"],
  ["refd", "Đoạn giải thích có nhắc tới khái niệm kia"],
];
const signed = (value: number) => (value > 0 ? "+" : "") + formatScore(value);

function Edge({ edge, sources }: { edge: GraphEdge; sources: ChunkSources }) {
  return (
    <details>
      <summary className="min-h-11 cursor-pointer py-2 wrap-anywhere">
        <strong>{edge.from_name}</strong> <span aria-hidden>→</span>
        <span className="sr-only">là tiên quyết của</span> <strong>{edge.to_name}</strong>
        <span className="ml-2 inline-block rounded-md bg-neutral-bg px-2 py-0.5 text-sm text-neutral">
          Độ tin cậy {formatScore(edge.confidence)} · {edge.evidence.length} căn cứ
        </span>
      </summary>
      <div className="space-y-3 pb-3 pl-4">
        <ul className="text-sm">
          {SIGNALS.map(([key, label]) => (
            <li key={key}>
              {label}: {signed(edge.signals[key])}
            </li>
          ))}
        </ul>
        <Evidence items={edge.evidence} sources={sources} />
      </div>
    </details>
  );
}

export function PrerequisiteList({ edges, removed, sources }: { edges: GraphEdge[]; removed: RemovedEdge[]; sources: ChunkSources }) {
  return (
    <>
      <p className="text-sm text-muted-foreground">
        A → B nghĩa là cần học A trước B. Độ tin cậy là điểm cộng từ các tín hiệu, chưa hiệu chỉnh trên dữ liệu thật.
      </p>
      <ul className="divide-y rounded-lg border bg-card px-4">
        {edges.map((edge) => (
          <li key={`${edge.from}→${edge.to}`}>
            <Edge edge={edge} sources={sources} />
          </li>
        ))}
      </ul>
      {removed.length > 0 && (
        <>
          <h3 className="font-semibold">Quan hệ đã bỏ</h3>
          <ul className="divide-y rounded-lg border bg-card px-4">
            {removed.map((edge) => (
              <li key={`${edge.from}→${edge.to}`}>
                <Edge edge={edge} sources={sources} />
                <p className="pb-3 text-sm text-muted-foreground wrap-anywhere">Lý do: {edge.reason}.</p>
              </li>
            ))}
          </ul>
        </>
      )}
    </>
  );
}
