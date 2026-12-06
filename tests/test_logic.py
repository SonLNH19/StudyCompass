"""Kiểm tra logic cục bộ, không cần Docker, cơ sở dữ liệu hay OpenAI. Chạy: python -m unittest tests/test_logic.py

Model được thay bằng kết quả viết sẵn hoặc máy chủ HTTP giả. Đây không phải phép đo chất lượng model.
"""
import json
import sys
import threading
import unittest
from datetime import date, timedelta
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent / "api"))

from app import concept_extraction as ce  # noqa: E402
from app import concept_graph as cg  # noqa: E402
from app import llm  # noqa: E402
from app import scheduling as sch  # noqa: E402
from app.citations import citation, with_citations  # noqa: E402
from app.textnorm import find_quote, name_key  # noqa: E402

CHUNK_A = "Hàm số mũ, còn gọi là hàm mũ, là hàm số có dạng y = a^x với a > 0 và a ≠ 1."
CHUNK_B = "Logarit là phép toán ngược của hàm mũ: muốn hiểu logarit cần nắm hàm mũ trước."


def concept(name, quote, aliases=(), defined=True, prerequisites=()):
    return {"name": name, "aliases": list(aliases), "defined_here": defined, "quote": quote,
            "prerequisites": [{"name": n, "quote": q} for n, q in prerequisites]}


def analysis(chunk_id, rank, text, concepts):
    verified = ce.verify(text, {"concepts": concepts})
    return {"chunk": {"id": chunk_id, "source_id": "s", "filename": "bai.md", "rank": rank, "text": text,
                      "location": {"paragraph": rank}}, "concepts": verified["concepts"], "rejected": verified["rejected"]}


class Quotes(unittest.TestCase):
    def test_quote_offsets_reference_original_unicode_text(self):
        import unicodedata
        quote = "Khái niệm về số mũ"
        source = unicodedata.normalize("NFD", "Mở đầu. " + quote) + "."
        start, end = find_quote(source, quote)
        self.assertEqual(source[start:end], unicodedata.normalize("NFD", quote))

    def test_find_quote_tolerates_markup_and_spacing(self):
        text = "## Mục\n- **Logarit** cơ số a của b là số mũ\n  cần đặt lên a."
        start, end = find_quote(text, "Logarit cơ số a của b là số mũ cần đặt lên a.")
        self.assertEqual(text[start:end], "Logarit** cơ số a của b là số mũ\n  cần đặt lên a.")
        self.assertIsNone(find_quote(text, "Logarit cơ số a của b là số mũ cần đặt lên b."))

    def test_name_key_tone_placement(self):
        self.assertEqual(name_key("Lũy thừa"), name_key("LUỸ THỪA "))
        self.assertNotEqual(name_key("bậc"), name_key("bác"))

    def test_verify_rejects_invented_or_unrelated_quotes(self):
        out = ce.verify(CHUNK_B, {"concepts": [
            concept("Logarit", "Logarit là phép toán ngược của lũy thừa."),          # không có trong đoạn
            concept("Hàm mũ", "Logarit là phép toán ngược của hàm mũ"),            # có trong đoạn, nhắc tới hàm mũ: giữ
            concept("Đạo hàm", "Logarit là phép toán ngược của hàm mũ"),           # câu có thật nhưng không nói về đạo hàm
            concept("Logarit", "muốn hiểu logarit cần nắm hàm mũ trước", aliases=["log tự nhiên"],
                    prerequisites=[("Hàm mũ", "muốn hiểu logarit cần nắm hàm mũ trước"),
                                   ("Lũy thừa", "muốn hiểu logarit cần nắm hàm mũ trước")]),
        ]})
        kept = [c["name"] for c in out["concepts"]]
        self.assertEqual(kept, ["Hàm mũ", "Logarit"])
        reasons = [r["reason"] for r in out["rejected"]]
        self.assertIn("câu trích không có nguyên văn trong đoạn nguồn", reasons)
        self.assertIn("câu trích không nhắc tới 'Đạo hàm'", reasons)
        self.assertIn("câu trích không nhắc tới 'Lũy thừa'", reasons)
        log = out["concepts"][1]
        self.assertEqual(log["aliases"], [])                     # tên khác không có trong đoạn bị bỏ
        self.assertEqual(log["dropped_aliases"], ["log tự nhiên"])
        self.assertEqual([p["name"] for p in log["prerequisites"]], ["Hàm mũ"])
        q = log["quote"]
        self.assertEqual(CHUNK_B[q["start"]:q["end"]], q["text"])

    def test_verify_rejects_wrong_shape(self):
        self.assertEqual(ce.verify(CHUNK_A, {"x": 1})["concepts"], [])


