"""Bài cuối ngày và bài tổng kết, lấy câu hỏi từ ngân hàng đã kiểm chứng của từng bước."""
from datetime import date
from typing import Literal, TypedDict
from uuid import UUID, uuid4

from fastapi import APIRouter, HTTPException
from psycopg.types.json import Jsonb
from pydantic import BaseModel, Field

from . import goals, lessons, mastery, progress
from .auth import CurrentUser
from .db import as_user

router = APIRouter(tags=["assessments"])


class AssessmentQuestion(lessons.Question):
    step: int
    concept_name: str


class Preparation(TypedDict):
    step: int
    concept_name: str
    status: Literal["not_generated", "generating", "error", "insufficient"]


class AssessmentMark(TypedDict):
    question: AssessmentQuestion
    answer: progress.AnswerIn
    result: progress.AttemptResult
    chunk_id: UUID
    source_id: UUID
    review_reasons: list[str]


class AssessmentResult(TypedDict):
    id: UUID
    score_percent: float
    correct: int
    marks: list[AssessmentMark]
    schedule_recomputed: bool


class Assessment(TypedDict):
    path_id: UUID
    status: Literal["blocked", "preparing", "ready", "completed"]
    message: str | None
    next_day: date | None
    preparation: list[Preparation]
    questions: list[AssessmentQuestion]
    result: AssessmentResult | None


class AssessmentIn(BaseModel):
    id: UUID
    path_id: UUID
    answers: list[progress.AnswerIn] = Field(min_length=1)


def _day(slot: str) -> date | None:
    if slot == "final":
        return None
    try:
        day = date.fromisoformat(slot)
        if day.isoformat() == slot:
            return day
    except ValueError:
        pass
    raise HTTPException(404, "Không tìm thấy bài kiểm tra")


def _grounded(q, text):
    quotes = [q["quote"], *(point["quote"] for point in q["rubric"] or [])]
    return all(quote["text"] and text[quote["start"]:quote["end"]] == quote["text"] for quote in quotes)


def _candidate(conn, step, chunk_id, final):
    lesson = lessons._lesson(conn, chunk_id, step["concept_key"])
    if not lesson:
        return "not_generated", None
    if lesson["status"] != "done":
        return ("generating" if lesson["status"] == "queued" else "error"), None
    questions = conn.execute(
        "SELECT q.id, q.position, q.kind, q.question, q.options, q.quote, q.rubric,"
        " CASE WHEN q.kind = 'short_answer' THEN jsonb_array_length(q.rubric) END AS points"
        " FROM quiz_items q WHERE q.lesson_id = %s"
        " ORDER BY (SELECT count(*) FROM attempts a WHERE a.question_id = q.id) ASC,"
        " CASE WHEN %s THEN -q.position ELSE q.position END, q.id",
        [lesson["id"], final],
    ).fetchall()
    text = lessons._chunk(conn, chunk_id)["text"]
    question = next((q for q in questions if _grounded(q, text)), None)
    if not question:
        return "insufficient", None
    public = {key: question[key] for key in ("id", "position", "kind", "question", "options", "points")}
    return "ready", {**public, "step": step["position"], "concept_name": step["concept_name"]}


def _view(conn, goal_id, slot, day):
    goal = goals._goal(conn, goal_id)
    path = goals._latest_path(conn, goal_id)
    if not path:
        raise HTTPException(404, "Mục tiêu chưa có lộ trình")
    result = conn.execute(
        "SELECT result FROM assessments WHERE path_id = %s AND slot = %s ORDER BY created_at DESC, id DESC LIMIT 1",
        [path["id"], slot],
    ).fetchone()
    schedule = conn.execute("SELECT path_id FROM schedules WHERE goal_id = %s", [goal_id]).fetchone()
    sessions = goals._sessions(conn, goal_id) if schedule and schedule["path_id"] == path["id"] else []
    planned = [s for s in sessions if s["status"] == "planned"]
    next_core_day = next((s["day"] for s in planned if any(isinstance(i["step"], int) for i in s["items"])), None)
    next_day = next_core_day or next((s["day"] for s in planned), None)
    view = {"path_id": path["id"], "status": "blocked", "message": None, "next_day": next_day,
            "preparation": [], "questions": [], "result": result["result"] if result else None}
    today_sessions = [s for s in planned if s["day"] == day]
    if day and result and not today_sessions:
        return {**view, "status": "completed"}, path, {}, []
    if day and not today_sessions:
        raise HTTPException(404, "Ngày này không còn trong lịch học hiện tại. Hãy mở lại Lịch.")
    steps = goals._steps(conn, path["id"])
    message = goals.path_message(path, steps, goal)
    if message:
        return {**view, "message": message}, path, {}, []
    if day:
        concepts = {i["concept_key"] for s in today_sessions for i in s["items"]}
        steps = [s for s in steps if s["concept_key"] in concepts]
    else:
        if path["missing"]:
            missing = ", ".join(dict.fromkeys(item["name"] for item in path["missing"]))
            return {**view, "message": f"Chưa làm được bài tổng kết vì còn thiếu tài liệu cho: {missing}. Hãy tải thêm tài liệu cho các chủ đề này."}, path, {}, []
        if next_core_day:
            return {**view, "message": "Hãy hoàn thành bài kiểm tra cuối ngày của các buổi học chính trước."}, path, {}, []
        if not sessions and steps:
            mastered = {k for k, row in progress._mastery(conn).items() if mastery.is_mastered(row["p_known"])}
            if any(s["concept_key"] not in mastered for s in steps):
                return {**view, "message": "Hãy xếp lịch và hoàn thành các buổi học trước."}, path, {}, []
    if not steps:
        return {**view, "message": "Chưa có khái niệm có nguồn để kiểm tra."}, path, {}, []
    active = goals.active_sources(conn, path["id"])
    for step in steps:
        status, question = _candidate(conn, step, active.get(step["position"], step["chunk_id"]), day is None)
        if question:
            view["questions"].append(question)
        else:
            view["preparation"].append({"step": step["position"], "concept_name": step["concept_name"], "status": status})
    if view["preparation"]:
        view.update(status="preparing", questions=[], message="Cần câu hỏi có căn cứ cho từng khái niệm trước khi bắt đầu bài.")
    else:
        view["status"] = "ready"
    return view, path, {s["position"]: s for s in steps}, today_sessions


