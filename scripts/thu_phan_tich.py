"""Thử phân tích MỘT đoạn bằng OpenAI thật và xem token đã dùng. Chỉ chạy khi bạn chủ động gọi.

    python scripts/thu_phan_tich.py --email ban@example.com --password mat-khau-thu
    python scripts/thu_phan_tich.py --email ... --password ... --file samples/hai-muc.md --chunk 3
    python scripts/thu_phan_tich.py --email ... --password ... --usage      # chỉ xem token, không gọi model

Cần stack đang chạy (docker compose up -d --wait) và OPENAI_API_KEY trong .env. Mỗi lần chạy gọi model
nhiều nhất một lần; đoạn đã phân tích với cùng model và phiên bản lời nhắc thì dùng lại kết quả, không gọi.
Không cần cài thư viện.
"""
import argparse
import json
import os
import sys
import time
import urllib.error
import urllib.request
import uuid
from pathlib import Path

# Bảng giá chuẩn của gpt-6-luna, USD cho 1 triệu token, tra ngày 30/11/2026 tại
# https://developers.openai.com/api/docs/models/gpt-6-luna. Chỉ dùng để ƯỚC TÍNH; số thật xem ở trang Usage của OpenAI.
PRICES = {"gpt-6-luna": {"input": 0.10, "cached_input": 0.01, "output": 0.50}}


def call(base, method, path, token=None, body=None, headers=None):
    headers = dict(headers or {})
    if token:
        headers["Authorization"] = f"Bearer {token}"
    if isinstance(body, dict):
        body, headers["Content-Type"] = json.dumps(body).encode(), "application/json"
    request = urllib.request.Request(base + path, data=body, headers=headers, method=method)
    try:
        with urllib.request.urlopen(request, timeout=60) as response:
            return response.status, json.loads(response.read() or b"null")
    except urllib.error.HTTPError as e:
        raw = e.read()
        try:
            return e.code, json.loads(raw)
        except ValueError:
            return e.code, raw.decode(errors="replace")
    except urllib.error.URLError as e:
        sys.exit(f"Không kết nối được {base}: {e.reason}. Stack đã chạy chưa (docker compose up -d --wait)?")


def login(base, email, password):
    body = {"email": email, "password": password}
    status, session = call(base, "POST", "/auth/login", body=body)
    if status == 401:
        status, created = call(base, "POST", "/auth/register", body=body)
        if status == 202:
            code = input(f"Nhập mã OTP đã gửi tới {email}: ").strip()
            status, created = call(base, "POST", "/auth/verify", body={**body, "code": code})
        if status != 201:
            sys.exit(f"Không đăng nhập hay đăng ký được: {created}")
        status, session = call(base, "POST", "/auth/login", body=body)
    if status != 200:
        sys.exit(f"Đăng nhập lỗi: {session}")
    return session["token"]


def source_for(base, token, path: Path):
    """Dùng lại nguồn cùng tên đã đọc xong, nếu không thì tải lên."""
    status, sources = call(base, "GET", "/sources", token)
    found = [s for s in sources if s["filename"] == path.name and s["status"] == "done"]
    if found:
        return found[-1]["id"]
    boundary = uuid.uuid4().hex
    body = (f'--{boundary}\r\nContent-Disposition: form-data; name="file"; filename="{path.name}"\r\n\r\n'.encode()
            + path.read_bytes() + f"\r\n--{boundary}--\r\n".encode())
    status, source = call(base, "POST", "/sources", token, body, {"Content-Type": f"multipart/form-data; boundary={boundary}"})
    if status != 202:
        sys.exit(f"Tải file lỗi: {source}")
    while source["status"] == "processing":
        time.sleep(0.5)
        source = call(base, "GET", f"/sources/{source['id']}", token)[1]
    if source["status"] != "done":
        sys.exit(f"Đọc file lỗi: {source['error']}")
    return source["id"]


def cost(model, row):
    price = PRICES.get(model)
    if not price or row.get("input_tokens") is None:
        return None
    cached = row.get("cached_input_tokens") or 0
    return ((row["input_tokens"] - cached) * price["input"] + cached * price["cached_input"]
            + (row.get("output_tokens") or 0) * price["output"]) / 1_000_000


