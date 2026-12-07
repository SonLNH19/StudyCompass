"""Kiểm tra cục bộ lớp kiểm chứng mẹo và quiz (mốc 5). Kết quả model là dữ liệu viết sẵn. Chạy: python -m unittest tests/test_lesson.py"""
import sys
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent / "api"))

from app import lesson_generation as lg  # noqa: E402

A_TEXT = ("Độ chính xác (precision) là tỉ lệ dự đoán đúng trong số các trường hợp mô hình báo là dương tính. "
          "Nhiều người nhầm độ chính xác với độ phủ: độ chính xác chỉ xét những trường hợp mô hình đã báo.")
B_TEXT = "Độ phủ (recall) là tỉ lệ trường hợp dương tính thật được mô hình tìm ra."
A = {"name": "Độ chính xác", "aliases": ["precision"]}
RELATED = [{"key": "độ phủ", "name": "Độ phủ", "aliases": ["recall"], "chunk_id": "b1",
            "quote": "Độ phủ (recall) là tỉ lệ trường hợp dương tính thật được mô hình tìm ra."}]
DEF = "Độ chính xác (precision) là tỉ lệ dự đoán đúng trong số các trường hợp mô hình báo là dương tính."
CONF = "Nhiều người nhầm độ chính xác với độ phủ: độ chính xác chỉ xét những trường hợp mô hình đã báo."


def output(**extra):
    base = {
        "sufficient": True, "insufficient_reason": "", "knowledge_type": "term", "knowledge_quote": DEF,
        "tips": [
            {"role": "opening", "kind": "analogy", "text": "Độ chính xác giống tỉ lệ cá ăn được trong mẻ lưới bạn đã kéo lên.",
             "quote": DEF, "holds": "Chỉ xét những gì đã kéo lên, như chỉ xét các trường hợp mô hình báo.",
             "breaks": "Mẻ lưới không cho biết còn bao nhiêu cá dưới nước, tức không nói gì về độ phủ.", "mnemonic": []},
            {"role": "alternative", "kind": "analogy", "text": "Độ chính xác như chấm bài.", "quote": DEF,
             "holds": "", "breaks": "", "mnemonic": []},
        ],
        "confusions": [{"other_concept": "recall", "quote": CONF,
                        "other_quote": "Độ phủ (recall) là tỉ lệ trường hợp dương tính thật được mô hình tìm ra.",
                        "text": "Độ chính xác hỏi: trong những cái mình báo, bao nhiêu cái đúng. Độ phủ hỏi: trong những cái thật, mình tìm ra bao nhiêu."}],
        "questions": [
            {"kind": "multiple_choice", "question": "Độ chính xác (precision) là tỉ lệ gì?",
             "options": ["Dự đoán đúng trong số các trường hợp mô hình báo là dương tính",
                         "Trường hợp dương tính thật được mô hình tìm ra", "Số mẫu trong tập huấn luyện", "Thời gian chạy mô hình"],
             "answer_index": 0, "answer_text": "", "quote": DEF, "explanation": "Theo định nghĩa.",
             "distractors": [{"option_index": 1, "confused_with": "Độ phủ", "why_wrong": "Đó là độ phủ."},
                             {"option_index": 2, "confused_with": "Độ phủ", "why_wrong": "Không liên quan."}]},
            {"kind": "multiple_choice", "question": "Độ chính xác thường được đo trên tập nào?",
             "options": ["Tập kiểm tra độc lập", "Tập huấn luyện", "Tập nhãn sai"], "answer_index": 0, "answer_text": "",
             "quote": DEF, "explanation": "", "distractors": []},
            {"kind": "fill_blank", "question": "Độ chính xác chỉ xét những trường hợp mô hình ___.", "options": [],
             "answer_index": -1, "answer_text": "đã báo", "quote": CONF, "explanation": "", "distractors": []},
        ],
    }
    base.update(extra)
    return base


