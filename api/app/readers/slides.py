import io

from pptx import Presentation

from . import numbers
from .office import A, FALLBACK, M, check_package, find, table_text, text_of, warnings_for

P = "{http://schemas.openxmlformats.org/presentationml/2006/main}"
DECORATION = ("sldNum", "dt", "ftr", "hdr", "sldImg")


def _shapes(container):
    for child in container:
        if child.tag in (P + "sp", P + "graphicFrame", P + "pic"):
            yield child
        elif child.tag != FALLBACK:
            yield from _shapes(child)


def _content(slide):
    """Tiêu đề, phần thân, số hình chưa đọc của một slide hoặc trang ghi chú."""
    title, body, pictures = "", [], 0
    for shape in _shapes(slide.element):
        placeholder = next(find(shape, P + "ph"), None)
        kind = "" if placeholder is None else placeholder.get("type", "")
        if kind in DECORATION:
            continue
        table = next(find(shape, A + "tbl"), None)
        if table is not None:
            text = table_text(table, A)
        elif shape.tag == P + "sp":
            text = "\n".join(filter(None, map(text_of, find(shape, A + "p"))))
        else:
            pictures += 1
            continue
        if kind in ("title", "ctrTitle") and not title:
            title = " ".join(text.split())
        elif text:
            body.append(text)
    return title, "\n".join(body), pictures


def read(data: bytes):
    check_package(data)
    chunks, unread, formulas, pictures = [], [], 0, 0
    for number, slide in enumerate(Presentation(io.BytesIO(data)).slides, 1):
        title, body, slide_pictures = _content(slide)
        formulas += sum(1 for _ in find(slide.element, M + "oMath"))
        pictures += slide_pictures
        location = {"slide": number, "heading_path": [title] if title else []}
        if body or title:
            chunks.append({"text": body or title, "location": location})
        else:
            unread.append(number)
        if slide.has_notes_slide:
            notes = _content(slide.notes_slide)[1]
            if notes:
                chunks.append({"text": notes, "location": {**location, "notes": True}})
    warnings = warnings_for(formulas, pictures)
    if unread:
        warnings.append(f"Không có chữ ở slide {numbers(unread)}.")
    return chunks, warnings
