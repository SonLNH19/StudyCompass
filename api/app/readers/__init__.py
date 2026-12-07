"""Bộ đọc file. Mỗi bộ đọc nhận bytes, trả (chunks, warnings) và chỉ ghi vị trí mà nó xác định được."""

MAX_CHUNKS = 10_000
MAX_OUTPUT_BYTES = 32 * 1024 * 1024


class ReadError(Exception):
    """Lỗi có lời giải thích và cách xử lý dành cho người học."""


class Sections:
    """Theo dõi đường dẫn tiêu đề và thứ tự đoạn trong mục."""

    def __init__(self):
        self.headings, self.paragraph = [], 0

    def heading(self, level, title):
        self.headings = [h for h in self.headings if h[0] < level] + [(level, title)]
        self.paragraph = 0

    def next_location(self):
        self.paragraph += 1
        return {"heading_path": [t for _, t in self.headings if t], "paragraph": self.paragraph}


def numbers(items):
    return ", ".join(map(str, items[:20])) + ("…" if len(items) > 20 else "")
