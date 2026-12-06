"""Gộp khái niệm, dựng đồ thị tiên quyết và chọn lộ trình. Hàm thuần, không đọc cơ sở dữ liệu.

Cạnh A → B nghĩa là A là tiên quyết của B. Một cạnh chỉ được tạo khi model đưa ra quan hệ đó kèm câu
trích đã kiểm tra trong đoạn nguồn. Thứ tự xuất hiện trong tài liệu và việc đoạn giải thích B có nhắc
A hay không (ý tưởng RefD) chỉ tăng hoặc giảm độ tin cậy của cạnh.
"""
import heapq

from .textnorm import contains_name, name_key

BASE_CONFIDENCE = 0.6
EXTRA_EVIDENCE = 0.1
ORDER_SIGNAL = 0.1
REFD_SIGNAL = 0.1


class _Union:
    def __init__(self):
        self.parent = {}

    def find(self, x):
        self.parent.setdefault(x, x)
        while self.parent[x] != x:
            self.parent[x] = self.parent[self.parent[x]]
            x = self.parent[x]
        return x

    def union(self, a, b):
        a, b = self.find(a), self.find(b)
        if a != b:
            self.parent[max(a, b)] = min(a, b)


def build_graph(analyses: list[dict]) -> dict:
    """analyses: [{"chunk": {"id", "source_id", "filename", "rank", "text", "location"}, "concepts": [...]}]

    "rank" là thứ tự của đoạn trong kho tài liệu (nguồn tải trước, đoạn đứng trước thì nhỏ hơn).
    "concepts" là kết quả của concept_extraction.verify.
    """
    analyses = sorted(analyses, key=lambda a: a["chunk"]["rank"])
    mentions = [(a["chunk"], c) for a in analyses for c in a["concepts"]]

    names = _Union()
    for _, c in mentions:
        keys = [name_key(n) for n in [c["name"], *c["aliases"]]]
        for k in keys:
            names.union(keys[0], k)

    groups: dict[str, dict] = {}
    for chunk, c in mentions:
        root = names.find(name_key(c["name"]))
        g = groups.setdefault(root, {"forms": {}, "evidence": [], "rank": chunk["rank"]})
        for i, form in enumerate([c["name"], *c["aliases"]]):
            # Tên dùng làm tên chính ở đoạn định nghĩa được ưu tiên làm tên hiển thị.
            score = (2 if i == 0 and c["defined_here"] else 1 if i == 0 else 0)
            seen = g["forms"].setdefault(name_key(form), {"form": form, "score": 0, "rank": chunk["rank"]})
            seen["score"] += score
        g["evidence"].append({
            "chunk_id": chunk["id"], "source_id": chunk["source_id"], "filename": chunk["filename"],
            "location": chunk["location"], "rank": chunk["rank"], "defined_here": c["defined_here"],
            "quote": c["quote"],
        })
        g["rank"] = min(g["rank"], chunk["rank"])

    concepts, key_of_root = {}, {}
    for root, g in groups.items():
        best = max(g["forms"].values(), key=lambda f: (f["score"], -f["rank"]))
        key = name_key(best["form"])
        key_of_root[root] = key
        concepts[key] = {
            "key": key,
            "name": best["form"],
            "aliases": sorted((f["form"] for k, f in g["forms"].items() if k != key), key=name_key),
            "rank": g["rank"],
            "evidence": sorted(g["evidence"], key=lambda e: (not e["defined_here"], e["rank"])),
        }

    def concept_for(name):
        key = name_key(name)
        return key_of_root.get(names.find(key)) if key in names.parent else None

    texts = {chunk["id"]: chunk["text"] for chunk, _ in mentions}

    raw_edges, unresolved = {}, []
    for chunk, c in mentions:
        target = concept_for(c["name"])
        for p in c["prerequisites"]:
            source = concept_for(p["name"])
            evidence = {"chunk_id": chunk["id"], "quote": p["quote"]}
            if source is None:
                unresolved.append({"name": p["name"], "needed_by": target, "evidence": evidence})
            elif source != target:
                raw_edges.setdefault((source, target), []).append(evidence)

    edges = [_edge(concepts, texts, a, b, ev) for (a, b), ev in sorted(raw_edges.items())]
    kept, removed = _break_cycles(concepts, edges)
    return {
        "concepts": concepts,
        "edges": kept,
        "removed_edges": removed,
        "unresolved": _merge_unresolved(unresolved),
        "order": _topological(concepts, kept),
    }


def _all_names(concept):
    return [concept["name"], *concept["aliases"]]


def _mentions(texts, concept, other) -> bool:
    """Đoạn giải thích concept (hoặc mọi đoạn nhắc tới nó, nếu không đoạn nào giải thích) có nhắc tên nào của other không."""
    evidence = [e for e in concept["evidence"] if e["defined_here"]] or concept["evidence"]
    return any(contains_name(texts[e["chunk_id"]], n) for e in evidence for n in _all_names(other))


def _edge(concepts, texts, a, b, evidence):
    signals = {"llm": BASE_CONFIDENCE + EXTRA_EVIDENCE * min(len(evidence) - 1, 2)}
    ra, rb = concepts[a]["rank"], concepts[b]["rank"]
    signals["order"] = ORDER_SIGNAL if ra < rb else -ORDER_SIGNAL if ra > rb else 0.0
    b_mentions_a, a_mentions_b = _mentions(texts, concepts[b], concepts[a]), _mentions(texts, concepts[a], concepts[b])
    signals["refd"] = REFD_SIGNAL if b_mentions_a and not a_mentions_b else -REFD_SIGNAL if a_mentions_b and not b_mentions_a else 0.0
    confidence = round(min(0.99, max(0.05, sum(signals.values()))), 2)
    return {"from": a, "to": b, "confidence": confidence,
            "signals": {k: round(v, 2) for k, v in signals.items()}, "evidence": evidence}


