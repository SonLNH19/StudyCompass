"""Phân tích một đoạn theo yêu cầu, xem khái niệm cạnh câu trích, đồ thị khái niệm và lượng token đã dùng."""
from uuid import UUID

from fastapi import APIRouter, HTTPException, Response

from . import concept_extraction as ce
from . import concept_graph as cg
from . import llm
from .analyzer import calls_last_day, cached_call
from .auth import CurrentUser
from .db import as_user
from .sources import CHUNKS

router = APIRouter(tags=["concepts"])

ANALYSIS_COLUMNS = (
    "a.id, a.chunk_id, a.status, a.error, a.model, a.prompt_version, a.result, a.requested_at, a.finished_at,"
    " a.call_id, l.input_tokens, l.cached_input_tokens, l.output_tokens, l.reasoning_tokens, l.total_tokens,"
    " l.response_id, l.created_at AS called_at"
)


def _analysis(conn, analysis_id):
    row = conn.execute(
        f"SELECT {ANALYSIS_COLUMNS} FROM chunk_analyses a LEFT JOIN llm_calls l ON l.id = a.call_id WHERE a.id = %s",
        [analysis_id],
    ).fetchone()
    chunk = conn.execute(f"{CHUNKS} WHERE c.id = %s", [row["chunk_id"]]).fetchone()
    result = row.pop("result") or {"concepts": [], "rejected": []}
    usage = {k: row.pop(k) for k in ("input_tokens", "cached_input_tokens", "output_tokens", "reasoning_tokens",
                                     "total_tokens", "response_id", "called_at")}
    return {**row, "chunk": chunk, "concepts": result["concepts"], "rejected": result["rejected"],
            "usage": usage if row["call_id"] else None}


@router.post("/chunks/{chunk_id}/analysis")
def request_analysis(chunk_id: UUID, user_id: CurrentUser, response: Response):
    """Yêu cầu trích khái niệm của một đoạn. Kết quả đã có cho cùng nội dung, model và lời nhắc được trả ngay, không gọi model."""
    config = llm.settings()
    if not config.model:
        raise HTTPException(503, "Máy chủ chưa cấu hình OPENAI_MODEL.")
    version = ce.cache_version(config.reasoning_effort)
    with as_user(user_id) as conn:
        chunk = conn.execute("SELECT id, text FROM chunks WHERE id = %s", [chunk_id]).fetchone()
        if not chunk:
            raise HTTPException(404, "Không tìm thấy đoạn")
        if len(chunk["text"]) > ce.MAX_INPUT_CHARS:
            raise HTTPException(422, f"Đoạn dài {len(chunk['text'])} ký tự, vượt giới hạn {ce.MAX_INPUT_CHARS} ký tự cho một lần phân tích.")
        sha = ce.text_sha256(chunk["text"])
        existing = conn.execute(
            "SELECT id, status FROM chunk_analyses WHERE chunk_id = %s AND text_sha256 = %s AND model = %s"
            " AND prompt_version = %s FOR UPDATE",
            [chunk_id, sha, config.model, version],
        ).fetchone()
        if existing and existing["status"] in ("done", "queued"):
            response.status_code = 200 if existing["status"] == "done" else 202
            return _analysis(conn, existing["id"])
        if (config.max_calls_per_day and not cached_call(conn, chunk_id, sha, config.model, version)
                and calls_last_day(conn) >= config.max_calls_per_day):
            raise HTTPException(429, f"Đã dùng hết {config.max_calls_per_day} lượt gọi model trong 24 giờ.")
        if existing:
            analysis_id = existing["id"]
            conn.execute(
                "UPDATE chunk_analyses SET status = 'queued', error = NULL, requested_at = now(), finished_at = NULL"
                " WHERE id = %s", [analysis_id])
        else:
            inserted = conn.execute(
                "INSERT INTO chunk_analyses (owner_id, chunk_id, text_sha256, model, prompt_version, status)"
                " VALUES (%s, %s, %s, %s, %s, 'queued') ON CONFLICT DO NOTHING RETURNING id",
                [user_id, chunk_id, sha, config.model, version],
            ).fetchone()
            if not inserted:
                # Một yêu cầu khác cho cùng đoạn vừa tạo xong: dùng chung.
                conn.rollback()
                return request_analysis(chunk_id, user_id, response)
            analysis_id = inserted["id"]
        conn.execute("INSERT INTO analysis_jobs (analysis_id, owner_id) VALUES (%s, %s) ON CONFLICT DO NOTHING",
                     [analysis_id, user_id])
        response.status_code = 202
        return _analysis(conn, analysis_id)


