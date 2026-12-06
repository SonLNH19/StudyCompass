"""Nghiệm thu mốc 5 (trang học, mẹo và quiz có kiểm chứng) qua API thật. Chạy: python tests/acceptance_m5.py

Không gọi OpenAI thật: analyzer gọi tests/fake_openai/server.py, trả câu trả lời viết sẵn cho cả lượt sinh
và lượt kiểm chứng. Bài này kiểm tra logic của hệ thống (lớp kiểm tra tại máy chủ, áp kết quả kiểm chứng,
lưu và tái sử dụng, nút "Chưa hiểu", mẹo nhắm đúng lỗi, phân quyền), không đo chất lượng model.
Hai khái niệm dễ nhầm: Độ chính xác (precision) và Độ phủ (recall).
"""
import time
import uuid
from concurrent.futures import ThreadPoolExecutor

from acceptance_m1 import account, app_sql, call, compose, ok, read, run
from acceptance_m3 import analyze, chunk_id_with, concept, fake, wait_fake
import acceptance_m1 as m1
from acceptance_m3 import KEY

m1.ENV["OPENAI_API_KEY"] = KEY

A_DEF = "Độ chính xác (precision) là tỉ lệ dự đoán đúng trong số các trường hợp mô hình báo là dương tính."
A_CONF = "Nhiều người nhầm độ chính xác với độ phủ: độ chính xác chỉ xét những trường hợp mô hình đã báo."
B_DEF = "Độ phủ (recall) là tỉ lệ trường hợp dương tính thật được mô hình tìm ra."
A_BACKUP = "Nói cách khác, độ chính xác cho biết trong các lần mô hình báo dương tính, bao nhiêu lần là đúng."
DOC = f"""# Đánh giá mô hình phân loại

## Độ chính xác

{A_DEF} {A_CONF}

## Độ phủ

{B_DEF}

## Nhắc lại độ chính xác

{A_BACKUP}
""".encode()

Q_GROUNDED = "Độ chính xác (precision) là tỉ lệ gì?"
Q_NOT_IN_QUOTE = "Độ chính xác thường được đo trên tập dữ liệu nào?"
Q_VERIFIER_REJECTS = "Độ chính xác xét những trường hợp nào khi so sánh hai mô hình?"
Q_BACKUP = "Độ chính xác cho biết điều gì về các lần mô hình báo dương tính?"
DISTINCTION = ("Độ chính xác hỏi: trong những cái mình báo, bao nhiêu cái đúng. "
               "Độ phủ hỏi: trong những cái thật sự dương tính, mình tìm ra bao nhiêu.")
CONFUSED_OPTION = "Trường hợp dương tính thật được mô hình tìm ra"


def tip(role, kind, text, quote, holds="", breaks=""):
    return {"role": role, "kind": kind, "text": text, "quote": quote, "holds": holds, "breaks": breaks, "mnemonic": []}


def mcq(question, options, quote, distractors=()):
    return {"kind": "multiple_choice", "question": question, "options": options, "answer_index": 0, "answer_text": "",
            "quote": quote, "explanation": "Theo câu trích.",
            "distractors": [{"option_index": i, "confused_with": c, "why_wrong": w} for i, c, w in distractors]}


LESSON_A = {
    "sufficient": True, "insufficient_reason": "", "knowledge_type": "term", "knowledge_quote": A_DEF,
    "tips": [
        tip("opening", "analogy", "Độ chính xác giống tỉ lệ cá ăn được trong mẻ lưới bạn đã kéo lên.", A_DEF,
            holds="Chỉ xét những gì đã kéo lên, như chỉ xét các trường hợp mô hình báo là dương tính.",
            breaks="Mẻ lưới không cho biết còn bao nhiêu cá dưới nước, tức không nói gì về độ phủ."),
        tip("alternative", "example", "Ví dụ: mô hình báo 10 email là thư rác, 8 email đúng là thư rác, độ chính xác là 8/10.", A_CONF),
    ],
    "confusions": [{"other_concept": "Độ phủ", "text": DISTINCTION, "quote": A_CONF, "other_quote": B_DEF}],
    "questions": [
        mcq(Q_GROUNDED, ["Dự đoán đúng trong số các trường hợp mô hình báo là dương tính", CONFUSED_OPTION,
                         "Số mẫu trong tập huấn luyện", "Thời gian chạy mô hình"], A_DEF,
            [(1, "Độ phủ", "Đó là định nghĩa của độ phủ.")]),
        mcq(Q_NOT_IN_QUOTE, ["Tập kiểm tra độc lập", "Tập huấn luyện", "Tập nhãn sai"], A_DEF),
        mcq(Q_VERIFIER_REJECTS, ["Những trường hợp mô hình đã báo", "Mọi trường hợp", "Không trường hợp nào"], A_CONF),
    ],
}
VERIFY_A = {"items": [
    {"id": "q0", "verdict": "supported", "answer": "0", "reason": "Câu trích nêu đúng định nghĩa."},
    {"id": "q1", "verdict": "unsupported", "answer": "", "reason": "Câu trích không nói gì về việc so sánh hai mô hình."},
    {"id": "t0", "verdict": "supported", "answer": "", "reason": ""},
    {"id": "t1", "verdict": "supported", "answer": "", "reason": ""},
    {"id": "c0", "verdict": "supported", "answer": "", "reason": ""}]}
