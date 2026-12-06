"""Tiến độ (mốc 6): ghi lần trả lời một lần, cập nhật mức nắm vững của đúng người học và khái niệm,
quyết định bước tiếp theo, điều chỉnh lộ trình kèm lý do, tính lại lịch, dashboard từ dữ liệu đã lưu."""
import json
import math
from datetime import date, datetime
from typing import Literal, NotRequired, TypedDict
from uuid import UUID, uuid4

from fastapi import APIRouter, HTTPException, Response
from psycopg.types.json import Jsonb
from pydantic import BaseModel, Field

from . import citations, goals
from . import lesson_generation as lg
from . import lessons
from . import mastery as mm
from . import scheduling as sch
from .analysis_api import Quote
from .auth import CurrentUser
from .db import as_user
from .textnorm import name_key

router = APIRouter(tags=["progress"])

COMPLETION_NOTE = (f"Phần trăm hoàn thành = số bước có mức nắm vững ước tính từ {mm.MASTERED:.0%} trở lên ÷ tổng số bước "
                   "của lộ trình mới nhất × 100. Đây là con số dựa trên ước tính của mô hình, không phải điểm quiz.")
SESSIONS_NOTE = ("Buổi đã học: buổi có bài kiểm tra cuối ngày đã nộp. Buổi còn lại: buổi đang chờ từ hôm nay. "
                 "Buổi đã qua: buổi đã xếp trước hôm nay và đang chờ bài cuối ngày.")
ReviewKind = Literal["review_tip", "review_prerequisite", "review_source", "switch_source", "need_source"]
REVIEW_TIP_MINUTES = 10
REVIEW_SOURCE_MINUTES = 10


def _json(value):
    return json.loads(json.dumps(value, default=str))


class AnswerIn(BaseModel):
    question_id: UUID
    choice: int | None = Field(default=None, ge=0, le=100, description="Vị trí lựa chọn (từ 0), cho câu trắc nghiệm")
    answer: str | None = Field(default=None, max_length=2000, pattern=goals.NO_NUL,
                               description="Cụm chữ điền (câu điền chỗ trống) hoặc câu trả lời (tự luận ngắn)")


class AttemptIn(AnswerIn):
    client_attempt_id: UUID = Field(description="Khóa do ứng dụng tạo cho mỗi lần bấm Trả lời. Gửi lại cùng khóa chỉ được tính một lần.")


class GradedPoint(TypedDict):
    point: str
    quote: Quote
    chunk_id: UUID
    citation: str
    open: str


class Misconception(TypedDict):
    option_index: int
    option: str
    confused_with: str
    why_wrong: str | None


class AttemptResult(TypedDict):
    kind: Literal["multiple_choice", "fill_blank", "short_answer"]
    correct: bool
    score: float
    correct_answer: str
    explanation: str
    explanation_verified: bool
    quote: Quote
    citation: str
    misconception: Misconception | None
    tip: lessons.Tip | None
    message: str
    points_met: NotRequired[list[GradedPoint]]
    points_missing: NotRequired[list[GradedPoint]]


class AttemptMastery(TypedDict):
    estimated_before: float
    estimated_after: float
    label: str
    mastered: bool
    note: str


class AttemptObserved(TypedDict):
    attempts: int
    correct: int
    accuracy_percent: float
    note: str


class SwitchedSource(TypedDict):
    chunk_id: UUID
    citation: str


class Decision(TypedDict):
    action: str
    message: str
    position: NotRequired[int | None]
    question_id: NotRequired[UUID | None]
    switched_source: NotRequired[SwitchedSource | None]


class NextAction(TypedDict):
    action: Literal["review", "study", "done", "none", "create_path"]
    position: int | None
    review_id: NotRequired[UUID]
    message: str


class Adjustment(TypedDict):
    kind: str
    concept_name: str
    minutes: int
    reason: str


class AttemptConcept(TypedDict):
    key: str
    name: str


class Attempt(TypedDict):
    attempt_id: UUID
    client_attempt_id: UUID
    duplicate: bool
    goal_id: UUID
    position: int
    question_id: UUID
    concept: AttemptConcept
    result: AttemptResult
    mastery: AttemptMastery
    observed: AttemptObserved
    decision: Decision
    next_action: NextAction
    adjustments: list[Adjustment]
    schedule_recomputed: bool


class Definitions(TypedDict):
    completion: str
    estimated_mastery: str
    observed_score: str
    sessions: str


class Completion(TypedDict):
    percent: float | None
    completed_steps: int
    total_steps: int
    text: str


class Observed(TypedDict):
    attempts: int
    correct: int
    accuracy_percent: float | None
    label: str | None


class StepObserved(Observed):
    last_attempt_at: datetime | None


