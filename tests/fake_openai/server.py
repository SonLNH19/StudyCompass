"""Máy chủ giả lập OpenAI Responses API cho bài nghiệm thu. Không gọi mạng, không tốn phí.

Bài thử nạp sẵn câu trả lời theo dấu hiệu trong đoạn (POST /canned), bật chế độ hết hạn mức
(POST /mode) và đọc lại các yêu cầu đã nhận (GET /calls). usage trả về là số cố định do máy chủ này đặt,
để kiểm tra hệ thống lưu đúng con số API trả, không phải số token thật.
"""
import json
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

KEY = "test-key-khong-that"
state = {"canned": {}, "quota": False, "calls": []}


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
        self._send(404, {})

    def do_POST(self):
        body = self._body()
        if self.path == "/canned":
            state["canned"].update(body)
            return self._send(200, {})
        if self.path == "/mode":
            state["quota"] = bool(body.get("quota"))
            return self._send(200, {})
        if self.path != "/v1/responses":
            return self._send(404, {"error": {"message": "not found"}})
        passage = body["input"][0]["content"][0]["text"]
        record = {"model": body.get("model"), "max_output_tokens": body.get("max_output_tokens"),
                  "store": body.get("store"), "reasoning": body.get("reasoning"),
                  "strict": body.get("text", {}).get("format", {}).get("strict"),
                  "authorized": self.headers.get("Authorization") == f"Bearer {KEY}", "passage": passage}
        state["calls"].append(record)
        if not record["authorized"]:
            return self._send(401, {"error": {"code": "invalid_api_key", "message": "Incorrect API key"}})
        if state["quota"]:
            return self._send(429, {"error": {"code": "insufficient_quota", "type": "insufficient_quota",
                                              "message": "You exceeded your current quota"}})
        output = next((o for marker, o in state["canned"].items() if marker in passage), {"concepts": []})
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