@router.get("/goals/{goal_id}/assessments/{slot}", response_model=Assessment)
def get_assessment(goal_id: UUID, slot: str, user_id: CurrentUser):
    day = _day(slot)
    with as_user(user_id) as conn:
        return _view(conn, goal_id, slot, day)[0]


@router.post("/goals/{goal_id}/assessments/{slot}", response_model=AssessmentResult)
def submit_assessment(goal_id: UUID, slot: str, body: AssessmentIn, user_id: CurrentUser):
    day = _day(slot)
    with as_user(user_id) as conn:
        goals._goal(conn, goal_id, lock=True)
        conn.execute("SELECT pg_advisory_xact_lock(hashtext(%s))", [f"assessment:{user_id}:{body.id}"])
        answers = [answer.model_dump(mode="json") for answer in body.answers]
        previous = conn.execute(
            "SELECT goal_id, path_id, slot, answers, result FROM assessments WHERE id = %s", [body.id],
        ).fetchone()
        if previous:
            if (previous["goal_id"], previous["path_id"], previous["slot"], previous["answers"]) != (
                    goal_id, body.path_id, slot, answers):
                raise HTTPException(409, "Mã lần làm đã được dùng cho một bài khác.")
            return previous["result"]

        view, path, steps, sessions = _view(conn, goal_id, slot, day)
        questions = {q["id"]: q for q in view["questions"]}
        if (body.path_id != path["id"] or view["status"] != "ready"
                or len(questions) != len(answers) or questions.keys() != {a.question_id for a in body.answers}):
            raise HTTPException(409, "Bài kiểm tra đã thay đổi. Hãy tải lại bài trước khi tiếp tục.")
        by_id = {answer.question_id: answer for answer in body.answers}
        for key in sorted({s["concept_key"] for s in steps.values()}):
            progress.lock_concept(conn, user_id, key)
        marks = []
        needs_replan = False
        for question in questions.values():
            answer = by_id[question["id"]]
            q = progress._question(conn, answer.question_id)
            chunk = lessons._chunk(conn, q["chunk_id"])
            if not _grounded(q, chunk["text"]):
                raise HTTPException(409, "Đoạn căn cứ đã thay đổi. Hãy mở lại bài học để chuẩn bị lại câu hỏi.")
            attempt = progress.save_attempt(
                conn, user_id, goal_id, path, steps[question["step"]], q,
                progress.AttemptIn(**answer.model_dump(), client_attempt_id=uuid4()), recompute=False,
            )
            needs_replan |= attempt["schedule_recomputed"]
            marks.append({"question": question, "answer": answer.model_dump(mode="json"), "result": attempt["result"],
                          "chunk_id": q["chunk_id"], "source_id": chunk["source_id"],
                          "review_reasons": [r["reason"] for r in attempt["adjustments"]]})
        if sessions:
            conn.execute("UPDATE study_sessions SET status = 'completed' WHERE id = ANY(%s)", [[s["id"] for s in sessions]])
        if needs_replan:
            goals.recompute_schedule(conn, user_id, goal_id)
        result = progress._json({
            "id": body.id, "marks": marks, "schedule_recomputed": needs_replan,
            "score_percent": round(100 * sum(m["result"]["score"] for m in marks) / len(marks), 1),
            "correct": sum(m["result"]["correct"] for m in marks),
        })
        conn.execute(
            "INSERT INTO assessments (owner_id, id, goal_id, path_id, slot, answers, result) VALUES (%s, %s, %s, %s, %s, %s, %s)",
            [user_id, body.id, goal_id, path["id"], slot, Jsonb(answers), Jsonb(result)],
        )
        return result