class EstimatedMastery(TypedDict):
    value: float | None
    label: str


class PendingReview(TypedDict):
    id: UUID
    kind: ReviewKind
    concept_name: str
    minutes: int
    reason: str


class UpcomingReview(PendingReview):
    position: int
    date: date | None                 # null khi lượt ôn chưa nằm trong buổi nào từ hôm nay
    source: lessons.ReviewSource | None


class ProgressStep(TypedDict):
    position: int
    concept: AttemptConcept
    status: Literal["Chưa làm bài", "Đang học", "Đã nắm"]
    estimated_mastery: EstimatedMastery
    observed: StepObserved
    pending_reviews: list[PendingReview]
    estimated_minutes: int


class ProgressAdjustment(PendingReview):
    position: int
    status: Literal["pending", "done", "info"]
    created_at: datetime
    done_at: datetime | None
    attempt_id: UUID
    in_current_path: bool             # false: thuộc lộ trình cũ, position không còn trỏ tới bước hiện tại


class PathVersion(TypedDict):
    id: UUID
    created_at: datetime
    step_count: int
    added_topics: list[str]
    removed_topics: list[str]
    reason: str | None                # null: hệ thống không lưu lý do của lần dựng lại này


class SessionCounts(TypedDict):
    studied: int | None               # null: hệ thống chưa ghi nhận buổi nào đã học
    studied_label: str | None
    remaining: int
    remaining_minutes: int
    past: int
    missed: int


class DeadlineSummary(TypedDict):
    feasible: bool
    shortfall_minutes: int
    message: str


class ScheduleSummary(TypedDict):
    next_session: goals.StudySession | None
    total_planned_minutes: int
    deadline_check: DeadlineSummary
    sessions: SessionCounts


class GoalSummary(TypedDict):
    goal: goals.Goal
    path_id: UUID | None
    completion: Completion | None
    observed: Observed | None
    next_action: NextAction
    schedule: ScheduleSummary | None


class Progress(GoalSummary):
    definitions: Definitions
    path_message: str | None
    steps: list[ProgressStep]
    upcoming_reviews: list[UpcomingReview]
    adjustments: list[ProgressAdjustment]
    path_versions: list[PathVersion]


class Dashboard(TypedDict):
    goals: list[GoalSummary]
    message: str | None
    definitions: Definitions


DEFINITIONS: Definitions = {"completion": COMPLETION_NOTE, "estimated_mastery": mm.MODEL_NOTE,
                            "observed_score": mm.OBSERVED_NOTE, "sessions": SESSIONS_NOTE}


def _question(conn, question_id):
    q = conn.execute(
        "SELECT q.id, q.lesson_id, q.kind, q.question, q.options, q.answer_index, q.answer_text, q.quote, q.explanation,"
        " q.explanation_verified, q.distractors, q.rubric, l.concept_key, l.concept_name, l.chunk_id, c.location, s.filename"
        " FROM quiz_items q JOIN lessons l ON l.id = q.lesson_id JOIN chunks c ON c.id = l.chunk_id"
        " JOIN sources s ON s.id = c.source_id WHERE q.id = %s", [question_id]).fetchone()
    if not q:
        raise HTTPException(404, "Không tìm thấy câu hỏi")
    return q


def fallback_explanation(quotes: list[str]) -> str:
    """Thay cho lời giải chưa được kiểm chứng: chỉ đưa căn cứ đã xác minh có trong nguồn."""
    return "Căn cứ trong tài liệu: " + " ".join(f"“{q}”" for q in quotes)


def _explanation(q) -> str:
    if q["explanation_verified"]:
        return q["explanation"]
    quotes = [p["quote"]["text"] for p in q["rubric"]] if q["kind"] == "short_answer" else [q["quote"]["text"]]
    return fallback_explanation(quotes)


