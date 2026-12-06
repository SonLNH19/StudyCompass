"""Tải trang web cho chế độ tự research (mục 6.2, 13 của đặc tả). Chạy trong container riêng: có Internet,
không có thông tin cơ sở dữ liệu, không chung mạng với cơ sở dữ liệu.

Mỗi lần chuyển hướng đều kiểm tra lại địa chỉ đích: chỉ http/https, chỉ địa chỉ IP công cộng, kết nối thẳng
tới IP đã kiểm tra (không phân giải lại tên). Giới hạn thời gian, dung lượng, số lần chuyển hướng, kiểu nội dung.

Nhận qua Unix socket một dòng URL; trả JSON {url, kind, body_b64} hoặc {error}. HTML được chuyển sang UTF-8
ở đây (chỉ giải mã, không phân tích); phân tích trang nằm ở bộ đọc cô lập.
"""
import base64
import html
import http.client
import ipaddress
import json
import os
import re
import socket
import socketserver
import ssl
import time
from urllib.parse import urljoin, urlsplit

SOCKET = "/run/fetcher/fetcher.sock"
MAX_BYTES = 5 * 1024 * 1024
TOTAL_SECONDS = 20
MAX_REDIRECTS = 5
MAX_URL_CHARS = 2000
KINDS = {"text/html": "html", "application/xhtml+xml": "html", "application/pdf": "pdf"}
USER_AGENT = "StudyCompassResearch/0.1"
# Chỉ dùng trong bài nghiệm thu: tên máy được phép trỏ tới địa chỉ nội bộ (máy chủ giả).
ALLOW_PRIVATE = {h for h in os.environ.get("FETCH_ALLOW_PRIVATE_HOSTS", "").split(",") if h}


def page_title(text: str) -> str:
    """Tên trong <title> để đặt tên nguồn khi người học dán link. Không phân tích trang, chỉ tìm thẻ đầu tiên."""
    match = re.search(r"<title[^>]*>(.*?)</title>", text[:200_000], re.I | re.S)
    return " ".join(html.unescape(match.group(1)).split())[:150] if match else ""


class FetchError(Exception):
    """Lý do bỏ một trang, hiển thị cho người học."""


def check_url(url: str) -> tuple[str, str, int, str]:
    """(scheme, host, port, path) của URL được phép tải, hoặc FetchError."""
    if len(url) > MAX_URL_CHARS:
        raise FetchError("địa chỉ quá dài")
    parts = urlsplit(url)
    if parts.scheme not in ("http", "https"):
        raise FetchError("chỉ tải trang http hoặc https")
    if parts.username or parts.password:
        raise FetchError("địa chỉ chứa tên đăng nhập")
    if not parts.hostname:
        raise FetchError("địa chỉ thiếu tên máy")
    try:
        port = parts.port or (443 if parts.scheme == "https" else 80)
    except ValueError:
        raise FetchError("cổng không hợp lệ")
    path = (parts.path or "/") + (f"?{parts.query}" if parts.query else "")
    return parts.scheme, parts.hostname.lower(), port, path


def public_address(host: str, port: int) -> str:
    """Một địa chỉ IP công cộng của host. Từ chối nếu bất kỳ địa chỉ nào của host là nội bộ."""
    try:
        infos = socket.getaddrinfo(host, port, type=socket.SOCK_STREAM)
    except (socket.gaierror, UnicodeError):
        raise FetchError("không tìm thấy tên máy")
    addresses = [ipaddress.ip_address(info[4][0].split("%")[0]) for info in infos]
    if not addresses:
        raise FetchError("không tìm thấy tên máy")
    if host not in ALLOW_PRIVATE and not all(a.is_global and not a.is_multicast for a in addresses):
        raise FetchError("địa chỉ nội bộ hoặc không công khai")
    return str(addresses[0])


