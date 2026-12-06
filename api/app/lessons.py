"""Trang học (mốc 5): đoạn nguồn, vị trí trích dẫn, mẹo mở đầu, cách luyện, chỗ hay nhầm, quiz đã kiểm chứng,
nút "Chưa hiểu", đánh giá mẹo. Chấm và ghi lần trả lời nằm ở progress.py (mốc 6)."""
from datetime import datetime
from typing import Any, Literal, NotRequired, TypedDict
from uuid import UUID

from fastapi import APIRouter, HTTPException, Response
from psycopg.types.json import Jsonb
from pydantic import BaseModel, Field

from . import concept_extraction as ce
from . import concept_graph as cg
from . import lesson_generation as lg
from . import llm
from .analysis_api import Quote, load_analyses
from .analyzer import calls_last_day
from .auth import CurrentUser
from .citations import citation
from .db import as_user
from .goals import NO_NUL, _goal, _latest_path, recompute_schedule
from .sources import Location
from .textnorm import contains_name

router = APIRouter(tags=["lessons"])


class TipLimits(TypedDict):
    holds: str
    breaks: str
    note: str


class MnemonicPart(TypedDict):
    cue: str
    term: str


class OtherConcept(TypedDict):
    key: str
    name: str
    chunk_id: UUID
    quote: Quote
    citation: NotRequired[str | None]     # phản hồi chấm bài lưu từ trước không có


class TipRating(TypedDict):
    rating: Literal["helpful", "confusing", "wrong"]
    note: str | None


class Tip(TypedDict):
    id: UUID
    role: Literal["opening", "alternative", "distinction"]
    kind: Literal["analogy", "example", "mnemonic", "distinction"]
    text: str
    quote: Quote
    citation: str
    my_feedback: TipRating | None
    limits: NotRequired[TipLimits]
    mnemonic: NotRequired[list[MnemonicPart]]
    other_concept: NotRequired[OtherConcept]


class LessonConcept(TypedDict):
    key: str
    name: str
    aliases: list[str]


class LessonSource(TypedDict):
    chunk_id: UUID
    source_id: UUID
    filename: str
    location: Location
    citation: str
    text: str
    is_backup: bool
    backup_sources_left: int


class LessonInfo(TypedDict):
    id: UUID
    status: Literal["queued", "done", "error"]
    error: str | None
    model: str
    prompt_version: str
    requested_at: datetime
    finished_at: datetime | None
    usage: Any


class Practice(TypedDict):
    knowledge_type: str
    label: str
    method: str
    why: str
    quote: Quote | None


class FormulaCheck(TypedDict):
    expression: str
    value: float


class FormulaExample(TypedDict):
    """Ví dụ thay số cho một công thức trong đoạn: công thức có nguyên văn trong câu trích, phép tính đã được
    máy chủ tính lại và model kiểm chứng."""
    formula: str
    example: str
    quote: Quote
    checks: list[FormulaCheck]


class Highlight(TypedDict):
    start: int
    end: int
    text: str
    label: str
    tip_id: UUID


class Question(TypedDict):
    id: UUID
    position: int
    kind: Literal["multiple_choice", "fill_blank", "short_answer"]
    question: str
    options: list[str]
    points: int | None


class Quiz(TypedDict):
    status: Literal["not_generated", "generating", "error", "ready", "insufficient"]
    message: str | None
    questions: list[Question]


class RejectedItem(TypedDict):
    type: str
    summary: str | None
    reason: str


class HiddenTip(TypedDict):
    id: UUID
    message: str


class ReviewSource(TypedDict):
    chunk_id: UUID
    source_id: UUID
    citation: str


class Review(TypedDict):
    id: UUID
    kind: Literal["review_tip", "review_prerequisite", "review_source", "switch_source", "need_source"]
    status: Literal["pending", "info"]
    concept_name: str
    minutes: int
    reason: str
    source: ReviewSource | None
    tip: Tip | None


class NotUnderstoodAction(TypedDict):
    action: Literal["alternative_tip", "backup_source", "generate_first", "exhausted"]
    message: str