def grade(conn, q, choice, answer) -> dict:
    """Chấm và trả căn cứ. Sai do nhầm với khái niệm khác thì kèm mẹo phân biệt đúng cặp đó.
    Tự luận ngắn chấm theo từng ý, trả ý đạt, ý thiếu và đoạn hỗ trợ của từng ý."""
    citation = citations.citation(q["filename"], q["location"])
    result = {"kind": q["kind"], "correct": False, "score": 0.0, "correct_answer": q["answer_text"],
              "explanation": _explanation(q), "explanation_verified": q["explanation_verified"],
              "quote": q["quote"], "citation": citation, "misconception": None, "tip": None}
    if q["kind"] == "short_answer":
        if not answer or not answer.strip():
            raise HTTPException(422, "Cần answer cho câu tự luận ngắn")
        graded = lg.grade_short_answer(q["rubric"], answer)

        def view(point):
            return {"point": point["point"], "quote": point["quote"], "chunk_id": q["chunk_id"], "citation": citation,
                    "open": f"/chunks/{q['chunk_id']}"}

        result.update(score=graded["score"], correct=not graded["missing"],
                      points_met=[view(p) for p in graded["met"]], points_missing=[view(p) for p in graded["missing"]],
                      message=(f"Đạt {len(graded['met'])}/{len(q['rubric'])} ý."
                               + (" Còn thiếu: " + "; ".join(p["point"] for p in graded["missing"]) + "."
                                  if graded["missing"] else "")))
        return result
    if q["kind"] == "multiple_choice":
        if choice is None or not 0 <= choice < len(q["options"]):
            raise HTTPException(422, f"Cần choice từ 0 tới {len(q['options']) - 1}")
        correct = choice == q["answer_index"]
    else:
        if not answer or not answer.strip():
            raise HTTPException(422, "Cần answer cho câu điền chỗ trống")
        correct = name_key(answer) == name_key(q["answer_text"])
    result.update(correct=correct, score=1.0 if correct else 0.0)
    if correct:
        result["message"] = "Đúng."
        return result
    distractor = next((d for d in q["distractors"] if d["option_index"] == choice), None)
    why_wrong = distractor["why_wrong"] if distractor and distractor.get("why_wrong_verified") else None
    if distractor and distractor["confused_with_key"]:
        result["misconception"] = {"option_index": distractor["option_index"], "option": q["options"][choice],
                                   "confused_with": distractor["confused_with_name"], "why_wrong": why_wrong}
        hidden = lessons._wrong_reported(conn)
        tip = next((t for t in lessons._tips(conn, q["lesson_id"]) if t["role"] == "distinction" and t["id"] not in hidden
                    and t["other_concept_key"] == distractor["confused_with_key"]), None)
        if tip:
            result["tip"] = lessons._tip_view(tip, {"filename": q["filename"], "location": q["location"]}, {})
        result["message"] = f"Chưa đúng: lựa chọn này là của “{distractor['confused_with_name']}”, không phải “{q['concept_name']}”."
    else:
        result["message"] = "Chưa đúng. Xem lại câu trích làm căn cứ." + (f" {why_wrong}" if why_wrong else "")
    return result


def _mastery(conn, concept_key=None):
    rows = conn.execute("SELECT concept_key, concept_name, p_known, attempts, correct, updated_at FROM mastery").fetchall()
    by_key = {r["concept_key"]: r for r in rows}
    return by_key.get(concept_key) if concept_key is not None else by_key


def pick_next(steps, p_by_key, attempted, pending) -> dict:
    """Quy tắc chọn bước tiếp theo, dùng chung cho phản hồi chấm bài và dashboard.

    Xét toàn lộ trình theo thứ tự (đã theo thứ tự tiên quyết): bước đầu tiên có lượt ôn đang chờ thì ôn trước;
    nếu không, bước đầu tiên chưa đạt ngưỡng nắm vững. Chỉ báo hoàn thành khi mọi bước đã đạt ngưỡng và
    không còn lượt ôn nào chờ.
    steps: [{"position", "concept_key", "concept_name"}]; p_by_key: khái niệm → mức ước tính;
    attempted: khái niệm đã có lần trả lời; pending: [{"id", "position", "concept_name", "reason"}].
    """
    for s in steps:
        reviews = [r for r in pending if r["position"] == s["position"]]
        if reviews:
            r = reviews[0]
            return {"action": "review", "position": s["position"], "review_id": str(r["id"]),
                    "message": f"Ôn: {r['concept_name']}. {r['reason']}"}
        p = p_by_key.get(s["concept_key"])
        if not mm.is_mastered(p):
            message = (f"Bắt đầu bước {s['position']}: {s['concept_name']}." if s["concept_key"] not in attempted
                       else f"Làm tiếp bước {s['position']}: {s['concept_name']} ({mm.label(p).lower()}).")
            return {"action": "study", "position": s["position"], "message": message}
    if not steps:
        return {"action": "none", "position": None, "message": "Lộ trình chưa có bước nào."}
    return {"action": "done", "position": None, "message": "Bạn đã nắm mọi khái niệm của lộ trình theo ước tính."}


def _pending_reviews(conn, path_id):
    return conn.execute(
        "SELECT id, position, kind, concept_name, minutes, reason FROM path_reviews WHERE path_id = %s AND status = 'pending'"
        " ORDER BY seq", [path_id]).fetchall()


def _attempted(conn):
    return {r["concept_key"] for r in conn.execute("SELECT DISTINCT concept_key FROM attempts").fetchall()}


def _round_up(minutes):
    return max(sch.BASE_MINUTES, sch.ROUND_TO * math.ceil(minutes / sch.ROUND_TO))