class Check(unittest.TestCase):
    def test_local_gate(self):
        r = lg.check_generation(output(), A, A_TEXT, RELATED, {"b1": B_TEXT})
        self.assertEqual([q["question"] for q in r["questions"]],
                         ["Độ chính xác (precision) là tỉ lệ gì?", "Độ chính xác chỉ xét những trường hợp mô hình ___."])
        reasons = {r_["item"].get("question", r_["item"].get("text")): r_["reason"] for r_ in r["rejected"]}
        self.assertEqual(reasons["Độ chính xác thường được đo trên tập nào?"],
                         "câu trích có trong nguồn nhưng không chứa nội dung của đáp án")
        self.assertEqual(reasons["Độ chính xác như chấm bài."], "ẩn dụ thiếu phần “đúng ở đâu, sai ở đâu”")
        [c] = r["confusions"]
        self.assertEqual((c["other_key"], c["other_name"]), ("độ phủ", "Độ phủ"))
        self.assertEqual(A_TEXT[c["quote"]["start"]:c["quote"]["end"]], CONF)
        d = r["questions"][0]["distractors"]
        self.assertEqual([(x["option_index"], x["confused_with_name"]) for x in d], [(1, "Độ phủ"), (2, None)])
        self.assertEqual([p["knowledge_type"] for p in r["practice"]], ["term", "contrast"])

    def test_confusion_needs_real_other_quote_and_both_names(self):
        bad = output(confusions=[
            {"other_concept": "Độ phủ", "quote": CONF, "other_quote": "Độ phủ là số lần mô hình đúng.", "text": "Độ chính xác khác độ phủ."},
            {"other_concept": "Độ phủ", "quote": CONF, "other_quote": RELATED[0]["quote"], "text": "Hai khái niệm này khác nhau."},
            {"other_concept": "F1", "quote": CONF, "other_quote": "x" * 10, "text": "Độ chính xác khác F1."}])
        r = lg.check_generation(bad, A, A_TEXT, RELATED, {"b1": B_TEXT})
        self.assertEqual(r["confusions"], [])
        self.assertEqual(sorted(x["reason"] for x in r["rejected"] if x["type"] == "confusion"), sorted([
            "câu trích về “Độ phủ” không có nguyên văn trong nguồn của khái niệm đó",
            "mẹo phân biệt không nêu tên cả hai khái niệm",
            "khái niệm dễ nhầm không có trong tài liệu đã phân tích"]))
        # Không có mẹo phân biệt hợp lệ thì lựa chọn sai không được gắn nhãn "nhầm với Độ phủ".
        self.assertIsNone(r["questions"][0]["distractors"][0]["confused_with_key"])

    def test_mnemonic(self):
        text = "Bảy tầng OSI gồm Vật lý, Liên kết dữ liệu, Mạng, Giao vận, Phiên, Trình diễn, Ứng dụng."
        good = [{"cue": c, "term": t} for c, t in [("V", "Vật lý"), ("L", "Liên kết dữ liệu"), ("M", "Mạng")]]
        self.assertIsNone(lg.check_mnemonic(text, good))
        self.assertIn("thứ tự", lg.check_mnemonic(text, list(reversed(good))))
        self.assertIn("không có trong đoạn", lg.check_mnemonic(text, good + [{"cue": "T", "term": "Truyền tải"}]))
        self.assertIn("chữ đầu", lg.check_mnemonic(text, [{"cue": "X", "term": "Vật lý"}, {"cue": "L", "term": "Liên kết dữ liệu"}]))
        self.assertIsNone(lg.check_mnemonic("Đoạn có Đạo hàm rồi Tích phân.", [{"cue": "D", "term": "Đạo hàm"}, {"cue": "T", "term": "Tích phân"}]))

    def test_verifier_gate(self):
        checked = lg.check_generation(output(), A, A_TEXT, RELATED, {"b1": B_TEXT})
        items = lg.verify_items(checked)
        self.assertEqual([i["id"] for i in items], ["q0", "e0", "w0_1", "w0_2", "q1", "t0", "c0"])
        self.assertNotIn("answer", items[0])            # model kiểm chứng không thấy đáp án
        self.assertNotIn(A_TEXT, str(items))            # và không thấy cả đoạn
        verdicts = {"items": [
            {"id": "q0", "verdict": "supported", "answer": "0", "reason": ""},
            {"id": "q1", "verdict": "supported", "answer": "mô hình báo", "reason": ""},   # điền khác đáp án
            {"id": "t0", "verdict": "supported", "answer": "", "reason": ""},
            {"id": "c0", "verdict": "supported", "answer": "", "reason": ""}]}
        final = lg.apply_verdicts(checked, verdicts)
        self.assertEqual(len(final["questions"]), 1)
        self.assertEqual(final["questions"][0]["distractors"][0]["confused_with_name"], "Độ phủ")
        # Model kiểm chứng chọn sai hoặc không trả lời: loại.
        wrong = lg.apply_verdicts(checked, {"items": [{"id": "q0", "verdict": "supported", "answer": "1", "reason": ""}]})
        self.assertEqual(wrong["questions"], [])
        self.assertEqual(wrong["confusions"], [])
        self.assertIsNone(lg.apply_verdicts(checked, {"items": verdicts["items"][:2] + [verdicts["items"][2]]})
                          ["questions"][0]["distractors"][0]["confused_with_key"])
        status = lg.quiz_status(wrong, "Độ chính xác")
        self.assertEqual(status["status"], "insufficient")
        self.assertIn("chỉ từ câu trích không suy ra được đáp án", status["message"])

    def test_explanation_and_why_wrong_need_their_own_verdict(self):
        checked = lg.check_generation(output(), A, A_TEXT, RELATED, {"b1": B_TEXT})
        items = {i["id"]: i for i in lg.verify_items(checked)}
        self.assertEqual(items["e0"]["quotes"], [DEF])
        self.assertIn(RELATED[0]["quote"], items["w0_1"]["quotes"])        # lý do sai đối chiếu cả nguồn của Độ phủ
        base = [{"id": "q0", "verdict": "supported", "answer": "0", "reason": ""},
                {"id": "q1", "verdict": "supported", "answer": "đã báo", "reason": ""},
                {"id": "c0", "verdict": "supported", "answer": "", "reason": ""}]
        bad = lg.apply_verdicts(checked, {"items": base + [{"id": "e0", "verdict": "unsupported", "answer": "", "reason": "sai"},
                                                           {"id": "w0_1", "verdict": "supported", "answer": "", "reason": ""}]})
        q = bad["questions"][0]
        self.assertFalse(q["explanation_verified"])            # đáp án vẫn đúng, câu vẫn giữ, lời giải không được hiện
        self.assertEqual([d["why_wrong_verified"] for d in q["distractors"]], [True, False])
        good = lg.apply_verdicts(checked, {"items": base + [{"id": "e0", "verdict": "supported", "answer": "", "reason": ""}]})
        self.assertTrue(good["questions"][0]["explanation_verified"])

    def test_short_answer_points(self):
        short = {"kind": "short_answer", "question": "Độ chính xác là gì và xét những trường hợp nào?", "options": [],
                 "answer_index": -1, "answer_text": "", "quote": DEF, "explanation": "", "distractors": [],
                 "points": [
                     {"point": "Tỉ lệ dự đoán đúng trong số các trường hợp mô hình báo là dương tính", "quote": DEF,
                      "keywords": ["dự đoán đúng", "mô hình báo", "không có trong đoạn"]},
                     {"point": "Chỉ xét những trường hợp mô hình đã báo", "quote": CONF, "keywords": ["đã báo"]},
                     {"point": "Được tính trên tập kiểm tra độc lập", "quote": DEF, "keywords": ["tập kiểm tra"]},
                     {"point": "Dùng cho bài toán hồi quy", "quote": "Câu này không có trong đoạn.", "keywords": []}]}
        r = lg.check_generation(output(questions=[short]), A, A_TEXT, RELATED, {"b1": B_TEXT})
        [q] = r["questions"]
        self.assertEqual([p["point"] for p in q["rubric"]], [short["points"][0]["point"], short["points"][1]["point"]])
        self.assertEqual(q["rubric"][0]["keywords"], ["dự đoán đúng", "mô hình báo"])   # từ khóa không có trong câu trích bị bỏ
        reasons = sorted(x["reason"] for x in r["rejected"] if x["type"] == "point")
        self.assertEqual(reasons, ["câu trích có trong nguồn nhưng không chứa nội dung của ý này",
                                   "câu trích của ý không có nguyên văn trong đoạn nguồn"])
        self.assertEqual([i["id"] for i in lg.verify_items(r)][:2], ["p0_0", "p0_1"])
        final = lg.apply_verdicts(r, {"items": [{"id": "p0_0", "verdict": "supported", "answer": "", "reason": ""},
                                                {"id": "p0_1", "verdict": "unsupported", "answer": "", "reason": ""}]})
        self.assertEqual(len(final["questions"][0]["rubric"]), 1)
        none = lg.apply_verdicts(r, {"items": []})
        self.assertEqual(none["questions"], [])
        g = lg.grade_short_answer(q["rubric"], "Là tỉ lệ DỰ ĐOÁN ĐÚNG trong các trường hợp mô hình báo là dương tính.")
        self.assertEqual(([p["point"] for p in g["met"]], [p["point"] for p in g["missing"]], g["score"]),
                         ([q["rubric"][0]["point"]], [q["rubric"][1]["point"]], 0.5))

    def test_insufficient(self):
        r = lg.check_generation(output(sufficient=False, insufficient_reason="Đoạn chỉ nhắc tên.", questions=[]), A, A_TEXT, RELATED, {})
        s = lg.quiz_status(lg.apply_verdicts(r, {"items": []}), "Độ chính xác")
        self.assertEqual(s["status"], "insufficient")
        self.assertIn("Đoạn chỉ nhắc tên.", s["message"])

    def test_coverage(self):
        self.assertEqual(lg.coverage("tập kiểm tra độc lập", DEF), 0)
        self.assertEqual(lg.coverage("dự đoán đúng trong số các trường hợp mô hình báo là dương tính", DEF), 1)


