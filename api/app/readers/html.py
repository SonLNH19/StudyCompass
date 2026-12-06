"""Trang web đã tải về (UTF-8). Chỉ lấy chữ của các khối nội dung; bỏ script, menu, chân trang, biểu mẫu.
Khối mà quá nửa chữ nằm trong liên kết (menu, mục lục không bọc <nav>) cũng bị bỏ, và cả mục <li> có liên kết dài
chiếm từ một phần tư chữ trở lên hoặc mở đầu bằng liên kết đó (thẻ giới thiệu bài khác: tiêu đề là liên kết, kèm dòng
mô tả). Phần tử bị ẩn (hidden, display:none) và phần tử có id/class mang dấu hiệu phần viền (bình luận, bài khác, xem
thêm, hộp thoại, chia sẻ…) bị bỏ cả cây con.

Mỗi đoạn gộp các khối liền nhau trong cùng mục, tối đa CHUNK_CHARS ký tự, để mỗi lần trích khái niệm có đủ ngữ cảnh.
Vị trí: đường dẫn tiêu đề và thứ tự khối trong mục (paragraph … paragraph_end).
"""
import re
from html.parser import HTMLParser

from . import ReadError, Sections

CHUNK_CHARS = 2500
LINK_CARD_CHARS = 20  # liên kết ngắn hơn ("xem ví dụ") là liên kết trong câu, không phải tiêu đề thẻ
SKIP = {"script", "style", "noscript", "nav", "header", "footer", "aside", "form", "svg", "template", "iframe",
        "button", "select", "textarea", "object", "canvas", "math"}
HEADINGS = {f"h{i}" for i in range(1, 7)}
BLOCKS = {"p", "li", "pre", "blockquote", "dd", "dt", "td", "th", "figcaption", "caption"}
MAIN = {"main", "article"}
VOID = {"area", "base", "br", "col", "embed", "hr", "img", "input", "link", "meta", "param", "source", "track", "wbr"}
# Từ trong id/class (tách theo ký tự không phải chữ, số) cho thấy phần viền của trang, không phải nội dung bài.
# Nhóm chắc chắn luôn bị bỏ; nhóm bố cục bị bỏ trừ khi đi kèm từ chỉ nội dung (ví dụ "content-pane-wrapper--sidebar"
# của OpenStax là khung bài chính).
BOILERPLATE = {"comment", "comments", "related", "other", "readmore", "modal", "popup", "share", "social", "copyright",
               "subscribe", "newsletter", "feedback", "gopy"}
LAYOUT = {"sidebar", "footer", "breadcrumb", "breadcrumbs", "banner", "ads", "advert", "advertisement"}
CONTENT_WORDS = {"content", "main", "article", "body", "post", "entry"}


def _unwanted(attrs) -> bool:
    a = {k: v or "" for k, v in attrs}
    if "hidden" in a or "display:none" in a.get("style", "").replace(" ", "").lower():
        return True
    words = set(re.split(r"[^a-z0-9]+", f"{a.get('id', '')} {a.get('class', '')}".lower()))
    return bool(words & BOILERPLATE or (words & LAYOUT and not words & CONTENT_WORDS))


