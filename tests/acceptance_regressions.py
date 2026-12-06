"""Hồi quy cho các vấn đề trong bản review ngày 30/11/2026, qua API thật. Chạy: python tests/acceptance_regressions.py

1. Sửa mục tiêu (ngày học, giờ, chủ đề) thì lộ trình và lịch đồng bộ theo, hoặc API nêu lý do không xếp được.
3. Phản hồi chấm bài và dashboard dùng chung một quy tắc chọn bước tiếp theo trên toàn lộ trình.
4. Xóa toàn bộ dữ liệu của người học, kể cả khi tác vụ nền đang chạy; dữ liệu người khác giữ nguyên.
6. Lời giải chỉ hiện khi đã được kiểm chứng với câu trích, kể cả với bài đã lưu từ trước.
7. Câu tự luận ngắn chấm theo từng ý có căn cứ, nêu ý đạt, ý thiếu và đoạn hỗ trợ.
(Vấn đề 2 nằm trong tests/acceptance_m6.py, vấn đề 5 trong tests/test_logic.py.)

Model là máy chủ giả tests/fake_openai/server.py; không gọi OpenAI thật.
"""
import time
import uuid
from datetime import date

import acceptance_m1 as m1
import acceptance_m5 as m5
import acceptance_m6 as m6
from acceptance_m1 import account, app_sql, call, compose, ok, read, run, upload
from acceptance_m3 import fake, wait_fake
from acceptance_m4 import missed_choice

Q_POS = "Dương tính là nhãn chỉ mẫu thuộc lớp nào?"
BAD_EXPLANATION = "Dương tính là nhãn của lớp mà mô hình được phép bỏ qua."
Q_SHORT = "Độ chính xác là tỉ lệ gì, và nó chỉ xét những trường hợp nào?"
POINT_RATE = "Là tỉ lệ dự đoán đúng trong số các trường hợp mô hình báo là dương tính"
POINT_SCOPE = "Chỉ xét những trường hợp mô hình đã báo"
POINT_UNSUPPORTED = "Được tính trên tập kiểm tra độc lập"
GOOD_EXPLANATION = "Câu trích định nghĩa độ chính xác là tỉ lệ dự đoán đúng trong số các trường hợp mô hình báo là dương tính."

LESSON_A = {**m5.LESSON_A, "questions": [
    {**m5.LESSON_A["questions"][0], "explanation": GOOD_EXPLANATION},
    *m5.LESSON_A["questions"][1:],
    {"kind": "short_answer", "question": Q_SHORT, "options": [], "answer_index": -1, "answer_text": "",
     "quote": m5.A_DEF, "explanation": "Hai ý lấy từ hai câu của đoạn.", "distractors": [],
     "points": [{"point": POINT_RATE, "quote": m5.A_DEF, "keywords": ["dự đoán đúng", "mô hình báo"]},
                {"point": POINT_SCOPE, "quote": m5.A_CONF, "keywords": ["đã báo"]},
                {"point": POINT_UNSUPPORTED, "quote": m5.A_DEF, "keywords": ["tập kiểm tra"]}]},
]}
VERIFY_A = {"items": [
    *m5.VERIFY_A["items"],
    {"id": "e0", "verdict": "supported", "answer": "", "reason": ""},
    {"id": "w0_1", "verdict": "supported", "answer": "", "reason": ""},
    {"id": "e2", "verdict": "supported", "answer": "", "reason": ""},
    {"id": "p2_0", "verdict": "supported", "answer": "", "reason": ""},
    {"id": "p2_1", "verdict": "supported", "answer": "", "reason": ""}]}
LESSON_POS = {"sufficient": True, "insufficient_reason": "", "knowledge_type": "term", "knowledge_quote": m6.POS_DEF,
              "tips": [], "confusions": [], "questions": [
                  {"kind": "multiple_choice", "question": Q_POS,
                   "options": ["Lớp mà mô hình cần tìm", "Lớp mà mô hình bỏ qua", "Mọi lớp"], "answer_index": 0,
                   "answer_text": "", "quote": m6.POS_DEF, "explanation": BAD_EXPLANATION, "distractors": []}]}
VERIFY_POS = {"items": [{"id": "q0", "verdict": "supported", "answer": "0", "reason": ""},
                        {"id": "e0", "verdict": "unsupported", "answer": "", "reason": "Mâu thuẫn với câu trích."}]}
