import base64
import os
from datetime import datetime
from typing import Literal, TypedDict
from urllib.parse import quote
from uuid import UUID

from fastapi import APIRouter, HTTPException, Response, UploadFile
from pydantic import BaseModel, Field

from . import fetcher
from .research import filename
from .auth import CurrentUser
from .citations import with_citations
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

SOURCE_COLUMNS = "id, filename, status, error, warning, url, created_at"

# Đoạn luôn đi kèm nguồn, để nơi nào hiển thị đoạn cũng trích dẫn được.
CHUNKS = (
    "SELECT c.id, c.source_id, s.filename, c.position, c.text, c.location"
    " FROM chunks c JOIN sources s ON s.id = c.source_id"
)

router = APIRouter(tags=["sources"])


# TypedDict chứ không phải BaseModel: trường bộ đọc không xác định được phải vắng mặt, không thành null.
class Location(TypedDict, total=False):
    page: int
    slide: int
    notes: bool
    heading_path: list[str]
    paragraph: int
    paragraph_end: int
    line_start: int
    line_end: int
    box: list[int]
    ocr_confidence: int


class Chunk(TypedDict):
    id: UUID
    source_id: UUID
    filename: str
    position: int
    text: str
    location: Location
    citation: str


class Source(TypedDict):
    id: UUID
    filename: str
    status: Literal["processing", "done", "error"]
    error: str | None
    warning: str | None
    url: str | None  # link gốc của trang (tự research tìm được hoặc người học dán); None với file tải lên
    created_at: datetime


class SourceChunks(Source):
    chunks: list[Chunk]


# x-upload: giao diện lấy giới hạn từ OpenAPI để kiểm tra trước khi gửi.
@router.post("/sources", status_code=202, response_model=Source,
             openapi_extra={"x-upload": {"extensions": list(MEDIA_TYPES), "max_bytes": MAX_FILE_BYTES}})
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


class SourceUrl(BaseModel):
    url: str = Field(min_length=1, max_length=fetcher.MAX_URL_CHARS, description="Link trang web hoặc file PDF")


def _same_url(conn, url):
    if conn.execute("SELECT 1 FROM sources WHERE url = %s", [url]).fetchone():
        raise HTTPException(409, "Bạn đã thêm tài liệu từ link này rồi.")


@router.post("/sources/url", status_code=202, response_model=Source)
def from_url(body: SourceUrl, user_id: CurrentUser):
    """Tải một trang web hoặc PDF từ link người học dán, lưu thành nguồn rồi đọc như file tải lên.
    Bộ tải kiểm tra địa chỉ ở mỗi lần chuyển hướng và giới hạn thời gian, dung lượng (app/fetcher.py)."""
    url = body.url.strip()
    try:
        fetcher.check_url(url)
    except fetcher.FetchError as e:
        raise HTTPException(422, f"Link không dùng được: {e}.")
    with as_user(user_id) as conn:
        _same_url(conn, url)
    # Ngoài transaction: tải trang mất tới vài chục giây.
    result = fetcher.request(url)
    if "error" in result:
        raise HTTPException(422, f"Không lấy được tài liệu từ link này: {result['error']}.")
    with as_user(user_id) as conn:
        _same_url(conn, result["url"])
        source = conn.execute(
            "INSERT INTO sources (owner_id, filename, content, url) VALUES (%s, %s, %s, %s)"
            f" RETURNING {SOURCE_COLUMNS}",
            [user_id, filename(result.get("title", ""), result["url"], result["kind"]),
             base64.b64decode(result["body_b64"]), result["url"]],
        ).fetchone()
        conn.execute("INSERT INTO jobs (source_id, owner_id) VALUES (%s, %s)", [source["id"], user_id])
    return source


@router.get("/sources", response_model=list[Source])
def list_sources(user_id: CurrentUser):
    with as_user(user_id) as conn:
        return conn.execute(
            f"SELECT {SOURCE_COLUMNS} FROM sources ORDER BY created_at"
        ).fetchall()


@router.get("/sources/{source_id}", response_model=Source)
def get_source(source_id: UUID, user_id: CurrentUser):
    with as_user(user_id) as conn:
        return _source(conn, source_id)


@router.post("/sources/{source_id}/reprocess", status_code=202, response_model=Source)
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


@router.delete("/sources/{source_id}", status_code=204)
def delete_source(source_id: UUID, user_id: CurrentUser):
    """Loại một nguồn: xóa file gốc, đoạn, kết quả phân tích, bài học và bước lộ trình dùng nó. Lộ trình có bước
    bị mất được báo là cũ để người học dựng lại."""
    with as_user(user_id) as conn:
        _source(conn, source_id)
        # Chờ worker đọc xong nếu đang đọc (worker khóa hàng tác vụ), để không ghi đoạn vào nguồn vừa xóa.
        conn.execute("SELECT 1 FROM jobs WHERE source_id = %s FOR UPDATE", [source_id])
        conn.execute("DELETE FROM sources WHERE id = %s", [source_id])
    return Response(status_code=204)


@router.get("/sources/{source_id}/file")
def get_file(source_id: UUID, user_id: CurrentUser):
    with as_user(user_id) as conn:
        source = _source(conn, source_id, ", content")
    return Response(
        source["content"],
        media_type=MEDIA_TYPES.get(_extension(source["filename"]), "text/plain; charset=utf-8"),
        headers={
            "Content-Disposition": f"attachment; filename*=UTF-8''{quote(source['filename'], safe='')}",
            "X-Content-Type-Options": "nosniff",
        },
    )


@router.get("/sources/{source_id}/chunks", response_model=SourceChunks)
def get_chunks(source_id: UUID, user_id: CurrentUser):
    with as_user(user_id) as conn:
        source = _source(conn, source_id)
        source["chunks"] = conn.execute(
            f"{CHUNKS} WHERE c.source_id = %s ORDER BY c.position", [source_id]
        ).fetchall()
    return with_citations(source)


@router.get("/chunks/{chunk_id}", response_model=Chunk)
def get_chunk(chunk_id: UUID, user_id: CurrentUser):
    with as_user(user_id) as conn:
        chunk = conn.execute(f"{CHUNKS} WHERE c.id = %s", [chunk_id]).fetchone()
    if not chunk:
        raise HTTPException(404, "Không tìm thấy đoạn")
    return with_citations(chunk)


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
