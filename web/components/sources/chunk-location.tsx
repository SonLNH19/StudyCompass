import type { Chunk } from "@/lib/api";

/** Vị trí của đoạn: nhãn citation do API ghép, thêm phần API xác định được mà nhãn chưa nêu. */
export function ChunkLocation({ chunk }: { chunk: Pick<Chunk, "location" | "citation"> }) {
  const { slide, heading_path, box, ocr_confidence } = chunk.location;
  return (
    <div className="space-y-1 text-sm text-muted-foreground wrap-anywhere">
      <p className="font-medium">{chunk.citation}</p>
      {slide !== undefined && heading_path && heading_path.length > 0 && <p>Tiêu đề slide: {heading_path.join(" › ")}</p>}
      {box && (
        <p>
          Ô chữ: trái {box[0]}, trên {box[1]}, rộng {box[2]}, cao {box[3]} px
        </p>
      )}
      {ocr_confidence !== undefined && <p>Nhận dạng chữ {ocr_confidence}/100. Hãy đối chiếu với ảnh gốc.</p>}
    </div>
  );
}
