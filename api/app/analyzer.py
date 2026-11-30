"""Tác vụ nền phân tích đoạn bằng model. Dịch vụ duy nhất giữ OPENAI_API_KEY.

Chỉ chạy khi người học yêu cầu phân tích một đoạn (bảng analysis_jobs). Không tự phân tích hàng loạt.
"""
import logging
import time

import psycopg
from psycopg.types.json import Jsonb

from . import concept_extraction as ce
from . import llm
from .db import act_as, pool

MAX_ATTEMPTS = 3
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


def record_call(owner_id, analysis, call: llm.Call):
    """Ghi lượt gọi trong transaction riêng: worker chết sau đó thì usage và kết quả vẫn còn."""
    with pool.connection() as conn:
        act_as(conn, owner_id)
        return conn.execute(
            "INSERT INTO llm_calls (owner_id, purpose, chunk_id, input_sha256, model, prompt_version, status,"
            " http_status, error_code, response_id, response_model, input_tokens, cached_input_tokens,"
            " output_tokens, reasoning_tokens, total_tokens, usage, output)"
            " VALUES (%(owner)s, 'extract_concepts', %(chunk)s, %(sha)s, %(model)s, %(version)s, %(status)s,"
            " %(http)s, %(code)s, %(rid)s, %(rmodel)s, %(input_tokens)s, %(cached_input_tokens)s,"
            " %(output_tokens)s, %(reasoning_tokens)s, %(total_tokens)s, %(usage)s, %(output)s) RETURNING id",
            {"owner": owner_id, "chunk": analysis["chunk_id"], "sha": analysis["text_sha256"],
             "model": analysis["model"], "version": analysis["prompt_version"], "status": call.status,
             "http": call.http_status, "code": call.error_code, "rid": call.response_id,
             "rmodel": call.response_model, **llm.usage_numbers(call.usage),
             "usage": Jsonb(call.usage) if call.usage is not None else None,
             "output": Jsonb(call.output) if call.status == "ok" else None},
        ).fetchone()["id"]


def analyze(conn, owner_id, analysis, attempts) -> tuple[str, dict]:
    """Trả ("done", {...}), ("error", {...}) hoặc ("retry", {}) cho một yêu cầu phân tích."""
    config = llm.settings()
    if (analysis["model"], analysis["prompt_version"]) != (config.model, ce.cache_version(config.reasoning_effort)):
        return "error", {"error": "Cấu hình model đã đổi sau khi yêu cầu. Hãy yêu cầu phân tích lại."}
    cached = cached_call(conn, analysis["chunk_id"], analysis["text_sha256"], analysis["model"], analysis["prompt_version"])
    if cached:
        return "done", {"call_id": cached["id"], "result": ce.verify(analysis["text"], cached["output"])}
    if not config.api_key:
        return "error", {"error": "Máy chủ chưa cấu hình OPENAI_API_KEY nên chưa phân tích được. Tải và đọc tài liệu vẫn dùng bình thường."}
    if config.max_calls_per_day and calls_last_day(conn) >= config.max_calls_per_day:
        return "error", {"error": f"Đã dùng hết {config.max_calls_per_day} lượt gọi model trong 24 giờ. Hãy thử lại sau."}
    call = llm.create_response(config, ce.request_body(config.model, analysis["text"], config.reasoning_effort))
    call_id = record_call(owner_id, analysis, call)
    tokens = llm.usage_numbers(call.usage)
    log.info("analysis %s: %s, input_tokens=%s output_tokens=%s", analysis["id"], call.status,
             tokens["input_tokens"], tokens["output_tokens"])
    if call.retryable and attempts + 1 < MAX_ATTEMPTS:
        return "retry", {}
    if call.status != "ok":
        return "error", {"error": llm.user_message(call), "call_id": call_id}
    return "done", {"call_id": call_id, "result": ce.verify(analysis["text"], call.output)}


def run_one() -> bool:
    with pool.connection() as conn:
        job = conn.execute(
            "SELECT analysis_id, owner_id, attempts FROM analysis_jobs WHERE not_before <= now()"
            " ORDER BY created_at LIMIT 1 FOR UPDATE SKIP LOCKED"
        ).fetchone()
        if not job:
            return False
        act_as(conn, job["owner_id"])
        analysis = conn.execute(
            "SELECT a.id, a.chunk_id, a.text_sha256, a.model, a.prompt_version, c.text"
            " FROM chunk_analyses a JOIN chunks c ON c.id = a.chunk_id WHERE a.id = %s",
            [job["analysis_id"]],
        ).fetchone()
        if analysis:
            try:
                outcome, data = analyze(conn, job["owner_id"], analysis, job["attempts"])
            except psycopg.OperationalError:
                raise
            except Exception:
                log.exception("analysis %s", analysis["id"])
                outcome, data = "error", {"error": "Lỗi hệ thống khi phân tích. Hãy thử lại."}
            if outcome == "retry":
                conn.execute(
                    "UPDATE analysis_jobs SET attempts = attempts + 1,"
                    " not_before = now() + make_interval(secs => 20 * power(3, attempts)) WHERE analysis_id = %s",
                    [analysis["id"]],
                )
                return True
            conn.execute(
                "UPDATE chunk_analyses SET status = %s, error = %s, result = %s, call_id = %s, finished_at = now()"
                " WHERE id = %s",
                [outcome, data.get("error"), Jsonb(data["result"]) if "result" in data else None,
                 data.get("call_id"), analysis["id"]],
            )
        conn.execute("DELETE FROM analysis_jobs WHERE analysis_id = %s", [job["analysis_id"]])
        return True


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
            log.exception("analysis job failed, will retry")
            worked = False
        if not worked:
            time.sleep(1)


if __name__ == "__main__":
    main()
