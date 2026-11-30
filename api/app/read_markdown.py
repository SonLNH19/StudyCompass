"""Chạy trong tiến trình riêng: stdin là file Markdown, stdout là JSON {chunks} hoặc {error}."""
import json
import re
import sys

from markdown_it import MarkdownIt

MAX_CHUNKS = 10_000


def _blank_front_matter(lines):
    # CommonMark hiểu front matter YAML là tiêu đề; xóa trắng để giữ nguyên số dòng.
    if lines[0].rstrip() == "---" and len(lines) > 1 and re.match(r"[\w-]+\s*:", lines[1]):
        for i in range(1, len(lines)):
            if lines[i].rstrip() == "---":
                return [""] * (i + 1) + lines[i + 1 :]
            if not lines[i].strip():
                break
    return lines


def read(data: bytes) -> dict:
    try:
        text = data.decode("utf-8-sig")
    except UnicodeDecodeError:
        return {"error": "File không phải UTF-8. Hãy lưu lại file bằng UTF-8 rồi tải lên lại."}
    if "\0" in text:
        return {"error": "File chứa dữ liệu nhị phân. Hãy tải lên file Markdown dạng văn bản."}

    # Chuẩn hóa như markdown-it để số dòng khớp; splitlines() tách cả ở \x0b,  .
    lines = text.replace("\r\n", "\n").replace("\r", "\n").split("\n")
    parsed = _blank_front_matter(lines)
    tokens = MarkdownIt().parse("\n".join(parsed))

    chunks, headings, paragraph = [], [], 0
    for i, token in enumerate(tokens):
        if token.level or not token.map or token.type == "hr":
            continue
        if token.type == "heading_open":
            level = int(token.tag[1])
            title = "".join(
                " " if c.type in ("softbreak", "hardbreak") else c.content
                for c in tokens[i + 1].children
            )
            headings = [h for h in headings if h[0] < level] + [(level, title)]
            paragraph = 0
            continue
        start, end = token.map
        while end > start and not parsed[end - 1].strip():
            end -= 1
        if start == end:
            continue
        if len(chunks) == MAX_CHUNKS:
            return {"error": f"File có hơn {MAX_CHUNKS} đoạn. Hãy chia nhỏ file rồi tải lên lại."}
        paragraph += 1
        chunks.append(
            {
                "text": "\n".join(lines[start:end]),
                "location": {
                    "heading_path": [title for _, title in headings if title],
                    "paragraph": paragraph,
                    "line_start": start + 1,
                    "line_end": end,
                },
            }
        )
    if not chunks:
        return {"error": "File không có đoạn nội dung nào. Hãy kiểm tra lại file."}
    return {"chunks": chunks}


if __name__ == "__main__":
    print(json.dumps(read(sys.stdin.buffer.read())))
