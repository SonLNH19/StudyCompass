import { TriangleAlert } from "lucide-react";
import { MathText, PassageText } from "@/components/passage-text";
import { ChunkLink } from "@/components/path/evidence";
import { ChunkLocation } from "@/components/sources/chunk-location";
import type { LessonView } from "@/lib/api";

/** Đoạn nguồn đang học, với chỗ hay nhầm được đánh dấu ngay trong đoạn. */
export function SourcePassage({ view }: { view: LessonView }) {
  const { source, highlights } = view;
  return (
    <section aria-labelledby="doan-nguon" className="space-y-4">
      <h2 id="doan-nguon" className="text-xl font-semibold">
        Đoạn nguồn{source.is_backup && " (nguồn dự phòng)"}
      </h2>
      <ChunkLocation chunk={source} />
      <PassageText text={source.text} quotes={highlights} examples={view.formula_examples} className="md:text-xl md:leading-[1.8]" />
      {highlights.length > 0 && (
        <ul className="space-y-1" aria-label="Chỗ hay nhầm">
          {highlights.map((h) => (
            <li key={h.tip_id} className="flex items-start gap-2 text-warn wrap-anywhere">
              <TriangleAlert aria-hidden className="mt-1 size-4 shrink-0" />
              <span className="min-w-0">
                {h.label}: “<MathText text={h.text} />”
              </span>
            </li>
          ))}
        </ul>
      )}
      <ChunkLink sourceId={source.source_id} chunkId={source.chunk_id} label={`Mở đoạn này trong tài liệu: ${source.citation}`}>
        Mở trong tài liệu
      </ChunkLink>
    </section>
  );
}
