"""Nghiệm thu mốc 6 (lần trả lời, mức nắm vững, điều chỉnh lộ trình, dashboard) qua API thật.
Chạy: python tests/acceptance_m6.py

Mẹo và quiz lấy từ máy chủ OpenAI giả như bài mốc 5; phần tiến độ hoàn toàn là tính toán của hệ thống.
Lộ trình: Dương tính → Độ chính xác (dễ nhầm với Độ phủ) → Độ phủ; học thứ Ba và thứ Bảy, 2 giờ mỗi tuần.
"""
import uuid
from datetime import date

import acceptance_m5 as m5
from acceptance_m1 import account, app_sql, call, compose, ok, read, run
from acceptance_m3 import analyze, chunk_id_with, concept, fake, wait_fake

POS_DEF = "Dương tính là nhãn chỉ mẫu thuộc lớp mà mô hình cần tìm."
DOC = f"""# Đánh giá mô hình phân loại

## Dương tính

{POS_DEF}

## Độ chính xác

{m5.A_DEF} {m5.A_CONF}

## Độ phủ

{m5.B_DEF}

## Nhắc lại độ chính xác

{m5.A_BACKUP}
""".encode()
CANNED = {**m5.CANNED,
          "khai_niem::Nhiều người nhầm": {"concepts": [concept("Độ chính xác", m5.A_DEF, aliases=["precision"],
                                                               prerequisites=[("dương tính", m5.A_DEF)])]},
          "khai_niem::Độ phủ (recall) là": {"concepts": [concept("Độ phủ", m5.B_DEF, aliases=["recall"],
                                                                 prerequisites=[("dương tính", m5.B_DEF)])]},
          "khai_niem::Dương tính là nhãn": {"concepts": [concept("Dương tính", POS_DEF)]}}


def setup(token, email_suffix):
    source = read(token, DOC, "Đánh giá mô hình.md")
    ids = {k: chunk_id_with(source, t) for k, t in [("P", POS_DEF), ("A", m5.A_CONF), ("B", m5.B_DEF), ("A2", m5.A_BACKUP)]}
    for cid in ids.values():
        assert analyze(token, cid)["status"] == "done"
    status, goal = call("POST", "/goals", token, {"title": f"Đánh giá mô hình {email_suffix}", "topics": ["precision", "recall"],
                                                  "study_days": [2, 6], "hours_per_week": 2, "deadline": "2027-03-31"})
    gid = goal["id"]
    status, path = call("POST", f"/goals/{gid}/path", token)
    assert [s["concept_name"] for s in path["steps"]] == ["Dương tính", "Độ chính xác", "Độ phủ"], path["steps"]
    assert call("POST", f"/goals/{gid}/schedule", token, {"start_date": "2027-01-04"})[0] == 201
    base = f"/goals/{gid}/steps/2/lesson"
    assert call("POST", base, token)[0] == 202
    page = m5.lesson_done(token, base)
    question = next(q for q in page["quiz"]["questions"] if q["kind"] == "multiple_choice")
    return gid, ids, path, question["id"]


def attempt(token, gid, qid, choice, key=None):
    body = {"client_attempt_id": key or str(uuid.uuid4()), "question_id": qid, "choice": choice}
    return call("POST", f"/goals/{gid}/steps/2/attempts", token, body)


def check_schedule(schedule):
    planned = [s for s in schedule["sessions"] if s["status"] == "planned"]
    weeks = {}
    for s in planned:
        day = date.fromisoformat(s["date"])
        assert day.isoweekday() in (2, 6) and 0 < s["minutes"] <= 60, s
        weeks[day.isocalendar()[:2]] = weeks.get(day.isocalendar()[:2], 0) + s["minutes"]
    assert all(m <= 120 for m in weeks.values()), weeks
    names = [i["concept_name"] for s in planned for i in s["items"]]
    return names, sum(s["minutes"] for s in planned)