def _pending(conn, goal_id, position, kind, concept_key):
    return conn.execute(
        "SELECT id FROM path_reviews WHERE goal_id = %s AND position = %s AND kind = %s AND concept_key = %s"
        " AND status IN ('pending', 'info')", [goal_id, position, kind, concept_key]).fetchone()


def decide(conn, goal_id, path, step, state, q, graded, after):
    """Bước tiếp theo sau một lần trả lời, và các điều chỉnh lộ trình (chưa ghi) kèm lý do."""
    steps = goals._steps(conn, path["id"])
    known = _mastery(conn)
    reviews = []
    if graded["correct"]:
        if mm.is_mastered(after):
            # Bước tiếp theo do pick_next quyết định trên toàn lộ trình, sau khi áp kết quả lần trả lời này.
            decision = {"action": "next_step", "message": f"Đã nắm “{step['concept_name']}” theo ước tính."}
        else:
            answered = {r["question_id"] for r in conn.execute(
                "SELECT question_id FROM attempts WHERE correct AND concept_key = %s", [step["concept_key"]]).fetchall()}
            others = conn.execute("SELECT id, question FROM quiz_items WHERE lesson_id = %s ORDER BY position",
                                  [q["lesson_id"]]).fetchall()
            nxt = next((o for o in others if o["id"] != q["id"] and o["id"] not in answered), None)
            decision = {"action": "more_practice", "question_id": nxt["id"] if nxt else None,
                        "message": (f"Đúng, nhưng mức nắm vững ước tính của “{step['concept_name']}” mới {mm.percent(after)}, "
                                    f"chưa tới {mm.MASTERED:.0%}. ")
                                   + ("Làm tiếp câu sau trong bài." if nxt else
                                      "Hãy làm lại bài sau khi ôn, hoặc bấm “Chưa hiểu” để có nguồn và câu hỏi khác.")}
        return decision, reviews

    by_position = {s["position"]: s for s in steps}
    a_name = step["concept_name"]
    if graded["tip"]:
        other = graded["misconception"]["confused_with"]
        reviews.append({"kind": "review_tip", "concept_key": step["concept_key"], "concept_name": f"{a_name} và {other}",
                        "tip_id": graded["tip"]["id"], "chunk_id": q["chunk_id"], "minutes": REVIEW_TIP_MINUTES,
                        "reason": (f"Ôn mẹo phân biệt “{a_name}” và “{other}” vì bạn chọn “{graded['misconception']['option']}”, "
                                   f"là đặc điểm của “{other}”, không phải “{a_name}”.")})
    else:
        prerequisites = [s for s in steps if s["concept_key"] in by_position[step["position"]]["requires"]]
        weak = [s for s in prerequisites if not mm.is_mastered(known.get(s["concept_key"], {}).get("p_known"))]
        if weak:
            target = min(weak, key=lambda s: known.get(s["concept_key"], {}).get("p_known", -1))
            p = known.get(target["concept_key"], {}).get("p_known")
            state_text = ("chưa có lần trả lời nào cho thấy bạn đã nắm “%s”" % target["concept_name"] if p is None
                          else f"mức nắm vững ước tính của “{target['concept_name']}” mới {mm.percent(p)}")
            reviews.append({"kind": "review_prerequisite", "concept_key": target["concept_key"],
                            "concept_name": target["concept_name"], "tip_id": None, "chunk_id": target["chunk_id"],
                            "minutes": _round_up(target["estimated_minutes"] / 2),
                            "reason": f"Thêm ôn tập “{target['concept_name']}” vì bạn trả lời sai câu về “{a_name}” và {state_text}."})
        else:
            reviews.append({"kind": "review_source", "concept_key": step["concept_key"], "concept_name": a_name,
                            "tip_id": None, "chunk_id": q["chunk_id"], "minutes": REVIEW_SOURCE_MINUTES,
                            "reason": f"Đọc lại đoạn nguồn ({citations.citation(q['filename'], q['location'])}) vì bạn trả lời sai "
                                      f"câu “{q['question']}” và khái niệm nền đều đã nắm."})
    reviews = [r for r in reviews if not _pending(conn, goal_id, step["position"], r["kind"], r["concept_key"])]

    wrong_here = 1 + conn.execute(
        "SELECT count(*) AS n FROM attempts WHERE concept_key = %s AND chunk_id = %s AND NOT correct",
        [step["concept_key"], q["chunk_id"]]).fetchone()["n"]
    switched = None
    if wrong_here >= mm.REPEATED_WRONG and str(q["chunk_id"]) == str(state["active_chunk_id"]):
        untried = lessons._untried(step, state)
        old = citations.citation(q["filename"], q["location"])
        if untried:
            chunk = lessons._chunk(conn, untried[0])
            switched = chunk
            reviews.append({"kind": "switch_source", "concept_key": step["concept_key"], "concept_name": a_name,
                            "tip_id": None, "chunk_id": chunk["id"],
                            "minutes": sch.estimate_minutes(len(chunk["text"].split()), True),
                            "reason": (f"Đổi sang nguồn {citations.citation(chunk['filename'], chunk['location'])} vì bạn đã sai "
                                       f"{wrong_here} lần với câu hỏi từ nguồn {old}.")})
        elif not _pending(conn, goal_id, step["position"], "need_source", step["concept_key"]):
            reviews.append({"kind": "need_source", "concept_key": step["concept_key"], "concept_name": a_name,
                            "tip_id": None, "chunk_id": None, "minutes": 0,
                            "reason": (f"Bạn đã sai {wrong_here} lần với câu hỏi từ nguồn {old} và không còn nguồn dự phòng. "
                                       f"Nên tải thêm tài liệu về “{a_name}”.")})
    first = reviews[0] if reviews else None
    decision = {"action": first["kind"] if first else "retry",
                "message": " ".join(r["reason"] for r in reviews) or "Chưa đúng. Các lượt ôn đã có trong lộ trình; hãy hoàn thành chúng rồi làm lại.",
                "switched_source": {"chunk_id": switched["id"], "citation": citations.citation(switched["filename"], switched["location"])}
                if switched else None}
    return decision, reviews