class Graph(unittest.TestCase):
    def base(self):
        return [
            analysis("c1", 1, CHUNK_A, [concept("Hàm số mũ", "Hàm số mũ, còn gọi là hàm mũ, là hàm số có dạng y = a^x",
                                                aliases=["hàm mũ"])]),
            analysis("c2", 2, CHUNK_B, [
                concept("Logarit", "Logarit là phép toán ngược của hàm mũ",
                        prerequisites=[("hàm mũ", "muốn hiểu logarit cần nắm hàm mũ trước")]),
                concept("Hàm mũ", "Logarit là phép toán ngược của hàm mũ", defined=False),
            ]),
        ]

    def test_alias_merged_and_ordered(self):
        g = cg.build_graph(self.base())
        self.assertEqual(sorted(g["concepts"]), [name_key("Hàm số mũ"), name_key("Logarit")])
        a = g["concepts"][name_key("Hàm số mũ")]
        self.assertEqual(a["name"], "Hàm số mũ")
        self.assertEqual(a["aliases"], ["hàm mũ"])  # dạng viết lần đầu gặp trong tài liệu
        self.assertEqual(a["evidence"][0]["chunk_id"], "c1")    # đoạn định nghĩa đứng đầu
        [edge] = g["edges"]
        self.assertEqual((edge["from"], edge["to"]), (name_key("Hàm số mũ"), name_key("Logarit")))
        self.assertEqual(edge["signals"], {"llm": 0.6, "order": 0.1, "refd": 0.1})
        self.assertEqual(edge["confidence"], 0.8)
        path = cg.build_path(g, ["logarit"])
        self.assertEqual([s["concept_name"] for s in path["steps"]], ["Hàm số mũ", "Logarit"])
        self.assertEqual([s["chunk_id"] for s in path["steps"]], ["c1", "c2"])
        self.assertEqual(path["missing"], [])

    def test_cycle_drops_weakest_edge(self):
        analyses = self.base()
        # Đoạn thứ ba khẳng định ngược lại, nhưng đứng sau và đoạn định nghĩa hàm mũ không nhắc logarit.
        text = "Hàm mũ được hiểu rõ hơn khi đã học logarit."
        analyses.append(analysis("c3", 3, text, [concept(
            "Hàm mũ", text, defined=False, prerequisites=[("Logarit", text)])]))
        g = cg.build_graph(analyses)
        self.assertEqual([(e["from"], e["to"]) for e in g["edges"]], [(name_key("Hàm số mũ"), name_key("Logarit"))])
        [removed] = g["removed_edges"]
        self.assertEqual((removed["from"], removed["to"]), (name_key("Logarit"), name_key("Hàm số mũ")))
        self.assertLess(removed["confidence"], g["edges"][0]["confidence"])
        self.assertIn("chu trình", removed["reason"])
        self.assertEqual(g["order"], [name_key("Hàm số mũ"), name_key("Logarit")])

    def test_cycle_with_equal_confidence_still_breaks(self):
        t1, t2, t3 = "X cần Y trước.", "Y cần Z trước.", "Z cần X trước."
        g = cg.build_graph([
            analysis("a", 1, t1, [concept("X", t1, prerequisites=[("Y", t1)]), concept("Y", t1, defined=False)]),
            analysis("b", 2, t2, [concept("Y", t2, prerequisites=[("Z", t2)]), concept("Z", t2, defined=False)]),
            analysis("c", 3, t3, [concept("Z", t3, prerequisites=[("X", t3)]), concept("X", t3, defined=False)]),
        ])
        self.assertEqual(len(g["removed_edges"]), 1)
        self.assertEqual(len(g["edges"]), 2)
        self.assertEqual(len(g["order"]), 3)

    def test_missing_topic_and_prerequisite(self):
        text = "Đạo hàm của logarit tự nhiên dùng giới hạn đã học."
        analyses = self.base() + [analysis("c4", 4, text, [concept(
            "Đạo hàm của logarit", text, prerequisites=[("giới hạn", text)])])]
        g = cg.build_graph(analyses)
        path = cg.build_path(g, ["Đạo hàm của logarit", "Tích phân"])
        kinds = {(m["kind"], m["name"]) for m in path["missing"]}
        self.assertEqual(kinds, {("topic", "Tích phân"), ("prerequisite", "giới hạn")})
        self.assertEqual([s["concept_name"] for s in path["steps"]], ["Đạo hàm của logarit"])