class NotUnderstood(TypedDict):
    count: int
    last_action: NotUnderstoodAction | None


class LessonView(TypedDict):
    goal_id: UUID
    path_id: UUID
    position: int
    concept: LessonConcept
    is_target: bool
    reason: str
    source: LessonSource
    lesson: LessonInfo | None
    opening_tip: Tip | None
    alternative_tip: Tip | None
    practice: list[Practice]
    highlights: list[Highlight]
    formula_examples: list[FormulaExample]
    distinctions: list[Tip]
    quiz: Quiz
    rejected: list[RejectedItem]
    hidden_tips: list[HiddenTip]
    reviews: list[Review]
    not_understood: NotUnderstood

LESSON_COLUMNS = ("l.id, l.chunk_id, l.concept_key, l.concept_name, l.status, l.error, l.model, l.prompt_version, l.result,"
                  " l.requested_at, l.finished_at, l.generate_call_id, l.verify_call_id")


def _step(conn, goal_id, position):
    _goal(conn, goal_id)
    path = _latest_path(conn, goal_id)
    if not path:
        raise HTTPException(404, "Mục tiêu chưa có lộ trình")
    step = conn.execute(
        "SELECT position, concept_key, concept_name, aliases, is_target, reason, chunk_id, backup_chunk_ids"
        " FROM path_steps WHERE path_id = %s AND position = %s", [path["id"], position]).fetchone()
    if not step:
        raise HTTPException(404, "Không tìm thấy bước học")
    return path, step


def _state(conn, path_id, step):
    state = conn.execute(
        "SELECT active_chunk_id, tried_chunk_ids, alternative_shown, not_understood_count FROM step_state"
        " WHERE path_id = %s AND position = %s", [path_id, step["position"]]).fetchone()
    return state or {"active_chunk_id": step["chunk_id"], "tried_chunk_ids": [step["chunk_id"]],
                     "alternative_shown": False, "not_understood_count": 0, "new": True}


def _save_state(conn, user_id, path_id, position, state):
    conn.execute(
        "INSERT INTO step_state (path_id, position, owner_id, active_chunk_id, tried_chunk_ids, alternative_shown,"
        " not_understood_count) VALUES (%s, %s, %s, %s, %s, %s, %s) ON CONFLICT (path_id, position) DO UPDATE SET"
        " active_chunk_id = EXCLUDED.active_chunk_id, tried_chunk_ids = EXCLUDED.tried_chunk_ids,"
        " alternative_shown = EXCLUDED.alternative_shown, not_understood_count = EXCLUDED.not_understood_count,"
        " updated_at = now()",
        [path_id, position, user_id, state["active_chunk_id"], [UUID(str(c)) for c in state["tried_chunk_ids"]],
         state["alternative_shown"], state["not_understood_count"]])


def _untried(step, state):
    """Nguồn dự phòng chưa dùng, theo thứ tự lộ trình đã chọn (đoạn định nghĩa trước)."""
    tried = {str(c) for c in state["tried_chunk_ids"]}
    return [str(c) for c in [step["chunk_id"], *step["backup_chunk_ids"]] if str(c) not in tried]


def _chunk(conn, chunk_id):
    chunk = conn.execute(
        "SELECT c.id, c.source_id, s.filename, c.position, c.location, c.text FROM chunks c"
        " JOIN sources s ON s.id = c.source_id WHERE c.id = %s", [chunk_id]).fetchone()
    if not chunk:
        raise HTTPException(409, "Đoạn nguồn của bước này không còn (tài liệu đã được xử lý lại). Hãy tạo lại lộ trình.")
    return chunk


def _lesson(conn, chunk_id, concept_key):
    return conn.execute(
        f"SELECT {LESSON_COLUMNS} FROM lessons l WHERE l.chunk_id = %s AND l.concept_key = %s"
        " ORDER BY l.requested_at DESC LIMIT 1", [chunk_id, concept_key]).fetchone()


