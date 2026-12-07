"use client";

import { Check, Plus } from "lucide-react";
import { useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import type { TopicSuggestions } from "@/lib/api";
import { ApiError, request } from "@/lib/client-api";
import { useApi } from "@/lib/use-api";

const queued = (s: TopicSuggestions) => s.status === "queued";
type Suggestion = TopicSuggestions["suggestions"][number];

/**
 * Ô chủ đề (mỗi dòng một chủ đề) kèm gợi ý theo mục tiêu. suggest(title) hỏi gợi ý, mỗi tiêu đề một lần, chỉ giữ kết quả
 * của lần hỏi mới nhất. hints là phần hiển thị gợi ý, đặt dưới ô chủ đề.
 */
export function useTopics(initial = "") {
  const [topics, setTopics] = useState(initial);
  const [found, setFound] = useState<{ title: string; data?: TopicSuggestions; error?: string } | null>(null);
  const asked = useRef("");

  async function suggest(raw: string) {
    const title = raw.trim();
    if (!title || title === asked.current) return;
    asked.current = title;
    setFound({ title });
    try {
      const data = await request<TopicSuggestions>("/topic-suggestions", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ title }),
      });
      if (asked.current === title) setFound({ title, data });
    } catch (e) {
      if (asked.current === title) setFound({ title, error: (e as ApiError).message });
    }
  }

  const lines = topics.split("\n").map((l) => l.trim()).filter(Boolean);
  const same = (a: string, b: string) => a.toLocaleLowerCase("vi") === b.toLocaleLowerCase("vi");
  const chosen = (name: string) => lines.some((l) => same(l, name));
  const toggle = (name: string) => setTopics((chosen(name) ? lines.filter((l) => !same(l, name)) : [...lines, name]).join("\n"));

  const hints =
    found &&
    (found.data ? (
      <TopicHints key={found.data.id ?? found.title} first={found.data} chosen={chosen} onToggle={toggle} />
    ) : (
      <p role="status" className="text-sm text-muted-foreground">
        {found.error ? `Chưa gợi ý được chủ đề: ${found.error}` : "Đang tìm gợi ý chủ đề…"}
      </p>
    ));
  return { topics, setTopics, lines, suggest, hints };
}

/** Gợi ý chủ đề sau khi nhập mục tiêu. Lượt cần hỏi model thì đọc lại tới khi analyzer xong. */
function TopicHints({ first, chosen, onToggle }: {
  first: TopicSuggestions;
  chosen: (name: string) => boolean;
  onToggle: (name: string) => void;
}) {
  if (first.id && queued(first)) return <Waiting id={first.id} first={first} chosen={chosen} onToggle={onToggle} />;
  return <Hints data={first} chosen={chosen} onToggle={onToggle} />;
}

function Waiting({ id, first, ...rest }: { id: string; first: TopicSuggestions; chosen: (name: string) => boolean; onToggle: (name: string) => void }) {
  const { data, error } = useApi<TopicSuggestions>(`/topic-suggestions/${id}`, queued);
  return <Hints data={data ?? first} failure={error?.message} {...rest} />;
}

function Hints({ data, failure, chosen, onToggle }: {
  data: TopicSuggestions;
  failure?: string;
  chosen: (name: string) => boolean;
  onToggle: (name: string) => void;
}) {
  const own = data.suggestions.filter((s) => s.origin === "tai_lieu");
  const model = data.suggestions.filter((s) => s.origin === "model");
  const group = (items: Suggestion[]) => (
    <ul className="flex flex-wrap gap-2">
      {items.map(({ name }) => {
        const on = chosen(name);
        return (
          <li key={name}>
            <Button type="button" size="sm" variant={on ? "default" : "outline"} aria-pressed={on} onClick={() => onToggle(name)} className="min-h-11 max-w-full wrap-anywhere">
              {on ? <Check aria-hidden /> : <Plus aria-hidden />}
              {name}
            </Button>
          </li>
        );
      })}
    </ul>
  );
  return (
    <section aria-label="Gợi ý chủ đề" className="space-y-3 rounded-lg border bg-muted/40 p-3">
      {own.length > 0 && (
        <div className="space-y-2">
          <p className="text-sm font-medium">Khái niệm trong tài liệu của bạn</p>
          {group(own)}
        </div>
      )}
      {model.length > 0 && (
        <div className="space-y-2">
          <p className="text-sm font-medium">Model gợi ý thêm</p>
          <p className="text-sm text-muted-foreground">
            Chưa có trong tài liệu của bạn: lộ trình sẽ báo là phần còn thiếu nếu không có tài liệu nói về nó.
          </p>
          {group(model)}
        </div>
      )}
      <p role="status" className="text-sm text-muted-foreground">
        {queued(data)
          ? "Đang hỏi model thêm gợi ý…"
          : failure ?? data.message ?? (data.suggestions.length ? "Bấm để thêm hoặc bỏ khỏi danh sách chủ đề." : "Chưa có gợi ý cho mục tiêu này.")}
      </p>
    </section>
  );
}
