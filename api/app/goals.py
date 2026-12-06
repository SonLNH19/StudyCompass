"""Mục tiêu học, lộ trình theo mục tiêu (mốc 3) và lịch học (mốc 4)."""
from datetime import date, datetime, timedelta, timezone
from typing import Annotated, Literal, NotRequired, TypedDict
from uuid import UUID

from fastapi import APIRouter, HTTPException
from psycopg.types.json import Jsonb
from pydantic import BaseModel, Field, StringConstraints, field_validator

from . import concept_graph as cg
from . import mastery as mm
from . import scheduling as sch
from .analysis_api import Quote, graph_view, load_analyses
from .auth import CurrentUser
from .citations import citation, with_citations
from .db import as_user
from .sources import Chunk, Location
from .textnorm import name_key

router = APIRouter(tags=["goals"])

# Người học ở Việt Nam: "hôm nay" tính theo UTC+7.
LOCAL_TIME = timezone(timedelta(hours=7))
WEEKDAYS = ["Thứ Hai", "Thứ Ba", "Thứ Tư", "Thứ Năm", "Thứ Sáu", "Thứ Bảy", "Chủ Nhật"]
ESTIMATE_NOTE = (f"Thời gian chỉ là dự tính: mỗi bài gồm thời gian đọc (khoảng {sch.WORDS_PER_MINUTE} từ một phút) "
                 f"và {sch.BASE_MINUTES} phút tự kiểm tra, làm tròn lên {sch.ROUND_TO} phút. "
                 "Lịch chưa tự điều chỉnh theo tốc độ học của bạn.")
GOAL_COLUMNS = "id, title, topics, study_days, minutes_per_week, deadline, created_at, updated_at"

# PostgreSQL không lưu được ký tự NUL trong text.
NO_NUL = r"^[^\x00]*$"
Topic = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=120, pattern=NO_NUL)]
Title = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=500, pattern=NO_NUL)]
# Số giờ được lưu theo phút và phải lớn hơn 0, nên nhỏ nhất là một phút.
MIN_HOURS = 1 / 60


class Goal(TypedDict):
    id: UUID
    title: str
    topics: list[str]
    study_days: list[int]
    minutes_per_week: int
    hours_per_week: float
    deadline: date
    created_at: datetime
    updated_at: datetime


class Evidence(TypedDict):
    """Căn cứ của một cạnh hoặc một phần còn thiếu. citation là null khi đoạn không còn trong đồ thị."""
    chunk_id: UUID
    quote: Quote
    citation: str | None


class ConceptEvidence(TypedDict):
    chunk_id: UUID
    source_id: UUID
    filename: str
    location: Location
    rank: int
    defined_here: bool
    quote: Quote
    citation: str


class GraphConcept(TypedDict):
    key: str
    name: str
    aliases: list[str]
    rank: int
    evidence: list[ConceptEvidence]


class Signals(TypedDict):
    llm: float
    order: float
    refd: float


# Cú pháp hàm vì "from" là từ khóa của Python.
GraphEdge = TypedDict("GraphEdge", {
    "from": str, "to": str, "from_name": str, "to_name": str,
    "confidence": float, "signals": Signals, "evidence": list[Evidence],
})


class RemovedEdge(GraphEdge):
    reason: str


class Unresolved(TypedDict):
    name: str
    needed_by: list[str]
    evidence: list[Evidence]


class KnowledgeGraph(TypedDict):
    concepts: list[GraphConcept]
    edges: list[GraphEdge]
    removed_edges: list[RemovedEdge]
    unresolved: list[Unresolved]


class Hint(TypedDict):
    chunk_id: UUID
    source_id: NotRequired[UUID]      # lộ trình lưu từ trước không có
    filename: str
    location: Location
    citation: str


class Missing(TypedDict):
    name: str
    kind: Literal["topic", "prerequisite"]
    message: str
    needed_by: NotRequired[list[str]]
    evidence: NotRequired[list[Evidence]]
    unanalyzed_chunks: NotRequired[list[Hint]]


class Step(TypedDict):
    position: int
    concept_key: str
    concept_name: str
    aliases: list[str]
    is_target: bool
    reason: str
    requires: list[str]
    estimated_minutes: int
    quote: Quote
    backup_chunk_ids: list[UUID]
    chunk: Chunk
    open: str