def _usage(conn, call_id):
    if not call_id:
        return None
    return conn.execute(
        "SELECT id, created_at, input_tokens, cached_input_tokens, output_tokens, reasoning_tokens, total_tokens,"
        " response_id FROM llm_calls WHERE id = %s", [call_id]).fetchone()


def _wrong_reported(conn):
    return {r["tip_id"] for r in conn.execute("SELECT tip_id FROM tip_feedback WHERE rating = 'wrong'").fetchall()}


def _tip_view(tip, chunk, feedback):
    view = {"id": tip["id"], "role": tip["role"], "kind": tip["kind"], "text": tip["text"], "quote": tip["quote"],
            "citation": citation(chunk["filename"], chunk["location"]), "my_feedback": feedback.get(tip["id"])}
    if tip["kind"] == "analogy":
        view["limits"] = {"holds": tip["holds"], "breaks": tip["breaks"],
                          "note": "Ẩn dụ chỉ giúp hình dung; khi khác với tài liệu, theo tài liệu."}
    if tip["kind"] == "mnemonic":
        view["mnemonic"] = tip["mnemonic"]
    if tip["role"] == "distinction":
        view["other_concept"] = {"key": tip["other_concept_key"], "name": tip["other_concept_name"],
                                 "chunk_id": tip["other_chunk_id"], "quote": tip["other_quote"],
                                 # Đoạn kia có thể đã mất khi tài liệu của nó được xử lý lại.
                                 "citation": citation(tip["other_filename"], tip["other_location"])
                                 if tip["other_filename"] else None}
    return view


def _tips(conn, lesson_id):
    return conn.execute(
        "SELECT t.id, t.role, t.kind, t.text, t.quote, t.holds, t.breaks, t.mnemonic, t.other_concept_key,"
        " t.other_concept_name, t.other_chunk_id, t.other_quote, s.filename AS other_filename, c.location AS other_location"
        " FROM tips t LEFT JOIN chunks c ON c.id = t.other_chunk_id LEFT JOIN sources s ON s.id = c.source_id"
        " WHERE t.lesson_id = %s ORDER BY t.position", [lesson_id]).fetchall()


def _reviews(conn, goal_id, path_id, position, hidden):
    """Lượt ôn đang chờ và thông báo của bước, kèm đoạn cần đọc và mẹo cần ôn."""
    out = []
    for r in conn.execute(
            "SELECT r.id, r.kind, r.status, r.concept_name, r.minutes, r.reason, r.tip_id, t.lesson_id, c.id AS chunk_id,"
            " c.source_id, s.filename, c.location FROM path_reviews r LEFT JOIN tips t ON t.id = r.tip_id"
            " LEFT JOIN chunks c ON c.id = r.chunk_id LEFT JOIN sources s ON s.id = c.source_id"
            " WHERE r.goal_id = %s AND r.path_id = %s AND r.position = %s AND r.status IN ('pending', 'info') ORDER BY r.seq",
            [goal_id, path_id, position]).fetchall():
        tip = next((t for t in _tips(conn, r["lesson_id"]) if t["id"] == r["tip_id"] and t["id"] not in hidden), None) \
            if r["lesson_id"] and r["chunk_id"] else None
        feedback = {} if not tip else {f["tip_id"]: {"rating": f["rating"], "note": f["note"]} for f in conn.execute(
            "SELECT tip_id, rating, note FROM tip_feedback WHERE tip_id = %s", [tip["id"]]).fetchall()}
        out.append({**{k: r[k] for k in ("id", "kind", "status", "concept_name", "minutes", "reason")},
                    "source": {"chunk_id": r["chunk_id"], "source_id": r["source_id"],
                               "citation": citation(r["filename"], r["location"])} if r["chunk_id"] else None,
                    "tip": _tip_view(tip, r, feedback) if tip else None})
    return out


