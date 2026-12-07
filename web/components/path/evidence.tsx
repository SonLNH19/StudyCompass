import Link from "next/link";
import { Citation } from "@/components/citation";
import type { Evidence as EvidenceData } from "@/lib/api";

/** Đoạn → nguồn chứa nó, để mở được đoạn từ căn cứ chỉ có chunk_id. */
export type ChunkSources = Map<string, string>;

export function ChunkLink({ sourceId, chunkId, label, children }: { sourceId: string; chunkId: string; label?: string; children: React.ReactNode }) {
  return (
    <Link
      href={`/tai-lieu/${sourceId}?doan=${chunkId}`}
      prefetch={false}
      aria-label={label}
      className="inline-flex min-h-11 items-center text-primary underline underline-offset-4 wrap-anywhere"
    >
      {children}
    </Link>
  );
}

export function Evidence({ items, sources }: { items: EvidenceData[]; sources: ChunkSources }) {
  return (
    <ul className="space-y-3">
      {items.map(({ chunk_id, quote, citation }, i) => {
        const source = sources.get(chunk_id);
        return (
          <li key={i}>
            <Citation quote={quote} citation={citation ?? "Đoạn nguồn không còn"} />
            {citation && source && (
              <ChunkLink sourceId={source} chunkId={chunk_id} label={`Mở đoạn làm căn cứ: ${citation}`}>
                Mở đoạn này
              </ChunkLink>
            )}
          </li>
        );
      })}
    </ul>
  );
}
