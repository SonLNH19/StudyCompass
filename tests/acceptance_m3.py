"""Nghiệm thu mốc 3 qua API thật, với máy chủ OpenAI giả. Chạy: python tests/acceptance_m3.py

Không gọi OpenAI thật và không tốn phí: analyzer gọi tests/fake_openai/server.py. Các ca ở đây kiểm tra
logic của hệ thống (kiểm câu trích, cache, usage, gộp tên, đồ thị, lộ trình, phân quyền) với câu trả lời
viết sẵn của model. Chất lượng trích khái niệm của model thật thì thử bằng scripts/thu_phan_tich.py.
"""
import json
import os
import time
import urllib.request

import acceptance_m1 as m1
from acceptance_m1 import account, app_sql, call, compose, ok, read, run

m1.ENV |= {
    "COMPOSE_FILE": os.pathsep.join(["compose.yaml", "tests/mailbox/compose.yaml", "tests/fake_openai/compose.yaml"]),
    "OPENAI_MODEL": "gpt-6-luna", "OPENAI_REASONING_EFFORT": "none", "OPENAI_MAX_CALLS_PER_DAY": "50",
}
FAKE = "http://127.0.0.1:8098"
KEY = "test-key-khong-that"

A_DEF = "Hàm số mũ, còn gọi là hàm mũ, là hàm số có dạng y = a^x với a > 0 và a ≠ 1."
B_DEF = "Logarit là phép toán ngược của hàm mũ: muốn hiểu logarit cần nắm hàm mũ trước."
C_DEF = "Đạo hàm của logarit tự nhiên được tính bằng giới hạn, nên cần học giới hạn trước."
CYCLE = "Có người cho rằng hàm mũ chỉ hiểu rõ khi đã học logarit."
DOC = f"""# Hàm mũ và logarit

## Hàm số mũ

{A_DEF}

## Logarit

{B_DEF}

## Đạo hàm của logarit

{C_DEF}

## Ghi chú

{CYCLE}
""".encode()
INVENTED = "Lũy thừa là phép nhân lặp lại nhiều lần."


def concept(name, quote, aliases=(), defined=True, prerequisites=()):
    return {"name": name, "aliases": list(aliases), "defined_here": defined, "quote": quote,
            "prerequisites": [{"name": n, "quote": q} for n, q in prerequisites]}


CANNED = {
    "Hàm số mũ, còn gọi": {"concepts": [
        concept("Hàm số mũ", "Hàm số mũ, còn gọi là hàm mũ, là hàm số có dạng y = a^x", aliases=["hàm mũ"])]},
    "Logarit là phép toán ngược": {"concepts": [
        concept("Logarit", "Logarit là phép toán ngược của hàm mũ",
                prerequisites=[("hàm mũ", "muốn hiểu logarit cần nắm hàm mũ trước")]),
        concept("Lũy thừa", INVENTED)]},                       # câu trích không có trong đoạn
    "Đạo hàm của logarit tự nhiên": {"concepts": [
        concept("Đạo hàm của logarit", "Đạo hàm của logarit tự nhiên được tính bằng giới hạn",
                prerequisites=[("Logarit", C_DEF), ("giới hạn", C_DEF)])]},
    "Có người cho rằng": {"concepts": [
        concept("Hàm mũ", CYCLE, defined=False, prerequisites=[("Logarit", CYCLE)])]},
}


def fake(method, path, body=None):
    data = json.dumps(body).encode() if body is not None else None
    request = urllib.request.Request(FAKE + path, data=data, method=method, headers={"Content-Type": "application/json"})
    with urllib.request.urlopen(request, timeout=10) as response:
        return json.loads(response.read())


def wait_fake():
    deadline = time.time() + 30
    while True:
        try:
            return fake("GET", "/calls")
        except OSError:
            assert time.time() < deadline, "máy chủ OpenAI giả không chạy"
            time.sleep(0.5)


def analyze(token, chunk_id, expect_status=None):
    status, analysis = call("POST", f"/chunks/{chunk_id}/analysis", token)
    assert status in (200, 202), (status, analysis)
    if expect_status:
        assert status == expect_status, (status, analysis)
    deadline = time.time() + 60
    while analysis["status"] == "queued":
        assert time.time() < deadline, "phân tích quá 60 giây"
        time.sleep(0.3)
        status, analysis = call("GET", f"/chunks/{chunk_id}/analysis", token)
        assert status == 200, (status, analysis)
    return analysis