CANNED = {**m6.CANNED,
          "bai_hoc::Nhiều người nhầm": LESSON_A,
          f"kiem_chung::{m5.Q_GROUNDED}": VERIFY_A,
          "bai_hoc::Khái niệm đang học: Dương tính": LESSON_POS,
          f"kiem_chung::{Q_POS}": VERIFY_POS}


def admin_sql(query):
    return compose("exec", "-T", "db", "psql", "-U", "postgres", "-d", "studycompass", "-qAtc", query).strip()


def sessions(schedule):
    return [s for s in schedule["sessions"] if s["status"] == "planned"]


def weekly(schedule):
    totals = {}
    for s in sessions(schedule):
        key = date.fromisoformat(s["date"]).isocalendar()[:2]
        totals[key] = totals.get(key, 0) + s["minutes"]
    return totals


def lesson(token, gid, position):
    base = f"/goals/{gid}/steps/{position}/lesson"
    assert call("POST", base, token)[0] in (200, 202)
    return m5.lesson_done(token, base)


def answer(token, gid, position, qid, key=None, **body):
    return call("POST", f"/goals/{gid}/steps/{position}/attempts", token,
                {"client_attempt_id": key or str(uuid.uuid4()), "question_id": qid, **body})


def goal_sync(an):
    gid, _, _, _ = m6.setup(an, "dong-bo")
    first = sessions(call("GET", f"/goals/{gid}/schedule", an)[1])[0]
    assert call("POST", f"/sessions/{first['id']}/missed", an, missed_choice(an, first["id"]))[0] == 200

    status, patched = call("PATCH", f"/goals/{gid}", an, {"study_days": [4]})
    assert status == 200 and patched["study_days"] == [4] and patched["sync"]["schedule_recomputed"], patched
    status, schedule = call("GET", f"/goals/{gid}/schedule", an)
    assert schedule["study_days"] == [4] and not schedule["stale"] and schedule["minutes_per_study_day"] == 120
    assert sessions(schedule) and all(date.fromisoformat(s["date"]).isoweekday() == 4 for s in sessions(schedule)), schedule
    assert [s["status"] for s in schedule["sessions"] if s["id"] == first["id"]] == ["missed"], "mất lịch sử buổi lỡ"
    ok("đổi ngày học: mọi buổi sắp tới nằm đúng thứ Năm, buổi đã lỡ vẫn còn trong lịch sử")

    status, patched = call("PATCH", f"/goals/{gid}", an, {"hours_per_week": 0.5})
    assert status == 200 and patched["minutes_per_week"] == 30
    schedule = call("GET", f"/goals/{gid}/schedule", an)[1]
    assert all(s["minutes"] <= 30 for s in sessions(schedule)) and all(v <= 30 for v in weekly(schedule).values()), schedule
    before = call("GET", f"/goals/{gid}/schedule", an)[1]
    status, refused = call("PATCH", f"/goals/{gid}", an, {"hours_per_week": 0.1})
    assert status == 409 and "10 phút" in refused["detail"], refused
    assert call("GET", f"/goals/{gid}", an)[1]["minutes_per_week"] == 30
    assert call("GET", f"/goals/{gid}/schedule", an) == (200, before)
    ok("giảm giờ: buổi và tuần không quá 30 phút; giảm tới mức không xếp được thì 409 nêu lý do, mục tiêu và lịch giữ nguyên")

    old_path = call("GET", f"/goals/{gid}/path", an)[1]["id"]
    status, patched = call("PATCH", f"/goals/{gid}", an, {"topics": ["recall"]})
    assert status == 200 and patched["sync"]["path_rebuilt"] and patched["sync"]["schedule_recomputed"], patched
    status, path = call("GET", f"/goals/{gid}/path", an)
    assert path["id"] != old_path and path["topics"] == ["recall"] and not path["stale"]
    assert [s["concept_name"] for s in path["steps"]] == ["Dương tính", "Độ phủ"], path["steps"]
    schedule = call("GET", f"/goals/{gid}/schedule", an)[1]
    assert schedule["path_id"] == path["id"] and not schedule["stale"]
    names = {i["concept_name"] for s in sessions(schedule) for i in s["items"]}
    assert names == {"Dương tính", "Độ phủ"}, names
    assert schedule["total_planned_minutes"] == sum(s["estimated_minutes"] for s in path["steps"])
    assert all(date.fromisoformat(s["date"]).isoweekday() == 4 and s["minutes"] <= 30 for s in sessions(schedule))
    ok("đổi chủ đề: lộ trình dựng lại theo chủ đề mới, lịch chuyển sang lộ trình mới, không còn trạng thái cũ")
    return gid


