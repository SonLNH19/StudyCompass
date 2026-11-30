from urllib.parse import quote
from uuid import UUID

from fastapi import APIRouter, HTTPException, Response, UploadFile

from .auth import CurrentUser
from .db import as_user

MAX_FILE_BYTES = 5 * 1024 * 1024

router = APIRouter(tags=["sources"])


@router.post("/sources", status_code=202)
def upload(file: UploadFile, user_id: CurrentUser):
    name = "".join(c for c in file.filename if c.isprintable())[-255:]
    if not name.lower().endswith((".md", ".markdown")):
        raise HTTPException(415, "Chỉ nhận file Markdown (.md, .markdown)")
    content = file.file.read(MAX_FILE_BYTES + 1)
    if len(content) > MAX_FILE_BYTES:
        raise HTTPException(413, "File vượt quá 5 MB")
    with as_user(user_id) as conn:
        # shortcut: file nằm trong PostgreSQL để dùng chung RLS, chuyển sang kho file khi giới hạn vượt vài chục MB
        source = conn.execute(
            "INSERT INTO sources (owner_id, filename, content) VALUES (%s, %s, %s)"
            " RETURNING id, filename, status, error, created_at",
            [user_id, name, content],
        ).fetchone()
        conn.execute("INSERT INTO jobs (source_id, owner_id) VALUES (%s, %s)", [source["id"], user_id])
    return source


@router.get("/sources")
def list_sources(user_id: CurrentUser):
    with as_user(user_id) as conn:
        return conn.execute(
            "SELECT id, filename, status, error, created_at FROM sources ORDER BY created_at"
        ).fetchall()


@router.get("/sources/{source_id}")
def get_source(source_id: UUID, user_id: CurrentUser):
    with as_user(user_id) as conn:
        return _source(conn, source_id)


@router.get("/sources/{source_id}/file")
def get_file(source_id: UUID, user_id: CurrentUser):
    with as_user(user_id) as conn:
        source = _source(conn, source_id, ", content")
    return Response(
        source["content"],
        media_type="text/markdown; charset=utf-8",
        headers={
            "Content-Disposition": f"attachment; filename*=UTF-8''{quote(source['filename'], safe='')}",
            "X-Content-Type-Options": "nosniff",
        },
    )


@router.get("/sources/{source_id}/chunks")
def get_chunks(source_id: UUID, user_id: CurrentUser):
    with as_user(user_id) as conn:
        source = _source(conn, source_id)
        source["chunks"] = conn.execute(
            "SELECT id, position, text, location FROM chunks WHERE source_id = %s ORDER BY position",
            [source_id],
        ).fetchall()
    return source


@router.get("/chunks/{chunk_id}")
def get_chunk(chunk_id: UUID, user_id: CurrentUser):
    with as_user(user_id) as conn:
        chunk = conn.execute(
            "SELECT id, source_id, position, text, location FROM chunks WHERE id = %s", [chunk_id]
        ).fetchone()
    if not chunk:
        raise HTTPException(404, "Không tìm thấy đoạn")
    return chunk


def _source(conn, source_id: UUID, extra_columns: str = "") -> dict:
    source = conn.execute(
        f"SELECT id, filename, status, error, created_at{extra_columns} FROM sources WHERE id = %s",
        [source_id],
    ).fetchone()
    if not source:
        raise HTTPException(404, "Không tìm thấy nguồn")
    return source
