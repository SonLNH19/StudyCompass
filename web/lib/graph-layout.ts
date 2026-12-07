import { Graph, layout } from "@dagrejs/dagre";

export const NODE = { width: 184, height: 88 };
const LABEL = { width: 44, height: 24 };
const MARGIN = 8;

type Pair = { from: string; to: string };
export type Placed = { key: string; x: number; y: number };
export type Route = { index: number; points: { x: number; y: number }[]; label: { x: number; y: number } };

/**
 * Xếp tầng từ trên xuống: A → B thì A nằm trên B. Toạ độ nút là góc trên trái, toạ độ nhãn là tâm.
 * Nút không có cạnh không được xếp (dagre dàn chúng thành một hàng rất dài); trả về trong isolated.
 */
export function layoutGraph(keys: string[], edges: Pair[]) {
  const connected = new Set(edges.flatMap((e) => [e.from, e.to]));
  const graph = new Graph();
  graph.setGraph({ rankdir: "TB", nodesep: 24, ranksep: 28, marginx: MARGIN, marginy: MARGIN });
  for (const key of keys) if (connected.has(key)) graph.setNode(key, { ...NODE });
  for (const { from, to } of edges) graph.setEdge(from, to, { ...LABEL, labelpos: "c" });
  layout(graph);

  const nodes: Placed[] = [];
  for (const key of keys) {
    if (!connected.has(key)) continue;
    const { x, y } = graph.node(key) as { x: number; y: number };
    nodes.push({ key, x: x - NODE.width / 2, y: y - NODE.height / 2 });
  }
  const routes: Route[] = edges.map(({ from, to }, index) => {
    const { points, x, y } = graph.edge(from, to) as { points: Route["points"]; x: number; y: number };
    return { index, points, label: { x, y } };
  });
  const { width = 0, height = 0 } = graph.graph() as { width?: number; height?: number };
  return {
    nodes,
    routes,
    isolated: keys.filter((k) => !connected.has(k)),
    width: connected.size ? width : 0,
    height: connected.size ? height : 0,
  };
}