def _open(scheme, host, port, path, deadline):
    address = public_address(host, port)
    sock = socket.create_connection((address, port), timeout=max(1, deadline - time.monotonic()))
    if scheme == "https":
        sock = ssl.create_default_context().wrap_socket(sock, server_hostname=host)
        conn = http.client.HTTPSConnection(host, port)
    else:
        conn = http.client.HTTPConnection(host, port)
    conn.sock = sock  # đã kết nối tới đúng địa chỉ vừa kiểm tra
    conn.request("GET", path, headers={"User-Agent": USER_AGENT, "Accept": "text/html,application/pdf;q=0.9",
                                       "Accept-Encoding": "identity"})
    return conn, conn.getresponse()


def fetch(url: str) -> dict:
    deadline = time.monotonic() + TOTAL_SECONDS
    for _ in range(MAX_REDIRECTS + 1):
        scheme, host, port, path = check_url(url)
        try:
            conn, response = _open(scheme, host, port, path, deadline)
        except FetchError:
            raise
        except (OSError, http.client.HTTPException, ssl.SSLError):
            raise FetchError("không kết nối được tới trang")
        try:
            if response.status in (301, 302, 303, 307, 308):
                location = response.getheader("Location")
                if not location:
                    raise FetchError("chuyển hướng không có đích")
                url = urljoin(url, location)
                continue
            if response.status != 200:
                raise FetchError(f"trang trả mã {response.status}")
            content_type = (response.getheader("Content-Type") or "").split(";")[0].strip().lower()
            kind = KINDS.get(content_type)
            if not kind:
                raise FetchError(f"kiểu nội dung {content_type or 'không rõ'} không được hỗ trợ")
            body = bytearray()
            while len(body) <= MAX_BYTES:
                if time.monotonic() > deadline:
                    raise FetchError(f"tải quá {TOTAL_SECONDS} giây")
                part = response.read(65536)
                if not part:
                    break
                body += part
            if len(body) > MAX_BYTES:
                raise FetchError(f"trang lớn hơn {MAX_BYTES // 1024 // 1024} MB")
            title = ""
            if kind == "html":
                charset = response.headers.get_content_charset() or "utf-8"
                try:
                    text = bytes(body).decode(charset, "replace")
                except LookupError:
                    text = bytes(body).decode("utf-8", "replace")
                body, title = text.encode(), page_title(text)
            return {"url": url, "kind": kind, "title": title, "body_b64": base64.b64encode(body).decode()}
        except (OSError, http.client.HTTPException):
            raise FetchError("kết nối bị ngắt khi đang tải")
        finally:
            conn.close()
    raise FetchError(f"chuyển hướng quá {MAX_REDIRECTS} lần")


def handle(url: str) -> dict:
    try:
        return fetch(url)
    except FetchError as e:
        return {"error": str(e)}


class Handler(socketserver.StreamRequestHandler):
    def handle(self):
        url = self.rfile.readline(MAX_URL_CHARS + 2).decode("utf-8", "replace").strip()
        self.wfile.write(json.dumps(handle(url)).encode())


def request(url: str) -> dict:
    """Gọi từ analyzer. Lỗi socket nghĩa là bộ tải chưa sẵn sàng: trả lỗi như một trang không tải được."""
    with socket.socket(socket.AF_UNIX) as s:
        s.settimeout(TOTAL_SECONDS + 15)
        try:
            s.connect(SOCKET)
            s.sendall(url.encode() + b"\n")
            s.shutdown(socket.SHUT_WR)
            output = bytearray()
            while len(output) <= MAX_BYTES * 2 and (part := s.recv(65536)):
                output += part
        except OSError:
            return {"error": "bộ tải trang chưa sẵn sàng"}
    try:
        return json.loads(output)
    except ValueError:
        return {"error": "bộ tải trang trả kết quả hỏng"}


if __name__ == "__main__":
    class Server(socketserver.ThreadingUnixStreamServer):  # chỉ có trên Linux; khai báo ở đây để test chạy được trên Windows
        daemon_threads = True

    if os.path.exists(SOCKET):
        os.unlink(SOCKET)
    with Server(SOCKET, Handler) as server:
        server.serve_forever()
