import re

from markdown_it import MarkdownIt

from . import ReadError, Sections


def _blank_front_matter(lines):
    # CommonMark hiểu front matter YAML là tiêu đề; xóa trắng để giữ nguyên số dòng.
    if lines[0].rstrip() == "---" and len(lines) > 1 and re.match(r"[\w-]+\s*:", lines[1]):
        for i in range(1, len(lines)):
            if lines[i].rstrip() == "---":
                return [""] * (i + 1) + lines[i + 1 :]
            if not lines[i].strip():
                break
    return lines


def read(data: bytes):
    try:
        text = data.decode("utf-8-sig")
    except UnicodeDecodeError:
        raise ReadError("File không phải UTF-8. Hãy lưu lại file bằng UTF-8 rồi tải lên lại.")
    if "\0" in text:
        raise ReadError("File chứa dữ liệu nhị phân. Hãy tải lên file Markdown dạng văn bản.")

    # Chuẩn hóa như markdown-it để số dòng khớp; splitlines() tách cả ở \x0b,  .
    lines = text.replace("\r\n", "\n").replace("\r", "\n").split("\n")
    parsed = _blank_front_matter(lines)
    tokens = MarkdownIt().parse("\n".join(parsed))

    chunks, sections = [], Sections()
    for i, token in enumerate(tokens):
        if token.level or not token.map or token.type == "hr":
            continue
        if token.type == "heading_open":
            title = "".join(
                " " if c.type in ("softbreak", "hardbreak") else c.content
                for c in tokens[i + 1].children
            )
            sections.heading(int(token.tag[1]), title)
            continue
        start, end = token.map
        while end > start and not parsed[end - 1].strip():
            end -= 1
        if start == end:
            continue
        location = {**sections.next_location(), "line_start": start + 1, "line_end": end}
        chunks.append({"text": "\n".join(lines[start:end]), "location": location})
    return chunks, []