@router.post("/goals/{goal_id}/steps/{position}/attempts", status_code=201, response_model=Attempt)
def record_attempt(goal_id: UUID, position: int, body: AttemptIn, user_id: CurrentUser, response: Response):
    """Ghi một lần trả lời, cập nhật mức nắm vững, quyết định bước tiếp, điều chỉnh lộ trình và lịch nếu cần.

    Gửi lại cùng client_attempt_id: 200, trả đúng kết quả đã ghi, không tính thêm lần nào."""
    with as_user(user_id) as conn:
        goals._goal(conn, goal_id, lock=True)
        path, step = lessons._step(conn, goal_id, position)
        result = _replay(conn, body)
        if not result:
            result = save_attempt(conn, user_id, goal_id, path, step, _question(conn, body.question_id), body)
        response.status_code = 200 if result["duplicate"] else 201
        return result


def lock_concept(conn, user_id, concept_key):
    conn.execute("SELECT pg_advisory_xact_lock(hashtext(%s))", [f"{user_id}:{concept_key}"])


def save_attempt(conn, user_id, goal_id, path, step, q, body, *, recompute=True):
    position = step["position"]
    if q["concept_key"] != step["concept_key"]:
        raise HTTPException(422, "Câu hỏi không thuộc khái niệm của bước này")
    graded = grade(conn, q, body.choice, body.answer)
    # Một người học trả lời song song nhiều câu của cùng khái niệm: cập nhật mức nắm vững lần lượt.
    lock_concept(conn, user_id, step["concept_key"])
    state = lessons._state(conn, path["id"], step)
    current = conn.execute("SELECT p_known, attempts, correct, score_sum FROM mastery WHERE concept_key = %s FOR UPDATE",
                           [step["concept_key"]]).fetchone()
    before = current["p_known"] if current else mm.P_INIT
    after = mm.update_partial(before, graded["score"], mm.guess(q["kind"], len(q["options"])))
    decision, reviews = decide(conn, goal_id, path, step, state, q, graded, after)
    flipped = mm.is_mastered(before) != mm.is_mastered(after)
    for r in reviews:
        r["id"] = uuid4()
    p_by_key = {k: row["p_known"] for k, row in _mastery(conn).items()} | {step["concept_key"]: after}
    pending = [r for r in _pending_reviews(conn, path["id"])
               if not (mm.is_mastered(after) and r["position"] == position)]
    pending += [{**r, "position": position} for r in reviews if r["kind"] != "need_source"]
    steps = goals._steps(conn, path["id"])
    next_action = pick_next(steps, p_by_key, _attempted(conn) | {step["concept_key"]}, pending)
    if decision["action"] == "next_step":
        decision["position"] = next_action["position"]
        decision["message"] += " " + next_action["message"]
    attempts = (current["attempts"] if current else 0) + 1
    correct = (current["correct"] if current else 0) + graded["correct"]
    score_sum = (current["score_sum"] if current else 0) + graded["score"]
    has_schedule = bool(conn.execute("SELECT 1 FROM schedules WHERE goal_id = %s", [goal_id]).fetchone())
    attempt_id = uuid4()
    result = _json({
        "attempt_id": attempt_id, "client_attempt_id": body.client_attempt_id, "duplicate": False,
        "goal_id": goal_id, "position": position, "question_id": q["id"],
        "concept": {"key": step["concept_key"], "name": step["concept_name"]},
        "result": graded,
        "mastery": {"estimated_before": round(before, 4), "estimated_after": round(after, 4), "label": mm.label(after),
                    "mastered": mm.is_mastered(after), "note": mm.MODEL_NOTE},
        "observed": {"attempts": attempts, "correct": correct, "accuracy_percent": round(100 * score_sum / attempts, 1),
                     "note": mm.OBSERVED_NOTE},
        "decision": decision,
        "next_action": next_action,
        "adjustments": [{k: r[k] for k in ("kind", "concept_name", "minutes", "reason")} for r in reviews],
        "schedule_recomputed": has_schedule and bool(reviews or flipped),
    })
    inserted = conn.execute(
        "INSERT INTO attempts (id, owner_id, client_attempt_id, goal_id, path_id, position, question_id, concept_key,"
        " chunk_id, choice, answer, correct, score, mastery_before, mastery_after, response)"
        " VALUES (%s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s)"
        " ON CONFLICT (owner_id, client_attempt_id) DO NOTHING RETURNING id",
        [attempt_id, user_id, body.client_attempt_id, goal_id, path["id"], position, q["id"], step["concept_key"],
         q["chunk_id"], body.choice, body.answer, graded["correct"], graded["score"], before, after, Jsonb(result)]).fetchone()
    if not inserted:
        # Một yêu cầu cùng khóa vừa ghi xong trước: bỏ phần đã tính, trả kết quả đã lưu.
        return _replay(conn, body)
    conn.execute(
        "INSERT INTO mastery (owner_id, concept_key, concept_name, p_known, attempts, correct, score_sum)"
        " VALUES (%s, %s, %s, %s, %s, %s, %s)"
        " ON CONFLICT (owner_id, concept_key) DO UPDATE SET p_known = EXCLUDED.p_known, attempts = EXCLUDED.attempts,"
        " correct = EXCLUDED.correct, score_sum = EXCLUDED.score_sum, concept_name = EXCLUDED.concept_name, updated_at = now()",
        [user_id, step["concept_key"], step["concept_name"], after, attempts, correct, score_sum])
    for r in reviews:
        conn.execute(
            "INSERT INTO path_reviews (id, owner_id, goal_id, path_id, position, kind, concept_key, concept_name, tip_id,"
            " chunk_id, minutes, reason, status, attempt_id) VALUES (%s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s)",
            [r["id"], user_id, goal_id, path["id"], position, r["kind"], r["concept_key"], r["concept_name"], r["tip_id"],
             r["chunk_id"], r["minutes"], r["reason"], "info" if r["kind"] == "need_source" else "pending", attempt_id])
        if r["kind"] == "switch_source":
            state.update(active_chunk_id=r["chunk_id"], tried_chunk_ids=[*state["tried_chunk_ids"], r["chunk_id"]],
                         alternative_shown=False)
            lessons._save_state(conn, user_id, path["id"], position, state)
    if mm.is_mastered(after):
        conn.execute("UPDATE path_reviews SET status = 'done', done_at = now() WHERE path_id = %s AND position = %s"
                     " AND status = 'pending'", [path["id"], position])
    if recompute and result["schedule_recomputed"]:
        goals.recompute_schedule(conn, user_id, goal_id)
    return result