def _view(conn, goal_id, path, step, state, action=None):
    chunk = _chunk(conn, state["active_chunk_id"])
    untried = _untried(step, state)
    lesson = _lesson(conn, chunk["id"], step["concept_key"])
    hidden = _wrong_reported(conn)
    view = {
        "goal_id": goal_id, "path_id": path["id"], "position": step["position"],
        "concept": {"key": step["concept_key"], "name": step["concept_name"], "aliases": step["aliases"]},
        "is_target": step["is_target"], "reason": step["reason"],
        "source": {"chunk_id": chunk["id"], "source_id": chunk["source_id"], "filename": chunk["filename"],
                   "location": chunk["location"], "citation": citation(chunk["filename"], chunk["location"]),
                   "text": chunk["text"], "is_backup": str(chunk["id"]) != str(step["chunk_id"]),
                   "backup_sources_left": len(untried)},
        "lesson": None, "opening_tip": None, "alternative_tip": None, "practice": [], "highlights": [], "formula_examples": [],
        "distinctions": [], "reviews": _reviews(conn, goal_id, path["id"], step["position"], hidden),
        "quiz": {"status": "not_generated", "message": "Chưa tạo mẹo và quiz cho nguồn này. Gọi POST cùng đường dẫn để tạo.",
                 "questions": []},
        "rejected": [], "hidden_tips": [],
        "not_understood": {"count": state["not_understood_count"], "last_action": action},
    }
    if not lesson:
        return view
    view["lesson"] = {"id": lesson["id"], "status": lesson["status"], "error": lesson["error"], "model": lesson["model"],
                      "prompt_version": lesson["prompt_version"], "requested_at": lesson["requested_at"],
                      "finished_at": lesson["finished_at"],
                      "usage": {"generate": _usage(conn, lesson["generate_call_id"]),
                                "verify": _usage(conn, lesson["verify_call_id"])}}
    if lesson["status"] != "done":
        view["quiz"] = {"status": "generating" if lesson["status"] == "queued" else "error",
                        "message": "Đang tạo mẹo và quiz." if lesson["status"] == "queued" else lesson["error"],
                        "questions": []}
        return view
    result = lesson["result"]
    feedback = {r["tip_id"]: {"rating": r["rating"], "note": r["note"]} for r in conn.execute(
        "SELECT tip_id, rating, note FROM tip_feedback WHERE tip_id IN (SELECT id FROM tips WHERE lesson_id = %s)",
        [lesson["id"]]).fetchall()}
    tips = _tips(conn, lesson["id"])
    view["hidden_tips"] = [{"id": t["id"], "message": "Bạn đã báo mẹo này sai nên mẹo bị ẩn."} for t in tips if t["id"] in hidden]
    tips = [t for t in tips if t["id"] not in hidden]
    opening = next((t for t in tips if t["role"] == "opening"), None)
    alternative = next((t for t in tips if t["role"] == "alternative"), None)
    view["opening_tip"] = _tip_view(opening, chunk, feedback) if opening else None
    if alternative and state["alternative_shown"]:
        view["alternative_tip"] = _tip_view(alternative, chunk, feedback)
    view["practice"] = result["practice"]
    view["formula_examples"] = result.get("formula_examples", [])  # bài học trước lesson-v3 không có
    view["distinctions"] = [_tip_view(t, chunk, feedback) for t in tips if t["role"] == "distinction"]
    view["highlights"] = [{"start": t["quote"]["start"], "end": t["quote"]["end"], "text": t["quote"]["text"],
                           "label": f"Hay nhầm với {t['other_concept_name']}", "tip_id": t["id"]}
                          for t in tips if t["role"] == "distinction"]
    questions = conn.execute(
        "SELECT id, position, kind, question, options,"
        " CASE WHEN kind = 'short_answer' THEN jsonb_array_length(rubric) END AS points"
        " FROM quiz_items WHERE lesson_id = %s ORDER BY position", [lesson["id"]]).fetchall()
    view["quiz"] = {**result["quiz"], "questions": questions}
    view["rejected"] = result["rejected"]
    return view