def next_step(an):
    status, goal = call("POST", "/goals", an, {"title": "Chỉ cần độ chính xác", "topics": ["precision"],
                                               "study_days": [2, 6], "hours_per_week": 2, "deadline": "2027-03-31"})
    gid = goal["id"]
    steps = call("POST", f"/goals/{gid}/path", an)[1]["steps"]
    assert [s["concept_name"] for s in steps] == ["Dương tính", "Độ chính xác"], steps
    q_b = lesson(an, gid, 2)["quiz"]["questions"][0]["id"]
    for _ in range(3):
        status, result = answer(an, gid, 2, q_b, choice=0)
        assert status == 201 and result["result"]["correct"], result
    assert result["mastery"]["mastered"], result["mastery"]
    progress = call("GET", f"/goals/{gid}/progress", an)[1]
    assert result["next_action"] == progress["next_action"], (result["next_action"], progress["next_action"])
    assert progress["next_action"]["position"] == 1 and progress["next_action"]["action"] == "study", progress["next_action"]
    assert "mọi khái niệm" not in result["decision"]["message"] and "Dương tính" in result["decision"]["message"]
    ok("B đạt ngưỡng khi A chưa làm: phản hồi chấm bài và dashboard đều hướng về A, không báo hoàn thành")

    page = lesson(an, gid, 1)
    q_a = page["quiz"]["questions"][0]["id"]
    for _ in range(6):                    # câu 3 lựa chọn: cần nhiều câu đúng hơn mới đạt ngưỡng ước tính
        status, result = answer(an, gid, 1, q_a, choice=0)
        progress = call("GET", f"/goals/{gid}/progress", an)[1]
        assert result["next_action"] == progress["next_action"], (result["next_action"], progress["next_action"])
        if result["mastery"]["mastered"]:
            break
        assert "mọi khái niệm" not in result["decision"]["message"]
    assert result["next_action"] == progress["next_action"] and progress["next_action"]["action"] == "done", progress["next_action"]
    assert "mọi khái niệm" in result["decision"]["message"] and progress["completion"]["percent"] == 100.0
    ok("mọi bước đạt ngưỡng: cả phản hồi chấm bài và dashboard báo hoàn thành, 2/2 bước")
    return gid, q_a, q_b


def explanations(an, gid, q_a, q_b):
    key = str(uuid.uuid4())
    status, result = answer(an, gid, 1, q_a, key, choice=0)
    shown = result["result"]
    assert BAD_EXPLANATION not in str(result) and not shown["explanation_verified"], shown
    assert m6.POS_DEF in shown["explanation"], shown
    assert BAD_EXPLANATION not in str(call("GET", f"/goals/{gid}/steps/1/lesson", an)[1])
    assert BAD_EXPLANATION not in str(answer(an, gid, 1, q_a, key, choice=0)[1])
    status, good = answer(an, gid, 2, q_b, choice=0)
    assert good["result"]["explanation"] == GOOD_EXPLANATION and good["result"]["explanation_verified"]
    ok("lời giải mâu thuẫn với câu trích bị chặn khi chấm, khi gửi lại và trên trang học; lời giải đã kiểm chứng vẫn hiện")

    # Bài lưu từ trước khi có bước kiểm chứng lời giải: cờ mặc định là chưa kiểm chứng.
    admin_sql(f"UPDATE quiz_items SET explanation_verified = false WHERE id = '{q_b}'")
    status, old = answer(an, gid, 2, q_b, choice=0)
    assert old["result"]["explanation"] != GOOD_EXPLANATION and m5.A_DEF in old["result"]["explanation"], old["result"]
    ok("bài đã lưu chưa kiểm chứng lời giải: chỉ hiện căn cứ đã xác minh, không hiện lời giải chưa kiểm")


