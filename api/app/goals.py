"""Mục tiêu học, lộ trình theo mục tiêu (mốc 3) và lịch học (mốc 4)."""
from datetime import date, datetime, timedelta, timezone
from typing import Annotated, Literal
from uuid import UUID

from fastapi import APIRouter, HTTPException
from psycopg.types.json import Jsonb
from pydantic import BaseModel, Field, StringConstraints, field_validator

from . import concept_graph as cg
from . import scheduling as sch
from .analysis_api import graph_view, load_analyses
from .auth import CurrentUser
from .db import as_user
from .textnorm import name_key

router = APIRouter(tags=["goals"])

# Người học ở Việt Nam: "hôm nay" tính theo UTC+7.
LOCAL_TIME = timezone(timedelta(hours=7))
WEEKDAYS = ["Thứ Hai", "Thứ Ba", "Thứ Tư", "Thứ Năm", "Thứ Sáu", "Thứ Bảy", "Chủ Nhật"]
ESTIMATE_NOTE = (f"Thời lượng là ước lượng: {sch.BASE_MINUTES} phút tự kiểm tra cho mỗi khái niệm, cộng thời gian đọc "
                 f"đoạn lần đầu với tốc độ {sch.WORDS_PER_MINUTE} từ/phút, làm tròn lên {sch.ROUND_TO} phút. "
                 "Chưa điều chỉnh theo tốc độ học thực tế.")
GOAL_COLUMNS = "id, title, topics, study_days, minutes_per_week, deadline, created_at, updated_at"

Topic = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=120)]


def today() -> date:
    return datetime.now(LOCAL_TIME).date()


def _check_days(days):
    if days is not None:
        if not all(1 <= d <= 7 for d in days):
            raise ValueError("ngày học là số từ 1 (thứ Hai) tới 7 (Chủ Nhật)")
        if len(set(days)) != len(days):
            raise ValueError("ngày học bị lặp")
    return days


def _check_deadline(deadline):
    if deadline is not None and deadline < today():
        raise ValueError("deadline đã qua")
    return deadline


class GoalIn(BaseModel):
    title: str = Field(min_length=1, max_length=500, description="Mục tiêu bằng lời của người học")
    topics: list[Topic] = Field(min_length=1, max_length=30, description="Các khái niệm hoặc chủ đề cần đạt")
    study_days: list[int] = Field(min_length=1, max_length=7, description="1 = thứ Hai … 7 = Chủ Nhật")
    hours_per_week: float = Field(gt=0, le=168)
    deadline: date

    @field_validator("study_days")
    @classmethod
    def valid_days(cls, value):
        return _check_days(value)

    @field_validator("deadline")
    @classmethod
    def future_deadline(cls, value):
        return _check_deadline(value)


class GoalPatch(BaseModel):
    title: str | None = Field(default=None, min_length=1, max_length=500)
    topics: list[Topic] | None = Field(default=None, min_length=1, max_length=30)
    study_days: list[int] | None = Field(default=None, min_length=1, max_length=7)
    hours_per_week: float | None = Field(default=None, gt=0, le=168)
    deadline: date | None = None

    @field_validator("study_days")
    @classmethod
    def valid_days(cls, value):
        return _check_days(value)

    @field_validator("deadline")
    @classmethod
    def future_deadline(cls, value):
        return _check_deadline(value)


def _goal_view(goal):
    return {**goal, "hours_per_week": goal["minutes_per_week"] / 60}


def _goal(conn, goal_id, lock=False):
    goal = conn.execute(
        f"SELECT {GOAL_COLUMNS} FROM goals WHERE id = %s{' FOR UPDATE' if lock else ''}", [goal_id]
    ).fetchone()
    if not goal:
        raise HTTPException(404, "Không tìm thấy mục tiêu")
    return goal


@router.post("/goals", status_code=201)
def create_goal(body: GoalIn, user_id: CurrentUser):
    with as_user(user_id) as conn:
        return _goal_view(conn.execute(
            "INSERT INTO goals (owner_id, title, topics, study_days, minutes_per_week, deadline)"
            f" VALUES (%s, %s, %s, %s, %s, %s) RETURNING {GOAL_COLUMNS}",
            [user_id, body.title, body.topics, sorted(body.study_days), round(body.hours_per_week * 60), body.deadline],
        ).fetchone())


