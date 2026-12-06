"""Máy chủ giả lập OpenAI Responses API cho bài nghiệm thu. Không gọi mạng, không tốn phí.

Bài thử nạp sẵn câu trả lời theo tên lược đồ và dấu hiệu trong đầu vào (POST /canned), bật chế độ hết hạn mức
(POST /mode) và đọc lại các yêu cầu đã nhận (GET /calls). usage trả về là số cố định do máy chủ này đặt,
để kiểm tra hệ thống lưu đúng con số API trả, không phải số token thật.

Cũng là trang web giả cho tự research: POST /pages nạp {"/web/...": {"status", "type", "body", "location"}},
GET /web/... trả trang đó; bộ tải trang đi tới đây qua mạng egress như với trang thật.
"""
import json
import time
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

KEY = "test-key-khong-that"
state = {"canned": {}, "quota": False, "delay": 0, "calls": [], "pages": {}, "fetched": []}


class Handler(BaseHTTPRequestHandler):
    def _send(self, status, payload):
        raw = json.dumps(payload).encode()
        self.send_response(status)
        self.send_header("Content-Type", "application/json")
        self.send_header("Content-Length", str(len(raw)))
        self.end_headers()
        self.wfile.write(raw)

    def _body(self):
        return json.loads(self.rfile.read(int(self.headers.get("Content-Length", 0))) or b"{}")

    def do_GET(self):
        if self.path == "/calls":
            return self._send(200, {"count": len(state["calls"]), "calls": state["calls"]})
        if self.path == "/fetched":
            return self._send(200, state["fetched"])
        if self.path.startswith("/web/"):
            state["fetched"].append({"path": self.path, "user_agent": self.headers.get("User-Agent")})
            page = state["pages"].get(self.path)
            if not page:
                return self._send(404, {})
            raw = page.get("body", "").encode(page.get("charset", "utf-8"))
            self.send_response(page.get("status", 200))
            self.send_header("Content-Type", page.get("type", "text/html; charset=utf-8"))
            if page.get("location"):
                self.send_header("Location", page["location"])
            self.send_header("Content-Length", str(len(raw)))
            self.end_headers()
            self.wfile.write(raw)
            return
        self._send(404, {})

    def do_POST(self):
        body = self._body()
        if self.path == "/canned":
            state["canned"].update(body)
            return self._send(200, {})
        if self.path == "/pages":
            state["pages"].update(body)
            return self._send(200, {})
        if self.path == "/mode":
            state["quota"] = bool(body.get("quota"))
            state["delay"] = float(body.get("delay", 0))
            return self._send(200, {})
        if self.path != "/v1/responses":
            return self._send(404, {"error": {"message": "not found"}})
        passage = body["input"][0]["content"][0]["text"]
        record = {"model": body.get("model"), "max_output_tokens": body.get("max_output_tokens"),
                  "store": body.get("store"), "reasoning": body.get("reasoning"),
                  "strict": body.get("text", {}).get("format", {}).get("strict"), "tools": body.get("tools"),
                  "authorized": self.headers.get("Authorization") == f"Bearer {KEY}", "passage": passage}
        state["calls"].append(record)
        time.sleep(state["delay"])  # giả lập lượt gọi đang chạy dở, để thử thao tác chạy song song
        if not record["authorized"]:
            return self._send(401, {"error": {"code": "invalid_api_key", "message": "Incorrect API key"}})
        if state["quota"]:
            return self._send(429, {"error": {"code": "insufficient_quota", "type": "insufficient_quota",
                                              "message": "You exceeded your current quota"}})
        # Khóa "tên_lược_đồ::dấu hiệu" chỉ khớp yêu cầu dùng lược đồ đó; khóa không có "::" khớp mọi yêu cầu.
        schema = body.get("text", {}).get("format", {}).get("name", "")
        record["schema"] = schema
        output = {"concepts": []}
        for key, value in state["canned"].items():
            name, _, marker = key.rpartition("::")
            if (not name or name == schema) and marker in passage:
                output = value
                break
        n = len(state["calls"])
        usage = {"input_tokens": 1000 + n, "input_tokens_details": {"cached_tokens": 0},
                 "output_tokens": 100 + n, "output_tokens_details": {"reasoning_tokens": 0},
                 "total_tokens": 1100 + 2 * n}
        record["usage"] = usage
        self._send(200, {"id": f"resp_fake_{n}", "object": "response", "status": "completed",
                         "model": body.get("model"), "usage": usage,
                         "output": [{"type": "message", "role": "assistant", "content": [
                             {"type": "output_text", "text": json.dumps(output, ensure_ascii=False)}]}]})

    def log_message(self, *args):
        pass


if __name__ == "__main__":
    ThreadingHTTPServer(("0.0.0.0", 8080), Handler).serve_forever()
