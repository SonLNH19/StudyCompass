"""Xóa toàn bộ dữ liệu của người học (mục 13 của đặc tả). Người học xác định từ phiên đăng nhập."""
from fastapi import APIRouter

from .auth import CurrentUser
from .db import as_user

router = APIRouter(tags=["privacy"])

# Bảng chứa dữ liệu của người học, để đếm trước và kiểm lại sau khi xóa.
OWNED = ["sources", "chunks", "jobs", "chunk_analyses", "analysis_jobs", "llm_calls", "goals", "paths", "path_steps",
         "schedules", "study_sessions", "lessons", "lesson_jobs", "tips", "quiz_items", "tip_feedback", "step_state",
         "attempts", "assessments", "mastery", "path_reviews", "research", "research_jobs",
         "topic_suggestions", "topic_suggestion_jobs"]
# Tác vụ nền: worker và analyzer giữ khóa hàng của tác vụ suốt lúc xử lý.
JOBS = [("jobs", "source_id"), ("analysis_jobs", "analysis_id"), ("lesson_jobs", "lesson_id"),
        ("research_jobs", "research_id"), ("topic_suggestion_jobs", "suggestion_id")]


@router.delete("/me/data")
def delete_my_data(user_id: CurrentUser):
    """Xóa file gốc (cả trang tự research tải về), đoạn, tác vụ chờ, kết quả và cache của model, lượt gọi model, mục tiêu, lộ trình, lịch,
    bài học, mẹo, quiz, đánh giá mẹo, lần trả lời và mức nắm vững của người học. Giữ tài khoản và phiên đăng nhập.

    Tác vụ nền đang chạy được chờ cho xong rồi mới xóa, và bị khóa để không bắt đầu lại: kết quả của nó cũng bị xóa.
    Chưa có dữ liệu vector (pgvector chưa dùng) nên không có gì để xóa ở đó."""
    with as_user(user_id) as conn:
        # Chờ tác vụ đang chạy của người này kết thúc (chúng giữ khóa hàng), rồi giữ khóa tới hết transaction.
        # Khóa tác vụ trước mọi bảng khác để không tạo vòng chờ với worker hay analyzer.
        for table, key in JOBS:
            conn.execute(f"SELECT {key} FROM {table} WHERE owner_id = %s FOR UPDATE", [user_id])
        counted = {}
        for table in OWNED:
            counted[table] = conn.execute(f"SELECT count(*) AS n FROM {table} WHERE owner_id = %s", [user_id]).fetchone()["n"]
        # Mục tiêu kéo theo lộ trình, lịch, buổi học, lần trả lời, lượt ôn, trạng thái bước.
        conn.execute("DELETE FROM goals WHERE owner_id = %s", [user_id])
        # Nguồn kéo theo file gốc, đoạn, tác vụ, kết quả phân tích, bài học, mẹo, quiz, đánh giá mẹo.
        conn.execute("DELETE FROM sources WHERE owner_id = %s", [user_id])
        # Gợi ý chủ đề kéo theo tác vụ của nó.
        conn.execute("DELETE FROM topic_suggestions WHERE owner_id = %s", [user_id])
        # Xóa sau cùng: lượt gọi do tác vụ vừa chờ ghi trong transaction riêng đã có mặt.
        conn.execute("DELETE FROM llm_calls WHERE owner_id = %s", [user_id])
        conn.execute("DELETE FROM mastery WHERE owner_id = %s", [user_id])
        left = {t: conn.execute(f"SELECT count(*) AS n FROM {t} WHERE owner_id = %s", [user_id]).fetchone()["n"] for t in OWNED}
        assert not any(left.values()), left
    return {"deleted": counted, "kept": ["tài khoản", "phiên đăng nhập"],
            "message": "Đã xóa toàn bộ tài liệu, kết quả sinh từ tài liệu và tiến độ học của bạn. Tài khoản vẫn đăng nhập được."}
