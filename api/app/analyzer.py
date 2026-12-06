"""Tác vụ nền gọi model. Dịch vụ duy nhất giữ OPENAI_API_KEY.

Chỉ chạy khi người học yêu cầu: phân tích một đoạn (analysis_jobs, mốc 3), tạo mẹo và quiz cho một
bước học (lesson_jobs, mốc 5), hoặc tự research cho một mục tiêu (research_jobs; tìm trang, rồi trích khái niệm
tối đa research.MAX_ANALYSES đoạn trong giới hạn lượt gọi). Mọi lượt gọi được ghi vào llm_calls với usage
do API trả về; lượt gọi đã thành công được dùng lại cho cùng đầu vào, model và phiên bản lời nhắc.
"""
import logging
import time

import psycopg
from psycopg.types.json import Jsonb

from . import concept_extraction as ce
from . import lesson_generation as lg
from . import llm, research
from .db import act_as, pool

MAX_ATTEMPTS = 3
NO_KEY = "Máy chủ chưa cấu hình OPENAI_API_KEY nên chưa gọi được model. Tải và đọc tài liệu vẫn dùng bình thường."
log = logging.getLogger("analyzer")


def cached_call(conn, chunk_id, sha, model, version):
    return conn.execute(
        "SELECT id, output FROM llm_calls WHERE chunk_id = %s AND input_sha256 = %s AND model = %s"
        " AND prompt_version = %s AND status = 'ok' ORDER BY created_at DESC LIMIT 1",
        [chunk_id, sha, model, version],
    ).fetchone()


def calls_last_day(conn) -> int:
    return conn.execute(
        "SELECT count(*) AS n FROM llm_calls WHERE created_at > now() - interval '1 day'"
    ).fetchone()["n"]


def record_call(owner_id, purpose, chunk_id, sha, model, version, call: llm.Call):
    """Ghi lượt gọi trong transaction riêng: worker chết sau đó thì usage và kết quả vẫn còn."""
    with pool.connection() as conn:
        act_as(conn, owner_id)
        return conn.execute(
            "INSERT INTO llm_calls (owner_id, purpose, chunk_id, input_sha256, model, prompt_version, status,"
            " http_status, error_code, response_id, response_model, input_tokens, cached_input_tokens,"
            " output_tokens, reasoning_tokens, total_tokens, usage, output)"
            " VALUES (%(owner)s, %(purpose)s, %(chunk)s, %(sha)s, %(model)s, %(version)s, %(status)s,"
            " %(http)s, %(code)s, %(rid)s, %(rmodel)s, %(input_tokens)s, %(cached_input_tokens)s,"
            " %(output_tokens)s, %(reasoning_tokens)s, %(total_tokens)s, %(usage)s, %(output)s) RETURNING id",
            {"owner": owner_id, "purpose": purpose, "chunk": chunk_id, "sha": sha, "model": model, "version": version,
             "status": call.status, "http": call.http_status, "code": call.error_code, "rid": call.response_id,
             "rmodel": call.response_model, **llm.usage_numbers(call.usage),
             "usage": Jsonb(call.usage) if call.usage is not None else None,
             "output": Jsonb(call.output) if call.status == "ok" else None},
        ).fetchone()["id"]


def call_model(conn, owner_id, purpose, chunk_id, sha, version, body, attempts):
    """Trả ("done", call_id, output), ("error", thông báo, call_id) hoặc ("retry", None, None)."""
    config = llm.settings()
    cached = cached_call(conn, chunk_id, sha, config.model, version)
    if cached:
        return "done", cached["id"], cached["output"]
    if not config.api_key:
        return "error", NO_KEY, None
    if config.max_calls_per_day and calls_last_day(conn) >= config.max_calls_per_day:
        return "error", f"Đã dùng hết {config.max_calls_per_day} lượt gọi model trong 24 giờ. Hãy thử lại sau.", None
    call = llm.create_response(config, body)
    call_id = record_call(owner_id, purpose, chunk_id, sha, config.model, version, call)
    tokens = llm.usage_numbers(call.usage)
    log.info("%s chunk=%s: %s, input_tokens=%s output_tokens=%s", purpose, chunk_id, call.status,
             tokens["input_tokens"], tokens["output_tokens"])
    if call.retryable and attempts + 1 < MAX_ATTEMPTS:
        return "retry", None, None
    if call.status != "ok":
        return "error", llm.user_message(call), call_id
    return "done", call_id, call.output