LESSON_BACKUP = {
    "sufficient": True, "insufficient_reason": "", "knowledge_type": "concept", "knowledge_quote": A_BACKUP,
    "tips": [tip("opening", "example", "Nếu mô hình báo 5 lần và 4 lần đúng thì độ chính xác là 4/5.", A_BACKUP)],
    "confusions": [],
    "questions": [mcq(Q_BACKUP, ["Bao nhiêu lần là đúng", "Bao nhiêu lần bị bỏ sót", "Bao lâu mô hình chạy"], A_BACKUP)],
}
VERIFY_BACKUP = {"items": [{"id": "q0", "verdict": "supported", "answer": "0", "reason": ""},
                           {"id": "t0", "verdict": "supported", "answer": "", "reason": ""}]}
LESSON_B_INSUFFICIENT = {"sufficient": False, "insufficient_reason": "Đoạn chỉ có một câu định nghĩa, chưa đủ để ra câu hỏi phân biệt.",
                         "knowledge_type": "term", "knowledge_quote": B_DEF, "tips": [], "confusions": [], "questions": []}

CANNED = {
    "khai_niem::Nhiều người nhầm": {"concepts": [concept("Độ chính xác", A_DEF, aliases=["precision"])]},
    "khai_niem::Độ phủ (recall) là": {"concepts": [concept("Độ phủ", B_DEF, aliases=["recall"])]},
    "khai_niem::Nói cách khác": {"concepts": [concept("Độ chính xác", A_BACKUP)]},
    "bai_hoc::Nhiều người nhầm": LESSON_A,
    "bai_hoc::Nói cách khác": LESSON_BACKUP,
    "bai_hoc::Khái niệm đang học: Độ phủ": LESSON_B_INSUFFICIENT,
    f"kiem_chung::{Q_GROUNDED}": VERIFY_A,
    f"kiem_chung::{Q_BACKUP}": VERIFY_BACKUP,
}


def lesson_done(token, base):
    deadline = time.time() + 60
    while True:
        status, view = call("GET", base, token)
        assert status == 200, view
        if view["lesson"] and view["lesson"]["status"] != "queued":
            return view
        assert time.time() < deadline, "tạo bài học quá 60 giây"
        time.sleep(0.3)


def calls():
    return fake("GET", "/calls")["count"]


