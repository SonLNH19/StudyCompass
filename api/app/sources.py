import os
from urllib.parse import quote
from uuid import UUID

from fastapi import APIRouter, HTTPException, Response, UploadFile

from .auth import CurrentUser
from .db import as_user

MAX_FILE_BYTES = 20 * 1024 * 1024

MEDIA_TYPES = {
    ".md": "text/markdown; charset=utf-8",
    ".markdown": "text/markdown; charset=utf-8",
    ".pdf": "application/pdf",
    ".docx": "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    ".pptx": "application/vnd.openxmlformats-officedocument.presentationml.presentation",
    ".png": "image/png",
    ".jpg": "image/jpeg",
    ".jpeg": "image/jpeg",
    ".webp": "image/webp",
}

SOURCE_COLUMNS = "id, filename, status, error, warning, created_at"

# Đoạn luôn đi kèm nguồn, để nơi nào hiển thị đoạn cũng trích dẫn được.
CHUNKS = (
    "SELECT c.id, c.source_id, s.filename, c.position, c.text, c.location"
    " FROM chunks c JOIN sources s ON s.id = c.source_id"
)

router = APIRouter(tags=["sources"])


@router.post("/sources", status_code=202)
def upload(file: UploadFile, user_id: CurrentUser):
    name = "".join(c for c in file.filename if c.isprintable())[-255:]
    if _extension(name) not in MEDIA_TYPES:
        raise HTTPException(415, f"Chỉ nhận file {', '.join(MEDIA_TYPES)}")
    content = file.file.read(MAX_FILE_BYTES + 1)
    if len(content) > MAX_FILE_BYTES:
        raise HTTPException(413, "File vượt quá 20 MB")
    with as_user(user_id) as conn:
        # shortcut: file nằm trong PostgreSQL để dùng chung RLS, chuyển sang kho file khi giới hạn vượt vài chục MB
        source = conn.execute(
            "INSERT INTO sources (owner_id, filename, content) VALUES (%s, %s, %s)"
            f" RETURNING {SOURCE_COLUMNS}",
            [user_id, name, content],
        ).fetchone()
        conn.execute("INSERT INTO jobs (source_id, owner_id) VALUES (%s, %s)", [source["id"], user_id])
    return source


@router.get("/sources")
def list_sources(user_id: CurrentUser):
    with as_user(user_id) as conn:
        return conn.execute(
            f"SELECT {SOURCE_COLUMNS} FROM sources ORDER BY created_at"
        ).fetchall()


@router.get("/sources/{source_id}")
def get_source(source_id: UUID, user_id: CurrentUser):
    with as_user(user_id) as conn:
        return _source(conn, source_id)


@router.post("/sources/{source_id}/reprocess", status_code=202)
def reprocess(source_id: UUID, user_id: CurrentUser):
    with as_user(user_id) as conn:
        _source(conn, source_id)
        queued = conn.execute(
            "INSERT INTO jobs (source_id, owner_id) VALUES (%s, %s) ON CONFLICT DO NOTHING RETURNING 1",
            [source_id, user_id],
        ).fetchone()
        # Chỉ đổi trạng thái khi vừa xếp được tác vụ; nếu không, worker có thể đã xong và không ai đổi lại.
        if queued:
            conn.execute(
                "UPDATE sources SET status = 'processing', error = NULL, warning = NULL WHERE id = %s",
                [source_id],
            )
        return _source(conn, source_id)


@router.get("/sources/{source_id}/file")
def get_file(source_id: UUID, user_id: CurrentUser):
    with as_user(user_id) as conn:
        source = _source(conn, source_id, ", content")
    return Response(
        source["content"],
        media_type=MEDIA_TYPES[_extension(source["filename"])],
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
            f"{CHUNKS} WHERE c.source_id = %s ORDER BY c.position", [source_id]
        ).fetchall()
    return source


@router.get("/chunks/{chunk_id}")
def get_chunk(chunk_id: UUID, user_id: CurrentUser):
    with as_user(user_id) as conn:
        chunk = conn.execute(f"{CHUNKS} WHERE c.id = %s", [chunk_id]).fetchone()
    if not chunk:
        raise HTTPException(404, "Không tìm thấy đoạn")
    return chunk


def _extension(filename: str) -> str:
    return os.path.splitext(filename)[1].lower()


def _source(conn, source_id: UUID, extra_columns: str = "") -> dict:
    source = conn.execute(
        f"SELECT {SOURCE_COLUMNS}{extra_columns} FROM sources WHERE id = %s",
        [source_id],
    ).fetchone()
    if not source:
        raise HTTPException(404, "Không tìm thấy nguồn")
    return source