@router.get("/goals")
def list_goals(user_id: CurrentUser):
    with as_user(user_id) as conn:
        return [_goal_view(g) for g in conn.execute(f"SELECT {GOAL_COLUMNS} FROM goals ORDER BY created_at").fetchall()]


@router.get("/goals/{goal_id}")
def get_goal(goal_id: UUID, user_id: CurrentUser):
    with as_user(user_id) as conn:
        return _goal_view(_goal(conn, goal_id))


@router.patch("/goals/{goal_id}")
def update_goal(goal_id: UUID, body: GoalPatch, user_id: CurrentUser):
    changes = body.model_dump(exclude_unset=True, exclude_none=True)
    if "hours_per_week" in changes:
        changes["minutes_per_week"] = round(changes.pop("hours_per_week") * 60)
    if "study_days" in changes:
        changes["study_days"] = sorted(changes["study_days"])
    with as_user(user_id) as conn:
        _goal(conn, goal_id, lock=True)
        if changes:
            assignments = ", ".join(f"{column} = %s" for column in changes)
            conn.execute(f"UPDATE goals SET {assignments}, updated_at = now() WHERE id = %s",
                         [*changes.values(), goal_id])
        return _goal_view(_goal(conn, goal_id))


# ---------- Lộ trình ----------

def _hints(conn, name: str) -> list[dict]:
    """Đoạn chưa phân tích có chứa tên này: gợi ý người học phân tích thêm trước khi kết luận là thiếu."""
    pattern = "%" + name.replace("\\", "\\\\").replace("%", "\\%").replace("_", "\\_") + "%"
    return conn.execute(
        "SELECT c.id AS chunk_id, s.filename, c.location FROM chunks c JOIN sources s ON s.id = c.source_id"
        " WHERE c.text ILIKE %s AND NOT EXISTS (SELECT 1 FROM chunk_analyses a WHERE a.chunk_id = c.id AND a.status = 'done')"
        " ORDER BY s.created_at, c.position LIMIT 3",
        [pattern],
    ).fetchall()


def _build_path(conn, user_id, goal) -> UUID:
    analyses = load_analyses(conn)
    graph = cg.build_graph(analyses)
    path = cg.build_path(graph, goal["topics"])
    words = {a["chunk"]["id"]: len(a["chunk"]["text"].split()) for a in analyses}
    read = set()
    for step in path["steps"]:
        step["estimated_minutes"] = sch.estimate_minutes(words[step["chunk_id"]], step["chunk_id"] not in read)
        read.add(step["chunk_id"])
    for item in path["missing"]:
        item["unanalyzed_chunks"] = _hints(conn, item["name"])
        if item["unanalyzed_chunks"]:
            item["message"] += " Có đoạn chưa phân tích nhắc tới tên này: hãy phân tích các đoạn đó trước khi kết luận là thiếu."
    path_id = conn.execute(
        "INSERT INTO paths (owner_id, goal_id, topics, graph, missing, step_count) VALUES (%s, %s, %s, %s, %s, %s)"
        " RETURNING id",
        [user_id, goal["id"], goal["topics"], Jsonb(graph_view(graph)), Jsonb(path["missing"]), len(path["steps"])],
    ).fetchone()["id"]
    with conn.cursor() as cur:
        cur.executemany(
            "INSERT INTO path_steps (path_id, owner_id, position, concept_key, concept_name, aliases, is_target,"
            " chunk_id, quote, backup_chunk_ids, requires, reason, estimated_minutes)"
            " VALUES (%s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s)",
            [(path_id, user_id, i, s["concept_key"], s["concept_name"], s["aliases"], s["is_target"], s["chunk_id"],
              Jsonb(s["quote"]), [UUID(c) for c in s["backup_chunk_ids"]], s["requires"], s["reason"],
              s["estimated_minutes"])
             for i, s in enumerate(path["steps"], 1)],
        )
    return path_id


