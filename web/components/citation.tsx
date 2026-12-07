import { FileText } from "lucide-react";
import type { Quote } from "@/lib/api";
import { MathText } from "@/components/passage-text";

/** Thẻ trích dẫn theo MASTER.md: câu trích nguyên văn và nhãn vị trí của API, không cắt, không tự ghép. */
export function Citation({ quote, citation }: { quote: Quote; citation: string }) {
  return (
    <figure className="border-l-4 border-primary pl-4">
      <blockquote className="font-source text-lg leading-[1.75] whitespace-pre-line wrap-anywhere">“<MathText text={quote.text} />”</blockquote>
      <figcaption className="mt-1 flex items-start gap-1.5 text-sm text-muted-foreground wrap-anywhere">
        <FileText aria-hidden className="mt-0.5 size-4 shrink-0" />
        <span className="min-w-0">{citation}</span>
      </figcaption>
    </figure>
  );
}