class _Blocks(HTMLParser):
    def __init__(self):
        super().__init__(convert_charrefs=True)
        self.skip = self.main = self.link = 0
        self.drop = None  # [thẻ, độ sâu] của phần tử đang bị bỏ cả cây con; với <li>, độ sâu là số danh sách lồng bên trong
        self.unwanted = False  # khối đang mở bị bỏ (thẻ <p>, <li> có thể không đóng nên không bỏ theo cây con)
        self.link_chars = 0
        self.items = []  # mỗi <li> đang mở: [khối đầu tiên, chữ trong liên kết, tổng số chữ, chữ đầu tiên nằm trong liên kết]
        self.kind, self.parts, self.blocks = None, [], []

    def _flush(self):
        raw = "".join(self.parts)
        if self.kind in HEADINGS:
            # Có trang nhét cả câu tóm tắt vào thẻ tiêu đề sau dấu xuống dòng: tên mục chỉ là dòng đầu.
            raw = next((line for line in raw.splitlines() if line.strip()), "")
        text = " ".join(raw.split())
        if text and self.kind and not self.unwanted and self.link_chars * 2 <= len(text.replace(" ", "")):
            self.blocks.append((self.kind, text, self.main > 0))
        self.kind, self.parts, self.link_chars, self.unwanted = None, [], 0, False

    def handle_starttag(self, tag, attrs):
        if self.drop and self.drop[0] == "li":
            # <li> có thể không đóng: mục kế tiếp cùng danh sách kết thúc mục bị bỏ.
            if tag == "li" and self.drop[1] == 0:
                self.drop = None
            else:
                self.drop[1] += tag in ("ul", "ol")
                return
        if self.drop:
            self.drop[1] += tag == self.drop[0]
            return
        if tag in SKIP:
            self.skip += 1
        if self.skip:
            return
        if tag not in VOID and _unwanted(attrs):
            if tag in HEADINGS or (tag in BLOCKS and tag != "li"):
                self._flush()
                self.kind, self.unwanted = tag, True
            else:
                self.drop = [tag, 0 if tag == "li" else 1]
            return
        if tag in MAIN:
            self.main += 1
        if tag == "a":
            self.link += 1
        if tag in HEADINGS or tag in BLOCKS:
            self._flush()
            self.kind = tag
        if tag == "li":
            self.items.append([len(self.blocks), 0, 0, None])
        elif tag == "br":
            self.parts.append(" ")

    def handle_endtag(self, tag):
        if self.drop and self.drop[0] == "li":
            if self.drop[1] == 0 and tag in ("li", "ul", "ol"):
                self.drop = None  # mục đóng, hoặc danh sách chứa nó đóng
                if tag == "li":
                    return
            else:
                self.drop[1] -= tag in ("ul", "ol")
                return
        if self.drop:
            self.drop[1] -= tag == self.drop[0]
            if self.drop[1] <= 0:
                self.drop = None
            return
        if tag in SKIP:
            self.skip = max(0, self.skip - 1)
            return
        if self.skip:
            return
        if tag in HEADINGS or tag in BLOCKS:
            self._flush()
        if tag == "li" and self.items:
            first, links, total, opens_with_link = self.items.pop()
            # Thẻ giới thiệu bài khác: tiêu đề là liên kết kèm dòng mô tả. Bỏ cả mục, kể cả dòng mô tả.
            if links >= LINK_CARD_CHARS and (links * 4 >= total or opens_with_link):
                del self.blocks[first:]
        if tag in MAIN:
            self.main = max(0, self.main - 1)
        if tag == "a":
            self.link = max(0, self.link - 1)

    def handle_data(self, data):
        if self.skip or self.drop:
            return
        chars = len("".join(data.split()))
        for item in self.items:
            item[1] += chars if self.link else 0
            item[2] += chars
            if chars and item[3] is None:
                item[3] = self.link > 0
        if self.kind:
            self.parts.append(data)
            if self.link:
                self.link_chars += chars


def read(data: bytes):
    try:
        text = data.decode("utf-8")
    except UnicodeDecodeError:
        raise ReadError("Trang web không phải UTF-8.")
    parser = _Blocks()
    parser.feed(text)
    parser.close()
    parser._flush()
    blocks = parser.blocks
    # Trang có <main> hoặc <article>: chỉ lấy phần đó, bỏ phần viền còn sót.
    if any(in_main for *_, in_main in blocks):
        blocks = [b for b in blocks if b[2]]

    chunks, sections, texts, first, index = [], Sections(), [], 0, 0

    def emit():
        if texts:
            location = {"heading_path": [t for _, t in sections.headings if t], "paragraph": first}
            if index > first:
                location["paragraph_end"] = index
            chunks.append({"text": "\n\n".join(texts), "location": location})
            texts.clear()

    for kind, block, _ in blocks:
        if kind in HEADINGS:
            emit()
            sections.heading(int(kind[1]), block)
            index = 0
            continue
        if texts and sum(map(len, texts)) + len(block) > CHUNK_CHARS:
            emit()
        index += 1
        if not texts:
            first = index
        texts.append(block[: CHUNK_CHARS * 2])
    emit()
    if not chunks:
        raise ReadError("Trang web không có đoạn chữ nào đọc được.")
    return chunks, []
