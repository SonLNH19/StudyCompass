"""Đọc file không tin cậy trong container không mạng, không thông tin cơ sở dữ liệu.

Nhận qua Unix socket: "<đuôi file>\\n<nội dung>" tới khi bên gửi đóng chiều ghi. Trả JSON của app.readers.
"""
import json
import os
import signal
import socketserver
import subprocess
import sys

SOCKET = "/run/reader/reader.sock"
READ_TIMEOUT = 120
MEMORY = 1024**3


def read(extension: str, content: bytes) -> bytes:
    process = subprocess.Popen(
        ["prlimit", f"--as={MEMORY}", f"--cpu={READ_TIMEOUT}", "--fsize=0",
         sys.executable, "-m", "app.readers", extension],
        stdin=subprocess.PIPE,
        stdout=subprocess.PIPE,
        stderr=subprocess.DEVNULL,
        env={"PATH": os.environ["PATH"]},
        start_new_session=True,
    )
    try:
        output, _ = process.communicate(content, timeout=READ_TIMEOUT)
    except subprocess.TimeoutExpired:
        return _error("Đọc file quá lâu. Hãy chia nhỏ file rồi tải lên lại.")
    finally:
        # Cả nhóm tiến trình, để OCR không chạy tiếp sau khi quá giờ.
        try:
            os.killpg(process.pid, signal.SIGKILL)
        except ProcessLookupError:
            pass
        process.wait()
    if process.returncode:
        return _error("File bị hỏng, sai định dạng hoặc quá phức tạp. Hãy mở và lưu lại file rồi tải lên lại.")
    return output


def _error(message):
    return json.dumps({"error": message}).encode()


class Handler(socketserver.StreamRequestHandler):
    def handle(self):
        extension = self.rfile.readline().decode().strip()
        self.wfile.write(read(extension, self.rfile.read()))


class Server(socketserver.ThreadingUnixStreamServer):
    daemon_threads = True


if __name__ == "__main__":
    if os.path.exists(SOCKET):
        os.unlink(SOCKET)
    with Server(SOCKET, Handler) as server:
        server.serve_forever()
