import Link from "next/link";
import { TriangleAlert } from "lucide-react";
import { Button } from "@/components/ui/button";
import type { Missing } from "@/lib/api";
import { ChunkLink, Evidence, type ChunkSources } from "./evidence";

const KIND = { topic: "Chủ đề trong mục tiêu", prerequisite: "Kiến thức nền" };

export function MissingList({ goalId, items, sources }: { goalId: string; items: Missing[]; sources: ChunkSources }) {
  return (
    <div className="space-y-4">
      <ul className="space-y-3">
        {items.map((item) => (
          <li key={`${item.kind} ${item.name}`} className="space-y-3 rounded-lg border border-warn bg-card p-4">
            <div>
              <h3 className="flex items-start gap-2 font-semibold wrap-anywhere">
                <TriangleAlert aria-hidden className="mt-1 size-4 shrink-0 text-warn" />
                <span className="min-w-0">{item.name}</span>
              </h3>
              <p className="text-sm text-muted-foreground">{KIND[item.kind]}</p>
            </div>
            <p className="wrap-anywhere">{item.message}</p>
            {item.evidence && item.evidence.length > 0 && <Evidence items={item.evidence} sources={sources} />}
            {item.unanalyzed_chunks && item.unanalyzed_chunks.length > 0 && (
              <div>
                <p className="text-sm font-medium">Đoạn nên trích khái niệm trước:</p>
                <ul>
                  {item.unanalyzed_chunks.map(({ chunk_id, source_id, citation }) => (
                    <li key={chunk_id}>
                      {source_id ? (
                        <ChunkLink sourceId={source_id} chunkId={chunk_id}>
                          {citation}
                        </ChunkLink>
                      ) : (
                        citation
                      )}
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </li>
        ))}
      </ul>
      <Button asChild>
        <a href="#tai-len">Tải thêm tài liệu</a>
      </Button>
      <p className="text-sm text-muted-foreground">
        Tải xong, hãy trích khái niệm ở đoạn liên quan rồi bấm “Dựng lại lộ trình” ở màn{" "}
        <Link href={`/lich?muc-tieu=${goalId}`} prefetch={false} className="text-primary underline underline-offset-4">
          Lịch học
        </Link>
        .
      </p>
    </div>
  );
}