class LongChain(unittest.TestCase):
    """Chuỗi tiên quyết dài không được làm tràn ngăn xếp đệ quy (lỗi tái hiện với 1.200 nút)."""
    N = 1200

    @staticmethod
    def name(i):
        return f"Khái niệm số {i:04d}"

    def chain(self, extra=()):
        analyses = [analysis(f"c{1:04d}", 1, f"{self.name(1)} là điểm bắt đầu.", [concept(self.name(1), f"{self.name(1)} là điểm bắt đầu.")])]
        for i in range(2, self.N + 1):
            text = f"{self.name(i)} cần {self.name(i - 1)} trước."
            analyses.append(analysis(f"c{i:04d}", i, text, [
                concept(self.name(i), text, prerequisites=[(self.name(i - 1), text)]),
                concept(self.name(i - 1), text, defined=False)]))
        return analyses + list(extra)

    def test_chain_of_1200_gives_1200_steps_in_order(self):
        g = cg.build_graph(self.chain())
        self.assertEqual(g["removed_edges"], [])
        path = cg.build_path(g, [self.name(self.N)])
        self.assertEqual([s["concept_name"] for s in path["steps"]], [self.name(i) for i in range(1, self.N + 1)])

    def test_weak_cycle_edge_is_the_one_removed(self):
        text = f"Có ý kiến cho rằng {self.name(1)} chỉ hiểu được sau {self.name(self.N)}."
        g = cg.build_graph(self.chain([analysis("cx", self.N + 1, text, [
            concept(self.name(1), text, defined=False, prerequisites=[(self.name(self.N), text)])])]))
        [removed] = g["removed_edges"]
        self.assertEqual((removed["from"], removed["to"]), (name_key(self.name(self.N)), name_key(self.name(1))))
        self.assertLess(removed["confidence"], min(e["confidence"] for e in g["edges"]))
        self.assertEqual(len(g["edges"]), self.N - 1)
        self.assertEqual(len(cg.build_path(g, [self.name(self.N)])["steps"]), self.N)


