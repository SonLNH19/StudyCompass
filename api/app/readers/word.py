import io
import re

from docx import Document

from . import Sections
from .office import A, M, SKIP, W, check_package, find, table_text, text_of, warnings_for

# Khung chứa hộp chữ, đã được đọc thành đoạn; các khung khác là hình, biểu đồ, SmartArt.
TEXT_SHAPES = ("wordprocessingShape", "wordprocessingGroup", "wordprocessingCanvas")


def _blocks(container):
    """Đoạn và bảng theo thứ tự trong tài liệu, kể cả trong content control, phần chèn và hộp chữ."""
    for child in container:
        if child.tag in (W + "p", W + "tbl"):
            yield child
            for box in find(child, W + "txbxContent") if child.tag == W + "p" else ():
                yield from _blocks(box)
        elif child.tag not in SKIP:
            yield from _blocks(child)


def _heading_levels(styles):
    """style id → cấp tiêu đề, theo cấp dàn bài hoặc tên chuẩn, kế thừa từ style cha."""
    by_id = {s.get(W + "styleId"): s for s in find(styles, W + "style")}

    def level(style_id, seen=()):
        style = by_id.get(style_id)
        if style is None or style_id in seen:
            return None
        outline = _value(style, "outlineLvl")
        if outline:
            return int(outline) + 1
        name = (_value(style, "name") or "").lower()
        if match := re.fullmatch(r"heading ([1-9])", name):
            return int(match[1])
        if name == "title":
            return 0
        return level(_value(style, "basedOn"), (*seen, style_id))

    return {style_id: level(style_id) for style_id in by_id}


def _value(element, name):
    found = next(find(element, W + name), None)
    return None if found is None else found.get(W + "val")


def read(data: bytes):
    check_package(data)
    document = Document(io.BytesIO(data))
    body = document.element.body
    levels = _heading_levels(document.styles.element)

    chunks, sections = [], Sections()
    for block in _blocks(body):
        if block.tag == W + "tbl":
            text = table_text(block, W)
        else:
            text = text_of(block)
            properties = block.find(W + "pPr")
            level = None
            if properties is not None:
                outline = _value(properties, "outlineLvl")
                level = int(outline) + 1 if outline else levels.get(_value(properties, "pStyle"))
            # Cấp dàn bài 9 của Word nghĩa là văn bản thường.
            if level is not None and level <= 9:
                if text:
                    sections.heading(level, " ".join(text.split()))
                continue
        if text:
            chunks.append({"text": text, "location": sections.next_location()})

    pictures = sum(not g.get("uri", "").endswith(TEXT_SHAPES) for g in find(body, A + "graphicData"))
    return chunks, warnings_for(sum(1 for _ in find(body, M + "oMath")), pictures)