def short_answer(an, gid):
    page = call("GET", f"/goals/{gid}/steps/2/lesson", an)[1]
    [short] = [q for q in page["quiz"]["questions"] if q["kind"] == "short_answer"]
    assert short["question"] == Q_SHORT and short["points"] == 2, short
    rejected = {r["summary"]: r["reason"] for r in page["rejected"]}
    assert POINT_UNSUPPORTED in rejected and "không chứa nội dung" in rejected[POINT_UNSUPPORTED], rejected
    before = call("GET", f"/goals/{gid}/progress", an)[1]["steps"][1]
    key = str(uuid.uuid4())
    text = "Độ chính xác là tỉ lệ dự đoán đúng trong các trường hợp mô hình báo là dương tính."
    status, graded = answer(an, gid, 2, short["id"], key, answer=text)
    assert status == 201, graded
    res = graded["result"]
    assert res["score"] == 0.5 and not res["correct"], res
    assert [p["point"] for p in res["points_met"]] == [POINT_RATE], res
    assert [p["point"] for p in res["points_missing"]] == [POINT_SCOPE], res
    missing = res["points_missing"][0]
    status, chunk = call("GET", f"/chunks/{missing['chunk_id']}", an)
    assert status == 200 and chunk["text"][missing["quote"]["start"]:missing["quote"]["end"]] == m5.A_CONF
    assert missing["citation"] and POINT_UNSUPPORTED not in str(graded)
    assert graded["observed"]["attempts"] == before["observed"]["attempts"] + 1
    progress = call("GET", f"/goals/{gid}/progress", an)[1]
    status, again = answer(an, gid, 2, short["id"], key, answer=text)
    assert status == 200 and again["duplicate"] and call("GET", f"/goals/{gid}/progress", an)[1] == progress
    ok("tự luận ngắn: ý thiếu căn cứ bị loại trước khi chấm; ghi đúng ý đạt, ý thiếu kèm đoạn hỗ trợ; gửi lại giữ nguyên tiến độ")


TABLES = ["sources", "chunks", "jobs", "chunk_analyses", "analysis_jobs", "llm_calls", "goals", "paths", "path_steps",
          "schedules", "study_sessions", "lessons", "lesson_jobs", "tips", "quiz_items", "tip_feedback", "step_state",
          "attempts", "mastery", "path_reviews"]


def counts(user_email):
    uid = admin_sql(f"SELECT id FROM users WHERE email = '{user_email}'")
    return {t: int(admin_sql(f"SELECT count(*) FROM {t} WHERE owner_id = '{uid}'")) for t in TABLES}


def delete_all(an, binh):
    gid_b, _, _, q_b = m6.setup(binh, "B")
    assert answer(binh, gid_b, 2, q_b, choice=0)[0] == 201
    before_a, before_b = counts("an-r@example.com"), counts("binh-r@example.com")
    assert all(before_a[t] > 0 for t in ("sources", "chunks", "llm_calls", "goals", "lessons", "quiz_items", "attempts", "mastery")), before_a
    snapshot_b = call("GET", "/dashboard", binh)[1]

    compose("stop", "worker")
    status, pending = upload(an, b"# Cho\n\nTai lieu dang cho xu ly.", "cho.md")
    assert status == 202
    gid_a = call("GET", "/goals", an)[1][0]["id"]
    fake("POST", "/mode", {"delay": 3})
    assert call("POST", f"/goals/{gid_a}/steps/2/lesson", an)[0] == 202          # Độ phủ: chưa tạo bài
    time.sleep(1)                                                     # analyzer đang gọi model
    status, deleted = call("DELETE", "/me/data", an)
    fake("POST", "/mode", {"delay": 0})
    assert status == 200 and deleted["deleted"]["sources"] >= 1, deleted
    compose("start", "worker")
    time.sleep(5)                                                     # worker và analyzer xử lý xong những gì còn lại
    after_a = counts("an-r@example.com")
    assert all(v == 0 for v in after_a.values()), after_a
    assert counts("binh-r@example.com") == before_b and call("GET", "/dashboard", binh)[1] == snapshot_b
    assert call("GET", "/sources", an) == (200, [])
    assert call("GET", "/dashboard", an)[1]["goals"] == []
    assert call("GET", f"/sources/{pending['id']}", an)[0] == 404
    ok("xóa toàn bộ dữ liệu: file, đoạn, cache, lượt gọi model, lộ trình, lịch, bài học, lần trả lời, tiến độ của A về 0, "
       "kể cả tác vụ đang chạy và đang chờ; dữ liệu của B giữ nguyên")


def main():
    compose("down", "-v")
    compose("up", "-d", "--build", "--wait")
    wait_fake()
    fake("POST", "/canned", CANNED)
    an, binh = account("an-r@example.com"), account("binh-r@example.com")
    goal_sync(an)
    gid, q_a, q_b = next_step(an)
    explanations(an, gid, q_a, q_b)
    short_answer(an, gid)
    delete_all(an, binh)


if __name__ == "__main__":
    run(main, "hồi quy review")