def _replay(conn, body):
    row = conn.execute("SELECT question_id, choice, answer, response FROM attempts WHERE client_attempt_id = %s",
                       [body.client_attempt_id]).fetchone()
    if not row:
        return None
    if (str(row["question_id"]), row["choice"], row["answer"]) != (str(body.question_id), body.choice, body.answer):
        raise HTTPException(409, "client_attempt_id này đã dùng cho một lần trả lời khác.")
    response = {**row["response"], "duplicate": True}
    item = conn.execute("SELECT explanation_verified FROM quiz_items WHERE id = %s", [row["question_id"]]).fetchone()
    if not (item and item["explanation_verified"]) and response["result"].get("explanation_verified", True):
        # Phản hồi lưu trước khi có bước kiểm chứng lời giải: chỉ trả căn cứ đã xác minh.
        result = response["result"]
        quotes = [p["quote"]["text"] for p in result.get("points_met", []) + result.get("points_missing", [])] or [result["quote"]["text"]]
        response["result"] = {**result, "explanation": fallback_explanation(quotes), "explanation_verified": False}
    return response


@router.get("/goals/{goal_id}/attempts")
def list_attempts(goal_id: UUID, user_id: CurrentUser):
    with as_user(user_id) as conn:
        goals._goal(conn, goal_id)
        return conn.execute(
            "SELECT id, client_attempt_id, position, question_id, concept_key, chunk_id, choice, answer, correct,"
            " mastery_before, mastery_after, created_at FROM attempts WHERE goal_id = %s ORDER BY created_at",
            [goal_id]).fetchall()