def _find_cycle(nodes, edges):
    """Một chu trình (danh sách cạnh) hoặc None. Duyệt sâu bằng ngăn xếp tường minh, không đệ quy,
    để chuỗi tiên quyết dài bao nhiêu cũng không tràn ngăn xếp."""
    out = {}
    for e in edges:
        out.setdefault(e["from"], []).append(e)
    state = {}                      # 1: đang trên đường đi, 2: đã xét xong
    for root in sorted(nodes):
        if root in state:
            continue
        state[root] = 1
        path = []                   # cạnh từ root tới đỉnh đang xét
        frames = [(root, iter(out.get(root, [])))]
        while frames:
            node, pending = frames[-1]
            edge = next(pending, None)
            if edge is None:
                state[node] = 2
                frames.pop()
                if path:
                    path.pop()
                continue
            target = edge["to"]
            if state.get(target) == 1:
                cycle = path + [edge]
                start = next(i for i, e in enumerate(cycle) if e["from"] == target)
                return cycle[start:]
            if target not in state:
                state[target] = 1
                path.append(edge)
                frames.append((target, iter(out.get(target, []))))
    return None


def _break_cycles(concepts, edges):
    """Bỏ cạnh yếu nhất của từng chu trình rồi kiểm tra lại, tới khi không còn chu trình."""
    kept, removed = list(edges), []
    while cycle := _find_cycle(concepts, kept):
        # Hòa điểm: bỏ cạnh đi ngược thứ tự tài liệu trước, rồi theo tên để kết quả ổn định.
        weakest = min(cycle, key=lambda e: (e["confidence"], -concepts[e["from"]]["rank"], e["from"], e["to"]))
        kept.remove(weakest)
        path = [concepts[e["from"]]["name"] for e in cycle] + [concepts[cycle[0]["from"]]["name"]]
        removed.append({**weakest, "reason": "bỏ để phá chu trình " + " → ".join(path)})
    return kept, removed


def _topological(concepts, edges):
    indegree = {k: 0 for k in concepts}
    out = {k: [] for k in concepts}
    for e in edges:
        indegree[e["to"]] += 1
        out[e["from"]].append(e["to"])
    ready = [(concepts[k]["rank"], k) for k, d in indegree.items() if d == 0]
    heapq.heapify(ready)
    order = []
    while ready:
        _, k = heapq.heappop(ready)
        order.append(k)
        for n in out[k]:
            indegree[n] -= 1
            if indegree[n] == 0:
                heapq.heappush(ready, (concepts[n]["rank"], n))
    assert len(order) == len(concepts), "còn chu trình sau khi phá"
    return order


def _merge_unresolved(items):
    merged = {}
    for item in items:
        m = merged.setdefault(name_key(item["name"]), {"name": item["name"], "needed_by": [], "evidence": []})
        if item["needed_by"] not in m["needed_by"]:
            m["needed_by"].append(item["needed_by"])
        m["evidence"].append(item["evidence"])
    return list(merged.values())


def build_path(graph: dict, topics: list[str]) -> dict:
    """Các bước học cho mục tiêu: khái niệm cần đạt cùng mọi khái niệm nền của chúng, theo thứ tự tiên quyết."""
    concepts = graph["concepts"]
    by_name = {name_key(n): k for k, c in concepts.items() for n in _all_names(c)}
    targets, unmatched = set(), []
    for topic in topics:
        key = by_name.get(name_key(topic))
        (targets.add(key) if key else unmatched.append(topic))

    parents = {k: [] for k in concepts}
    children = {k: [] for k in concepts}
    for e in graph["edges"]:
        parents[e["to"]].append(e)
        children[e["from"]].append(e["to"])
    needed, frontier = set(), list(targets)
    while frontier:
        k = frontier.pop()
        if k not in needed:
            needed.add(k)
            frontier.extend(e["from"] for e in parents[k])

    steps = []
    for key in graph["order"]:
        if key not in needed:
            continue
        c = concepts[key]
        best = c["evidence"][0]
        requires = [concepts[e["from"]]["name"] for e in parents[key]]
        needed_for = [concepts[child]["name"] for child in children[key] if child in needed]
        reason = []
        if key in targets:
            reason.append("Khái niệm trong mục tiêu.")
        if needed_for:
            reason.append("Là nền của: " + ", ".join(needed_for) + ".")
        if requires:
            reason.append("Học sau: " + ", ".join(requires) + ".")
        steps.append({
            "concept_key": key,
            "concept_name": c["name"],
            "aliases": c["aliases"],
            "is_target": key in targets,
            "chunk_id": best["chunk_id"],
            "quote": best["quote"],
            "backup_chunk_ids": [e["chunk_id"] for e in c["evidence"][1:] if e["chunk_id"] != best["chunk_id"]],
            "requires": [e["from"] for e in parents[key]],
            "reason": " ".join(reason),
        })

    missing = [{"name": t, "kind": "topic", "message": f"Chưa có phần “{t}” trong các đoạn đã phân tích."}
               for t in unmatched]
    for u in graph["unresolved"]:
        users = [k for k in u["needed_by"] if k in needed]
        if users:
            names = ", ".join(concepts[k]["name"] for k in users)
            missing.append({"name": u["name"], "kind": "prerequisite", "needed_by": users, "evidence": u["evidence"],
                            "message": f"Thiếu phần “{u['name']}”, cần để học {names}. Tài liệu nhắc tới nhưng chưa có đoạn giải thích."})
    return {"steps": steps, "missing": missing}
