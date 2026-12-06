"""Nghiệm thu mốc 1 qua API thật. Chạy: python tests/acceptance_m1.py (cần Docker, không cần thư viện).

Dùng project Compose riêng "studycompass-test" và xóa nó khi xong, không đụng dữ liệu của "studycompass".
"""
import json
import os
import subprocess
import sys
import time
import urllib.error
import urllib.request
import uuid
from pathlib import Path
from urllib.parse import quote

ROOT = Path(__file__).resolve().parent.parent
PROJECT = "studycompass-test"
PORT = "8099"
WEB_PORT = "8097"
BASE = f"http://127.0.0.1:{PORT}"
# Không có khóa mô hình nào: mốc 1 phải chạy được hoàn toàn bằng đọc file. Đặt khóa rỗng ở đây để
# khóa thật trong .env (nếu có) không bao giờ lọt vào project thử.
ENV = {k: v for k, v in os.environ.items() if not k.startswith("OPENAI_")}
ENV |= {"API_PORT": PORT, "WEB_PORT": WEB_PORT, "POSTGRES_PASSWORD": "test-admin", "APP_DB_PASSWORD": "test-app'\"",
        "OPENAI_API_KEY": "", "OPENAI_BASE_URL": "http://127.0.0.1:9/khong-dung"}
SAMPLE = (ROOT / "samples" / "hai-muc.md").read_bytes()


def compose(*args):
    result = subprocess.run(
        ["docker", "compose", "-p", PROJECT, *args], cwd=ROOT, env=ENV, capture_output=True, encoding="utf-8"
    )
    assert result.returncode == 0, f"docker compose {args}\n{result.stdout}\n{result.stderr}"
    return result.stdout


def app_sql(query):
    return compose("exec", "-T", "db", "psql", "-U", "studycompass_app", "-d", "studycompass", "-qAtc", query).strip()


def call(method, path, token=None, body=None, headers=None, with_headers=False):
    headers = dict(headers or {})
    if token:
        headers["Authorization"] = f"Bearer {token}"
    if isinstance(body, dict):
        body, headers["Content-Type"] = json.dumps(body).encode(), "application/json"
    request = urllib.request.Request(BASE + path, data=body, headers=headers, method=method)
    try:
        with urllib.request.urlopen(request, timeout=60) as response:
            status, raw, received = response.status, response.read(), response.headers
    except urllib.error.HTTPError as e:
        status, raw, received = e.code, e.read(), e.headers
    body = json.loads(raw) if raw and received.get_content_type() == "application/json" else raw
    return (status, body, str(received)) if with_headers else (status, body)


def upload(token, content, name="bai.md"):
    boundary = uuid.uuid4().hex
    body = (
        f'--{boundary}\r\nContent-Disposition: form-data; name="file"; filename="{name}"\r\n\r\n'.encode()
        + content
        + f"\r\n--{boundary}--\r\n".encode()
    )
    return call("POST", "/sources", token, body, {"Content-Type": f"multipart/form-data; boundary={boundary}"})


def wait_done(token, source_id):
    deadline = time.time() + 60
    while time.time() < deadline:
        status, source = call("GET", f"/sources/{source_id}", token)
        assert status == 200, (status, source)
        if source["status"] != "processing":
            return source
        time.sleep(0.2)
    raise AssertionError("xử lý quá 60 giây")


def read(token, content, name="bai.md"):
    status, source = upload(token, content, name)
    assert status == 202 and source["status"] == "processing", (status, source)
    wait_done(token, source["id"])
    return call("GET", f"/sources/{source['id']}/chunks", token)[1]


ENV["COMPOSE_FILE"] = os.pathsep.join(["compose.yaml", "tests/mailbox/compose.yaml"])


def account(email):
    body = {"email": email, "password": "mat-khau-thu"}
    assert call("POST", "/auth/register", body=body)[0] == 202
    assert call("POST", "/auth/login", body=body)[0] == 401
    with urllib.request.urlopen("http://127.0.0.1:8096/" + quote(email)) as inbox:
        code = inbox.read().decode()
    assert call("POST", "/auth/verify", body={**body, "code": code})[0] == 201
    assert call("POST", "/auth/verify", body={**body, "code": code})[0] == 400
    status, session = call("POST", "/auth/login", body=body)
    assert status == 200
    return session["token"]


def check_positions(source, content):
    """Mỗi đoạn phải trùng từng ký tự với đúng các dòng mà vị trí chỉ tới trong file gốc."""
    lines = content.decode("utf-8-sig").replace("\r\n", "\n").replace("\r", "\n").split("\n")
    for c in source["chunks"]:
        loc = c["location"]
        assert c["text"] == "\n".join(lines[loc["line_start"] - 1 : loc["line_end"]]), c


def ok(name):
    print("ĐẠT ", name, flush=True)