class LearningPath(TypedDict):
    id: UUID
    goal_id: UUID
    topics: list[str]
    created_at: datetime
    stale: bool
    message: str | None
    estimate_note: str
    steps: list[Step]
    missing: list[Missing]
    graph: KnowledgeGraph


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
    title: Title = Field(description="Mục tiêu bằng lời của người học")
    topics: list[Topic] = Field(min_length=1, max_length=30, description="Các khái niệm hoặc chủ đề cần đạt")
    study_days: list[int] = Field(min_length=1, max_length=7, description="1 = thứ Hai … 7 = Chủ Nhật")
    hours_per_week: float = Field(ge=MIN_HOURS, le=168)
    deadline: date
    research: bool = Field(False, description="Tự tìm tài liệu trên web cho mục tiêu (gọi model, tốn phí)")

    @field_validator("study_days")
    @classmethod
    def valid_days(cls, value):
        return _check_days(value)

    @field_validator("deadline")
    @classmethod
    def future_deadline(cls, value):
        return _check_deadline(value)


class GoalPatch(BaseModel):
    title: Title | None = None
    topics: list[Topic] | None = Field(default=None, min_length=1, max_length=30)
    study_days: list[int] | None = Field(default=None, min_length=1, max_length=7)
    hours_per_week: float | None = Field(default=None, ge=MIN_HOURS, le=168)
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


@router.post("/goals", status_code=201, response_model=Goal)
def create_goal(body: GoalIn, user_id: CurrentUser):
    """research: true thì bắt đầu tự research ngay; không gọi được model thì không tạo mục tiêu (503 hoặc 429)."""
    from . import research, research_api
    with as_user(user_id) as conn:
        if body.research:
            research_api.check_can_start(conn)
        goal = conn.execute(
            "INSERT INTO goals (owner_id, title, topics, study_days, minutes_per_week, deadline)"
            f" VALUES (%s, %s, %s, %s, %s, %s) RETURNING {GOAL_COLUMNS}",
            [user_id, body.title, body.topics, sorted(body.study_days), round(body.hours_per_week * 60), body.deadline],
        ).fetchone()
        if body.research:
            research.start(conn, user_id, goal["id"])
        return _goal_view(goal)


@router.get("/goals", response_model=list[Goal])
def list_goals(user_id: CurrentUser):
    with as_user(user_id) as conn:
        return [_goal_view(g) for g in conn.execute(f"SELECT {GOAL_COLUMNS} FROM goals ORDER BY created_at").fetchall()]


@router.get("/goals/{goal_id}", response_model=Goal)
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
        current = _goal(conn, goal_id, lock=True)
        changes = {k: v for k, v in changes.items() if current[k] != v}
        has_schedule = conn.execute("SELECT 1 FROM schedules WHERE goal_id = %s", [goal_id]).fetchone()
        if has_schedule and changes.keys() & {"study_days", "minutes_per_week"}:
            cap = sch.daily_cap(changes.get("minutes_per_week", current["minutes_per_week"]),
                                changes.get("study_days", current["study_days"]))
            if cap < sch.MIN_PART:
                raise HTTPException(409, f"Không lưu thay đổi vì không xếp được lịch theo mục tiêu mới: mỗi ngày học chỉ "
                                         f"có {cap} phút, cần ít nhất {sch.MIN_PART} phút. Hãy tăng giờ hoặc giảm số ngày học.")
        if changes:
            assignments = ", ".join(f"{column} = %s" for column in changes)
            conn.execute(f"UPDATE goals SET {assignments}, updated_at = now() WHERE id = %s",
                         [*changes.values(), goal_id])
        sync = {"path_rebuilt": False, "schedule_recomputed": False, "message": None}
        try:
            if "topics" in changes and _latest_path(conn, goal_id):
                _, sync["schedule_recomputed"] = rebuild_path(conn, user_id, _goal(conn, goal_id))
                sync["path_rebuilt"] = True
            elif changes.keys() & {"study_days", "minutes_per_week"}:
                sync["schedule_recomputed"] = recompute_schedule(conn, user_id, goal_id)
        except HTTPException as e:
            # Cả thay đổi mục tiêu bị hủy cùng transaction: mục tiêu, lộ trình và lịch giữ nguyên.
            raise HTTPException(409, f"Không lưu thay đổi vì không xếp được lịch theo mục tiêu mới: {e.detail}")
        if sync["path_rebuilt"]:
            sync["message"] = "Đã dựng lại lộ trình theo chủ đề mới" + (" và xếp lại các buổi sắp tới." if sync["schedule_recomputed"] else ".")
        elif sync["schedule_recomputed"]:
            sync["message"] = "Đã xếp lại các buổi sắp tới theo ngày học và số giờ mới; buổi đã qua và buổi đã lỡ giữ nguyên."
        return {**_goal_view(_goal(conn, goal_id)), "sync": sync}