def main():
    compose("down", "-v")
    compose("up", "-d", "--build", "--wait")
    wait_fake()
    fake("POST", "/canned", CANNED)
    an, binh = account("an5@example.com"), account("binh5@example.com")

    source = read(an, DOC, "Đánh giá mô hình.md")
    ids = {k: chunk_id_with(source, t) for k, t in [("A", A_CONF), ("B", B_DEF), ("A2", A_BACKUP)]}
    for cid in ids.values():
        assert analyze(an, cid)["status"] == "done"
    status, goal = call("POST", "/goals", an, {"title": "Phân biệt độ chính xác và độ phủ", "topics": ["precision", "recall"],
                                               "study_days": [2, 6], "hours_per_week": 2, "deadline": "2027-03-31"})
    gid = goal["id"]
    status, path = call("POST", f"/goals/{gid}/path", an)
    assert [s["concept_name"] for s in path["steps"]] == ["Độ chính xác", "Độ phủ"], path["steps"]
    assert path["steps"][0]["chunk"]["id"] == ids["A"] and path["steps"][0]["backup_chunk_ids"] == [ids["A2"]]
    base = f"/goals/{gid}/steps/1/lesson"
    before = calls()

    # Mở trang học: có đoạn nguồn và vị trí, chưa tạo nội dung thì không gọi model.
    status, page = call("GET", base, an)
    assert status == 200 and page["lesson"] is None and page["quiz"]["status"] == "not_generated", page
    assert page["distinctions"] == [] and page["reviews"] == [], page
    src = page["source"]
    assert src["chunk_id"] == ids["A"] and A_DEF in src["text"] and not src["is_backup"], src
    assert src["citation"] == "Đánh giá mô hình.md, mục Đánh giá mô hình phân loại › Độ chính xác, đoạn 1, dòng 5", src
    assert calls() == before
    ok("mở trang học: đoạn nguồn và vị trí trích dẫn; chưa yêu cầu thì không gọi model")

    # Tạo mẹo và quiz: một lượt sinh, một lượt kiểm chứng.
    with ThreadPoolExecutor(max_workers=4) as executor:
        responses = list(executor.map(lambda _: call("POST", base, an), range(4)))
    assert all(status in (200, 202) for status, _ in responses), responses
    assert any(status == 202 for status, _ in responses)
    assert len({body["lesson"]["id"] for _, body in responses}) == 1
    page = lesson_done(an, base)
    assert page["lesson"]["status"] == "done", page["lesson"]
    sent = fake("GET", "/calls")["calls"][before:]
    assert [c["schema"] for c in sent] == ["bai_hoc", "kiem_chung"], sent
    assert A_DEF + " " + A_CONF in sent[0]["passage"] and B_DEF in sent[0]["passage"]   # đoạn đang học + định nghĩa của khái niệm dễ nhầm
    verify_passage = sent[1]["passage"]
    assert A_DEF + " " + A_CONF not in verify_passage and '"answer' not in verify_passage.replace('"answer": ""', "")
    assert Q_NOT_IN_QUOTE not in verify_passage, "câu bị loại ở lớp một vẫn bị gửi đi kiểm chứng"
    usage = page["lesson"]["usage"]
    assert usage["generate"]["input_tokens"] == sent[0]["usage"]["input_tokens"]
    assert usage["verify"]["output_tokens"] == sent[1]["usage"]["output_tokens"]
    ok("tạo mẹo và quiz: một lượt sinh từ đoạn đang học, một lượt kiểm chứng chỉ thấy câu trích; usage lưu đúng số API trả")

    quiz = page["quiz"]
    assert quiz["status"] == "ready" and [q["question"] for q in quiz["questions"]] == [Q_GROUNDED], quiz
    assert set(quiz["questions"][0]) == {"id", "position", "kind", "question", "options", "points"}, "lộ đáp án trên trang học"
    rejected = {r["summary"]: r["reason"] for r in page["rejected"]}
    assert rejected[Q_NOT_IN_QUOTE] == "câu trích có trong nguồn nhưng không chứa nội dung của đáp án", rejected
    assert rejected[Q_VERIFIER_REJECTS].startswith("chỉ từ câu trích không suy ra được đáp án"), rejected
    ok("chỉ câu có căn cứ vào bài; câu trích thật nhưng không chứng minh được đáp án bị loại, kèm lý do")

    opening = page["opening_tip"]
    assert opening["kind"] == "analogy" and opening["limits"]["holds"] and opening["limits"]["breaks"], opening
    assert src["text"][opening["quote"]["start"]:opening["quote"]["end"]] == A_DEF
    assert page["alternative_tip"] is None
    assert [p["knowledge_type"] for p in page["practice"]] == ["term", "contrast"], page["practice"]
    assert all(p["method"] and p["why"] for p in page["practice"])
    [mark] = page["highlights"]
    assert mark["label"] == "Hay nhầm với Độ phủ" and src["text"][mark["start"]:mark["end"]] == A_CONF, mark
    ok("mẹo mở đầu là ẩn dụ kèm giới hạn; cách luyện theo loại kiến thức; chỗ hay nhầm được đánh dấu trong đoạn")

    # Chọn đáp án nhầm Độ chính xác với Độ phủ (ghi lần trả lời qua đường của mốc 6).
    qid = quiz["questions"][0]["id"]
    attempts = f"/goals/{gid}/steps/1/attempts"

    def answer(choice):
        status, body = call("POST", attempts, an, {"client_attempt_id": str(uuid.uuid4()), "question_id": qid, "choice": choice})
        return status, body.get("result", body)

    status, wrong = answer(1)
    assert status == 201 and not wrong["correct"], wrong
    assert wrong["misconception"]["confused_with"] == "Độ phủ", wrong
    t = wrong["tip"]
    assert t["role"] == "distinction" and t["other_concept"]["name"] == "Độ phủ" and t["text"] == DISTINCTION, t
    assert t["other_concept"]["quote"]["text"] == B_DEF and t["quote"]["text"] == A_CONF
    assert t["other_concept"]["citation"] == call("GET", f"/chunks/{t['other_concept']['chunk_id']}", an)[1]["citation"]
    assert "Độ phủ" in wrong["message"] and "Độ chính xác" in wrong["message"]
    assert wrong["quote"]["text"] == A_DEF and wrong["citation"] == src["citation"]
    status, right = answer(0)
    assert status == 201 and right["correct"] and right["tip"] is None
    assert answer(9)[0] == 422
    ok("chọn đáp án nhầm với Độ phủ: mẹo phân biệt đúng cặp, bám câu trích của cả hai khái niệm")

    # Đánh giá mẹo.
    status, fb = call("POST", f"/tips/{opening['id']}/feedback", an, {"rating": "helpful"})
    assert status == 200 and not fb["hidden"]
    assert call("POST", f"/tips/{opening['id']}/feedback", an, {"rating": "rat-hay"})[0] == 422
    assert call("GET", base, an)[1]["opening_tip"]["my_feedback"] == {"rating": "helpful", "note": None}

    # Chưa hiểu: lần 1 là cách giải thích khác, lần 2 là nguồn dự phòng.
    count = calls()
    status, page = call("POST", f"/goals/{gid}/steps/1/not-understood", an)
    assert page["not_understood"]["last_action"]["action"] == "alternative_tip", page["not_understood"]
    alt = page["alternative_tip"]
    assert alt and alt["kind"] == "example" and page["source"]["chunk_id"] == ids["A"], alt
    status, fb = call("POST", f"/tips/{alt['id']}/feedback", an, {"rating": "wrong", "note": "Ví dụ khó theo"})
    assert fb["hidden"]
    hidden_view = call("GET", base, an)[1]
    assert hidden_view["alternative_tip"] is None and [h["id"] for h in hidden_view["hidden_tips"]] == [alt["id"]]
    status, page = call("POST", f"/goals/{gid}/steps/1/not-understood", an)
    action = page["not_understood"]["last_action"]
    assert action["action"] == "backup_source" and "dòng 13" in action["message"], action
    assert page["source"]["chunk_id"] == ids["A2"] and page["source"]["is_backup"] and page["quiz"]["status"] == "not_generated"
    assert calls() == count
    assert call("POST", base, an)[0] == 202
    page = lesson_done(an, base)
    assert [q["question"] for q in page["quiz"]["questions"]] == [Q_BACKUP] and page["source"]["chunk_id"] == ids["A2"]
    status, page = call("POST", f"/goals/{gid}/steps/1/not-understood", an)
    assert page["not_understood"]["last_action"]["action"] == "exhausted" and page["not_understood"]["count"] == 3
    assert "tải thêm tài liệu" in page["not_understood"]["last_action"]["message"]
    ok("Chưa hiểu: hiện cách giải thích khác, rồi chuyển sang nguồn dự phòng; hết thì báo cần thêm tài liệu; báo mẹo sai thì mẹo bị ẩn")

    # Thông tin không đủ để sinh quiz.
    base_b = f"/goals/{gid}/steps/2/lesson"
    call("POST", base_b, an)
    page_b = lesson_done(an, base_b)
    assert page_b["quiz"]["status"] == "insufficient" and page_b["quiz"]["questions"] == [], page_b["quiz"]
    assert "chưa đủ thông tin" in page_b["quiz"]["message"] and "chỉ có một câu định nghĩa" in page_b["quiz"]["message"]
    assert page_b["lesson"]["usage"]["verify"] is None
    ok("đoạn không đủ thông tin: trang học báo chưa ra được câu hỏi có căn cứ, kèm lý do")

    # Mở lại: dùng nội dung đã lưu, không gọi model.
    count = calls()
    snapshot = call("GET", base, an)[1]
    status, again = call("POST", base, an)
    assert status == 200 and again == snapshot and calls() == count
    compose("down")
    compose("up", "-d", "--wait")
    wait_fake()
    assert call("GET", base, an) == (200, snapshot)
    assert call("POST", base, an) == (200, snapshot)
    assert call("GET", base_b, an)[1]["quiz"] == page_b["quiz"]
    assert calls() == 0
    ok("mở lại bài, kể cả sau khi khởi động lại: nội dung đã lưu được dùng lại, không gọi model")

    # Phân quyền.
    for method, path_, body in [("GET", base, None), ("POST", base, None), ("POST", f"/goals/{gid}/steps/1/not-understood", None),
                                ("POST", attempts, {"client_attempt_id": str(uuid.uuid4()), "question_id": qid, "choice": 0}),
                                ("POST", f"/tips/{opening['id']}/feedback", {"rating": "wrong"})]:
        assert call(method, path_, binh, body)[0] == 404, path_
        assert call(method, path_, None, body)[0] == 401, path_
    for table in ("lessons", "tips", "quiz_items", "tip_feedback", "step_state"):
        assert app_sql(f"SELECT count(*) FROM {table}") == "0", table
    ok("tài khoản B không xem, tạo, chấm hay đánh giá được bài học của A; RLS ẩn mọi bảng mới")


if __name__ == "__main__":
    run(main, 5)