def show_usage(base, token):
    usage = call(base, "GET", "/llm/usage", token)[1]
    print("\nToken đã dùng (số do OpenAI trả về, chỉ của tài khoản này):")
    if not usage["totals_by_model"]:
        print("  Chưa có lượt gọi nào.")
    for t in usage["totals_by_model"]:
        estimate = cost(t["model"], t)
        print(f"  {t['model']}: {t['calls']} lượt, vào {t['input_tokens'] or 0} (cache {t['cached_input_tokens'] or 0}),"
              f" ra {t['output_tokens'] or 0} (suy luận {t['reasoning_tokens'] or 0}), tổng {t['total_tokens'] or 0}"
              + (f" ≈ {estimate:.6f} USD (ước tính theo bảng giá)" if estimate is not None else ""))
    print(f"  Lượt gọi trong 24 giờ: {usage['calls_last_24h']} / {usage['max_calls_per_day'] or 'không giới hạn'}")


def main():
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("--base", default=f"http://127.0.0.1:{os.environ.get('API_PORT', '8000')}")
    parser.add_argument("--email", required=True)
    parser.add_argument("--password", required=True)
    parser.add_argument("--file", default=str(Path(__file__).resolve().parent.parent / "samples" / "hai-muc.md"))
    parser.add_argument("--chunk", type=int, default=1, help="thứ tự đoạn trong file, bắt đầu từ 1")
    parser.add_argument("--usage", action="store_true", help="chỉ xem token đã dùng")
    args = parser.parse_args()
    sys.stdout.reconfigure(encoding="utf-8")
    token = login(args.base, args.email, args.password)
    if args.usage:
        return show_usage(args.base, token)

    sid = source_for(args.base, token, Path(args.file))
    chunks = call(args.base, "GET", f"/sources/{sid}/chunks", token)[1]["chunks"]
    chunk = next((c for c in chunks if c["position"] == args.chunk), None)
    if not chunk:
        sys.exit(f"File có {len(chunks)} đoạn, không có đoạn {args.chunk}.")
    print(f"Đoạn {chunk['position']} của {chunk['filename']}, vị trí {json.dumps(chunk['location'], ensure_ascii=False)}:")
    print("  " + chunk["text"].replace("\n", "\n  "))

    status, analysis = call(args.base, "POST", f"/chunks/{chunk['id']}/analysis", token)
    if status not in (200, 202):
        sys.exit(f"Không yêu cầu được phân tích ({status}): {analysis}")
    reused = status == 200
    while analysis["status"] == "queued":
        time.sleep(1)
        analysis = call(args.base, "GET", f"/chunks/{chunk['id']}/analysis", token)[1]
    if analysis["status"] == "error":
        print(f"\nLỗi: {analysis['error']}")
        return show_usage(args.base, token)

    print(f"\nKhái niệm ({analysis['model']}, {analysis['prompt_version']}):")
    for c in analysis["concepts"]:
        aliases = f" (còn gọi: {', '.join(c['aliases'])})" if c["aliases"] else ""
        print(f"- {c['name']}{aliases}{'' if c['defined_here'] else ' [chỉ nhắc tới]'}")
        print(f"    căn cứ [{c['quote']['start']}:{c['quote']['end']}]: “{c['quote']['text']}”")
        for p in c["prerequisites"]:
            print(f"    cần trước: {p['name']} — “{p['quote']['text']}”")
    for r in analysis["rejected"]:
        name = r["item"].get("name") if isinstance(r["item"], dict) else r["item"]
        print(f"  Bị loại: {name}: {r['reason']}")
    if reused:
        print("\nDùng lại kết quả đã lưu: lần này không gọi model, không tốn token.")
    elif analysis["usage"]:
        u = analysis["usage"]
        estimate = cost(analysis["model"], u)
        print(f"\nLượt gọi này: vào {u['input_tokens']} (cache {u['cached_input_tokens']}), ra {u['output_tokens']}"
              f" (suy luận {u['reasoning_tokens']}), tổng {u['total_tokens']}, response {u['response_id']}"
              + (f" ≈ {estimate:.6f} USD (ước tính)" if estimate is not None else ""))
    show_usage(args.base, token)


if __name__ == "__main__":
    main()