@router.get("/goals/{goal_id}/steps/{position}/lesson", response_model=LessonView)
def get_lesson(goal_id: UUID, position: int, user_id: CurrentUser):
    """Trang học của một bước. Chỉ đọc nội dung đã lưu, không gọi model."""
    with as_user(user_id) as conn:
        path, step = _step(conn, goal_id, position)
        return _view(conn, goal_id, path, step, _state(conn, path["id"], step))


def _related(conn, concept_key, chunk_text):
    """Khái niệm khác trong tài liệu của người học, ưu tiên khái niệm nối trực tiếp hoặc được nhắc trong đoạn."""
    graph = cg.build_graph(load_analyses(conn))
    concepts = graph["concepts"]
    neighbours = {e["from"] for e in graph["edges"] if e["to"] == concept_key} | {e["to"] for e in graph["edges"] if e["from"] == concept_key}

    def priority(c):
        mentioned = any(contains_name(chunk_text, n) for n in [c["name"], *c["aliases"]])
        return (c["key"] not in neighbours, not mentioned, c["rank"])

    others = sorted((c for k, c in concepts.items() if k != concept_key), key=priority)[:lg.MAX_RELATED]
    return [{"key": c["key"], "name": c["name"], "aliases": c["aliases"], "chunk_id": c["evidence"][0]["chunk_id"],
             "quote": c["evidence"][0]["quote"]["text"]} for c in others]


@router.post("/goals/{goal_id}/steps/{position}/lesson", response_model=LessonView)
def request_lesson(goal_id: UUID, position: int, user_id: CurrentUser, response: Response):
    """Tạo mẹo và quiz cho nguồn đang học của bước (2 lượt gọi model: sinh, kiểm chứng). Đã có thì trả ngay, không gọi."""
    config = llm.settings()
    if not config.model:
        raise HTTPException(503, "Máy chủ chưa cấu hình OPENAI_MODEL.")
    version = lg.cache_version(lg.LESSON_VERSION, config.reasoning_effort)
    with as_user(user_id) as conn:
        path, step = _step(conn, goal_id, position)
        state = _state(conn, path["id"], step)
        chunk = _chunk(conn, state["active_chunk_id"])
        if len(chunk["text"]) > ce.MAX_INPUT_CHARS:
            raise HTTPException(422, f"Đoạn dài {len(chunk['text'])} ký tự, vượt giới hạn {ce.MAX_INPUT_CHARS} ký tự cho một lần tạo.")
        sha = ce.text_sha256(chunk["text"])
        # Khi bài chưa tồn tại, FOR UPDATE bên dưới chưa có dòng nào để khóa.
        conn.execute("SELECT pg_advisory_xact_lock(hashtextextended(%s, 0))",
                     [f"lesson:{chunk['id']}:{step['concept_key']}"])
        existing = conn.execute(
            "SELECT id, status FROM lessons WHERE chunk_id = %s AND concept_key = %s AND text_sha256 = %s AND model = %s"
            " AND prompt_version = %s FOR UPDATE", [chunk["id"], step["concept_key"], sha, config.model, version]).fetchone()
        if existing and existing["status"] in ("done", "queued"):
            response.status_code = 200 if existing["status"] == "done" else 202
            return _view(conn, goal_id, path, step, state)
        if config.max_calls_per_day and calls_last_day(conn) >= config.max_calls_per_day:
            raise HTTPException(429, f"Đã dùng hết {config.max_calls_per_day} lượt gọi model trong 24 giờ.")
        if existing:
            lesson_id = existing["id"]
            conn.execute("UPDATE lessons SET status = 'queued', error = NULL, requested_at = now(), finished_at = NULL"
                         " WHERE id = %s", [lesson_id])
        else:
            context = {"concept": {"name": step["concept_name"], "aliases": step["aliases"]},
                       "related": _related(conn, step["concept_key"], chunk["text"])}
            lesson_id = conn.execute(
                "INSERT INTO lessons (owner_id, chunk_id, concept_key, concept_name, text_sha256, model, prompt_version,"
                " context, status) VALUES (%s, %s, %s, %s, %s, %s, %s, %s, 'queued') RETURNING id",
                [user_id, chunk["id"], step["concept_key"], step["concept_name"], sha, config.model, version,
                 Jsonb(context)]).fetchone()["id"]
        conn.execute("INSERT INTO lesson_jobs (lesson_id, owner_id) VALUES (%s, %s) ON CONFLICT DO NOTHING", [lesson_id, user_id])
        response.status_code = 202
        return _view(conn, goal_id, path, step, state)


