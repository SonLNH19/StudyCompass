import katex from "katex";
import "katex/dist/katex.min.css";
import { FunctionGraph } from "@/components/lesson/function-graph";
import type { FormulaExample, Quote } from "@/lib/api";
import { cn } from "cn";
import { plotFunction } from "@/lib/function-plot";
import { type Block, formulas, passage } from "@/lib/passage";
import type { Segment } from "@/lib/quotes";

function Formula({ tex, display }: { tex: string; display?: boolean }) {
  // trust mặc định false: KaTeX không dựng \href, \url… nên chữ từ tài liệu không thành liên kết hay HTML.
  const html = katex.renderToString(tex, { displayMode: display, throwOnError: false, strict: "ignore", output: "htmlAndMathml" });
  return <span className={display ? "block overflow-x-auto py-1" : undefined} dangerouslySetInnerHTML={{ __html: html }} />;
}

function Runs({ runs, display }: { runs: Segment[]; display?: boolean }) {
  const text = runs.map((run) => run.text).join("");
  const nodes: React.ReactNode[] = [];
  let pos = 0;
  let runIndex = 0;
  let runEnd = runs[0]?.text.length ?? 0;

  function append(content: React.ReactNode, marked: boolean) {
    nodes.push(marked ? (
      <mark key={nodes.length} className="bg-warn-bg text-foreground underline decoration-warn underline-offset-4">
        {content}
      </mark>
    ) : <span key={nodes.length}>{content}</span>);
  }

  function consume(end: number, formula?: React.ReactNode) {
    let marked = false;
    while (pos < end) {
      if (pos === runEnd) {
        runEnd += runs[++runIndex].text.length;
        continue;
      }
      const next = Math.min(end, runEnd);
      const mark = runs[runIndex].mark;
      if (formula) marked ||= mark;
      else append(text.slice(pos, next), mark);
      pos = next;
    }
    if (formula) append(formula, marked);
  }

  for (const match of formulas(text)) {
    consume(match.start);
    consume(match.end, <Formula tex={match.tex} display={display || match.display} />);
  }
  consume(text.length);
  return nodes;
}

export function MathText({ text }: { text: string }) {
  if (!/[\\$]/.test(text)) return text;
  return <Runs runs={[{ text, mark: false }]} />;
}

/** Ví dụ và đồ thị cho công thức đã xuất hiện trong khối; mỗi công thức chỉ minh họa ở lần xuất hiện đầu. */
type Illustrate = (block: Block) => React.ReactNode;

function illustrator(examples: FormulaExample[]): Illustrate {
  const used = new Set<string>();
  return function illustrate(block) {
    const matches = formulas(block.runs.map((r) => r.text).join(""));
    const nodes: React.ReactNode[] = [];
    for (const match of matches) {
      const tex = match.tex.trim();
      const fn = plotFunction(tex);
      if (fn && !used.has(`do-thi:${fn.label}`)) {
        used.add(`do-thi:${fn.label}`);
        nodes.push(<FunctionGraph key={`g${nodes.length}`} fn={fn} />);
      }
      for (const example of examples.filter((e) => e.formula.trim() === tex && !used.has(`vi-du:${tex}`))) {
        used.add(`vi-du:${tex}`);
        nodes.push(
          <aside key={`e${nodes.length}`} aria-label="Ví dụ thay số" className="space-y-1 rounded-md border-l-4 border-primary bg-muted/60 p-3 font-sans text-base">
            <p className="font-medium">Ví dụ</p>
            <p className="wrap-anywhere">
              <MathText text={example.example} />
            </p>
            <p className="text-sm text-muted-foreground">
              Đã tính lại: {example.checks.map((c) => `${c.expression} = ${c.value.toLocaleString("vi-VN", { maximumFractionDigits: 6 })}`).join("; ")}
            </p>
          </aside>,
        );
      }
    }
    return nodes.length ? <div className="space-y-3">{nodes}</div> : null;
  };
}

function Blocks({ blocks, illustrate }: { blocks: Block[]; illustrate: Illustrate }) {
  const out: React.ReactNode[] = [];
  for (let i = 0; i < blocks.length; i++) {
    const block = blocks[i];
    if (block.kind === "item") {
      const items = [block];
      while (blocks[i + 1]?.kind === "item") items.push(blocks[++i]);
      out.push(
        <ul key={i} className="list-disc space-y-2 pl-6 marker:text-primary">
          {items.map((item, j) => (
            <li key={j} className="space-y-3 whitespace-pre-line">
              <div>
                <Runs runs={item.runs} />
              </div>
              {illustrate(item)}
            </li>
          ))}
        </ul>,
      );
      continue;
    }
    out.push(
      block.kind === "math" ? (
        <div key={i} className="rounded-md bg-muted px-4 py-3 text-center">
          <Runs runs={block.runs} display />
        </div>
      ) : (
        <p key={i} className="whitespace-pre-line">
          <Runs runs={block.runs} />
        </p>
      ),
    );
    const extra = illustrate(block);
    if (extra) out.push(<div key={`${i}-minh-hoa`}>{extra}</div>);
  }
  return out;
}

/** Đoạn tài liệu chia theo mục thành từng thẻ, công thức LaTeX được dựng lại, chỗ trích được đánh dấu.
 * Dưới khối có công thức: đồ thị nếu là hàm số mũ hoặc lôgarit, và ví dụ thay số đã kiểm chứng nếu có. */
export function PassageText({ text, quotes, examples = [], className }: {
  text: string;
  quotes: Quote[];
  examples?: FormulaExample[];
  className?: string;
}) {
  const illustrate = illustrator(examples);
  return (
    <div className={cn("max-w-[68ch] space-y-4 font-source text-lg leading-[1.75] wrap-anywhere", className)}>
      {passage(text, quotes).map((group, i) =>
        group.heading ? (
          <section key={i} className="space-y-3 rounded-lg border bg-card p-4 md:p-5">
            <h3 className="font-sans text-lg font-semibold text-primary">
              <Runs runs={group.heading.runs} />
            </h3>
            <Blocks blocks={group.blocks} illustrate={illustrate} />
          </section>
        ) : (
          <div key={i} className="space-y-3">
            <Blocks blocks={group.blocks} illustrate={illustrate} />
          </div>
        ),
      )}
    </div>
  );
}
