"""python -m app.readers <đuôi file>: stdin là file, stdout là JSON {chunks, warnings} hoặc {error}."""
import json
import sys
from importlib import import_module

from . import MAX_CHUNKS, MAX_OUTPUT_BYTES, ReadError

READERS = {
    ".md": "markdown",
    ".markdown": "markdown",
    ".pdf": "pdf",
    ".docx": "word",
    ".pptx": "slides",
    ".png": "image",
    ".jpg": "image",
    ".jpeg": "image",
    ".webp": "image",
    ".html": "html",  # chỉ trang do chế độ tự research tải về; người học không tải lên được
}


def clean(value):
    """Bỏ NUL và surrogate lẻ: PostgreSQL không lưu được, PDF thỉnh thoảng sinh ra."""
    if isinstance(value, str):
        return value.replace("\0", "").encode("utf-8", "replace").decode()
    if isinstance(value, list):
        return [clean(v) for v in value]
    if isinstance(value, dict):
        return {k: clean(v) for k, v in value.items()}
    return value


def main(extension, data):
    try:
        chunks, warnings = import_module(f".{READERS[extension]}", __package__).read(data)
        if not chunks:
            raise ReadError("File không có đoạn nội dung nào. Hãy kiểm tra lại file.")
        output = json.dumps(clean({"chunks": chunks, "warnings": warnings})).encode()
        if len(chunks) > MAX_CHUNKS or len(output) > MAX_OUTPUT_BYTES:
            raise ReadError(f"File quá dài (giới hạn {MAX_CHUNKS} đoạn). Hãy chia nhỏ file rồi tải lên lại.")
    except ReadError as e:
        output = json.dumps({"error": str(e)}).encode()
    sys.stdout.buffer.write(output)


if __name__ == "__main__":
    main(sys.argv[1], sys.stdin.buffer.read())
