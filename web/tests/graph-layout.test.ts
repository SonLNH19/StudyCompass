import { expect, test } from "vitest";
import { layoutGraph, NODE } from "@/lib/graph-layout";

const edge = (text: string) => ({ from: text[0], to: text[1] });
const overlap = (a: number, b: number, size: number) => Math.abs(a - b) < size;

test.each([
  ["chuỗi", "abc", ["ab", "bc"]],
  ["kim cương", "abcd", ["ab", "ac", "bd", "cd"]],
  ["cạnh bắc cầu", "abc", ["ab", "bc", "ac"]],
  ["hai cụm", "abcd", ["ab", "cd"]],
])("%s: tiên quyết ở trên, nút và nhãn không chồng nhau", (_, keys, pairs) => {
  const edges = pairs.map(edge);
  const view = layoutGraph([...keys], edges);
  const at = Object.fromEntries(view.nodes.map((n) => [n.key, n]));
  for (const { from, to } of edges) expect(at[from].y + NODE.height).toBeLessThanOrEqual(at[to].y);
  view.nodes.forEach((a, i) =>
    view.nodes.slice(i + 1).forEach((b) => expect(overlap(a.x, b.x, NODE.width) && overlap(a.y, b.y, NODE.height)).toBe(false)),
  );
  for (const { label } of view.routes)
    for (const n of view.nodes)
      expect(label.x > n.x && label.x < n.x + NODE.width && label.y > n.y && label.y < n.y + NODE.height).toBe(false);
  for (const n of view.nodes) {
    expect(n.x >= 0 && n.y >= 0).toBe(true);
    expect(n.x + NODE.width <= view.width && n.y + NODE.height <= view.height).toBe(true);
  }
});

test("mỗi cạnh đi từ A tới B và giữ đúng thứ tự đầu vào", () => {
  const view = layoutGraph(["b", "a"], [edge("ab")]);
  const at = Object.fromEntries(view.nodes.map((n) => [n.key, n]));
  const { points } = view.routes[0];
  expect(points[0].y).toBeCloseTo(at.a.y + NODE.height);
  expect(points.at(-1)!.y).toBeCloseTo(at.b.y);
});

test("nút không có cạnh tách riêng; đồ thị rỗng có kích thước 0", () => {
  expect(layoutGraph(["a", "b", "c"], [edge("ab")]).isolated).toEqual(["c"]);
  expect(layoutGraph(["a"], [])).toMatchObject({ nodes: [], routes: [], isolated: ["a"], width: 0, height: 0 });
});
