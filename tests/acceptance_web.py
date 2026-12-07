"""Nghiệm thu web: đăng nhập, Tài liệu, Mục tiêu, Lộ trình, Lịch qua trình duyệt thật. Chạy: python tests/acceptance_web.py

Cần Docker và Node 22.12+, đã chạy `npm ci` trong web/. Windows dùng Edge có sẵn; nơi khác chạy trước
`npx playwright install chromium`. Dùng project Compose riêng như các bài khác.
"""
import json
import os
import subprocess
import urllib.error
import urllib.request

from acceptance_m1 import BASE, ENV, ROOT, WEB_PORT, call, compose, ok
from acceptance_m3 import FAKE, KEY, set_key, wait_fake  # dùng máy chủ OpenAI giả

WEB = f"http://127.0.0.1:{WEB_PORT}"


def post(path, body, cookie=""):
    request = urllib.request.Request(WEB + path, data=json.dumps(body).encode(), method="POST",
                                     headers={"Origin": WEB, "Content-Type": "application/json", "Cookie": cookie})
    try:
        with urllib.request.urlopen(request, timeout=60) as response:
            return response.status, response.headers.get("Set-Cookie")
    except urllib.error.HTTPError as e:
        return e.code, e.headers.get("Set-Cookie")


def browser(phase, *args):
    npx = "npx.cmd" if os.name == "nt" else "npx"
    result = subprocess.run([npx, "playwright", "test", *args],
                            cwd=ROOT / "web", env=ENV | {"WEB_URL": WEB, "API_URL": BASE, "FAKE_URL": FAKE, "E2E_PHASE": phase})
    assert result.returncode == 0, f"playwright test lỗi ({phase})"


def main():
    compose("down", "-v")
    try:
        compose("up", "-d", "--build", "--wait")
        wait_fake()

        saved = json.loads((ROOT / "web/lib/openapi.json").read_text(encoding="utf-8"))
        assert saved == call("GET", "/openapi.json")[1], "OpenAPI đã đổi: chạy npm run gen:api trong web/"
        ok("kiểu dữ liệu của web khớp OpenAPI của API")

        browser("khong-khoa", "--grep-invert", "@")
        ok("trình duyệt, chưa có khóa: đăng nhập, điều hướng, tải và đọc tài liệu, báo thiếu OPENAI_API_KEY")
        set_key(KEY)
        browser("co-khoa", "--grep", "@co-khoa")
        ok("trình duyệt, có khóa: khái niệm cạnh câu trích, hết hạn mức OpenAI, giao diện ở 320, 768 và 1280px")
        ENV["OPENAI_MAX_CALLS_PER_DAY"] = "1"
        compose("up", "-d", "--wait")
        browser("het-luot", "--grep", "@het-luot")
        ok("trình duyệt: hết lượt gọi model trong ngày được báo rõ")

        account = {"email": "an@example.com", "password": "mat-khau-thu"}
        assert post("/api/auth/register", account)[0] == 202
        with urllib.request.urlopen("http://127.0.0.1:8096/an@example.com") as inbox:
            assert post("/api/auth/verify", {**account, "code": inbox.read().decode()})[0] == 201
        status, cookie = post("/api/auth/login", account)
        assert status == 204 and "HttpOnly" in cookie, (status, cookie)
        compose("stop", "api")
        assert post("/api/auth/login", account)[0] == 502
        assert post("/api/auth/logout", {}, cookie.split(";")[0]) == (502, None)
        compose("start", "api")
        logs = compose("logs", "web")
        assert account["password"] not in logs and cookie.split(";")[0].split("=")[1] not in logs, logs
        ok("API dừng: báo 502, không làm mất phiên; mật khẩu và token không có trong log của web")
        print("Tất cả tiêu chí web đều đạt.")
    finally:
        compose("down", "-v")


if __name__ == "__main__":
    main()
