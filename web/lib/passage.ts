import type { Quote } from "./api";
import { segments, type Segment } from "./quotes";

export type Block = { kind: "heading" | "item" | "math" | "text"; runs: Segment[] };
/** Một mục của đoạn: tiêu đề (nếu có) và các khối theo sau nó. */
export type Group = { heading?: Block; blocks: Block[] };

const HEADING = /^(?:\d+(?:\.\d+)*[.)]|[a-zđ]\)|[IVX]+[.)])\s+\S/i;
const ITEM = /^\s*[-•+*]\s+/;
export function formulas(text: string) {
  const pattern = /(?<!\\)(?:\\\(([\s\S]+?)\\\)|\\\[([\s\S]+?)\\\]|\$\$([\s\S]+?)(?<!\\)\$\$|\$(?![\s$])((?:\\.|[^$\n\\])+?)(?<![\s\\])\$(?![\d$]))/g;
  return Array.from(text.matchAll(pattern), (match) => ({
    start: match.index,
    end: match.index + match[0].length,
    tex: match[1] ?? match[2] ?? match[3] ?? match[4],
    display: match[2] !== undefined || match[3] !== undefined,
  }));
}

/** Chia đoạn theo dòng trống thành khối: tiêu đề mục, ý gạch đầu dòng, công thức đứng riêng, đoạn văn.
 * Chỗ trích (quotes, đếm theo điểm mã trên cả đoạn) được giữ đúng vị trí trong từng khối. */
export function passage(text: string, quotes: Quote[]): Group[] {
  const groups: Group[] = [{ blocks: [] }];
  let offset = 0;
  for (const [i, part] of text.split(/(\n\s*\n)/).entries()) {
    const start = offset;
    offset += Array.from(part).length;
    if (i % 2 || !part.trim()) continue;
    const trimmed = part.trim();
    const [first] = formulas(trimmed);
    const kind: Block["kind"] = ITEM.test(part)
      ? "item"
      : first?.start === 0 && first.end === trimmed.length
        ? "math"
        : HEADING.test(part.trim()) && part.trim().length <= 90 && !/[.:;,]$/.test(part.trim())
          ? "heading"
          : "text";
    // Bỏ dấu gạch đầu dòng nhưng giữ vị trí của chỗ trích.
    const skip = kind === "item" ? Array.from(part.match(ITEM)![0]).length : 0;
    const from = start + skip;
    const shifted = quotes.map((q) => ({ ...q, start: q.start - from, end: q.end - from }));
    const block = { kind, runs: segments(Array.from(part).slice(skip).join(""), shifted) };
    if (kind === "heading") groups.push({ heading: block, blocks: [] });
    else groups.at(-1)!.blocks.push(block);
  }
  return groups.filter((g) => g.heading || g.blocks.length);
}