def main():
    up = ("up", "-d", "--build", "--wait")
    compose("down", "-v")
    compose(*up)
    for service in ("api", "worker"):
        assert "OPENAI_API_KEY" not in compose("exec", "-T", service, "printenv"), service
    assert "OPENAI_API_KEY=\n" in compose("exec", "-T", "analyzer", "printenv")
    ok("API và worker chạy khi không có OpenAI API key")
    an, binh = account("an@example.com"), account("binh@example.com")

    # Tải file hai mục, trạng thái đang xử lý bền qua khởi động lại.
    compose("stop", "worker")
    status, source = upload(an, SAMPLE, "Lũy thừa.md")
    assert status == 202 and source["filename"] == "Lũy thừa.md", (status, source)
    sid = source["id"]
    time.sleep(2)
    assert call("GET", f"/sources/{sid}", an)[1]["status"] == "processing"
    ok("worker dừng: nguồn ở trạng thái đang xử lý")
    compose("down")
    compose(*up)
    done = wait_done(an, sid)
    assert done["status"] == "done" and done["error"] is None, done
    ok("tác vụ chờ vẫn được xử lý sau khi tạo lại mọi container")

    expected = [
        (["Lũy thừa và logarit", "Lũy thừa"], 1, 5, 5),
        (["Lũy thừa và logarit", "Lũy thừa"], 2, 7, 8),
        (["Lũy thừa và logarit", "Logarit"], 1, 12, 12),
        (["Lũy thừa và logarit", "Logarit"], 2, 14, 15),
    ]
    before = call("GET", f"/sources/{sid}/chunks", an)[1]
    assert [tuple(c["location"][k] for k in ("heading_path", "paragraph", "line_start", "line_end"))
            for c in before["chunks"]] == expected, before
    for c in before["chunks"]:
        assert (c["source_id"], c["filename"]) == (sid, "Lũy thừa.md"), c
    check_positions(before, SAMPLE)
    ok("bốn đoạn của hai mục đúng nội dung và vị trí")

    compose("down")
    compose(*up)
    assert call("GET", f"/sources/{sid}/file", an) == (200, SAMPLE)
    after = call("GET", f"/sources/{sid}/chunks", an)[1]
    assert after == before
    singles = []
    for c in after["chunks"]:
        status, one = call("GET", f"/chunks/{c['id']}", an)
        assert (status, one) == (200, c), one
        singles.append(one)
    check_positions({"chunks": singles}, SAMPLE)
    ok("sau khởi động lại: file gốc, phiên, định danh giữ nguyên; từng đoạn đọc riêng khớp bản gốc")

    # Worker bị giết khi đang giữ tác vụ. Khối này mất vài giây để đọc nên lần giết rơi vào giữa chừng.
    status, slow = upload(an, b"[" * 500_000)
    deadline = time.time() + 30
    claimed = "SELECT count(*) FROM (SELECT 1 FROM jobs FOR UPDATE SKIP LOCKED) free"
    while app_sql("SELECT count(*) FROM jobs") == "1" and app_sql(claimed) == "1":
        assert time.time() < deadline, "worker không nhận tác vụ"
    compose("kill", "-s", "KILL", "worker")
    killed = call("GET", f"/sources/{slow['id']}/chunks", an)[1]
    assert killed["status"] == "processing" and killed["chunks"] == [], killed
    compose(*up)
    assert wait_done(an, slow["id"])["status"] == "done"
    assert len(call("GET", f"/sources/{slow['id']}/chunks", an)[1]["chunks"]) == 1
    ok("worker bị giết giữa chừng: tác vụ được làm lại, không mất và không trùng đoạn")

    # Quyền truy cập.
    cid = before["chunks"][0]["id"]
    private = [f"/sources/{sid}", f"/sources/{sid}/chunks", f"/sources/{sid}/file", f"/chunks/{cid}"]
    secrets = ["Lũy thừa", "thừa số", "Logarit", "hai-muc", quote("Lũy thừa.md")]
    for path in private:
        assert call("GET", path, an)[0] == 200, path
        status, body, headers = call("GET", path, binh, with_headers=True)
        seen = json.dumps(body, ensure_ascii=False) + headers
        assert status == 404 and list(body) == ["detail"], (path, status, body)
        assert not any(s in seen for s in secrets), (path, seen)
        # Trả lời giống hệt ID không tồn tại, nên không lộ cả việc tài liệu có tồn tại.
        missing = call("GET", path.replace(sid, str(uuid.uuid4())).replace(cid, str(uuid.uuid4())), binh)
        assert missing == (status, body), (path, missing)
    assert call("GET", "/sources", binh) == (200, [])
    ok("tài khoản B biết ID của A: 404 ở file, đoạn và nguồn, không lộ nội dung trong thân và header")
    for path in [*private, "/sources"]:
        assert call("GET", path)[0] == 401, path
        assert call("GET", path, "token-bia")[0] == 401, path
    assert upload(None, SAMPLE)[0] == 401
    ok("chưa đăng nhập hoặc token sai nhận 401")

    an_id = compose("exec", "-T", "db", "psql", "-U", "postgres", "-d", "studycompass", "-qAtc",
                    "SELECT id FROM users WHERE email = 'an@example.com'").strip()
    binh_id = app_sql("SELECT id FROM users WHERE email = 'binh@example.com'")
    count = "SELECT (SELECT count(*) FROM sources) || '/' || (SELECT count(*) FROM chunks)"
    assert app_sql(count) == "0/0"
    assert app_sql(f"SET app.user_id = '{binh_id}'; {count}") == "0/0"
    assert app_sql(f"SET app.user_id = '{an_id}'; {count}") == "2/5"
    try:
        app_sql(f"SET app.user_id = '{binh_id}'; INSERT INTO sources (owner_id, filename, content)"
                f" VALUES ('{an_id}', 'x.md', '')")
    except AssertionError as e:
        assert "row-level security" in str(e), e
    else:
        raise AssertionError("RLS cho phép ghi nguồn thay người khác")
    ok("RLS ở PostgreSQL chặn đọc và ghi chéo dù truy vấn không lọc chủ sở hữu")

    # Cú pháp Markdown dễ làm sai mục hoặc số dòng.
    tricky = (
        "﻿---\r\ntitle: x\r\n---\r\nMở đầu cùng dòng.\r\n\r\nMục A\r\n=====\r\n\r\n"
        "```\r\n# không phải tiêu đề\r\n\r\nx\r\n```\r\n\r\n## A1\r\n\r\n> # trong trích dẫn\r\n\r\n"
        "---\r\n\r\n# Mục A\r\n\r\n- một\r\n\r\n- hai\r\n\r\n\r\n| a | b |\r\n|---|---|\r\n| 1 | 2 |\r\n"
    ).encode()
    source = read(an, tricky)
    got = [(c["location"]["heading_path"], c["location"]["line_start"], c["location"]["line_end"])
           for c in source["chunks"]]
    assert got == [
        ([], 4, 4), (["Mục A"], 9, 13), (["Mục A", "A1"], 17, 17), (["Mục A"], 23, 25), (["Mục A"], 28, 30),
    ], got
    check_positions(source, tricky)
    ok("BOM, CRLF, front matter, khối code, setext, trích dẫn, danh sách, bảng: đúng vị trí")

    # Lỗi đọc: có trạng thái, lý do, không có đoạn.
    for content, reason in [
        ("# Tiêu đề".encode("utf-16"), "UTF-8"),
        (b"a\0b", "nhị phân"),
        (b"", "không có đoạn"),
        (b"# chi co tieu de\n", "không có đoạn"),
        (b"a\n\n" * 10_001, "10000 đoạn"),
        (b"# " + b"a" * 20_000 + b"\n\n" + b"a\n\n" * 9_999, "quá dài"),
    ]:
        source = read(an, content)
        assert source["status"] == "error" and reason in source["error"] and source["chunks"] == [], source
    ok("file lỗi có trạng thái lỗi kèm lý do và cách xử lý")

    assert upload(an, b"x", "a.exe")[0] == 415
    assert upload(an, b"x" * (20 * 1024 * 1024 + 1))[0] == 413
    assert upload(an, b"x" * (21 * 1024 * 1024))[0] == 413
    chunked = call("POST", "/sources", an, iter([b"x"]), {"Content-Type": "multipart/form-data; boundary=x"})
    assert chunked[0] == 411, chunked
    ok("sai kiểu, quá 20 MB và thân không khai báo độ dài bị từ chối")

    wrong = {"email": "an@example.com", "password": "sai-mat-khau"}
    assert call("POST", "/auth/login", body=wrong)[0] == 401
    assert call("POST", "/auth/register", body={**wrong, "email": "AN@example.com"})[0] == 409
    for password in [r"\ud800aaaaaaaa", "ngan"]:
        raw = f'{{"email": "c@example.com", "password": "{password}"}}'.encode()
        status, body = call("POST", "/auth/register", None, raw, {"Content-Type": "application/json"})
        assert status == 422 and "input" not in body["detail"][0], (status, body)
    ok("đầu vào không hợp lệ nhận 422 và không bị lặp lại mật khẩu")
    assert call("POST", "/auth/logout", an)[0] == 204
    assert call("GET", "/sources", an)[0] == 401
    ok("sai mật khẩu, trùng email và phiên đã đăng xuất bị từ chối")


def run(main, milestone):
    sys.stdout.reconfigure(encoding="utf-8")
    try:
        main()
    except BaseException:
        print(compose("logs", "--tail", "40", "api", "worker", "reader", "migrate"))
        raise
    finally:
        compose("down", "-v")
    print(f"Tất cả tiêu chí mốc {milestone} đều đạt.")


if __name__ == "__main__":
    run(main, 1)