# ---------- Lộ trình ----------

def _hints(conn, name: str) -> list[dict]:
    """Đoạn chưa phân tích có chứa tên này: gợi ý người học phân tích thêm trước khi kết luận là thiếu."""
    pattern = "%" + name.replace("\\", "\\\\").replace("%", "\\%").replace("_", "\\_") + "%"
    return conn.execute(
        # ::text vì kết quả được lưu trong cột jsonb của lộ trình.
        "SELECT c.id::text AS chunk_id, c.source_id::text AS source_id, s.filename, c.location FROM chunks c JOIN sources s ON s.id = c.source_id"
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


def rebuild_path(conn, user_id, goal) -> tuple[UUID, bool]:
    """Dựng lộ trình mới cho mục tiêu và chuyển mọi thứ phụ thuộc sang lộ trình đó: nguồn đang học và lượt
    ôn đang chờ của khái niệm còn trong lộ trình, rồi lịch (nếu có). Trả (id lộ trình, đã xếp lại lịch hay chưa)."""
    old = _latest_path(conn, goal["id"])
    path_id = _build_path(conn, user_id, goal)
    if old:
        new_positions = {s["concept_key"]: s["position"] for s in _steps(conn, path_id)}
        old_steps = {s["position"]: s["concept_key"] for s in conn.execute(
            "SELECT position, concept_key FROM path_steps WHERE path_id = %s", [old["id"]]).fetchall()}
        for state in conn.execute(
                "SELECT position, active_chunk_id, tried_chunk_ids, alternative_shown, not_understood_count FROM step_state"
                " WHERE path_id = %s", [old["id"]]).fetchall():
            position = new_positions.get(old_steps.get(state["position"]))
            if position:
                conn.execute(
                    "INSERT INTO step_state (path_id, position, owner_id, active_chunk_id, tried_chunk_ids, alternative_shown,"
                    " not_understood_count) VALUES (%s, %s, %s, %s, %s, %s, %s)",
                    [path_id, position, user_id, state["active_chunk_id"], state["tried_chunk_ids"],
                     state["alternative_shown"], state["not_understood_count"]])
        for review in conn.execute("SELECT id, position FROM path_reviews WHERE path_id = %s AND status = 'pending'",
                                   [old["id"]]).fetchall():
            position = new_positions.get(old_steps.get(review["position"]))
            if position:
                conn.execute("UPDATE path_reviews SET path_id = %s, position = %s WHERE id = %s", [path_id, position, review["id"]])
    if not conn.execute("SELECT 1 FROM schedules WHERE goal_id = %s", [goal["id"]]).fetchone():
        return path_id, False
    conn.execute("DELETE FROM study_sessions WHERE goal_id = %s AND status = 'completed'", [goal["id"]])
    conn.execute("UPDATE schedules SET path_id = %s WHERE goal_id = %s", [path_id, goal["id"]])
    return path_id, recompute_schedule(conn, user_id, goal["id"])


def active_sources(conn, path_id) -> dict:
    """Đoạn đang học của từng bước: đoạn dự phòng nếu người học đã được chuyển nguồn, nếu không là đoạn ban đầu.
    Trang học và phần học chính trong lịch cùng dùng hàm này."""
    return {r["position"]: r["active_chunk_id"] for r in conn.execute(
        "SELECT position, active_chunk_id FROM step_state WHERE path_id = %s", [path_id]).fetchall()}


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


def path_message(path, steps, goal) -> str | None:
    """Lý do lộ trình không còn khớp dữ liệu hiện tại; None khi còn khớp. Trang lộ trình và dashboard dùng chung."""
    if len(steps) != path["step_count"]:
        return "Một số đoạn nguồn đã đổi khi xử lý lại tài liệu nên có bước bị mất. Hãy tạo lại lộ trình."
    if list(path["topics"]) != list(goal["topics"]):
        return "Chủ đề của mục tiêu đã đổi sau khi tạo lộ trình. Hãy tạo lại lộ trình."
    return None


def _path_view(conn, goal_id):
    path = _latest_path(conn, goal_id)
    if not path:
        raise HTTPException(404, "Mục tiêu chưa có lộ trình. Gọi POST /goals/{goal_id}/path để tạo.")
    steps = _steps(conn, path["id"])
    names = {s["concept_key"]: s["concept_name"] for s in steps}
    goal = _goal(conn, goal_id)
    message = path_message(path, steps, goal)
    return with_citations({
        "id": path["id"], "goal_id": path["goal_id"], "topics": path["topics"], "created_at": path["created_at"],
        "stale": message is not None, "message": message,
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
    })


@router.post("/goals/{goal_id}/path", status_code=201, response_model=LearningPath)
def create_path(goal_id: UUID, user_id: CurrentUser):
    """Dựng lộ trình cho mục tiêu từ các đoạn đã phân tích. Không gọi model. Nếu đã có lịch, lịch chuyển sang
    lộ trình mới và các buổi sắp tới được xếp lại."""
    with as_user(user_id) as conn:
        goal = _goal(conn, goal_id, lock=True)
        rebuild_path(conn, user_id, goal)
        return _path_view(conn, goal_id)


@router.get("/goals/{goal_id}/path", response_model=LearningPath)
def get_path(goal_id: UUID, user_id: CurrentUser):
    with as_user(user_id) as conn:
        _goal(conn, goal_id)
        return _path_view(conn, goal_id)


# ---------- Lịch học ----------

class ScheduleIn(BaseModel):
    start_date: date | None = Field(default=None, description="Mặc định hôm nay; không sớm hơn hôm nay")


class AdjustIn(BaseModel):
    option: Literal["scope", "hours", "deadline"]


class SessionItem(TypedDict):
    step: int | str                   # vị trí bước, hoặc "on-<id>" với lượt ôn
    minutes: int
    concept_key: str
    concept_name: str
    chunk_id: UUID
    review_id: NotRequired[UUID]
    part: NotRequired[int]            # buổi đã lỡ không được đánh số phần
    parts: NotRequired[int]
    source_id: UUID | None            # null khi đoạn nguồn không còn
    citation: str | None


class MissedIn(BaseModel):
    option: Literal["longer", "extra"] = Field(description="longer: tăng thời gian các buổi còn lại; extra: thêm một buổi bù")
    day: date | None = Field(default=None, description="Ngày của buổi bù, một trong các ngày GET đề xuất")


class LongerOption(TypedDict):
    option: Literal["longer"]
    minutes_per_week: int
    minutes_per_study_day: int
    ends_on: date
    meets_deadline: bool


class MakeupDay(TypedDict):
    day: date
    minutes: int
    at_end: bool                      # không có ngày bù nào kịp: dồn phần việc về cuối lịch, trong các ngày học
    ends_on: date
    meets_deadline: bool


class ExtraOption(TypedDict):
    option: Literal["extra"]
    days: list[MakeupDay]


class MissedOptions(TypedDict):
    session_id: UUID
    planned_end: date
    minutes_per_week: int
    minutes_per_study_day: int
    remaining: int                    # số buổi còn lại sẽ được xếp lại
    options: list[Annotated[LongerOption | ExtraOption, Field(discriminator="option")]]


class StudySession(TypedDict):
    id: UUID
    date: date
    week: str
    weekday: str
    minutes: int
    status: Literal["planned", "missed", "completed"]
    after_deadline: bool
    makeup: bool
    items: list[SessionItem]


class ScopeOption(TypedDict):
    option: Literal["scope"]
    label: str
    keep_topics: list[str]
    drop_topics: list[str]
    message: str


class HoursOption(TypedDict):
    option: Literal["hours"]
    label: str
    minutes_per_week: int
    hours_per_week: float
    message: str


class DeadlineOption(TypedDict):
    option: Literal["deadline"]
    label: str
    deadline: date
    message: str


class DeadlineCheck(TypedDict):
    feasible: bool
    shortfall_minutes: int
    message: str
    options: list[Annotated[ScopeOption | HoursOption | DeadlineOption, Field(discriminator="option")]]


class WeekTotal(TypedDict):
    week: str
    minutes: int


class Schedule(TypedDict):
    goal_id: UUID
    path_id: UUID
    stale: bool
    start_date: date
    deadline: date
    study_days: list[int]
    minutes_per_week: int
    minutes_per_study_day: int
    estimate_note: str
    total_planned_minutes: int
    weeks: list[WeekTotal]
    sessions: list[StudySession]
    deadline_check: DeadlineCheck


def _week(day: date) -> str:
    year, week = sch.week_of(day)
    return f"{year}-W{week:02d}"


def _schedule(conn, goal_id):
    schedule = conn.execute("SELECT goal_id, path_id, start_date, extra_days, created_at FROM schedules WHERE goal_id = %s",
                            [goal_id]).fetchone()
    if not schedule:
        raise HTTPException(404, "Mục tiêu chưa có lịch. Gọi POST /goals/{goal_id}/schedule để xếp lịch.")
    return schedule


def _extra(schedule) -> dict:
    return {date.fromisoformat(day): minutes for day, minutes in schedule["extra_days"].items()}


def _sessions(conn, goal_id):
    return conn.execute(
        "SELECT id, day, minutes, status, items FROM study_sessions WHERE goal_id = %s ORDER BY day, created_at",
        [goal_id]).fetchall()


def _work_from_steps(steps):
    return [{"step": s["position"], "minutes": s["estimated_minutes"],
             "meta": {"concept_key": s["concept_key"], "concept_name": s["concept_name"], "chunk_id": str(s["chunk_id"])}}
            for s in steps]


def current_work(conn, path_id):
    """Phần việc còn lại theo tiến độ đã lưu: bỏ bước đã nắm (mức ước tính ≥ ngưỡng), chèn lượt ôn đang chờ
    ngay trước phần còn lại của bước đã sinh ra nó."""
    steps = _steps(conn, path_id)
    active = active_sources(conn, path_id)
    mastered = {r["concept_key"] for r in conn.execute(
        "SELECT concept_key FROM mastery WHERE p_known >= %s", [mm.MASTERED]).fetchall()}
    reviews = conn.execute(
        "SELECT id, position, kind, concept_key, concept_name, chunk_id, minutes FROM path_reviews"
        " WHERE path_id = %s AND status = 'pending' AND minutes > 0 ORDER BY seq", [path_id]).fetchall()
    work = []
    for s in steps:
        for r in (r for r in reviews if r["position"] == s["position"]):
            work.append({"step": f"on-{r['id']}", "minutes": r["minutes"],
                         "meta": {"concept_key": r["concept_key"], "concept_name": f"Ôn: {r['concept_name']}",
                                  "chunk_id": str(r["chunk_id"] or s["chunk_id"]), "review_id": str(r["id"])}})
        if s["concept_key"] not in mastered:
            work.extend(_work_from_steps([{**s, "chunk_id": active.get(s["position"], s["chunk_id"])}]))
    return work


def recompute_schedule(conn, user_id, goal_id) -> bool:
    """Xếp lại các buổi chưa tới theo tiến độ hiện tại. Trả False nếu mục tiêu chưa có lịch."""
    schedule = conn.execute("SELECT goal_id, path_id, start_date, extra_days FROM schedules WHERE goal_id = %s", [goal_id]).fetchone()
    if not schedule:
        return False
    goal = _goal(conn, goal_id)
    sessions = _sessions(conn, goal_id)
    start = _review_point(schedule, sessions)
    kept = [s for s in sessions if s["status"] != "missed" and s["day"] < start]
    work = _remaining_work(conn, schedule["path_id"], kept)
    conn.execute("DELETE FROM study_sessions WHERE goal_id = %s AND status = 'planned' AND day >= %s", [goal_id, start])
    if work:
        _store(conn, user_id, goal_id, _plan(work, goal, schedule, start, kept))
    return True


def _remaining_work(conn, path_id, kept):
    done = {}
    for s in kept:
        for item in s["items"]:
            done[item["step"]] = done.get(item["step"], 0) + item["minutes"]
    work = []
    for w in current_work(conn, path_id):
        left = w["minutes"] - done.get(w["step"], 0)
        if left > 0:
            work.append({**w, "minutes": left})
    return work


def _work_from_sessions(sessions):
    """Phần việc còn lại trong các buổi, giữ thứ tự, gộp các phần liên tiếp của cùng một bước."""
    work = []
    for s in sessions:
        for item in s["items"]:
            if work and work[-1]["step"] == item["step"]:
                work[-1]["minutes"] += item["minutes"]
            else:
                work.append({"step": item["step"], "minutes": item["minutes"],
                             "meta": {k: v for k, v in item.items() if k not in ("step", "minutes", "part", "parts")}})
    return work


def _usage(kept):
    by_day, by_week = {}, {}
    for s in kept:
        by_day[s["day"]] = by_day.get(s["day"], 0) + s["minutes"]
        by_week[sch.week_of(s["day"])] = by_week.get(sch.week_of(s["day"]), 0) + s["minutes"]
    return by_day, by_week


def _plan(work, goal, schedule, start, kept):
    by_day, by_week = _usage(kept)
    try:
        planned = sch.plan(work, goal["study_days"], goal["minutes_per_week"], start, by_day, by_week, _extra(schedule))
    except sch.Unschedulable as e:
        raise HTTPException(409, str(e))
    return _with_meta(planned, work)


def _with_meta(planned, work):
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


def _replan_from(conn, user_id, goal, schedule, from_day, work):
    """Xóa các buổi chưa học từ from_day, xếp lại work từ ngày đó (không sớm hơn hôm nay)."""
    kept = [s for s in _sessions(conn, goal["id"]) if s["status"] != "missed" and s["day"] < from_day]
    conn.execute("DELETE FROM study_sessions WHERE goal_id = %s AND status = 'planned' AND day >= %s",
                 [goal["id"], from_day])
    _store(conn, user_id, goal["id"], _plan(work, goal, schedule, max(from_day, today()), kept))


def _review_point(schedule, sessions):
    """Chỉ xếp lại từ hôm nay trở đi, sau mọi buổi đã làm bài hoặc báo lỡ."""
    fixed = [s["day"] + timedelta(days=1) for s in sessions if s["status"] != "planned"]
    return max([schedule["start_date"], today(), *fixed])


def _options(conn, goal, schedule, sessions):
    """Các cách điều chỉnh khi lịch hiện tại không kịp deadline, tính bằng chính hàm xếp lịch. Chỉ đưa ra cách mà
    áp dụng xong thì kịp: buổi đã qua và buổi trước lần lỡ gần nhất không được
    xếp lại, nên nếu có buổi như vậy trễ hạn thì chỉ còn cách dời hạn."""
    start = _review_point(schedule, sessions)
    kept = [s for s in sessions if s["status"] == "planned" and s["day"] < start]
    work = _work_from_sessions([s for s in sessions if s["status"] == "planned" and s["day"] >= start])
    completed = [s for s in sessions if s["status"] == "completed"]
    by_day, by_week = _usage([*kept, *completed])
    deadline = goal["deadline"]
    try:
        simulated = sch.plan(work, goal["study_days"], goal["minutes_per_week"], start, by_day, by_week,
                             _extra(schedule)) if work else []
    except sch.Unschedulable:
        simulated = []
    options = []
    late_already = any(k["day"] > deadline for k in kept)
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
    if reachable and len(reachable) < len(goal["topics"]) and not late_already:
        dropped = [t for t in goal["topics"] if t not in reachable]
        options.append({"option": "scope", "label": "Giảm phạm vi", "keep_topics": reachable, "drop_topics": dropped,
                        "message": f"Chỉ giữ {', '.join(reachable)}; bỏ {', '.join(dropped)}."})
    weekly = None if late_already else sch.min_minutes_per_week(
        work, goal["study_days"], start, deadline, goal["minutes_per_week"], by_day, by_week, _extra(schedule))
    if weekly:
        options.append({"option": "hours", "label": "Tăng giờ học", "minutes_per_week": weekly,
                        "hours_per_week": weekly / 60,
                        "message": f"Tăng lên {weekly} phút ({weekly / 60:g} giờ) mỗi tuần, giữ ngày học hiện tại."})
    if simulated or late_already:
        # Deadline không được ở quá khứ, như khi nhập mục tiêu.
        last = max([today(), *(k["day"] for k in kept), *(s["date"] for s in simulated)])
        options.append({"option": "deadline", "label": "Dời hạn", "deadline": last,
                        "message": f"Dời deadline tới {last.isoformat()} ({WEEKDAYS[last.isoweekday() - 1]})."})
    return options


def _schedule_view(conn, goal_id):
    goal = _goal(conn, goal_id)
    schedule = _schedule(conn, goal_id)
    sessions = _sessions(conn, goal_id)
    latest = _latest_path(conn, goal_id)
    extra = _extra(schedule)
    planned = [s for s in sessions if s["status"] == "planned"]
    learning = [s for s in sessions if s["status"] != "missed"]
    numbered = [{"date": s["day"], "items": [dict(i) for i in s["items"]]} for s in learning]
    sch.number_parts(numbered)
    parts = {s["id"]: n["items"] for s, n in zip(learning, numbered)}
    total = sum(s["minutes"] for s in planned)
    report = sch.deadline_report([{"date": s["day"], "minutes": s["minutes"]} for s in planned], goal["deadline"], total)
    report["options"] = [] if report["feasible"] else _options(conn, goal, schedule, sessions)
    weeks = {}
    for s in learning:
        weeks[_week(s["day"])] = weeks.get(_week(s["day"]), 0) + s["minutes"]
    places = {r["id"]: {"source_id": r["source_id"], "citation": citation(r["filename"], r["location"])}
              for r in conn.execute(
                  "SELECT c.id::text AS id, c.source_id, s.filename, c.location FROM chunks c JOIN sources s ON s.id = c.source_id"
                  " WHERE c.id = ANY(%s::uuid[])", [list({i["chunk_id"] for s in sessions for i in s["items"]})]).fetchall()}
    return {
        "goal_id": goal_id, "path_id": schedule["path_id"],
        "stale": (latest is not None and latest["id"] != schedule["path_id"])
                 or any(s["day"].isoweekday() not in goal["study_days"] and s["day"] not in extra for s in planned),
        "start_date": schedule["start_date"], "deadline": goal["deadline"], "study_days": goal["study_days"],
        "minutes_per_week": goal["minutes_per_week"],
        "minutes_per_study_day": sch.daily_cap(goal["minutes_per_week"], goal["study_days"]),
        "estimate_note": ESTIMATE_NOTE, "total_planned_minutes": total,
        "weeks": [{"week": k, "minutes": v} for k, v in sorted(weeks.items())],
        "sessions": [{
            "id": s["id"], "date": s["day"], "week": _week(s["day"]), "weekday": WEEKDAYS[s["day"].isoweekday() - 1], "minutes": s["minutes"],
            "status": s["status"], "after_deadline": s["day"] > goal["deadline"],
            "makeup": s["day"] in extra,
            "items": [{**i, **places.get(i["chunk_id"], {"source_id": None, "citation": None})}
                      for i in parts.get(s["id"], s["items"])],
        } for s in sessions],
        "deadline_check": report,
    }


@router.post("/goals/{goal_id}/schedule", status_code=201, response_model=Schedule)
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
        previous = conn.execute("SELECT path_id FROM schedules WHERE goal_id = %s", [goal_id]).fetchone()
        keep_completed = bool(previous and previous["path_id"] == path["id"])
        conn.execute("DELETE FROM study_sessions WHERE goal_id = %s AND (NOT %s OR status <> 'completed')",
                     [goal_id, keep_completed])
        conn.execute(
            "INSERT INTO schedules (goal_id, owner_id, path_id, start_date) VALUES (%s, %s, %s, %s)"
            " ON CONFLICT (goal_id) DO UPDATE SET path_id = EXCLUDED.path_id, start_date = EXCLUDED.start_date, extra_days = '{}'",
            [goal_id, user_id, path["id"], start])
        kept = _sessions(conn, goal_id)
        work = _remaining_work(conn, path["id"], kept)
        if work:
            schedule = _schedule(conn, goal_id)
            _store(conn, user_id, goal_id, _plan(work, goal, schedule, _review_point(schedule, kept), kept))
        return _schedule_view(conn, goal_id)


@router.get("/goals/{goal_id}/schedule", response_model=Schedule)
def get_schedule(goal_id: UUID, user_id: CurrentUser):
    with as_user(user_id) as conn:
        return _schedule_view(conn, goal_id)


MAX_MAKEUP_DAYS = 7


def _missed_plans(goal, schedule, sessions, session):
    """Các cách xếp lại khi lỡ một buổi, tính bằng chính hàm xếp lịch. Buổi đã qua và buổi trước buổi lỡ giữ nguyên.
    Trả (ngày bắt đầu xếp lại, phần việc, số buổi còn lại, ngày kết thúc dự kiến, [(lựa chọn, buổi mới)])."""
    start = max(session["day"] + timedelta(days=1), today())
    completed = [s for s in sessions if s["status"] == "completed"]
    start = max([start, *(s["day"] + timedelta(days=1) for s in completed)])
    others = [s for s in sessions if s["status"] == "planned" and s["id"] != session["id"]]
    kept, later = [s for s in others if s["day"] < start], [s for s in others if s["day"] >= start]
    work = _work_from_sessions([session, *later])
    by_day, by_week = _usage([*kept, *completed])
    # Ngày đã báo lỡ là ngày người học bận: không xếp buổi nào vào.
    blocked = {s["day"] for s in sessions if s["status"] == "missed"} | {session["day"]}
    by_day |= {day: 24 * 60 for day in blocked}
    planned_end = max(s["day"] for s in [session, *others])
    extra, days = _extra(schedule), goal["study_days"]

    def simulate(weekly, more=None):
        return sch.plan(work, days, weekly, start, by_day, by_week, {**extra, **(more or {})})

    try:
        natural = simulate(goal["minutes_per_week"])
    except sch.Unschedulable as e:
        raise HTTPException(409, str(e))
    plans = []

    def add(option, planned, **fields):
        end = max([planned[-1]["date"], *(k["day"] for k in kept)])
        plans.append(({"option": option, **fields, "ends_on": end, "meets_deadline": end <= goal["deadline"]}, planned))

    on_time = natural[-1]["date"] <= planned_end
    weekly = goal["minutes_per_week"] if on_time else sch.min_minutes_per_week(
        work, days, start, planned_end, goal["minutes_per_week"], by_day, by_week, extra)
    if weekly:
        add("longer", simulate(weekly), minutes_per_week=weekly, minutes_per_study_day=sch.daily_cap(weekly, days))
    busy = blocked | set(extra) | {k["day"] for k in kept}
    day, found = start, 0
    while day <= planned_end and found < MAX_MAKEUP_DAYS:
        if day.isoweekday() not in days and day not in busy:
            planned = simulate(goal["minutes_per_week"], {day: session["minutes"]})
            makeup = next((s for s in planned if s["date"] == day), None)
            if makeup and planned[-1]["date"] <= planned_end:
                add("extra", planned, day=day, minutes=makeup["minutes"], at_end=False)
                found += 1
        day += timedelta(days=1)
    if not on_time:
        add("extra", natural, day=natural[-1]["date"], minutes=natural[-1]["minutes"], at_end=True)
    return start, work, len(later), planned_end, plans


def _missed_session(conn, session_id, lock=False):
    """Buổi sắp được đánh dấu lỡ cùng mục tiêu, lịch và mọi buổi; đọc sau khi khóa mục tiêu nên không bị tính hai lần."""
    row = conn.execute("SELECT goal_id FROM study_sessions WHERE id = %s", [session_id]).fetchone()
    if not row:
        raise HTTPException(404, "Không tìm thấy buổi học")
    goal = _goal(conn, row["goal_id"], lock=lock)
    sessions = _sessions(conn, goal["id"])
    session = next((s for s in sessions if s["id"] == session_id), None)
    if not session:
        raise HTTPException(404, "Không tìm thấy buổi học")
    if session["status"] == "completed":
        raise HTTPException(409, "Buổi này đã hoàn thành bài kiểm tra cuối ngày.")
    if session["status"] != "planned":
        raise HTTPException(409, "Buổi này đã được đánh dấu lỡ.")
    return goal, _schedule(conn, goal["id"]), sessions, session


@router.get("/sessions/{session_id}/missed", response_model=MissedOptions)
def missed_options(session_id: UUID, user_id: CurrentUser):
    """Nếu lỡ buổi này thì xếp lại được bằng những cách nào. Chỉ tính, không đổi gì."""
    with as_user(user_id) as conn:
        goal, schedule, sessions, session = _missed_session(conn, session_id)
        _, _, remaining, planned_end, plans = _missed_plans(goal, schedule, sessions, session)
        options = [option for option, _ in plans if option["option"] == "longer"]
        days = [option for option, _ in plans if option["option"] == "extra"]
        if days:
            options.append({"option": "extra", "days": days})
        return {"session_id": session_id, "planned_end": planned_end, "minutes_per_week": goal["minutes_per_week"],
                "minutes_per_study_day": sch.daily_cap(goal["minutes_per_week"], goal["study_days"]),
                "remaining": remaining, "options": options}


@router.post("/sessions/{session_id}/missed", response_model=Schedule)
def mark_missed(session_id: UUID, body: MissedIn, user_id: CurrentUser):
    """Đánh dấu lỡ một buổi và xếp lại các buổi còn lại theo cách người học chọn."""
    with as_user(user_id) as conn:
        goal, schedule, sessions, session = _missed_session(conn, session_id, lock=True)
        start, work, _, _, plans = _missed_plans(goal, schedule, sessions, session)
        option, planned = next(((o, p) for o, p in plans if o["option"] == body.option and o.get("day") == body.day), (None, None))
        if not option:
            raise HTTPException(409, "Cách này không còn phù hợp với lịch hiện tại. Hãy xem lại các lựa chọn.")
        if body.option == "longer":
            conn.execute("UPDATE goals SET minutes_per_week = %s, updated_at = now() WHERE id = %s",
                         [option["minutes_per_week"], goal["id"]])
        elif not option["at_end"]:
            conn.execute("UPDATE schedules SET extra_days = extra_days || %s WHERE goal_id = %s",
                         [Jsonb({option["day"].isoformat(): session["minutes"]}), goal["id"]])
        conn.execute("UPDATE study_sessions SET status = 'missed' WHERE id = %s", [session_id])
        conn.execute("DELETE FROM study_sessions WHERE goal_id = %s AND status = 'planned' AND day >= %s", [goal["id"], start])
        _store(conn, user_id, goal["id"], _with_meta(planned, work))
        return _schedule_view(conn, goal["id"])


@router.post("/goals/{goal_id}/schedule/adjust", response_model=Schedule)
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
            rebuild_path(conn, user_id, goal)
        else:
            work = _work_from_sessions([s for s in planned if s["day"] >= start])
            _replan_from(conn, user_id, goal, schedule, start, work)
        return _schedule_view(conn, goal_id)