def analyze(conn, owner_id, analysis, attempts) -> tuple[str, dict]:
    """Trích khái niệm của một đoạn (mốc 3)."""
    config = llm.settings()
    if (analysis["model"], analysis["prompt_version"]) != (config.model, ce.cache_version(config.reasoning_effort)):
        return "error", {"error": "Cấu hình model đã đổi sau khi yêu cầu. Hãy yêu cầu phân tích lại."}
    outcome, first, second = call_model(
        conn, owner_id, "extract_concepts", analysis["chunk_id"], analysis["text_sha256"], analysis["prompt_version"],
        ce.request_body(config.model, analysis["text"], config.reasoning_effort), attempts)
    if outcome == "done":
        return "done", {"call_id": first, "result": ce.verify(analysis["text"], second)}
    return outcome, {"error": first, "call_id": second}


def build_lesson(conn, owner_id, lesson, attempts) -> tuple[str, dict]:
    """Sinh mẹo và quiz (lượt gọi 1), kiểm tra tại máy chủ, rồi để model kiểm chứng từ câu trích (lượt gọi 2)."""
    config = llm.settings()
    effort = config.reasoning_effort
    if (lesson["model"], lesson["prompt_version"]) != (config.model, lg.cache_version(lg.LESSON_VERSION, effort)):
        return "error", {"error": "Cấu hình model đã đổi sau khi yêu cầu. Hãy yêu cầu tạo lại."}
    context = lesson["context"]
    text = lg.lesson_input(context["concept"], lesson["text"], context["related"])
    outcome, value, call_id = call_model(conn, owner_id, "lesson", lesson["chunk_id"], lg.sha256(text),
                                         lesson["prompt_version"], lg.lesson_body(config.model, text, effort), attempts)
    if outcome != "done":
        return outcome, {"error": value, "generate_call_id": call_id}
    generate_id, output = value, call_id
    chunk_ids = [r["chunk_id"] for r in context["related"]]
    related_texts = {str(r["id"]): r["text"] for r in conn.execute(
        "SELECT id, text FROM chunks WHERE id = ANY(%s::uuid[])", [chunk_ids]).fetchall()} if chunk_ids else {}
    checked = lg.check_generation(output, context["concept"], lesson["text"], context["related"], related_texts)
    items, verify_id, verdicts = lg.verify_items(checked), None, {"items": []}
    if items:
        vtext = lg.verify_input(items)
        outcome, value, call_id = call_model(conn, owner_id, "verify", lesson["chunk_id"], lg.sha256(vtext),
                                             lg.cache_version(lg.VERIFY_VERSION, effort),
                                             lg.verify_body(config.model, vtext, effort), attempts)
        if outcome != "done":
            return outcome, {"error": value, "generate_call_id": generate_id, "verify_call_id": call_id}
        verify_id, verdicts = value, call_id
    return "done", {"final": lg.apply_verdicts(checked, verdicts), "generate_call_id": generate_id, "verify_call_id": verify_id}


def save_lesson(conn, owner_id, lesson, final):
    conn.execute("DELETE FROM tips WHERE lesson_id = %s", [lesson["id"]])
    conn.execute("DELETE FROM quiz_items WHERE lesson_id = %s", [lesson["id"]])
    rows, has_opening = [], False
    for t in final["tips"]:
        role = "opening" if t["role"] == "opening" and not has_opening else "alternative"
        has_opening |= role == "opening"
        rows.append((role, t["kind"], t["text"], Jsonb(t["quote"]), t["holds"] or None, t["breaks"] or None,
                     Jsonb(t["mnemonic"]) if t["mnemonic"] else None, None, None, None, None))
    for c in final["confusions"]:
        rows.append(("distinction", "distinction", c["text"], Jsonb(c["quote"]), None, None, None,
                     c["other_key"], c["other_name"], c["other_chunk_id"], Jsonb(c["other_quote"])))
    with conn.cursor() as cur:
        cur.executemany(
            "INSERT INTO tips (owner_id, lesson_id, role, kind, text, quote, holds, breaks, mnemonic, other_concept_key,"
            " other_concept_name, other_chunk_id, other_quote, position) VALUES"
            " (%s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s)",
            [(owner_id, lesson["id"], *r, i) for i, r in enumerate(rows, 1)])
        cur.executemany(
            "INSERT INTO quiz_items (owner_id, lesson_id, position, kind, question, options, answer_index, answer_text,"
            " quote, explanation, explanation_verified, distractors, rubric)"
            " VALUES (%s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s)",
            [(owner_id, lesson["id"], i, q["kind"], q["question"], q["options"], q["answer_index"], q["answer_text"],
              Jsonb(q["quote"]), q["explanation"], q["explanation_verified"], Jsonb(q["distractors"]), Jsonb(q["rubric"]))
             for i, q in enumerate(final["questions"], 1)])
    return {"sufficient": final["sufficient"], "insufficient_reason": final["insufficient_reason"],
            "practice": final["practice"], "quiz": lg.quiz_status(final, lesson["concept_name"]),
            "formula_examples": final["formula_examples"],
            "rejected": [{"type": r["type"], "reason": r["reason"],
                          "summary": (r["item"].get("point") or r["item"].get("question") or r["item"].get("text")
                                      or r["item"].get("example")
                                      or r["item"].get("other_concept"))
                          if isinstance(r["item"], dict) else None} for r in final["rejected"]]}


