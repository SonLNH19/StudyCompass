import json
import logging
import os
import socket
import time

import psycopg
from psycopg.types.json import Jsonb

from .db import act_as, pool
from .reader_server import READ_TIMEOUT, SOCKET
from .readers import MAX_OUTPUT_BYTES, ReadError

MAX_READER_CRASHES = 3

log = logging.getLogger("worker")


class ReaderDown(Exception):
    """Bộ đọc chưa sẵn sàng: lỗi của hệ thống, không phải của file."""


class ReaderCrashed(Exception):
    """Bộ đọc chết khi đang đọc: có thể do file."""


def read_isolated(filename: str, content: bytes) -> dict:
    extension = os.path.splitext(filename)[1].lower()
    with socket.socket(socket.AF_UNIX) as s:
        try:
            s.connect(SOCKET)
        except OSError as e:
            raise ReaderDown from e
        s.settimeout(READ_TIMEOUT + 30)
        try:
            s.sendall(extension.encode() + b"\n" + content)
            s.shutdown(socket.SHUT_WR)
            output = bytearray()
            while len(output) <= MAX_OUTPUT_BYTES and (part := s.recv(65536)):
                output += part
        except OSError as e:
            raise ReaderCrashed from e
    if not output or len(output) > MAX_OUTPUT_BYTES:
        raise ReaderCrashed
    result = json.loads(output)
    if "error" in result:
        raise ReadError(result["error"])
    return result


def save_chunks(conn, source_id, owner_id, chunks):
    """Đọc lại cùng file không đổi định danh đoạn: lộ trình, mẹo và quiz trỏ tới định danh đó."""
    texts = [c["text"] for c in chunks]
    conn.execute(
        "DELETE FROM chunks c WHERE source_id = %s AND NOT EXISTS ("
        " SELECT 1 FROM unnest(%s::text[]) WITH ORDINALITY AS n (text, position)"
        " WHERE n.position = c.position AND n.text = c.text)",
        [source_id, texts],
    )
    with conn.cursor() as cur:
        cur.executemany(
            "INSERT INTO chunks (source_id, owner_id, position, text, location) VALUES (%s, %s, %s, %s, %s)"
            " ON CONFLICT (source_id, position) DO UPDATE SET location = EXCLUDED.location",
            [(source_id, owner_id, i, c["text"], Jsonb(c["location"])) for i, c in enumerate(chunks, 1)],
        )


def run_one() -> bool:
    # Cả tác vụ nằm trong một transaction: worker chết giữa chừng thì tác vụ tự trở lại hàng đợi.
    with pool.connection() as conn:
        job = conn.execute(
            "SELECT source_id, owner_id, attempts FROM jobs ORDER BY attempts, created_at"
            " LIMIT 1 FOR UPDATE SKIP LOCKED"
        ).fetchone()
        if not job:
            return False
        source_id, owner_id = job["source_id"], job["owner_id"]
        act_as(conn, owner_id)
        status, error, warning = "error", None, None
        try:
            source = conn.execute(
                "SELECT filename, content FROM sources WHERE id = %s", [source_id]
            ).fetchone()
            result = read_isolated(source["filename"], source["content"])
            with conn.transaction():
                save_chunks(conn, source_id, owner_id, result["chunks"])
            status, warning = "done", " ".join(result["warnings"]) or None
        except ReadError as e:
            error = str(e)
        except (psycopg.OperationalError, ReaderDown):
            raise
        except ReaderCrashed:
            log.exception("source %s", source_id)
            if job["attempts"] + 1 < MAX_READER_CRASHES:
                conn.execute("UPDATE jobs SET attempts = attempts + 1 WHERE source_id = %s", [source_id])
                return True
            error = "Bộ đọc dừng đột ngột khi đọc file. Hãy mở và lưu lại file rồi tải lên lại."
        except Exception:
            log.exception("source %s", source_id)
            error = "Lỗi hệ thống khi đọc file. Hãy thử xử lý lại."
        conn.execute(
            "UPDATE sources SET status = %s, error = %s, warning = %s WHERE id = %s",
            [status, error, warning, source_id],
        )
        conn.execute("DELETE FROM jobs WHERE source_id = %s", [source_id])
        log.info("source %s: %s", source_id, status)
        return True


def main():
    logging.basicConfig(level=logging.INFO)
    pool.open(wait=True)
    while True:
        try:
            worked = run_one()
        except ReaderDown:
            log.warning("reader is down, will retry")
            worked = False
        except Exception:
            # Ví dụ mất kết nối: tác vụ còn nguyên trong hàng đợi, thử lại sau.
            log.exception("job failed, will retry")
            worked = False
        if not worked:
            time.sleep(1)


if __name__ == "__main__":
    main()