@router.get("/chunks/{chunk_id}/analysis")
def get_analysis(chunk_id: UUID, user_id: CurrentUser):
    """Lần phân tích gần nhất của đoạn: từng khái niệm kèm câu trích làm căn cứ và vị trí của câu trong đoạn."""
    with as_user(user_id) as conn:
        row = conn.execute(
            "SELECT id FROM chunk_analyses WHERE chunk_id = %s ORDER BY requested_at DESC LIMIT 1", [chunk_id]
        ).fetchone()
        if not row:
            raise HTTPException(404, "Đoạn này chưa được yêu cầu phân tích")
        return _analysis(conn, row["id"])


def load_analyses(conn) -> list[dict]:
    """Kết quả phân tích mới nhất của mỗi đoạn, theo thứ tự tài liệu (nguồn tải trước, đoạn đứng trước)."""
    rows = conn.execute(
        "SELECT DISTINCT ON (a.chunk_id) a.chunk_id, a.result, c.text, c.location, c.position, c.source_id,"
        " s.filename, s.created_at FROM chunk_analyses a JOIN chunks c ON c.id = a.chunk_id"
        " JOIN sources s ON s.id = c.source_id WHERE a.status = 'done'"
        " ORDER BY a.chunk_id, a.finished_at DESC"
    ).fetchall()
    rows.sort(key=lambda r: (r["created_at"], str(r["source_id"]), r["position"]))
    return [{"chunk": {"id": str(r["chunk_id"]), "source_id": str(r["source_id"]), "filename": r["filename"],
                       "rank": rank, "text": r["text"], "location": r["location"]},
             "concepts": r["result"]["concepts"]} for rank, r in enumerate(rows)]


def graph_view(graph: dict) -> dict:
    concepts = graph["concepts"]
    return {
        "concepts": [concepts[k] for k in graph["order"]],
        "edges": [{**e, "from_name": concepts[e["from"]]["name"], "to_name": concepts[e["to"]]["name"]}
                  for e in graph["edges"]],
        "removed_edges": [{**e, "from_name": concepts[e["from"]]["name"], "to_name": concepts[e["to"]]["name"]}
                          for e in graph["removed_edges"]],
        "unresolved": graph["unresolved"],
    }


@router.get("/concepts")
def get_concepts(user_id: CurrentUser):
    """Khái niệm đã gộp tên đồng nghĩa và cạnh tiên quyết A → B (A học trước B) kèm độ tin cậy, từ các đoạn đã phân tích."""
    with as_user(user_id) as conn:
        return graph_view(cg.build_graph(load_analyses(conn)))


@router.get("/llm/usage")
def get_usage(user_id: CurrentUser):
    """Token đã dùng theo từng lượt gọi model, lấy từ usage do OpenAI trả về."""
    config = llm.settings()
    with as_user(user_id) as conn:
        calls = conn.execute(
            "SELECT id, created_at, purpose, chunk_id, model, response_model, prompt_version, status, http_status,"
            " error_code, response_id, input_tokens, cached_input_tokens, output_tokens, reasoning_tokens, total_tokens"
            " FROM llm_calls ORDER BY created_at DESC LIMIT 200"
        ).fetchall()
        totals = conn.execute(
            "SELECT model, count(*) AS calls, count(usage) AS calls_with_usage, sum(input_tokens) AS input_tokens,"
            " sum(cached_input_tokens) AS cached_input_tokens, sum(output_tokens) AS output_tokens,"
            " sum(reasoning_tokens) AS reasoning_tokens, sum(total_tokens) AS total_tokens"
            " FROM llm_calls GROUP BY model ORDER BY model"
        ).fetchall()
        recent = calls_last_day(conn)
    return {"totals_by_model": totals, "calls": calls, "calls_last_24h": recent,
            "max_calls_per_day": config.max_calls_per_day or None}
