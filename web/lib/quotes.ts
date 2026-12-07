import type { Quote } from "./api";

export type Segment = { text: string; mark: boolean };

/** Chia text thành phần thường và phần được trích. Vị trí của API đếm theo điểm mã, không theo UTF-16. */
export function segments(text: string, quotes: Quote[]): Segment[] {
  const points = Array.from(text);
  const result: Segment[] = [];
  let at = 0;
  for (const { start, end } of [...quotes].sort((a, b) => a.start - b.start)) {
    const from = Math.max(start, at);
    if (end <= from) continue;
    if (from > at) result.push({ text: points.slice(at, from).join(""), mark: false });
    const last = result.at(-1);
    const piece = points.slice(from, end).join("");
    if (from === at && last?.mark) last.text += piece;
    else result.push({ text: piece, mark: true });
    at = end;
  }
  if (at < points.length) result.push({ text: points.slice(at).join(""), mark: false });
  return result;
}
