import json
import logging
import resource
import subprocess
import sys
import time
from pathlib import Path

import psycopg
from psycopg.types.json import Jsonb

from .db import act_as, pool

READER = Path(__file__).parent / "read_markdown.py"
READ_TIMEOUT = 30

log = logging.getLogger("worker")


class ReadError(Exception):
    pass


def _limit_reader():
    resource.setrlimit(resource.RLIMIT_AS, (512 * 1024 * 1024,) * 2)
    resource.setrlimit(resource.RLIMIT_CPU, (READ_TIMEOUT,) * 2)
    resource.setrlimit(resource.RLIMIT_FSIZE, (0, 0))


def read_isolated(content: bytes) -> list[dict]:
    """Đọc file trong tiến trình riêng: không nhận biến môi trường, giới hạn RAM, CPU và ghi đĩa."""
    try:
        result = subprocess.run(
            [sys.executable, "-I", READER],
            input=content,
            stdout=subprocess.PIPE,
            stderr=subprocess.DEVNULL,
            env={},
            timeout=READ_TIMEOUT,
            preexec_fn=_limit_reader,
        )
    except subprocess.TimeoutExpired:
        raise ReadError("Đọc file quá lâu. Hãy chia nhỏ file rồi tải lên lại.")
    if result.returncode:
        raise ReadError("Không đọc được file. Hãy kiểm tra hoặc chia nhỏ file rồi tải lên lại.")
    output = json.loads(result.stdout)
    if "error" in output:
        raise ReadError(output["error"])
    return output["chunks"]


def run_one() -> bool:
    # Cả tác vụ nằm trong một transaction: worker chết giữa chừng thì tác vụ tự trở lại hàng đợi.
    with pool.connection() as conn:
        job = conn.execute(
            "SELECT source_id, owner_id FROM jobs ORDER BY created_at LIMIT 1 FOR UPDATE SKIP LOCKED"
        ).fetchone()
        if not job:
            return False
        source_id, owner_id = job["source_id"], job["owner_id"]
        act_as(conn, owner_id)
        try:
            content = conn.execute(
                "SELECT content FROM sources WHERE id = %s", [source_id]
            ).fetchone()["content"]
            chunks = read_isolated(content)
            with conn.transaction(), conn.cursor() as cur:
                cur.executemany(
                    "INSERT INTO chunks (source_id, owner_id, position, text, location)"
                    " VALUES (%s, %s, %s, %s, %s)",
                    [
                        (source_id, owner_id, i, c["text"], Jsonb(c["location"]))
                        for i, c in enumerate(chunks, 1)
                    ],
                )
            status, error = "done", None
        except ReadError as e:
            status, error = "error", str(e)
        except psycopg.OperationalError:
            raise
        except Exception:
            log.exception("source %s", source_id)
            status, error = "error", "Lỗi hệ thống khi đọc file. Hãy tải lên lại."
        conn.execute("UPDATE sources SET status = %s, error = %s WHERE id = %s", [status, error, source_id])
        conn.execute("DELETE FROM jobs WHERE source_id = %s", [source_id])
        log.info("source %s: %s", source_id, status)
        return True


def main():
    logging.basicConfig(level=logging.INFO)
    pool.open(wait=True)
    while True:
        try:
            worked = run_one()
        except Exception:
            # Ví dụ mất kết nối: tác vụ còn nguyên trong hàng đợi, thử lại sau.
            log.exception("job failed, will retry")
            worked = False
        if not worked:
            time.sleep(1)


if __name__ == "__main__":
    main()