def _latest_path(conn, goal_id):
    return conn.execute(
        "SELECT id, goal_id, topics, graph, missing, step_count, created_at FROM paths WHERE goal_id = %s"
        " ORDER BY created_at DESC LIMIT 1", [goal_id]
    ).fetchone()


def _steps(conn, path_id):
    return conn.execute(
        "SELECT p.position, p.concept_key, p.concept_name, p.aliases, p.is_target, p.reason, p.requires,"
        " p.estimated_minutes, p.quote, p.backup_chunk_ids, c.id AS chunk_id, c.source_id, s.filename,"
        " c.position AS chunk_position, c.location, c.text"
        " FROM path_steps p JOIN chunks c ON c.id = p.chunk_id JOIN sources s ON s.id = c.source_id"
        " WHERE p.path_id = %s ORDER BY p.position", [path_id]
    ).fetchall()


def _path_view(conn, goal_id):
    path = _latest_path(conn, goal_id)
    if not path:
        raise HTTPException(404, "Mục tiêu chưa có lộ trình. Gọi POST /goals/{goal_id}/path để tạo.")
    steps = _steps(conn, path["id"])
    names = {s["concept_key"]: s["concept_name"] for s in steps}
    stale = len(steps) != path["step_count"]
    return {
        "id": path["id"], "goal_id": path["goal_id"], "topics": path["topics"], "created_at": path["created_at"],
        "stale": stale,
        "message": ("Một số đoạn nguồn đã đổi khi xử lý lại tài liệu nên có bước bị mất. Hãy tạo lại lộ trình."
                    if stale else None),
        "estimate_note": ESTIMATE_NOTE,
        "steps": [{
            "position": s["position"], "concept_key": s["concept_key"], "concept_name": s["concept_name"],
            "aliases": s["aliases"], "is_target": s["is_target"], "reason": s["reason"],
            "requires": [names.get(k, k) for k in s["requires"]],
            "estimated_minutes": s["estimated_minutes"], "quote": s["quote"],
            "backup_chunk_ids": s["backup_chunk_ids"],
            "chunk": {"id": s["chunk_id"], "source_id": s["source_id"], "filename": s["filename"],
                      "position": s["chunk_position"], "location": s["location"], "text": s["text"]},
            "open": f"/chunks/{s['chunk_id']}",
        } for s in steps],
        "missing": path["missing"],
        "graph": path["graph"],
    }


@router.post("/goals/{goal_id}/path", status_code=201)
def create_path(goal_id: UUID, user_id: CurrentUser):
    """Dựng lộ trình cho mục tiêu từ các đoạn đã phân tích. Không gọi model."""
    with as_user(user_id) as conn:
        goal = _goal(conn, goal_id, lock=True)
        _build_path(conn, user_id, goal)
        return _path_view(conn, goal_id)


@router.get("/goals/{goal_id}/path")
def get_path(goal_id: UUID, user_id: CurrentUser):
    with as_user(user_id) as conn:
        _goal(conn, goal_id)
        return _path_view(conn, goal_id)


# ---------- Lịch học ----------

class ScheduleIn(BaseModel):
    start_date: date | None = Field(default=None, description="Mặc định hôm nay; không sớm hơn hôm nay")


class AdjustIn(BaseModel):
    option: Literal["scope", "hours", "deadline"]


def _schedule(conn, goal_id):
    schedule = conn.execute("SELECT goal_id, path_id, start_date, created_at FROM schedules WHERE goal_id = %s",
                            [goal_id]).fetchone()
    if not schedule:
        raise HTTPException(404, "Mục tiêu chưa có lịch. Gọi POST /goals/{goal_id}/schedule để xếp lịch.")
    return schedule


def _sessions(conn, goal_id):
    return conn.execute(
        "SELECT id, day, minutes, status, items FROM study_sessions WHERE goal_id = %s ORDER BY day, created_at",
        [goal_id]).fetchall()