def main():
    compose("down", "-v")
    compose("up", "-d", "--build", "--wait")
    wait_fake()
    fake("POST", "/canned", CANNED)
    an, binh = account("an6@example.com"), account("binh6@example.com")

    # Tài khoản mới: chưa có mục tiêu, chưa làm bài.
    status, dash = call("GET", "/dashboard", an)
    assert status == 200 and dash["goals"] == [] and "chưa có mục tiêu" in dash["message"], dash
    gid, ids, path, qid = setup(an, "an")
    status, fresh = call("GET", f"/goals/{gid}/progress", an)
    assert fresh["completion"] == {"percent": 0.0, "completed_steps": 0, "total_steps": 3, "text": "0/3 bước"}, fresh["completion"]
    assert fresh["observed"]["accuracy_percent"] is None and fresh["observed"]["label"] == "Chưa đủ dữ liệu"
    for step in fresh["steps"]:
        assert step["status"] == "Chưa làm bài" and step["estimated_mastery"] == {"value": None, "label": "Chưa có lần trả lời"}, step
        assert step["observed"]["accuracy_percent"] is None and step["observed"]["label"] == "Chưa đủ dữ liệu"
    assert fresh["next_action"]["message"] == "Bắt đầu bước 1: Dương tính."
    assert "÷ tổng số bước" in fresh["definitions"]["completion"] and "ước tính" in fresh["definitions"]["estimated_mastery"]
    assert "chia cho số lần trả lời" in fresh["definitions"]["observed_score"]
    _, minutes_before = check_schedule(call("GET", f"/goals/{gid}/schedule", an)[1])
    ok("tài khoản mới: chưa có mục tiêu; mục tiêu mới 0/3 bước, mức nắm vững “Chưa có lần trả lời”, điểm quiz “Chưa đủ dữ liệu”")

    # 1. Trả lời sai: nhầm Độ chính xác với Độ phủ.
    key = str(uuid.uuid4())
    status, wrong = attempt(an, gid, qid, 1, key)
    assert status == 201 and not wrong["result"]["correct"] and not wrong["duplicate"], wrong
    assert wrong["concept"]["name"] == "Độ chính xác"
    assert wrong["mastery"]["estimated_after"] < wrong["mastery"]["estimated_before"] == 0.3, wrong["mastery"]
    assert wrong["observed"]["attempts"] == 1 and wrong["observed"]["correct"] == 0
    assert wrong["decision"]["action"] == "review_tip", wrong["decision"]
    [adj] = wrong["adjustments"]
    assert adj["kind"] == "review_tip" and "Độ chính xác" in adj["reason"] and "Độ phủ" in adj["reason"], adj
    assert wrong["result"]["tip"]["other_concept"]["name"] == "Độ phủ" and wrong["schedule_recomputed"]
    names, minutes = check_schedule(call("GET", f"/goals/{gid}/schedule", an)[1])
    assert minutes == minutes_before + adj["minutes"], (minutes, minutes_before)
    assert names.index("Ôn: Độ chính xác và Độ phủ") < names.index("Độ chính xác"), names
    ok("trả lời sai: ghi lần trả lời, mức nắm vững ước tính giảm, chọn mẹo phân biệt, thêm lượt ôn có lý do, lịch tính lại")

    # Gửi lại cùng yêu cầu: chỉ tính một lần.
    status, again = attempt(an, gid, qid, 1, key)
    assert status == 200 and again["duplicate"] and {**again, "duplicate": False} == wrong, again
    assert len(call("GET", f"/goals/{gid}/attempts", an)[1]) == 1
    assert call("GET", f"/goals/{gid}/progress", an)[1]["steps"][1]["observed"]["attempts"] == 1
    assert check_schedule(call("GET", f"/goals/{gid}/schedule", an)[1]) == (names, minutes)
    assert attempt(an, gid, qid, 0, key)[0] == 409
    for bad in [{"choice": -1}, {"choice": 10**12}, {"choice": 1, "answer": "a\0b"}]:
        status, body = call("POST", f"/goals/{gid}/steps/2/attempts", an,
                            {"client_attempt_id": str(uuid.uuid4()), "question_id": qid, **bad})
        assert status == 422, (bad, status, body)
    # Trang học nêu lượt ôn đang chờ, kèm mẹo cần ôn và đoạn cần đọc.
    [review] = call("GET", f"/goals/{gid}/steps/2/lesson", an)[1]["reviews"]
    assert review["kind"] == "review_tip" and review["status"] == "pending" and review["reason"] == adj["reason"], review
    assert review["tip"]["id"] == wrong["result"]["tip"]["id"] and review["source"]["chunk_id"] == ids["A"], review
    assert review["source"]["citation"] == wrong["result"]["citation"] and review["tip"]["citation"] == wrong["result"]["citation"]
    assert call("GET", f"/goals/{gid}/steps/1/lesson", an)[1]["reviews"] == []
    ok("gửi lại cùng client_attempt_id: trả kết quả đã ghi, không thêm lần trả lời, không đổi mức nắm vững hay lịch")

    # Tải lại trang: lý do điều chỉnh và tiến độ lấy từ dữ liệu đã lưu.
    status, after_wrong = call("GET", f"/goals/{gid}/progress", an)
    step2 = after_wrong["steps"][1]
    assert step2["status"] == "Đang học" and step2["estimated_mastery"]["value"] == round(wrong["mastery"]["estimated_after"], 4)
    assert step2["observed"] == {**step2["observed"], "attempts": 1, "correct": 0, "accuracy_percent": 0.0}
    [pending] = step2["pending_reviews"]
    assert pending["reason"] == adj["reason"] and after_wrong["adjustments"][0]["reason"] == adj["reason"]
    assert call("GET", f"/goals/{gid}/progress", an) == (200, after_wrong)

    # 2. Một lượt ôn.
    status, after_review = call("POST", f"/goals/{gid}/reviews/{pending['id']}/done", an)
    assert status == 200 and after_review["steps"][1]["pending_reviews"] == [], after_review["steps"][1]
    assert after_review["adjustments"][0]["status"] == "done"
    names, minutes = check_schedule(call("GET", f"/goals/{gid}/schedule", an)[1])
    assert minutes == minutes_before and "Ôn: Độ chính xác và Độ phủ" not in names
    ok("lượt ôn: đánh dấu đã ôn, lượt ôn rời khỏi lịch, lý do vẫn lưu trong lịch sử điều chỉnh")

    # 3. Làm đúng.
    status, right = attempt(an, gid, qid, 0)
    assert status == 201 and right["result"]["correct"], right
    assert right["mastery"]["estimated_after"] > right["mastery"]["estimated_before"] == wrong["mastery"]["estimated_after"]
    assert right["observed"] == {**right["observed"], "attempts": 2, "correct": 1, "accuracy_percent": 50.0}
    assert right["decision"]["action"] == "more_practice" and "chưa tới 95%" in right["decision"]["message"], right["decision"]
    status, progress = call("GET", f"/goals/{gid}/progress", an)
    step2 = progress["steps"][1]
    assert step2["estimated_mastery"]["value"] == round(right["mastery"]["estimated_after"], 4)
    assert step2["estimated_mastery"]["value"] * 100 != step2["observed"]["accuracy_percent"]  # hai con số khác nhau, ghi riêng
    assert progress["observed"] == {**progress["observed"], "attempts": 2, "correct": 1, "accuracy_percent": 50.0}
    assert progress["completion"]["completed_steps"] == 0
    assert call("GET", f"/goals/{gid}/progress", an) == (200, progress)
    ok("làm đúng: mức nắm vững ước tính tăng nhưng chưa đạt 95% nên chưa tính hoàn thành; điểm quiz 1/2 ghi riêng; giữ nguyên khi tải lại")

    # Sai lặp lại với cùng nguồn, không do nhầm khái niệm: ôn khái niệm nền và đổi nguồn.
    status, again_wrong = attempt(an, gid, qid, 2)
    kinds = [a["kind"] for a in again_wrong["adjustments"]]
    assert kinds == ["review_prerequisite", "switch_source"], again_wrong["adjustments"]
    prereq, switch = again_wrong["adjustments"]
    assert "Dương tính" in prereq["reason"] and "Độ chính xác" in prereq["reason"], prereq
    assert "dòng 17" in switch["reason"] and "sai 2 lần" in switch["reason"], switch
    assert again_wrong["decision"]["switched_source"]["chunk_id"] == ids["A2"]
    page = call("GET", f"/goals/{gid}/steps/2/lesson", an)[1]
    assert page["source"]["chunk_id"] == ids["A2"] and page["source"]["is_backup"]
    names, minutes = check_schedule(call("GET", f"/goals/{gid}/schedule", an)[1])
    assert minutes == minutes_before + prereq["minutes"] + switch["minutes"], names
    assert names.index("Ôn: Dương tính") < names.index("Ôn: Độ chính xác") < names.index("Độ chính xác"), names
    reasons = [a["reason"] for a in call("GET", f"/goals/{gid}/progress", an)[1]["adjustments"]]
    assert reasons[:2] == [switch["reason"], prereq["reason"]] and adj["reason"] in reasons

    # Trang học và phần học chính trong lịch mở cùng một đoạn (đoạn dự phòng); lượt ôn giữ đoạn riêng của nó.
    def main_items(schedule):
        return [i for s in schedule["sessions"] if s["status"] == "planned" for i in s["items"]]

    for _ in range(2):                                                # lần đầu và sau khi tải lại
        schedule = call("GET", f"/goals/{gid}/schedule", an)[1]
        items = main_items(schedule)
        assert {i["chunk_id"] for i in items if i["concept_name"] == "Độ chính xác"} == {ids["A2"]}, items
        assert {i["chunk_id"] for i in items if i["concept_name"] == "Ôn: Dương tính"} == {ids["P"]}, items
        assert call("GET", f"/goals/{gid}/steps/2/lesson", an)[1]["source"]["chunk_id"] == ids["A2"]
    ok("sai lần hai với cùng nguồn: thêm ôn khái niệm nền, đổi sang nguồn dự phòng, lưu và hiển thị lý do, lịch vẫn đúng ngày và ngân sách; "
       "trang học và phần học chính trong lịch cùng mở đoạn dự phòng")

    # Tài khoản thứ hai độc lập.
    snapshot = call("GET", f"/goals/{gid}/progress", an)[1]
    for method, path_, body in [("GET", f"/goals/{gid}/progress", None), ("GET", f"/goals/{gid}/attempts", None),
                                ("POST", f"/goals/{gid}/steps/2/attempts", {"client_attempt_id": key, "question_id": qid, "choice": 0}),
                                ("POST", f"/goals/{gid}/reviews/{pending['id']}/done", None)]:
        assert call(method, path_, binh, body)[0] == 404, path_
        assert call(method, path_, None, body)[0] == 401, path_
    gid_b, _, _, qid_b = setup(binh, "binh")
    assert call("POST", f"/goals/{gid_b}/steps/2/attempts", binh,
                {"client_attempt_id": str(uuid.uuid4()), "question_id": qid, "choice": 0})[0] == 404   # câu hỏi của A
    fresh_b = call("GET", f"/goals/{gid_b}/progress", binh)[1]
    assert all(s["status"] == "Chưa làm bài" for s in fresh_b["steps"]) and fresh_b["observed"]["attempts"] == 0
    status, b_right = attempt(binh, gid_b, qid_b, 0, key)          # cùng client_attempt_id với A vẫn là lần mới của B
    assert status == 201 and not b_right["duplicate"] and b_right["mastery"]["estimated_before"] == 0.3
    assert b_right["observed"]["attempts"] == 1 and b_right["observed"]["correct"] == 1
    assert call("GET", f"/goals/{gid}/progress", an)[1] == snapshot
    assert len(call("GET", "/dashboard", binh)[1]["goals"]) == 1
    for table in ("attempts", "mastery", "path_reviews"):
        assert app_sql(f"SELECT count(*) FROM {table}") == "0", table
    ok("tài khoản thứ hai: không đọc hay ghi được tiến độ của A, bắt đầu từ trạng thái chưa làm bài, kết quả không ảnh hưởng A")

    compose("down")
    compose("up", "-d", "--wait")
    assert call("GET", f"/goals/{gid}/progress", an) == (200, snapshot)
    items = main_items(call("GET", f"/goals/{gid}/schedule", an)[1])
    assert {i["chunk_id"] for i in items if i["concept_name"] == "Độ chính xác"} == {ids["A2"]}
    assert len(call("GET", f"/goals/{gid}/attempts", an)[1]) == 3
    ok("sau khởi động lại: lần trả lời, mức nắm vững, lý do điều chỉnh và tiến độ giữ nguyên")

    # Số buổi và ngày ôn của dashboard đối chiếu với lịch.
    planned = [s for s in call("GET", f"/goals/{gid}/schedule", an)[1]["sessions"] if s["status"] == "planned"]
    summary = snapshot["schedule"]["sessions"]
    assert summary == {"studied": None, "studied_label": "Chưa đo", "remaining": len(planned), "past": 0, "missed": 0,
                       "remaining_minutes": sum(s["minutes"] for s in planned)}, summary
    assert len(snapshot["upcoming_reviews"]) == 2, snapshot["upcoming_reviews"]
    for r in snapshot["upcoming_reviews"]:
        days = [s["date"] for s in planned if any(i.get("review_id") == r["id"] for i in s["items"])]
        assert r["date"] == days[0] and r["source"]["citation"].startswith("Đánh giá mô hình.md"), r
    # Buổi đã qua ngày không phải buổi sắp tới, cũng không được coi là đã học.
    compose("exec", "-T", "db", "psql", "-U", "postgres", "-d", "studycompass", "-qAtc",
            f"UPDATE study_sessions SET day = '2026-01-06' WHERE id = '{planned[0]['id']}'")
    moved = call("GET", f"/goals/{gid}/progress", an)[1]
    assert moved["schedule"]["sessions"] == {**summary, "remaining": len(planned) - 1, "past": 1,
                                             "remaining_minutes": summary["remaining_minutes"] - planned[0]["minutes"]}
    assert moved["schedule"]["next_session"] is None or moved["schedule"]["next_session"]["id"] == planned[1]["id"]
    assert all(r["date"] is None or r["date"] >= planned[0]["date"] for r in moved["upcoming_reviews"])
    ok("dashboard: số buổi và ngày ôn khớp lịch; buổi đã qua không tính là còn lại hay đã học, số buổi đã học ghi “Chưa đo”")

    # Đổi chủ đề rồi dựng lại: lịch sử giữ lý do của lộ trình cũ, lần dựng lại không có lý do thì để null.
    history = [a["reason"] for a in moved["adjustments"]]
    assert call("PATCH", f"/goals/{gid}", an, {"topics": ["precision"]})[0] == 200
    rebuilt = call("GET", f"/goals/{gid}/progress", an)[1]
    assert [a["reason"] for a in rebuilt["adjustments"]] == history
    assert {a["reason"] for a in rebuilt["adjustments"] if not a["in_current_path"]} == {adj["reason"]}, rebuilt["adjustments"]
    assert [v["reason"] for v in rebuilt["path_versions"]] == [
        "Chủ đề của mục tiêu đổi: bỏ recall.", "Dựng lộ trình lần đầu cho mục tiêu."], rebuilt["path_versions"]
    assert rebuilt["path_message"] is None and rebuilt["path_versions"][0]["id"] == rebuilt["path_id"]
    assert call("POST", f"/goals/{gid}/path", an)[0] == 201
    assert call("GET", f"/goals/{gid}/progress", an)[1]["path_versions"][0]["reason"] is None
    ok("lịch sử đổi lộ trình: giữ lý do qua các lần dựng lại; lần dựng lại không lưu lý do thì trả null")

    empty = call("POST", "/goals", an, {"title": "Chưa có gì", "topics": ["x"], "study_days": [2], "hours_per_week": 2,
                                        "deadline": "2027-03-31"})[1]
    status, blank = call("GET", f"/goals/{empty['id']}/progress", an)
    assert status == 200 and (blank["completion"], blank["observed"], blank["schedule"], blank["steps"]) == (None, None, None, [])
    assert blank["next_action"]["action"] == "create_path" and len(call("GET", "/dashboard", an)[1]["goals"]) == 2
    ok("mục tiêu chưa có lộ trình: mọi số liệu là null, không phải 0")


if __name__ == "__main__":
    run(main, 6)