@router.post("/goals/{goal_id}/reviews/{review_id}/done", response_model=Progress)
def complete_review(goal_id: UUID, review_id: UUID, user_id: CurrentUser):
    """Người học xác nhận đã ôn xong: bỏ lượt ôn khỏi phần việc còn lại và tính lại lịch."""
    with as_user(user_id) as conn:
        goals._goal(conn, goal_id, lock=True)
        review = conn.execute("SELECT id, status FROM path_reviews WHERE id = %s AND goal_id = %s",
                              [review_id, goal_id]).fetchone()
        if not review:
            raise HTTPException(404, "Không tìm thấy lượt ôn")
        if review["status"] == "info":
            raise HTTPException(409, "Mục này là thông báo, không phải lượt ôn.")
        if review["status"] == "pending":
            conn.execute("UPDATE path_reviews SET status = 'done', done_at = now() WHERE id = %s", [review_id])
            goals.recompute_schedule(conn, user_id, goal_id)
        return progress_view(conn, goal_id)


def progress_view(conn, goal_id):
    goal = goals._goal(conn, goal_id)
    path = goals._latest_path(conn, goal_id)
    view = {"goal": goals._goal_view(goal), "definitions": DEFINITIONS}
    if not path:
        return {**view, "path_id": None, "path_message": None, "completion": None, "observed": None, "steps": [],
                "upcoming_reviews": [], "adjustments": [], "path_versions": [], "schedule": None,
                "next_action": {"action": "create_path", "position": None,
                                "message": "Chưa có lộ trình. Hãy phân tích tài liệu rồi tạo lộ trình."}}
    steps = goals._steps(conn, path["id"])
    known = _mastery(conn)
    stats = {r["concept_key"]: r for r in conn.execute(
        "SELECT concept_key, count(*) AS attempts, count(*) FILTER (WHERE correct) AS correct, sum(score) AS score,"
        " max(created_at) AS last_at FROM attempts GROUP BY concept_key").fetchall()}
    # Lịch sử gồm cả lộ trình cũ của mục tiêu; phần việc còn lại chỉ lấy từ lộ trình mới nhất.
    adjustments = conn.execute(
        "SELECT id, position, kind, concept_name, minutes, reason, status, created_at, done_at, attempt_id,"
        " path_id = %s AS in_current_path FROM path_reviews WHERE goal_id = %s ORDER BY seq", [path["id"], goal_id]).fetchall()
    reviews = [r for r in adjustments if r["in_current_path"]]
    schedule = _schedule_view(conn, goal_id)
    rows, total_attempts, total_correct, total_score = [], 0, 0, 0.0
    for s in steps:
        p = known.get(s["concept_key"], {}).get("p_known")
        st = stats.get(s["concept_key"])
        attempts, correct, score = (st["attempts"], st["correct"], st["score"]) if st else (0, 0, 0.0)
        total_attempts, total_correct, total_score = total_attempts + attempts, total_correct + correct, total_score + score
        rows.append({
            "position": s["position"], "concept": {"key": s["concept_key"], "name": s["concept_name"]},
            "status": "Chưa làm bài" if not attempts else "Đã nắm" if mm.is_mastered(p) else "Đang học",
            "estimated_mastery": {"value": round(p, 4) if p is not None else None, "label": mm.label(p)},
            "observed": {"attempts": attempts, "correct": correct,
                         "accuracy_percent": round(100 * score / attempts, 1) if attempts else None,
                         "label": None if attempts else "Chưa đủ dữ liệu", "last_attempt_at": st["last_at"] if st else None},
            "pending_reviews": [{"id": r["id"], "kind": r["kind"], "concept_name": r["concept_name"], "minutes": r["minutes"],
                                 "reason": r["reason"]} for r in reviews if r["position"] == s["position"] and r["status"] == "pending"],
            "estimated_minutes": s["estimated_minutes"],
        })
    done = sum(r["status"] == "Đã nắm" for r in rows)
    view.update({
        "path_id": path["id"], "path_message": goals.path_message(path, steps, goal),
        "completion": {"percent": round(100 * done / len(rows), 1) if rows else None, "completed_steps": done,
                       "total_steps": len(rows), "text": f"{done}/{len(rows)} bước"},
        "observed": {"attempts": total_attempts, "correct": total_correct,
                     "accuracy_percent": round(100 * total_score / total_attempts, 1) if total_attempts else None,
                     "label": None if total_attempts else "Chưa đủ dữ liệu"},
        "steps": rows,
        "upcoming_reviews": _upcoming_reviews(conn, path["id"], schedule),
        "adjustments": list(reversed(adjustments)),
        "path_versions": _path_versions(conn, goal_id),
        "next_action": pick_next(steps, {k: r["p_known"] for k, r in known.items()}, set(stats),
                                 [r for r in reviews if r["status"] == "pending"]),
        "schedule": _schedule_summary(schedule, goals.today()),
    })
    return view