def chunk_id_with(source, text):
    [chunk] = [c for c in source["chunks"] if text in c["text"]]
    return chunk["id"]


def set_key(key):
    m1.ENV["OPENAI_API_KEY"] = key
    compose("up", "-d", "--wait", "analyzer")


def main():
    compose("down", "-v")
    compose("up", "-d", "--build", "--wait")
    wait_fake()
    fake("POST", "/canned", CANNED)
    an, binh = account("an3@example.com"), account("binh3@example.com")

    # Thiếu khóa: tải và đọc vẫn chạy, yêu cầu phân tích báo lỗi rõ, không có lượt gọi nào.
    source = read(an, DOC, "Hàm mũ.md")
    assert source["status"] == "done" and len(source["chunks"]) == 4, source
    ids = {name: chunk_id_with(source, text) for name, text in [("A", A_DEF), ("B", B_DEF), ("C", C_DEF), ("cycle", CYCLE)]}
    failed = analyze(an, ids["A"])
    assert failed["status"] == "error" and "OPENAI_API_KEY" in failed["error"], failed
    assert fake("GET", "/calls")["count"] == 0
    assert read(an, b"# Ghi chu\n\nVan doc duoc.", "khac.md")["status"] == "done"
    ok("thiếu OPENAI_API_KEY: tải và đọc tài liệu vẫn chạy, phân tích báo thiếu khóa, không gọi model")

    # Có khóa: khái niệm hiện cạnh câu trích nằm đúng trong đoạn, usage là số API trả về.
    set_key(KEY)
    first = analyze(an, ids["A"])
    assert first["status"] == "done", first
    [a] = first["concepts"]
    assert a["name"] == "Hàm số mũ" and a["aliases"] == ["hàm mũ"], a
    quote = a["quote"]
    assert first["chunk"]["text"][quote["start"]:quote["end"]] == quote["text"] == "Hàm số mũ, còn gọi là hàm mũ, là hàm số có dạng y = a^x"
    assert first["chunk"]["id"] == ids["A"] and first["chunk"]["filename"] == "Hàm mũ.md"
    calls = fake("GET", "/calls")
    assert calls["count"] == 1, calls
    sent = calls["calls"][0]
    assert sent["authorized"] and sent["model"] == "gpt-6-luna" and sent["max_output_tokens"] == 2000, sent
    assert sent["store"] is False and sent["strict"] is True and sent["reasoning"] == {"effort": "none"}, sent
    assert A_DEF in sent["passage"] and "<doan_tai_lieu>" in sent["passage"]
    usage = sent["usage"]
    assert first["usage"]["input_tokens"] == usage["input_tokens"] and first["usage"]["output_tokens"] == usage["output_tokens"]
    assert first["usage"]["total_tokens"] == usage["total_tokens"], first["usage"]
    ok("có khóa: khái niệm hiện cạnh câu trích nguyên văn, vị trí câu trích khớp đoạn; usage lưu đúng số API trả")

    # Yêu cầu lại cùng đoạn, model và lời nhắc: trả ngay kết quả đã lưu, không gọi thêm.
    again = analyze(an, ids["A"], expect_status=200)
    assert again["id"] == first["id"] and again["concepts"] == first["concepts"], again
    assert fake("GET", "/calls")["count"] == 1
    status, usage_view = call("GET", "/llm/usage", an)
    assert status == 200 and usage_view["calls_last_24h"] == 1, usage_view
    [total] = usage_view["totals_by_model"]
    assert total["input_tokens"] == usage["input_tokens"] and total["calls"] == 1, total
    ok("yêu cầu lặp lại dùng kết quả đã lưu: không thêm lượt gọi, không thêm token")

    # Câu trích sai bị loại kèm lý do; phần còn lại vẫn dùng được.
    b = analyze(an, ids["B"])
    assert [c["name"] for c in b["concepts"]] == ["Logarit"], b
    [rejected] = b["rejected"]
    assert rejected["item"]["name"] == "Lũy thừa" and "không có nguyên văn" in rejected["reason"], rejected
    assert [p["name"] for p in b["concepts"][0]["prerequisites"]] == ["hàm mũ"]
    for key in ("C", "cycle"):
        assert analyze(an, ids[key])["status"] == "done"
    ok("câu trích không có trong đoạn bị loại kèm lý do, không vào đồ thị")

    # Gộp tên, chu trình, đồ thị.
    status, graph = call("GET", "/concepts", an)
    assert status == 200, graph
    names = [c["name"] for c in graph["concepts"]]
    assert names.count("Hàm số mũ") == 1 and "Hàm mũ" not in names and "hàm mũ" not in names, names
    a_concept = next(c for c in graph["concepts"] if c["name"] == "Hàm số mũ")
    assert a_concept["aliases"] == ["hàm mũ"], a_concept
    assert {e["chunk_id"] for e in a_concept["evidence"]} == {ids["A"], ids["cycle"]}
    edges = {(e["from_name"], e["to_name"]): e for e in graph["edges"]}
    assert ("Hàm số mũ", "Logarit") in edges and ("Logarit", "Đạo hàm của logarit") in edges, edges
    assert all(0 < e["confidence"] <= 1 for e in graph["edges"])
    [removed] = graph["removed_edges"]
    assert (removed["from_name"], removed["to_name"]) == ("Logarit", "Hàm số mũ"), removed
    assert removed["confidence"] < edges[("Hàm số mũ", "Logarit")]["confidence"] and "chu trình" in removed["reason"]
    assert all(e["citation"] for edge in [*graph["edges"], removed] for e in edge["evidence"]), graph
    assert all(e["citation"] for c in graph["concepts"] for e in c["evidence"]), graph
    assert [u["name"] for u in graph["unresolved"]] == ["giới hạn"], graph["unresolved"]
    ok("A có hai tên được gộp thành một khái niệm; chu trình bị phá bằng cạnh yếu nhất; cạnh có độ tin cậy")

    # Mục tiêu và lộ trình.
    goal_body = {"title": "Hiểu đạo hàm của logarit trước kỳ thi", "topics": ["Logarit", "Đạo hàm của logarit", "Tích phân"],
                 "study_days": [2, 6], "hours_per_week": 2, "deadline": "2027-06-30"}
    status, goal = call("POST", "/goals", an, goal_body)
    assert status == 201 and goal["minutes_per_week"] == 120 and goal["study_days"] == [2, 6], goal
    for bad in [{**goal_body, "study_days": [0]}, {**goal_body, "study_days": [2, 2]}, {**goal_body, "deadline": "2020-01-01"},
                {**goal_body, "topics": []}, {**goal_body, "hours_per_week": 0}, {**goal_body, "hours_per_week": 0.001},
                {**goal_body, "title": "  "}, {**goal_body, "title": "a\0b"}, {**goal_body, "topics": ["a\0b"]}]:
        assert call("POST", "/goals", an, bad)[0] == 422, bad
    status, path = call("POST", f"/goals/{goal['id']}/path", an)
    assert status == 201, path
    steps = [s["concept_name"] for s in path["steps"]]
    assert steps == ["Hàm số mũ", "Logarit", "Đạo hàm của logarit"], steps
    for step in path["steps"]:
        status, chunk = call("GET", step["open"], an)
        assert status == 200 and chunk["id"] == step["chunk"]["id"], (status, chunk)
        assert chunk["citation"] and chunk["citation"] == step["chunk"]["citation"], (chunk, step)
        assert chunk["text"][step["quote"]["start"]:step["quote"]["end"]] == step["quote"]["text"], step
        assert step["estimated_minutes"] > 0 and step["reason"], step
    assert path["steps"][0]["chunk"]["id"] == ids["A"]          # mở đoạn định nghĩa, không phải đoạn chỉ nhắc tên
    missing = {(m["kind"], m["name"]): m for m in path["missing"]}
    assert set(missing) == {("topic", "Tích phân"), ("prerequisite", "giới hạn")}, missing
    assert "Tích phân" in missing[("topic", "Tích phân")]["message"]
    assert "Đạo hàm của logarit" in missing[("prerequisite", "giới hạn")]["message"]
    assert call("GET", f"/goals/{goal['id']}/path", an) == (200, path)
    ok("lộ trình: A xuất hiện một lần và đứng trước B; mỗi bước mở được đoạn nguồn; chỉ ra chủ đề và phần nền còn thiếu")

    # Phần thiếu có xuất hiện trong đoạn chưa phân tích: lộ trình vẫn dựng được và chỉ ra đoạn đó.
    hint = read(an, "# Tích phân\n\nTích phân là phép toán ngược của đạo hàm.".encode(), "tich-phan.md")
    hinted_goal = call("POST", "/goals", an, {**goal_body, "topics": ["Tích phân"]})[1]
    status, hinted = call("POST", f"/goals/{hinted_goal['id']}/path", an)
    assert status == 201 and hinted["steps"] == [], (status, hinted)
    [item] = hinted["missing"]
    assert {(h["source_id"], h["chunk_id"], h["citation"]) for h in item["unanalyzed_chunks"]} == {
        (hint["id"], c["id"], c["citation"]) for c in hint["chunks"] if "Tích phân" in c["text"]}, item
    assert call("GET", f"/goals/{hinted_goal['id']}/path", an) == (200, hinted)
    ok("phần thiếu có trong đoạn chưa phân tích: lộ trình dựng được, kèm đoạn nên phân tích")

    # Đoạn quá dài: từ chối trước khi gọi model.
    long_source = read(an, ("# Dài\n\n" + "Câu rất dài về hàm mũ. " * 400).encode(), "dai.md")
    status, body = call("POST", f"/chunks/{long_source['chunks'][0]['id']}/analysis", an)
    assert status == 422 and "8000" in body["detail"], (status, body)
    assert fake("GET", "/calls")["count"] == 4
    ok("đoạn vượt 8000 ký tự bị từ chối trước khi gọi model")

    # Hết hạn mức: báo rõ, ghi lượt gọi lỗi không có usage, tải và đọc vẫn chạy.
    fake("POST", "/mode", {"quota": True})
    extra = read(an, b"# Them\n\nTich phan la phep toan nguoc cua dao ham.", "them.md")
    quota = analyze(an, extra["chunks"][0]["id"])
    assert quota["status"] == "error" and "hết hạn mức" in quota["error"], quota
    status, usage_view = call("GET", "/llm/usage", an)
    latest = usage_view["calls"][0]
    assert (latest["status"], latest["http_status"], latest["error_code"]) == ("http_error", 429, "insufficient_quota"), latest
    assert latest["input_tokens"] is None and latest["output_tokens"] is None, latest
    assert read(an, b"# Sau\n\nVan tai duoc.", "sau.md")["status"] == "done"
    fake("POST", "/mode", {"quota": False})
    ok("hết hạn mức: báo rõ cho người học, không bịa usage, tải và đọc tài liệu vẫn chạy")

    # Phân quyền.
    for method, path_ in [("GET", f"/chunks/{ids['A']}/analysis"), ("POST", f"/chunks/{ids['A']}/analysis"),
                          ("GET", f"/goals/{goal['id']}"), ("GET", f"/goals/{goal['id']}/path"),
                          ("POST", f"/goals/{goal['id']}/path"), ("PATCH", f"/goals/{goal['id']}")]:
        body = {} if method == "PATCH" else None
        status, _ = call(method, path_, binh, body)
        assert status == 404, (method, path_, status)
        assert call(method, path_, None, body)[0] == 401
    assert call("GET", "/concepts", binh)[1] == {"concepts": [], "edges": [], "removed_edges": [], "unresolved": []}
    assert call("GET", "/goals", binh) == (200, [])
    assert call("GET", "/llm/usage", binh)[1]["calls"] == []
    for table in ("goals", "llm_calls", "chunk_analyses", "paths", "path_steps"):
        assert app_sql(f"SELECT count(*) FROM {table}") == "0", table
    ok("tài khoản B: 404 với phân tích, mục tiêu và lộ trình của A; RLS ẩn mọi bảng mới khi không có người dùng")

    # Khởi động lại: kết quả phân tích, lộ trình giữ nguyên; khóa không lọt vào log hay API.
    compose("down")
    compose("up", "-d", "--wait")
    assert call("GET", f"/goals/{goal['id']}/path", an) == (200, path)
    wait_fake()  # máy chủ giả được tạo lại, bộ đếm về 0
    assert analyze(an, ids["A"], expect_status=200)["concepts"] == first["concepts"]
    assert fake("GET", "/calls")["count"] == 0
    logs = compose("logs", "api", "worker", "analyzer", "migrate")
    assert KEY not in logs and "api_key=có" in logs, logs[-2000:]
    for service in ("api", "worker"):
        assert "OPENAI_API_KEY" not in compose("exec", "-T", service, "printenv"), service
    ok("sau khởi động lại: phân tích và lộ trình giữ nguyên, không gọi lại model; khóa chỉ ở analyzer, không có trong log")


if __name__ == "__main__":
    run(main, 3)