def _work_from_steps(steps):
    return [{"step": s["position"], "minutes": s["estimated_minutes"],
             "meta": {"concept_key": s["concept_key"], "concept_name": s["concept_name"], "chunk_id": str(s["chunk_id"])}}
            for s in steps]


def _work_from_sessions(sessions):
    """Phần việc còn lại trong các buổi, giữ thứ tự, gộp các phần liên tiếp của cùng một bước."""
    work = []
    for s in sessions:
        for item in s["items"]:
            if work and work[-1]["step"] == item["step"]:
                work[-1]["minutes"] += item["minutes"]
            else:
                work.append({"step": item["step"], "minutes": item["minutes"],
                             "meta": {k: item[k] for k in ("concept_key", "concept_name", "chunk_id")}})
    return work


def _usage(kept):
    by_day, by_week = {}, {}
    for s in kept:
        by_day[s["day"]] = by_day.get(s["day"], 0) + s["minutes"]
        by_week[sch.week_of(s["day"])] = by_week.get(sch.week_of(s["day"]), 0) + s["minutes"]
    return by_day, by_week


def _plan(work, goal, start, kept):
    by_day, by_week = _usage(kept)
    try:
        planned = sch.plan(work, goal["study_days"], goal["minutes_per_week"], start, by_day, by_week)
    except sch.Unschedulable as e:
        raise HTTPException(409, str(e))
    meta = {w["step"]: w["meta"] for w in work}
    for s in planned:
        for item in s["items"]:
            item.update(meta[item["step"]])
    return planned


def _store(conn, user_id, goal_id, planned):
    with conn.cursor() as cur:
        cur.executemany(
            "INSERT INTO study_sessions (owner_id, goal_id, day, minutes, items) VALUES (%s, %s, %s, %s, %s)",
            [(user_id, goal_id, s["date"], s["minutes"], Jsonb(s["items"])) for s in planned])


def _replan_from(conn, user_id, goal, from_day, work):
    """Xóa các buổi chưa học từ from_day, xếp lại work từ ngày đó (không sớm hơn hôm nay)."""
    kept = [s for s in _sessions(conn, goal["id"]) if s["status"] == "planned" and s["day"] < from_day]
    conn.execute("DELETE FROM study_sessions WHERE goal_id = %s AND status = 'planned' AND day >= %s",
                 [goal["id"], from_day])
    _store(conn, user_id, goal["id"], _plan(work, goal, max(from_day, today()), kept))


def _review_point(schedule, sessions):
    """Ngày bắt đầu xem xét lại: không sớm hơn ngày bắt đầu lịch, hôm nay và ngày sau buổi lỡ gần nhất."""
    missed = [s["day"] for s in sessions if s["status"] == "missed"]
    return max([schedule["start_date"], today(), *[d + timedelta(days=1) for d in missed]])


def _options(conn, goal, schedule, sessions):
    """Các cách điều chỉnh khi lịch hiện tại không kịp deadline, tính bằng chính hàm xếp lịch."""
    start = _review_point(schedule, sessions)
    kept = [s for s in sessions if s["status"] == "planned" and s["day"] < start]
    work = _work_from_sessions([s for s in sessions if s["status"] == "planned" and s["day"] >= start])
    by_day, by_week = _usage(kept)
    deadline = goal["deadline"]
    try:
        simulated = sch.plan(work, goal["study_days"], goal["minutes_per_week"], start, by_day, by_week) if work else []
    except sch.Unschedulable:
        simulated = []
    options = []
    finished = {}
    for s in [*({"date": k["day"], "items": k["items"]} for k in kept), *simulated]:
        for item in s["items"]:
            finished[item["step"]] = s["date"]
    steps = _steps(conn, schedule["path_id"])
    reachable = []
    for topic in goal["topics"]:
        key = name_key(topic)
        step = next((s for s in steps if key in [name_key(n) for n in [s["concept_name"], *s["aliases"]]]), None)
        if step and finished.get(step["position"], date.max) <= deadline:
            reachable.append(topic)
    if reachable and len(reachable) < len(goal["topics"]):
        dropped = [t for t in goal["topics"] if t not in reachable]
        options.append({"option": "scope", "label": "Giảm phạm vi", "keep_topics": reachable, "drop_topics": dropped,
                        "message": f"Chỉ giữ {', '.join(reachable)}; bỏ {', '.join(dropped)}."})
    weekly = sch.min_minutes_per_week(work, goal["study_days"], start, deadline, goal["minutes_per_week"], by_day, by_week)
    if weekly:
        options.append({"option": "hours", "label": "Tăng giờ học", "minutes_per_week": weekly,
                        "hours_per_week": weekly / 60,
                        "message": f"Tăng lên {weekly} phút ({weekly / 60:g} giờ) mỗi tuần, giữ ngày học hiện tại."})
    if simulated:
        last = simulated[-1]["date"]
        options.append({"option": "deadline", "label": "Dời hạn", "deadline": last,
                        "message": f"Dời deadline tới {last.isoformat()} ({WEEKDAYS[last.isoweekday() - 1]})."})
    return options