@router.post("/goals/{goal_id}/steps/{position}/not-understood", response_model=LessonView)
def not_understood(goal_id: UUID, position: int, user_id: CurrentUser):
    """Chưa hiểu: hiện cách giải thích khác của nguồn đang học; đã xem rồi thì chuyển sang nguồn dự phòng."""
    with as_user(user_id) as conn:
        _goal(conn, goal_id, lock=True)
        path, step = _step(conn, goal_id, position)
        state = _state(conn, path["id"], step)
        state["not_understood_count"] += 1
        lesson = _lesson(conn, state["active_chunk_id"], step["concept_key"])
        hidden = _wrong_reported(conn)
        has_alternative = bool(lesson and lesson["status"] == "done" and any(
            t["role"] == "alternative" and t["id"] not in hidden for t in _tips(conn, lesson["id"])))
        untried = _untried(step, state)
        if has_alternative and not state["alternative_shown"]:
            state["alternative_shown"] = True
            action = {"action": "alternative_tip", "message": "Đây là cách giải thích khác, dựa trên cùng đoạn nguồn."}
        elif untried:
            state.update(active_chunk_id=untried[0], tried_chunk_ids=[*state["tried_chunk_ids"], untried[0]],
                         alternative_shown=False)
            chunk = _chunk(conn, untried[0])
            action = {"action": "backup_source",
                      "message": f"Đã chuyển sang nguồn dự phòng: {citation(chunk['filename'], chunk['location'])}."
                                 + ("" if _lesson(conn, chunk["id"], step["concept_key"]) else " Hãy tạo mẹo và quiz cho nguồn này.")}
        elif not lesson or lesson["status"] != "done":
            action = {"action": "generate_first",
                      "message": "Nguồn này chưa có mẹo. Hãy tạo mẹo và quiz trước để nhận cách giải thích khác."}
        else:
            action = {"action": "exhausted",
                      "message": f"Đã dùng hết nguồn dự phòng và cách giải thích khác cho “{step['concept_name']}”. "
                                 "Hãy tải thêm tài liệu về khái niệm này rồi phân tích đoạn mới."}
        _save_state(conn, user_id, path["id"], step["position"], state)
        if action["action"] == "backup_source":
            # Phần học chính trong lịch mở cùng đoạn với trang học.
            recompute_schedule(conn, user_id, goal_id)
        return _view(conn, goal_id, path, step, state, action)


class TipFeedbackIn(BaseModel):
    rating: Literal["helpful", "confusing", "wrong"] = Field(
        description="helpful: mẹo này giúp mình; confusing: khó hiểu; wrong: mẹo sai (mẹo bị ẩn khỏi trang học của bạn)")
    note: str | None = Field(default=None, max_length=500, pattern=NO_NUL)


@router.post("/tips/{tip_id}/feedback")
def tip_feedback(tip_id: UUID, body: TipFeedbackIn, user_id: CurrentUser):
    with as_user(user_id) as conn:
        if not conn.execute("SELECT 1 FROM tips WHERE id = %s", [tip_id]).fetchone():
            raise HTTPException(404, "Không tìm thấy mẹo")
        conn.execute(
            "INSERT INTO tip_feedback (tip_id, owner_id, rating, note) VALUES (%s, %s, %s, %s)"
            " ON CONFLICT (tip_id, owner_id) DO UPDATE SET rating = EXCLUDED.rating, note = EXCLUDED.note, updated_at = now()",
            [tip_id, user_id, body.rating, body.note])
        return {"tip_id": tip_id, "rating": body.rating, "note": body.note, "hidden": body.rating == "wrong"}
