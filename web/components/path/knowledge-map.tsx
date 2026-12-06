"use client";

import { Target } from "lucide-react";
import { useMemo } from "react";
import type { GraphEdge, Step } from "@/lib/api";
import { formatScore } from "@/lib/format";
import { layoutGraph, NODE } from "@/lib/graph-layout";

// shortcut: trên 100 bước thì không vẽ (đồ thị rộng hàng nghìn px, khó đọc), thêm thu gọn theo nhóm khi có lộ trình dài như vậy
export const MAX_DRAWN = 100;

function Node({ goalId, step, style }: { goalId: string; step: Step; style?: React.CSSProperties }) {
  return (
    <a
      href={`/lo-trinh/${goalId}/${step.position}`}
      title={step.concept_name}
      style={{ width: NODE.width, height: NODE.height, ...style }}
      className={`flex flex-col items-center justify-center rounded-lg border-2 bg-card p-2 text-center text-sm leading-tight transition-colors duration-150 hover:bg-muted ${step.is_target ? "border-primary" : "border-input"}`}
    >
      <span className="line-clamp-3 wrap-anywhere">
        {step.position}. {step.concept_name}
      </span>
      {step.is_target && (
        <span className="mt-1 inline-flex items-center gap-1 text-primary">
          <Target aria-hidden className="size-4" />
          Cần đạt
        </span>
      )}
    </a>
  );
}

/** Bản đồ kiến thức. Phần vẽ cạnh là trang trí với trình đọc màn hình; PrerequisiteList là bản tương đương. */
export function KnowledgeMap({ goalId, steps, edges }: { goalId: string; steps: Step[]; edges: GraphEdge[] }) {
  const drawn = steps.length <= MAX_DRAWN;
  const view = useMemo(() => (drawn ? layoutGraph(steps.map((s) => s.concept_key), edges) : null), [drawn, steps, edges]);
  if (!view)
    return <p className="text-muted-foreground">Lộ trình có {steps.length} bước nên không vẽ bản đồ. Xem các quan hệ ở danh sách bên dưới.</p>;
  const byKey = new Map(steps.map((s) => [s.concept_key, s]));
  return (
    <div className="space-y-4">
      {view.nodes.length > 0 && (
        <div
          role="region"
          aria-label="Bản đồ kiến thức, cuộn được"
          tabIndex={0}
          className="overflow-auto rounded-lg border bg-muted p-2 max-h-[70vh]"
        >
          <div className="relative mx-auto" style={{ width: view.width, height: view.height }}>
            <svg aria-hidden width={view.width} height={view.height} className="absolute inset-0 text-muted-foreground">
              <defs>
                <marker id="mui-ten" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="8" markerHeight="8" orient="auto">
                  <path d="M0 0 10 5 0 10z" fill="currentColor" />
                </marker>
              </defs>
              {view.routes.map(({ index, points }) => (
                <polyline
                  key={index}
                  data-edge={`${edges[index].from}→${edges[index].to}`}
                  points={points.map((p) => `${p.x},${p.y}`).join(" ")}
                  fill="none"
                  stroke="currentColor"
                  strokeWidth={1.5}
                  markerEnd="url(#mui-ten)"
                />
              ))}
            </svg>
            {view.routes.map(({ index, label }) => (
              <span
                key={index}
                aria-hidden
                className="absolute -translate-x-1/2 -translate-y-1/2 rounded bg-muted px-1 text-sm leading-tight"
                style={{ left: label.x, top: label.y }}
              >
                {formatScore(edges[index].confidence)}
              </span>
            ))}
            {view.nodes.map(({ key, x, y }) => (
              <Node key={key} goalId={goalId} step={byKey.get(key)!} style={{ position: "absolute", left: x, top: y }} />
            ))}
          </div>
        </div>
      )}
      {view.isolated.length > 0 && (
        <div>
          <p className="mb-2 text-sm text-muted-foreground">Không có quan hệ tiên quyết với bước khác:</p>
          <div className="flex flex-wrap gap-2">
            {view.isolated.map((key) => (
              <Node key={key} goalId={goalId} step={byKey.get(key)!} />
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