def _schedule_view(conn, goal_id):
    goal = _goal(conn, goal_id)
    schedule = _schedule(conn, goal_id)
    sessions = _sessions(conn, goal_id)
    latest = _latest_path(conn, goal_id)
    planned = [s for s in sessions if s["status"] == "planned"]
    numbered = [{"date": s["day"], "items": [dict(i) for i in s["items"]]} for s in planned]
    sch.number_parts(numbered)
    parts = {s["id"]: n["items"] for s, n in zip(planned, numbered)}
    total = sum(s["minutes"] for s in planned)
    report = sch.deadline_report([{"date": s["day"], "minutes": s["minutes"]} for s in planned], goal["deadline"], total)
    report["options"] = [] if report["feasible"] else _options(conn, goal, schedule, sessions)
    weeks = {}
    for s in planned:
        year, week = sch.week_of(s["day"])
        weeks[f"{year}-W{week:02d}"] = weeks.get(f"{year}-W{week:02d}", 0) + s["minutes"]
    return {
        "goal_id": goal_id, "path_id": schedule["path_id"],
        "stale": latest is not None and latest["id"] != schedule["path_id"],
        "start_date": schedule["start_date"], "deadline": goal["deadline"], "study_days": goal["study_days"],
        "minutes_per_week": goal["minutes_per_week"],
        "minutes_per_study_day": sch.daily_cap(goal["minutes_per_week"], goal["study_days"]),
        "estimate_note": ESTIMATE_NOTE, "total_planned_minutes": total,
        "weeks": [{"week": k, "minutes": v} for k, v in sorted(weeks.items())],
        "sessions": [{
            "id": s["id"], "date": s["day"], "weekday": WEEKDAYS[s["day"].isoweekday() - 1], "minutes": s["minutes"],
            "status": s["status"], "after_deadline": s["day"] > goal["deadline"],
            "items": parts.get(s["id"], s["items"]),
        } for s in sessions],
        "deadline_check": report,
    }


@router.post("/goals/{goal_id}/schedule", status_code=201)
def create_schedule(goal_id: UUID, body: ScheduleIn, user_id: CurrentUser):
    """Xếp toàn bộ lộ trình mới nhất vào các ngày học. Tạo lại thì xóa lịch cũ, kể cả buổi đã đánh dấu lỡ."""
    start = max(body.start_date or today(), today())
    with as_user(user_id) as conn:
        goal = _goal(conn, goal_id, lock=True)
        path = _latest_path(conn, goal_id)
        if not path:
            raise HTTPException(409, "Mục tiêu chưa có lộ trình. Hãy tạo lộ trình trước.")
        steps = _steps(conn, path["id"])
        if not steps:
            raise HTTPException(409, "Lộ trình chưa có bước nào. Hãy phân tích tài liệu cho các chủ đề còn thiếu.")
        conn.execute("DELETE FROM study_sessions WHERE goal_id = %s", [goal_id])
        conn.execute(
            "INSERT INTO schedules (goal_id, owner_id, path_id, start_date) VALUES (%s, %s, %s, %s)"
            " ON CONFLICT (goal_id) DO UPDATE SET path_id = EXCLUDED.path_id, start_date = EXCLUDED.start_date",
            [goal_id, user_id, path["id"], start])
        _store(conn, user_id, goal_id, _plan(_work_from_steps(steps), goal, start, []))
        return _schedule_view(conn, goal_id)


