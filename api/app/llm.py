"""Gọi OpenAI Responses API bằng thư viện chuẩn. Không ghi khóa vào log hay thông báo lỗi."""
import json
import os
import urllib.error
import urllib.request
from dataclasses import dataclass, field

DEFAULT_BASE_URL = "https://api.openai.com/v1"
TIMEOUT_SECONDS = 90
MAX_RESPONSE_BYTES = 2 * 1024 * 1024


@dataclass
class Settings:
    api_key: str
    model: str
    base_url: str
    reasoning_effort: str
    max_calls_per_day: int


def settings() -> Settings:
    return Settings(
        api_key=os.environ.get("OPENAI_API_KEY", "").strip(),
        model=os.environ.get("OPENAI_MODEL", "").strip(),
        base_url=(os.environ.get("OPENAI_BASE_URL", "").strip() or DEFAULT_BASE_URL).rstrip("/"),
        reasoning_effort=os.environ.get("OPENAI_REASONING_EFFORT", "none").strip(),
        max_calls_per_day=int(os.environ.get("OPENAI_MAX_CALLS_PER_DAY", "50") or 0),
    )


@dataclass
class Call:
    """Kết quả một lần gọi, kể cả khi lỗi. usage là số liệu API trả về, không ước tính."""
    status: str                 # ok, incomplete, refused, http_error, network_error, invalid_output
    http_status: int | None = None
    error_code: str | None = None
    message: str | None = None
    response_id: str | None = None
    response_model: str | None = None
    usage: dict | None = None
    output_text: str | None = None
    output: dict | None = field(default=None)

    @property
    def retryable(self) -> bool:
        return self.status == "network_error" or (
            self.status == "http_error" and (self.http_status in (408, 409, 500, 502, 503, 504)
                                             or (self.http_status == 429 and self.error_code != "insufficient_quota")))


def _error_fields(raw: bytes) -> tuple[str | None, str | None]:
    try:
        error = json.loads(raw).get("error") or {}
        return error.get("code") or error.get("type"), error.get("message")
    except (ValueError, AttributeError):
        return None, None


def create_response(config: Settings, body: dict) -> Call:
    request = urllib.request.Request(
        f"{config.base_url}/responses",
        data=json.dumps(body).encode(),
        headers={"Authorization": f"Bearer {config.api_key}", "Content-Type": "application/json"},
        method="POST",
    )
    try:
        with urllib.request.urlopen(request, timeout=TIMEOUT_SECONDS) as response:
            raw = response.read(MAX_RESPONSE_BYTES + 1)
    except urllib.error.HTTPError as e:
        code, message = _error_fields(e.read(65536))
        return Call("http_error", http_status=e.code, error_code=code, message=message)
    except (urllib.error.URLError, TimeoutError, OSError) as e:
        return Call("network_error", message=type(e).__name__)
    if len(raw) > MAX_RESPONSE_BYTES:
        return Call("invalid_output", message="phản hồi quá lớn")
    try:
        data = json.loads(raw)
    except ValueError:
        return Call("invalid_output", message="phản hồi không phải JSON")
    call = Call("ok", http_status=200, response_id=data.get("id"), response_model=data.get("model"),
                usage=data.get("usage"))
    if data.get("status") == "incomplete":
        call.status = "incomplete"
        call.error_code = (data.get("incomplete_details") or {}).get("reason")
        return call
    if data.get("status") not in (None, "completed"):
        call.status, call.error_code = "http_error", data.get("status")
        call.message = ((data.get("error") or {}).get("message"))
        return call
    texts = []
    for item in data.get("output") or []:
        if item.get("type") != "message":
            continue
        for part in item.get("content") or []:
            if part.get("type") == "refusal":
                call.status, call.message = "refused", part.get("refusal")
                return call
            if part.get("type") == "output_text":
                texts.append(part.get("text", ""))
    call.output_text = "".join(texts)
    try:
        call.output = json.loads(call.output_text)
    except ValueError:
        call.status, call.message = "invalid_output", "nội dung không phải JSON"
    return call


def usage_numbers(usage: dict | None) -> dict:
    """Các con số chính trong usage do API trả về; None khi API không trả."""
    usage = usage or {}
    return {
        "input_tokens": usage.get("input_tokens"),
        "cached_input_tokens": (usage.get("input_tokens_details") or {}).get("cached_tokens"),
        "output_tokens": usage.get("output_tokens"),
        "reasoning_tokens": (usage.get("output_tokens_details") or {}).get("reasoning_tokens"),
        "total_tokens": usage.get("total_tokens"),
    }


def user_message(call: Call) -> str:
    """Thông báo cho người học, không chứa khóa hay nội dung yêu cầu."""
    if call.status == "incomplete":
        return "Kết quả bị cắt vì vượt giới hạn token đầu ra. Hãy chọn đoạn ngắn hơn."
    if call.status == "refused":
        return "Model từ chối phân tích đoạn này."
    if call.status == "invalid_output":
        return "Model trả kết quả không đúng định dạng. Hãy thử lại."
    if call.status == "network_error":
        return "Không kết nối được tới OpenAI. Hãy thử lại sau."
    if call.http_status == 401:
        return "OpenAI từ chối khóa API. Kiểm tra OPENAI_API_KEY ở máy chủ."
    if call.http_status == 429 and call.error_code == "insufficient_quota":
        return "Tài khoản OpenAI đã hết hạn mức. Tải và đọc tài liệu vẫn dùng bình thường."
    if call.http_status == 429:
        return "OpenAI đang giới hạn tốc độ. Hãy thử lại sau ít phút."
    if call.http_status in (400, 404):
        return f"OpenAI không nhận yêu cầu ({call.error_code or call.http_status}). Kiểm tra OPENAI_MODEL và OPENAI_REASONING_EFFORT."
    return f"OpenAI báo lỗi ({call.error_code or call.http_status}). Hãy thử lại sau."
