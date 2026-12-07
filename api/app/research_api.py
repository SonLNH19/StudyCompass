"""Xem và chạy lại lượt tự research của một mục tiêu (mục 6.2 của đặc tả)."""
from datetime import datetime
from typing import Literal, TypedDict
from uuid import UUID

from fastapi import APIRouter, HTTPException

from . import llm
from . import research as rs
from .analyzer import calls_last_day
from .auth import CurrentUser
from .db import as_user

router = APIRouter(tags=["research"])


class FoundSource(TypedDict):
    source_id: UUID
    url: str
    title: str
    topic: str | None
    status: Literal["processing", "done", "error"]
    filename: str


class RejectedPage(TypedDict):
    url: str | None
    reason: str


class AnalysisCount(TypedDict):
    total: int
    queued: int
    done: int
    error: int


class Research(TypedDict):
    goal_id: UUID
    status: Literal["searching", "reading", "analyzing", "done", "error"]
    error: str | None
    message: str | None
    sources: list[FoundSource]
    rejected: list[RejectedPage]
    analyses: AnalysisCount
    started_at: datetime
    finished_at: datetime | None
    max_sources: int


def check_can_start(conn):
    """Lỗi HTTP khi chưa gọi được model. Thiếu khóa thì analyzer báo trong trạng thái research."""
    config = llm.settings()
    if not config.model:
        raise HTTPException(503, "Máy chủ chưa cấu hình OPENAI_MODEL.")
    if config.max_calls_per_day and calls_last_day(conn) >= config.max_calls_per_day:
        raise HTTPException(429, f"Đã dùng hết {config.max_calls_per_day} lượt gọi model trong 24 giờ.")


def _view(conn, goal_id):
    research = conn.execute("SELECT * FROM research WHERE goal_id = %s", [goal_id]).fetchone()
    if not research:
        raise HTTPException(404, "Mục tiêu này chưa tự research. Gọi POST /goals/{goal_id}/research để bắt đầu.")
    # Nguồn đã bị người học loại thì không còn trong danh sách.
    sources = {str(s["id"]): s for s in conn.execute(
        "SELECT id, filename, status FROM sources WHERE id = ANY(%s::uuid[])",
        [[f["source_id"] for f in research["found"]]]).fetchall()}
    counts = conn.execute(
        "SELECT count(*) AS total, count(*) FILTER (WHERE status = 'queued') AS queued,"
        " count(*) FILTER (WHERE status = 'done') AS done, count(*) FILTER (WHERE status = 'error') AS error"
        " FROM chunk_analyses WHERE id = ANY(%s::uuid[])", [research["analysis_ids"]]).fetchone()
    return {
        "goal_id": goal_id, "status": research["status"], "error": research["error"], "message": research["message"],
        "sources": [{**f, "status": sources[f["source_id"]]["status"], "filename": sources[f["source_id"]]["filename"]}
                    for f in research["found"] if f["source_id"] in sources],
        "rejected": research["rejected"], "analyses": counts,
        "started_at": research["started_at"], "finished_at": research["finished_at"], "max_sources": rs.MAX_SOURCES,
    }


def _goal_exists(conn, goal_id):
    if not conn.execute("SELECT 1 FROM goals WHERE id = %s", [goal_id]).fetchone():
        raise HTTPException(404, "Không tìm thấy mục tiêu")


@router.get("/goals/{goal_id}/research", response_model=Research)
def get_research(goal_id: UUID, user_id: CurrentUser):
    """Trạng thái lượt research: trang đã lưu thành nguồn, trang bị bỏ kèm lý do, số đoạn đã trích khái niệm."""
    with as_user(user_id) as conn:
        _goal_exists(conn, goal_id)
        return _view(conn, goal_id)


@router.post("/goals/{goal_id}/research", status_code=202, response_model=Research)
def start_research(goal_id: UUID, user_id: CurrentUser):
    """Tìm trang web cho mục tiêu, lưu thành nguồn, trích khái niệm ở các đoạn nhắc tới chủ đề rồi dựng lại lộ trình.
    Gọi model một lần để tìm và tối đa MAX_ANALYSES lần để trích khái niệm. Đang chạy thì trả trạng thái hiện tại."""
    with as_user(user_id) as conn:
        _goal_exists(conn, goal_id)
        check_can_start(conn)
        rs.start(conn, user_id, goal_id)
        return _view(conn, goal_id)