def _run_job(conn, table, key, select, process, finish):
    job = conn.execute(
        f"SELECT {key}, owner_id, attempts FROM {table} WHERE not_before <= now()"
        " ORDER BY created_at LIMIT 1 FOR UPDATE SKIP LOCKED"
    ).fetchone()
    if not job:
        return False
    act_as(conn, job["owner_id"])
    row = conn.execute(select, [job[key]]).fetchone()
    if row:
        try:
            outcome, data = process(conn, job["owner_id"], row, job["attempts"])
        except psycopg.OperationalError:
            raise
        except Exception:
            log.exception("%s %s", table, row["id"])
            outcome, data = "error", {"error": "Lỗi hệ thống khi gọi model. Hãy thử lại."}
        if outcome == "retry":
            conn.execute(
                f"UPDATE {table} SET attempts = attempts + 1,"
                f" not_before = now() + make_interval(secs => 20 * power(3, attempts)) WHERE {key} = %s", [row["id"]])
            return True
        finish(conn, job["owner_id"], row, outcome, data)
    conn.execute(f"DELETE FROM {table} WHERE {key} = %s", [job[key]])
    return True


def _finish_analysis(conn, owner_id, analysis, outcome, data):
    conn.execute(
        "UPDATE chunk_analyses SET status = %s, error = %s, result = %s, call_id = %s, finished_at = now() WHERE id = %s",
        [outcome, data.get("error"), Jsonb(data["result"]) if "result" in data else None, data.get("call_id"), analysis["id"]])


def _finish_lesson(conn, owner_id, lesson, outcome, data):
    result = save_lesson(conn, owner_id, lesson, data["final"]) if outcome == "done" else None
    conn.execute(
        "UPDATE lessons SET status = %s, error = %s, result = %s, generate_call_id = %s, verify_call_id = %s,"
        " finished_at = now() WHERE id = %s",
        [outcome, data.get("error"), Jsonb(result) if result else None, data.get("generate_call_id"),
         data.get("verify_call_id"), lesson["id"]])


def run_one() -> bool:
    from . import topic_suggestions as ts  # import trong hàm: topic_suggestions import analysis_api, mà nó import module này
    # Đầu tiên: người học đang chờ gợi ý ở form mục tiêu.
    with pool.connection() as conn:
        if _run_job(conn, "topic_suggestion_jobs", "suggestion_id", "SELECT id, input FROM topic_suggestions WHERE id = %s",
                    lambda c, owner, row, attempts: ts.process(c, owner, row, attempts, call_model), ts.finish):
            return True
    # Trước research: research chờ các lượt trích khái niệm mà nó vừa xếp.
    with pool.connection() as conn:
        if _run_job(conn, "analysis_jobs", "analysis_id",
                    "SELECT a.id, a.chunk_id, a.text_sha256, a.model, a.prompt_version, c.text"
                    " FROM chunk_analyses a JOIN chunks c ON c.id = a.chunk_id WHERE a.id = %s",
                    analyze, _finish_analysis):
            return True
    with pool.connection() as conn:
        if _run_job(conn, "lesson_jobs", "lesson_id",
                        "SELECT l.id, l.chunk_id, l.concept_key, l.concept_name, l.model, l.prompt_version, l.context, c.text"
                        " FROM lessons l JOIN chunks c ON c.id = l.chunk_id WHERE l.id = %s",
                        build_lesson, _finish_lesson):
            return True
    with pool.connection() as conn:
        return research.run_one(conn, call_model)


def main():
    logging.basicConfig(level=logging.INFO)
    config = llm.settings()
    # Chỉ ghi việc có khóa hay không, không ghi khóa.
    log.info("model=%s reasoning_effort=%s api_key=%s", config.model or "(chưa đặt)",
             config.reasoning_effort or "(mặc định)", "có" if config.api_key else "không có")
    pool.open(wait=True)
    while True:
        try:
            worked = run_one()
        except Exception:
            log.exception("job failed, will retry")
            worked = False
        if not worked:
            time.sleep(1)


if __name__ == "__main__":
    main()