@router.get("/goals/{goal_id}/schedule")
def get_schedule(goal_id: UUID, user_id: CurrentUser):
    with as_user(user_id) as conn:
        return _schedule_view(conn, goal_id)


@router.post("/sessions/{session_id}/missed")
def mark_missed(session_id: UUID, user_id: CurrentUser):
    """Đánh dấu lỡ một buổi và xếp lại phần việc của buổi đó cùng mọi buổi sau nó."""
    with as_user(user_id) as conn:
        session = conn.execute("SELECT id, goal_id, day, status FROM study_sessions WHERE id = %s",
                               [session_id]).fetchone()
        if not session:
            raise HTTPException(404, "Không tìm thấy buổi học")
        goal = _goal(conn, session["goal_id"], lock=True)
        if session["status"] != "planned":
            raise HTTPException(409, "Buổi này đã được đánh dấu lỡ.")
        sessions = _sessions(conn, goal["id"])
        later = [s for s in sessions if s["status"] == "planned" and s["day"] >= session["day"]]
        work = _work_from_sessions(later)
        conn.execute("UPDATE study_sessions SET status = 'missed' WHERE id = %s", [session_id])
        _replan_from(conn, user_id, goal, session["day"] + timedelta(days=1), work)
        # Các buổi cùng ngày với buổi lỡ (nếu có) đã nằm trong work: xóa để không học hai lần.
        conn.execute("DELETE FROM study_sessions WHERE goal_id = %s AND status = 'planned' AND day = %s",
                     [goal["id"], session["day"]])
        return _schedule_view(conn, goal["id"])


@router.post("/goals/{goal_id}/schedule/adjust")
def adjust_schedule(goal_id: UUID, body: AdjustIn, user_id: CurrentUser):
    """Áp dụng một cách điều chỉnh do GET /goals/{goal_id}/schedule đề xuất, rồi xếp lại lịch."""
    with as_user(user_id) as conn:
        goal = _goal(conn, goal_id, lock=True)
        schedule = _schedule(conn, goal_id)
        sessions = _sessions(conn, goal_id)
        option = next((o for o in _options(conn, goal, schedule, sessions) if o["option"] == body.option), None)
        planned = [s for s in sessions if s["status"] == "planned"]
        report = sch.deadline_report([{"date": s["day"], "minutes": s["minutes"]} for s in planned], goal["deadline"], 0)
        if report["feasible"]:
            raise HTTPException(409, "Lịch hiện tại đã kịp deadline, không cần điều chỉnh.")
        if not option:
            raise HTTPException(409, "Cách điều chỉnh này không khả thi với lịch hiện tại.")
        start = _review_point(schedule, sessions)
        if body.option == "hours":
            conn.execute("UPDATE goals SET minutes_per_week = %s, updated_at = now() WHERE id = %s",
                         [option["minutes_per_week"], goal_id])
        elif body.option == "deadline":
            conn.execute("UPDATE goals SET deadline = %s, updated_at = now() WHERE id = %s", [option["deadline"], goal_id])
        else:
            conn.execute("UPDATE goals SET topics = %s, updated_at = now() WHERE id = %s", [option["keep_topics"], goal_id])
        goal = _goal(conn, goal_id)
        if body.option == "scope":
            path_id = _build_path(conn, user_id, goal)
            conn.execute("UPDATE schedules SET path_id = %s WHERE goal_id = %s", [path_id, goal_id])
            conn.execute("DELETE FROM study_sessions WHERE goal_id = %s AND status = 'planned'", [goal_id])
            _store(conn, user_id, goal_id, _plan(_work_from_steps(_steps(conn, path_id)), goal, start, []))
        else:
            work = _work_from_sessions([s for s in planned if s["day"] >= start])
            _replan_from(conn, user_id, goal, start, work)
        return _schedule_view(conn, goal_id)
