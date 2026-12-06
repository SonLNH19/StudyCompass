"use client";

import Link from "next/link";
import { useEffect, useMemo } from "react";
import { GoalScreen } from "@/components/goals/goal-screen";
import { Notice } from "@/components/notice";
import { Button } from "@/components/ui/button";
import type { Goal, LearningPath } from "@/lib/api";
import { never, useApi } from "@/lib/use-api";
import { KnowledgeMap } from "./knowledge-map";
import { MissingList } from "./missing-list";
import { PrerequisiteList } from "./prerequisite-list";
import { ResearchPanel } from "./research-panel";

/** Phần tài liệu của từng mục tiêu ở màn Tài liệu: tìm trên web, bản đồ rút từ tài liệu, phần còn thiếu. */
export function GoalMaterials() {
  return (
    <GoalScreen empty="Bạn chưa có mục tiêu nào. Tạo mục tiêu để biết tài liệu còn thiếu phần nào.">
      {(goal) => <Materials key={goal.id} goal={goal} />}
    </GoalScreen>
  );
}

function Materials({ goal }: { goal: Goal }) {
  const { data, error, reload } = useApi<LearningPath>(`/goals/${goal.id}/path`, never);
  const path = `/lich?muc-tieu=${goal.id}`;
  // Bản đồ và danh sách chỉ gồm khái niệm thuộc lộ trình của mục tiêu này.
  const { edges, removed, sources } = useMemo(() => {
    const keys = new Set(data?.steps.map((s) => s.concept_key));
    const inside = (e: { from: string; to: string }) => keys.has(e.from) && keys.has(e.to);
    return {
      edges: data?.graph.edges.filter(inside) ?? [],
      removed: data?.graph.removed_edges.filter(inside) ?? [],
      sources: new Map(data?.graph.concepts.flatMap((c) => c.evidence.map((e) => [e.chunk_id, e.source_id] as const))),
    };
  }, [data]);

  // Liên kết "#con-thieu" từ màn Lộ trình: phần này chỉ có sau khi tải xong, nên tự đưa tới.
  useEffect(() => {
    if (data && window.location.hash === "#con-thieu") document.getElementById("con-thieu")?.focus();
  }, [data]);

  return (
    <div className="space-y-8">
      {/* Lượt research xong thì lộ trình đã được dựng lại ở máy chủ. */}
      <ResearchPanel goalId={goal.id} onDone={reload} />
      {error?.status === 404 && !data && (
        <p>
          Mục tiêu chưa có lộ trình nên chưa biết tài liệu còn thiếu phần nào.{" "}
          <Link href={path} prefetch={false} className="text-primary underline underline-offset-4">
            Dựng lộ trình
          </Link>
        </p>
      )}
      {error && error.status !== 404 && (
        <Notice kind="error">
          <p>{error.message}</p>
          <Button variant="outline" className="text-foreground" onClick={reload}>
            Thử lại
          </Button>
        </Notice>
      )}
      {data && data.steps.length > 0 && (
        <section aria-labelledby="ban-do" className="space-y-4">
          <h2 id="ban-do" className="text-lg font-semibold">
            Bản đồ kiến thức
          </h2>
          <KnowledgeMap goalId={goal.id} steps={data.steps} edges={edges} />
          {edges.length > 0 && <PrerequisiteList edges={edges} removed={removed} sources={sources} />}
        </section>
      )}
      {data && (
        <section aria-labelledby="con-thieu" className="space-y-4">
          <h2 id="con-thieu" tabIndex={-1} className="text-lg font-semibold">
            Tài liệu còn thiếu
          </h2>
          {data.missing.length > 0 ? (
            <MissingList goalId={goal.id} items={data.missing} sources={sources} />
          ) : (
            <p className="text-muted-foreground">Các đoạn đã trích không cho thấy phần nào còn thiếu.</p>
          )}
        </section>
      )}
    </div>
  );
}
