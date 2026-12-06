"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { ArrowLeft } from "lucide-react";
import { ListSkeleton } from "@/components/list-skeleton";
import { Notice } from "@/components/notice";
import { Button } from "@/components/ui/button";
import type { LessonView } from "@/lib/api";
import { ApiError, request } from "@/lib/client-api";
import { formatDay } from "@/lib/schedule";
import { useApi } from "@/lib/use-api";
import { Quiz } from "./quiz";
import { Reviews } from "./reviews";
import { SourcePassage } from "./source-passage";
import { TipCard } from "./tip-card";

const generating = (view: LessonView) => view.quiz.status === "generating";
type Action = NonNullable<LessonView["not_understood"]["last_action"]>;

export function LessonScreen({ goalId, position, day }: { goalId: string; position: number; day?: string }) {
  const base = `/goals/${goalId}/steps/${position}`;
  const { data: latest, error, reload, replace } = useApi<LessonView>(`${base}/lesson`, generating);
  const [busy, setBusy] = useState<"create" | "confused" | null>(null);
  const [failure, setFailure] = useState<string | null>(null);
  const [action, setAction] = useState<Action | null>(null);
  // Nguồn bị đổi giữa bài: giữ bài đang đọc tới khi người học mở nguồn mới, chỉ lượt ôn được làm mới.
  const [held, setHeld] = useState<LessonView | null>(null);
  const data = held && latest ? { ...held, reviews: latest.reviews } : latest;
  // Lượt ôn đã có khi bắt đầu làm bài. Lượt thêm sau đó hiện dưới kết quả, để không đẩy phần đang đọc.
  const [known, setKnown] = useState<Set<string> | null>(null);
  const title = useRef<HTMLHeadingElement>(null);
  const answer = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (action) answer.current?.focus();
  }, [action]);

  // Mở từ Tiến độ bằng #on-<id>: lúc trình duyệt tìm neo thì lượt ôn chưa tải xong.
  const loaded = latest !== undefined;
  useEffect(() => {
    if (loaded && location.hash.startsWith("#on-")) document.getElementById(location.hash.slice(1))?.focus();
  }, [loaded]);

  async function run(kind: "create" | "confused") {
    if (busy) return;
    setBusy(kind);
    setFailure(null);
    setAction(null);
    try {
      const view = await request<LessonView>(kind === "create" ? `${base}/lesson` : `${base}/not-understood`, { method: "POST" });
      if (kind === "confused") {
        setHeld(null);
        setKnown(null);
        replace(view);
        setAction(view.not_understood.last_action);
      } else reload();
    } catch (e) {
      setFailure((e as ApiError).message);
    }
    setBusy(null);
  }

  const back = (
    <Link href={day ? `/lich?muc-tieu=${goalId}&ngay=${day}#ngay-${day}` : `/lich?muc-tieu=${goalId}`} prefetch={false} className="inline-flex min-h-11 items-center gap-2 text-primary underline underline-offset-4">
      <ArrowLeft aria-hidden className="size-4" />
      {day ? `Lịch học ${formatDay(day)}` : "Lịch học"}
    </Link>
  );

  if (!data)
    return (
      <div className="mx-auto max-w-3xl space-y-4">
        {back}
        <h1 className="text-2xl font-semibold">Bước {position}</h1>
        {error ? (
          <Notice kind="error">
            <p>{error.message}</p>
            {error.status !== 404 && (
              <Button variant="outline" className="text-foreground" onClick={reload}>
                Thử lại
              </Button>
            )}
          </Notice>
        ) : (
          <ListSkeleton label="Đang tải trang học…" />
        )}
      </div>
    );

  const { quiz, reviews } = data;
  const quizTitle = day ? "Luyện tập theo khái niệm" : "Kiểm tra";
  const added = reviews.filter((r) => known && !known.has(r.id));
  const ready = data.lesson?.status === "done";
  const createButton = (label: string) => (
    <div className="space-y-2">
      <Button onClick={() => run("create")} disabled={busy !== null}>
        {busy === "create" ? "Đang gửi…" : label}
      </Button>
      <p className="text-sm text-muted-foreground">Gửi đoạn này tới model, dùng hai lượt gọi trong ngày. Nội dung được lưu để mở lại.</p>
    </div>
  );

  return (
    <article className="mx-auto max-w-3xl space-y-8">
      <header className="space-y-2">
        {back}
        <h1 ref={title} tabIndex={-1} className="text-3xl leading-tight font-semibold wrap-anywhere">
          {data.position}. {data.concept.name}
        </h1>
        {data.concept.aliases.length > 0 && <p className="wrap-anywhere">Còn gọi: {data.concept.aliases.join(", ")}</p>}
        <p className="text-muted-foreground wrap-anywhere">{data.reason}</p>
      </header>

      {error && (
        <Notice kind="error">
          <p>{error.message}</p>
          <Button variant="outline" className="text-foreground" onClick={reload}>
            Thử lại
          </Button>
        </Notice>
      )}
      {failure && <Notice kind="error">{failure}</Notice>}

      {data.opening_tip ? (
        <TipCard key={data.opening_tip.id} tip={data.opening_tip} title="Mẹo mở đầu" />
      ) : (
        ready && (
          <p className="text-muted-foreground">
            {data.hidden_tips.length ? "Mẹo bạn báo sai đã được ẩn." : "Đoạn này chưa có mẹo mở đầu nào qua được kiểm chứng."}
          </p>
        )
      )}

      <SourcePassage view={data} />

      {data.practice.length > 0 && (
        <section aria-labelledby="cach-luyen" className="space-y-3">
          <h2 id="cach-luyen" className="text-xl font-semibold">
            Gợi ý cách luyện
          </h2>
          <ul className="space-y-3">
            {data.practice.map((p) => (
              <li key={p.knowledge_type} className="space-y-1 rounded-lg border bg-card p-4 wrap-anywhere">
                <h3 className="font-semibold">{p.label}</h3>
                <p className="max-w-[65ch] leading-[1.7]">{p.method}</p>
                <p className="text-sm text-muted-foreground">{p.why}</p>
              </li>
            ))}
          </ul>
        </section>
      )}

      <div className="space-y-4">
        <Button variant="outline" onClick={() => run("confused")} disabled={busy !== null}>
          {busy === "confused" ? "Đang tìm cách khác…" : "Chưa hiểu"}
        </Button>
        <div ref={answer} tabIndex={-1} className="space-y-4">
          {action && (
            <Notice kind="neutral">
              <p>{action.message}</p>
              {action.action === "exhausted" && (
                <Link href="/tai-lieu" prefetch={false} className="inline-flex min-h-11 items-center underline underline-offset-4">
                  Tải thêm tài liệu
                </Link>
              )}
            </Notice>
          )}
          {data.alternative_tip && <TipCard key={data.alternative_tip.id} tip={data.alternative_tip} title="Cách giải thích khác" />}
        </div>
      </div>

      <Reviews
        id="on-tap"
        title="Cần ôn trước khi làm tiếp"
        goalId={goalId}
        reviews={reviews.filter((r) => !added.includes(r))}
        onDone={reload}
      />

      {quiz.status === "ready" && data.lesson ? (
        <Quiz
          key={data.lesson.id}
          view={data}
          title={quizTitle}
          onAttempt={(attempt) => {
            setKnown((ids) => ids ?? new Set(reviews.map((r) => r.id)));
            if (attempt.decision.switched_source) setHeld(data);
            reload();
          }}
          onOpenNewSource={() => {
            setHeld(null);
            setKnown(null);
            title.current?.focus();
          }}
        />
      ) : (
        <section aria-labelledby="quiz" className="space-y-4">
          <h2 id="quiz" className="text-xl font-semibold">
            {quizTitle}
          </h2>
          {quiz.status === "not_generated" && (
            <>
              <p>Nguồn này chưa có mẹo và câu hỏi.</p>
              {createButton("Tạo mẹo và quiz")}
            </>
          )}
          {quiz.status === "generating" && <Notice kind="info">Đang tạo mẹo và quiz… Bạn có thể rời trang, kết quả vẫn được lưu.</Notice>}
          {quiz.status === "error" && (
            <>
              <Notice kind="error">{quiz.message}</Notice>
              {createButton("Thử tạo lại")}
            </>
          )}
          {quiz.status === "insufficient" && (
            <Notice kind="warn">
              <p>{quiz.message}</p>
              <Link href="/tai-lieu" prefetch={false} className="inline-flex min-h-11 items-center underline underline-offset-4">
                Tải thêm tài liệu
              </Link>
            </Notice>
          )}
        </section>
      )}
      <Reviews id="on-tap-moi" title="Cần ôn (vừa thêm)" goalId={goalId} reviews={added} onDone={reload} />
      {day && (
        <div className="border-t pt-4">
          <Button asChild>
            <Link href={`/lich?muc-tieu=${goalId}&ngay=${day}#ngay-${day}`} prefetch={false}>Về nội dung trong ngày</Link>
          </Button>
        </div>
      )}
    </article>
  );
}