class Schedule(unittest.TestCase):
    TUE, SAT = 2, 6

    def check(self, sessions, work, days=(TUE, SAT), weekly=120):
        per_week = {}
        for s in sessions:
            self.assertIn(s["date"].isoweekday(), days)
            self.assertLessEqual(s["minutes"], weekly // len(days))
            per_week[sch.week_of(s["date"])] = per_week.get(sch.week_of(s["date"]), 0) + s["minutes"]
        self.assertTrue(all(v <= weekly for v in per_week.values()), per_week)
        flat = [i["step"] for s in sessions for i in s["items"]]
        self.assertEqual(flat, sorted(flat))                    # đúng thứ tự lộ trình
        for w in work:
            self.assertEqual(sum(i["minutes"] for s in sessions for i in s["items"] if i["step"] == w["step"]), w["minutes"])

    def test_estimate(self):
        self.assertEqual(sch.estimate_minutes(0, True), 10)
        self.assertEqual(sch.estimate_minutes(1000, True), 30)
        self.assertEqual(sch.estimate_minutes(1000, False), 10)

    def test_plan_respects_days_and_budget(self):
        work = [{"step": i, "minutes": m} for i, m in enumerate([45, 30, 90, 25, 60], 1)]
        start = date(2027, 1, 4)  # thứ Hai
        sessions = sch.plan(work, [self.TUE, self.SAT], 120, start)
        self.check(sessions, work)
        self.assertEqual(sessions[0]["date"], date(2027, 1, 5))
        sch.number_parts(sessions)
        parts = [(i["step"], i["part"], i["parts"]) for s in sessions for i in s["items"] if i["step"] == 3]
        self.assertEqual(parts, [(3, 1, 2), (3, 2, 2)])

    def test_used_minutes_reduce_capacity(self):
        work = [{"step": 1, "minutes": 60}]
        tue = date(2027, 1, 5)
        sessions = sch.plan(work, [self.TUE, self.SAT], 120, tue, used_by_week={sch.week_of(tue): 120})
        self.assertEqual(sessions[0]["date"], date(2027, 1, 12))

    def test_deadline_and_min_budget(self):
        work = [{"step": i, "minutes": 60} for i in range(1, 7)]  # 6 giờ
        start = date(2027, 1, 4)
        sessions = sch.plan(work, [self.TUE, self.SAT], 120, start)
        report = sch.deadline_report(sessions, date(2027, 1, 16), 360)
        self.assertFalse(report["feasible"])
        self.assertEqual(report["shortfall_minutes"], 120)
        weekly = sch.min_minutes_per_week(work, [self.TUE, self.SAT], start, date(2027, 1, 16), above=120)
        self.assertEqual(weekly, 180)
        self.check(sch.plan(work, [self.TUE, self.SAT], weekly, start), work, weekly=weekly)
        self.assertIsNone(sch.min_minutes_per_week(work, [self.TUE], start, date(2027, 1, 4)))

    def test_rejects_too_small_budget(self):
        with self.assertRaises(sch.Unschedulable):
            sch.plan([{"step": 1, "minutes": 10}], [1, 2, 3, 4, 5, 6, 7], 30, date(2027, 1, 4))


class FakeOpenAI(BaseHTTPRequestHandler):
    reply = (200, {})
    seen = []

    def do_POST(self):
        body = json.loads(self.rfile.read(int(self.headers["Content-Length"])))
        FakeOpenAI.seen.append((self.path, self.headers["Authorization"], body))
        status, payload = FakeOpenAI.reply
        raw = json.dumps(payload).encode()
        self.send_response(status)
        self.send_header("Content-Type", "application/json")
        self.send_header("Content-Length", str(len(raw)))
        self.end_headers()
        self.wfile.write(raw)

    def log_message(self, *args):
        pass


class Client(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.server = ThreadingHTTPServer(("127.0.0.1", 0), FakeOpenAI)
        threading.Thread(target=cls.server.serve_forever, daemon=True).start()
        cls.config = llm.Settings("sk-test-khong-that", "gpt-6-luna", f"http://127.0.0.1:{cls.server.server_port}/v1",
                                  "none", 50)

    @classmethod
    def tearDownClass(cls):
        cls.server.shutdown()

    def test_ok_records_usage_and_sends_limits(self):
        usage = {"input_tokens": 812, "input_tokens_details": {"cached_tokens": 0}, "output_tokens": 95,
                 "output_tokens_details": {"reasoning_tokens": 0}, "total_tokens": 907}
        FakeOpenAI.reply = (200, {"id": "resp_1", "status": "completed", "model": "gpt-6-luna", "usage": usage,
                                  "output": [{"type": "reasoning"}, {"type": "message", "content": [
                                      {"type": "output_text", "text": json.dumps({"concepts": []})}]}]})
        body = ce.request_body("gpt-6-luna", CHUNK_A, "none")
        call = llm.create_response(self.config, body)
        self.assertEqual((call.status, call.output, call.response_id), ("ok", {"concepts": []}, "resp_1"))
        self.assertEqual(llm.usage_numbers(call.usage), {"input_tokens": 812, "cached_input_tokens": 0,
                                                         "output_tokens": 95, "reasoning_tokens": 0, "total_tokens": 907})
        path, auth, sent = FakeOpenAI.seen[-1]
        self.assertEqual((path, auth), ("/v1/responses", "Bearer sk-test-khong-that"))
        self.assertEqual(sent["max_output_tokens"], ce.MAX_OUTPUT_TOKENS)
        self.assertEqual(sent["reasoning"], {"effort": "none"})
        self.assertFalse(sent["store"])
        self.assertTrue(sent["text"]["format"]["strict"])
        self.assertIn(CHUNK_A, sent["input"][0]["content"][0]["text"])

    def test_quota_and_incomplete(self):
        FakeOpenAI.reply = (429, {"error": {"code": "insufficient_quota", "message": "quota"}})
        call = llm.create_response(self.config, {})
        self.assertEqual((call.status, call.http_status, call.error_code, call.retryable),
                         ("http_error", 429, "insufficient_quota", False))
        self.assertIn("hết hạn mức", llm.user_message(call))
        self.assertNotIn("sk-test", llm.user_message(call))
        FakeOpenAI.reply = (429, {"error": {"code": "rate_limit_exceeded"}})
        self.assertTrue(llm.create_response(self.config, {}).retryable)
        FakeOpenAI.reply = (200, {"id": "r", "status": "incomplete", "incomplete_details": {"reason": "max_output_tokens"},
                                  "usage": {"input_tokens": 5, "output_tokens": 2000, "total_tokens": 2005}, "output": []})
        call = llm.create_response(self.config, {})
        self.assertEqual((call.status, call.error_code, call.usage["output_tokens"]), ("incomplete", "max_output_tokens", 2000))

    def test_network_error(self):
        config = llm.Settings("k", "m", "http://127.0.0.1:9/v1", "", 1)
        call = llm.create_response(config, {})
        self.assertEqual(call.status, "network_error")
        self.assertTrue(call.retryable)


class Citations(unittest.TestCase):
    def test_label_per_format(self):
        for location, expected in [
                ({"page": 2}, "f, trang 2"),
                ({"slide": 2, "heading_path": ["Logarit"], "notes": True}, "f, slide 2 (ghi chú)"),
                ({"heading_path": ["A", "B"], "paragraph": 1}, "f, mục A › B, đoạn 1"),
                ({"paragraph": 1, "line_start": 3, "line_end": 5}, "f, đoạn 1, dòng 3–5"),
                ({"paragraph": 3, "box": [0, 0, 1, 1], "ocr_confidence": 82}, "f, khối chữ 3")]:
            self.assertEqual(citation("f", location), expected)

    def test_evidence_takes_label_of_its_chunk(self):
        view = with_citations({"edges": [{"evidence": [{"chunk_id": "c1", "quote": {}}]}],
                               "missing": [{"evidence": {"chunk_id": "mất", "quote": {}}}],
                               "chunks": [{"id": "c1", "filename": "f", "location": {"page": 2}}]})
        self.assertEqual(view["edges"][0]["evidence"][0]["citation"], "f, trang 2")
        self.assertIsNone(view["missing"][0]["evidence"]["citation"])
        self.assertIsNone(with_citations(None))


if __name__ == "__main__":
    unittest.main()
