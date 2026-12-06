"""Luồng học theo ngày và tổng kết qua API thật, với tài liệu và model kiểm thử của mốc 5."""
from concurrent.futures import ThreadPoolExecutor
from datetime import date, timedelta
from uuid import uuid4

import acceptance_m5 as m5
from acceptance_m1 import account, call, ok, read, run
from acceptance_m3 import analyze, compose, fake, wait_fake


def setup(token):
    source = read(token, m5.DOC, "Đánh giá phân loại.md")
    for chunk in source["chunks"]:
        assert analyze(token, chunk["id"])["status"] == "done"
    status, goal = call("POST", "/goals", token, {
        "title": "Phân biệt hai chỉ số", "topics": ["precision", "recall"], "study_days": [2, 6],
        "hours_per_week": 0.5, "deadline": str(date.today() + timedelta(days=90)),
    })
    assert status == 201, goal
    base = f"/goals/{goal['id']}"
    status, path = call("POST", f"{base}/path", token)
    assert status == 201 and len(path["steps"]) == 2, path
    status, schedule = call("POST", f"{base}/schedule", token, {})
    assert status == 201 and len(schedule["sessions"]) == 2, schedule
    routes = [f"{base}/assessments/{s['date']}" for s in schedule["sessions"]]
    return base, routes, schedule


def make_lesson(token, base, position):
    route = f"{base}/steps/{position}/lesson"
    assert call("POST", route, token)[0] == 202
    return m5.lesson_done(token, route)


def main():
    compose("down", "-v")
    compose("up", "-d", "--build", "--wait")
    wait_fake()
    fake("POST", "/canned", m5.CANNED)
    token, other = account("daily@example.com"), account("other@example.com")
    base, routes, schedule = setup(token)
    final = f"{base}/assessments/final"
    assert call("GET", final, token)[1]["status"] == "blocked"
    assert call("GET", routes[0], other)[0] == 404
    assert call("GET", routes[0], token)[1]["preparation"][0]["status"] == "not_generated"

    first = make_lesson(token, base, 1)
    assert [q["question"] for q in first["quiz"]["questions"]] == [m5.Q_GROUNDED]
    other_base, other_routes, _ = setup(other)
    assert make_lesson(other, other_base, 2)["quiz"]["status"] == "insufficient"
    assert call("GET", other_routes[1], other)[1]["preparation"][0]["status"] == "insufficient"
    ok("phân ngày theo ngân sách; tổng kết khóa; bài cuối ngày phân quyền và nêu tên phần thiếu câu có căn cứ")

    def submission(view, choices):
        return {"id": str(uuid4()), "path_id": view["path_id"], "answers": [
            {"question_id": q["id"], "choice": choice} for q, choice in zip(view["questions"], choices, strict=True)
        ]}

    first_view = call("GET", routes[0], token)[1]
    assert first_view["status"] == "ready"
    [question] = first_view["questions"]
    assert question["step"] == 1 and "quote" not in question and "answer_index" not in question
    body = submission(first_view, [0])
    with ThreadPoolExecutor(max_workers=2) as pool:
        replies = list(pool.map(lambda _: call("POST", routes[0], token, body), range(2)))
    assert replies[0] == replies[1] and replies[0][0] == 200, replies
    assert replies[0][1]["score_percent"] == 100
    assert call("GET", routes[0], token)[1]["result"] == replies[0][1]
    assert len(call("GET", f"{base}/attempts", token)[1]) == 1
    assert call("GET", final, token)[1]["status"] == "blocked"
    assert call("GET", f"{base}/progress", token)[1]["schedule"]["sessions"]["studied"] == 1
    ok("nộp bài đồng thời chỉ tính một lần; tải lại thấy đúng kết quả đã lưu")

    # Người học thứ nhất có câu hỏi hợp lệ; kết quả không dùng chung với tài khoản kia.
    q_b = "Độ phủ đo tỉ lệ những trường hợp nào?"
    fake("POST", "/canned", {**m5.CANNED,
        "bai_hoc::Khái niệm đang học: Độ phủ": {
            **m5.LESSON_B_INSUFFICIENT, "sufficient": True, "insufficient_reason": "",
            "questions": [m5.mcq(q_b, [m5.CONFUSED_OPTION, "Số mẫu huấn luyện", "Thời gian chạy"], m5.B_DEF)],
        },
        f"kiem_chung::{q_b}": {"items": [{"id": "q0", "verdict": "supported", "answer": "0", "reason": ""}]},
    })
    assert make_lesson(token, base, 2)["quiz"]["status"] == "ready"
    second = call("GET", routes[1], token)[1]
    assert second["status"] == "ready" and [q["step"] for q in second["questions"]] == [2], second
    assert call("POST", routes[1], token, {**body, "id": str(uuid4())})[0] == 409
    status, wrong = call("POST", routes[1], token, submission(second, [1]))
    assert status == 200 and wrong["score_percent"] == 0 and wrong["schedule_recomputed"], wrong
    assert wrong["marks"][0]["result"]["quote"]["text"] == m5.B_DEF
    assert call("GET", routes[1], token)[1]["status"] == "completed"
    updated = call("GET", f"{base}/schedule", token)[1]
    assert [s["date"] for s in updated["sessions"] if s["status"] == "completed"] == [
        s["date"] for s in schedule["sessions"]
    ]
    ok("bài cuối ngày chấm theo phạm vi ngày, lưu buổi đã học và giữ kết quả khi thêm lượt ôn")

    final_view = call("GET", final, token)[1]
    assert final_view["status"] == "ready" and [q["step"] for q in final_view["questions"]] == [1, 2], final_view
    final_body = submission(final_view, [1, 0])
    status, result = call("POST", final, token, final_body)
    assert status == 200 and result["score_percent"] == 50 and result["correct"] == 1, result
    weak = result["marks"][0]
    assert weak["question"]["concept_name"] == "Độ chính xác"
    assert weak["result"]["tip"]["other_concept"]["name"] == "Độ phủ"
    assert weak["review_reasons"] and weak["source_id"] and weak["chunk_id"]
    assert call("GET", final, token)[1]["result"] == result
    retry_view = call("GET", final, token)[1]
    status, retry = call("POST", final, token, submission(retry_view, [0, 0]))
    assert status == 200 and retry["score_percent"] == 100, retry
    status, deleted = call("DELETE", "/me/data", token)
    assert status == 200 and deleted["deleted"]["assessments"] == 4
    assert call("GET", final, token)[0] == 404
    ok("tổng kết đủ hai khái niệm, tìm đúng phần yếu, giải thích có nguồn, làm lại sau ôn và xóa được dữ liệu")


if __name__ == "__main__":
    run(main, "assessments")