F_TEXT = ("Phương trình mũ cơ bản ẩn x có dạng \\({a^x} = b\\left( {a > 0,a \\ne 1} \\right)\\).\n\n"
          "- Nếu \\(b > 0\\) thì phương trình có nghiệm duy nhất \\(x = {\\log _a}b\\).")
F_QUOTE = "Nếu \\(b > 0\\) thì phương trình có nghiệm duy nhất \\(x = {\\log _a}b\\)."
F = {"name": "Phương trình mũ", "aliases": []}


def example(**over):
    item = {"formula": "x = {\\log _a}b", "quote": F_QUOTE,
            "example": "Với \\(a = 2, b = 8\\): \\(x = \\log_2 8 = 3\\), thử lại \\(2^3 = 8\\).",
            "checks": [{"expression": "log(8, 2)", "value": 3}, {"expression": "2^3", "value": 8}]}
    item.update(over)
    return item


class FormulaExamples(unittest.TestCase):
    def test_evaluate(self):
        self.assertAlmostEqual(lg.evaluate("log(8, 2)"), 3)
        self.assertAlmostEqual(lg.evaluate("(1/2)^-2 + sqrt(9) - ln(exp(1))"), 6)
        for bad in ("__import__('os')", "2**1000", "10^1000", "1/0", "log(-1)", "x + 1", "", "(-8)^(1/3)", "[1]"):
            with self.subTest(bad=bad), self.assertRaises(ValueError):
                lg.evaluate(bad)

    def test_local_gate(self):
        cases = [
            (example(), None),
            (example(checks=[{"expression": "log(8, 2)", "value": 4}]), "phép tính “log(8, 2)” ra 3, ví dụ ghi 4"),
            (example(checks=[]), "cần 1–6 phép tính để kiểm tra ví dụ"),
            (example(formula="x = \\log_a b"), "công thức không có nguyên văn trong đoạn"),
            (example(quote="Phương trình mũ cơ bản ẩn x có dạng"), "câu trích của ví dụ không chứa công thức"),
            (example(checks=[{"expression": "open('f')", "value": 1}]), "phép tính “open('f')” không tính được: biểu thức ngoài cú pháp cho phép"),
        ]
        for item, reason in cases:
            with self.subTest(reason=reason):
                r = lg.check_generation(output(formula_examples=[item]), F, F_TEXT, [], {})
                if reason:
                    self.assertEqual(r["formula_examples"], [])
                    self.assertEqual([x["reason"] for x in r["rejected"] if x["type"] == "formula_example"], [reason])
                else:
                    [x] = r["formula_examples"]
                    self.assertEqual(F_TEXT[x["quote"]["start"]:x["quote"]["end"]], F_QUOTE)

    def test_verifier_gate(self):
        checked = lg.check_generation(output(formula_examples=[example()]), F, F_TEXT, [], {})
        [item] = [i for i in lg.verify_items(checked) if i["id"] == "x0"]
        self.assertEqual((item["type"], item["quote"], item["formula"]), ("example", F_QUOTE, "x = {\\log _a}b"))
        kept = lg.apply_verdicts(checked, {"items": [{"id": "x0", "verdict": "supported", "answer": "", "reason": ""}]})
        self.assertEqual(len(kept["formula_examples"]), 1)
        dropped = lg.apply_verdicts(checked, {"items": [{"id": "x0", "verdict": "unsupported", "answer": "", "reason": "sai"}]})
        self.assertEqual(dropped["formula_examples"], [])
        self.assertIn("ví dụ không khớp công thức trong câu trích (sai)", [r["reason"] for r in dropped["rejected"]])


if __name__ == "__main__":
    unittest.main()