def _upcoming_reviews(conn, path_id, schedule):
    """Lượt ôn đang chờ của lộ trình hiện tại, kèm ngày của buổi sớm nhất từ hôm nay có lượt ôn đó. Theo ngày, chưa xếp thì ở cuối."""
    days = {}
    for s in schedule["sessions"] if schedule else []:
        if s["status"] == "planned" and s["date"] >= goals.today():
            for item in s["items"]:
                days.setdefault(item.get("review_id"), s["date"])
    rows = conn.execute(
        "SELECT r.id, r.position, r.kind, r.concept_name, r.minutes, r.reason, c.id AS chunk_id, c.source_id, s.filename, c.location"
        " FROM path_reviews r LEFT JOIN chunks c ON c.id = r.chunk_id LEFT JOIN sources s ON s.id = c.source_id"
        " WHERE r.path_id = %s AND r.status = 'pending' ORDER BY r.seq", [path_id]).fetchall()
    out = [{**{k: r[k] for k in ("id", "position", "kind", "concept_name", "minutes", "reason")}, "date": days.get(str(r["id"])),
            "source": {"chunk_id": r["chunk_id"], "source_id": r["source_id"],
                       "citation": citations.citation(r["filename"], r["location"])} if r["chunk_id"] else None} for r in rows]
    return sorted(out, key=lambda r: r["date"] or date.max)


def _path_versions(conn, goal_id):
    """Các lần dựng lộ trình, mới nhất trước. Lý do chỉ suy từ chủ đề đã lưu; không đủ dữ liệu thì để null."""
    out, before = [], None
    for p in conn.execute("SELECT id, topics, step_count, created_at FROM paths WHERE goal_id = %s ORDER BY created_at",
                          [goal_id]).fetchall():
        added = [t for t in p["topics"] if before and t not in before["topics"]]
        removed = [t for t in before["topics"] if t not in p["topics"]] if before else []
        changes = [*(["thêm " + ", ".join(added)] if added else []), *(["bỏ " + ", ".join(removed)] if removed else [])]
        out.append({"id": p["id"], "created_at": p["created_at"], "step_count": p["step_count"],
                    "added_topics": added, "removed_topics": removed,
                    "reason": "Dựng lộ trình lần đầu cho mục tiêu." if not before
                    else f"Chủ đề của mục tiêu đổi: {'; '.join(changes)}." if changes else None})
        before = p
    return out[::-1]


def _schedule_view(conn, goal_id):
    if not conn.execute("SELECT 1 FROM schedules WHERE goal_id = %s", [goal_id]).fetchone():
        return None
    return goals._schedule_view(conn, goal_id)


def _schedule_summary(view, today):
    if not view:
        return None
    planned = [s for s in view["sessions"] if s["status"] == "planned"]
    upcoming = [s for s in planned if s["date"] >= today]
    completed = sum(s["status"] == "completed" for s in view["sessions"])
    return {"next_session": upcoming[0] if upcoming else None, "total_planned_minutes": view["total_planned_minutes"],
            "deadline_check": {k: view["deadline_check"][k] for k in ("feasible", "shortfall_minutes", "message")},
            "sessions": {"studied": completed or None, "studied_label": None if completed else "Chưa đo", "remaining": len(upcoming),
                         "remaining_minutes": sum(s["minutes"] for s in upcoming), "past": len(planned) - len(upcoming),
                         "missed": sum(s["status"] == "missed" for s in view["sessions"])}}


@router.get("/goals/{goal_id}/progress", response_model=Progress)
def get_progress(goal_id: UUID, user_id: CurrentUser):
    """Dashboard của một mục tiêu, chỉ đọc dữ liệu đã lưu."""
    with as_user(user_id) as conn:
        return progress_view(conn, goal_id)


@router.get("/dashboard", response_model=Dashboard)
def dashboard(user_id: CurrentUser):
    """Tổng quan mọi mục tiêu của người học, chỉ đọc dữ liệu đã lưu."""
    with as_user(user_id) as conn:
        ids = [g["id"] for g in conn.execute("SELECT id FROM goals ORDER BY created_at").fetchall()]
        if not ids:
            return {"goals": [], "message": "Bạn chưa có mục tiêu nào. Hãy tải tài liệu và tạo mục tiêu để bắt đầu.",
                    "definitions": DEFINITIONS}
        views = [progress_view(conn, i) for i in ids]
        return {"goals": [{k: v[k] for k in ("goal", "path_id", "completion", "observed", "next_action", "schedule")} for v in views],
                "message": None, "definitions": DEFINITIONS}
