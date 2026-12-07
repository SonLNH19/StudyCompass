"""Chuẩn hóa chữ tiếng Việt để so tên khái niệm và tìm câu trích trong đoạn nguồn. Không phụ thuộc thư viện ngoài."""
from functools import cached_property
import re
import unicodedata

_TONES = "̣̀́̃̉"
# Hai kiểu đặt dấu thanh: "hòa"/"hoà", "lũy"/"luỹ", "khỏe"/"khoẻ". Đưa về một kiểu để so sánh.
_TONE_PLACEMENT = re.compile(rf"([oOuU])([{_TONES}])([aAeEyY])(?![^\W\d_])")
_PUNCT_EDGES = re.compile(r"^[\W_]+|[\W_]+$")
_SPACES = re.compile(r"\s+")


def canonical_tones(text: str) -> str:
    decomposed = unicodedata.normalize("NFD", text)
    return unicodedata.normalize("NFC", _TONE_PLACEMENT.sub(r"\1\3\2", decomposed))


def name_key(name: str) -> str:
    """Khóa so tên khái niệm: không phân biệt hoa thường, kiểu đặt dấu, khoảng trắng và dấu câu ở hai đầu."""
    text = canonical_tones(unicodedata.normalize("NFC", name)).casefold()
    return _PUNCT_EDGES.sub("", _SPACES.sub(" ", text).strip())


def contains_name(text: str, name: str) -> bool:
    key = name_key(name)
    return bool(key) and key in name_key(text)


# Ký tự đánh dấu Markdown mà model hay bỏ khi chép câu.
_MARKUP = set("*_`")
_EQUIVALENT = {"‘": "'", "’": "'", "“": '"', "”": '"', "–": "-", "—": "-",
               " ": " ", "…": "..."}
_BULLET = re.compile(r"(?m)^[ \t]*(?:[-*+]|\d+[.)])[ \t]+")


def _comparable(text: str, skip: set[int] = frozenset()) -> tuple[str, list[int]]:
    """Chữ đã chuẩn hóa và, với mỗi ký tự, vị trí của nó trong chuỗi gốc."""
    chars, origin = [], []
    for i, ch in enumerate(text):
        if i in skip or ch in _MARKUP:
            continue
        ch = _EQUIVALENT.get(ch, ch)
        if ch.isspace():
            if chars and chars[-1] != " ":
                chars.append(" ")
                origin.append(i)
            continue
        for c in ch:
            chars.append(c)
            origin.append(i)
    while chars and chars[-1] == " ":
        chars.pop()
        origin.pop()
    return "".join(chars), origin


class QuoteIndex:
    """Dùng lại văn bản so sánh và vị trí nguồn trong một lần kiểm chứng."""
    def __init__(self, text: str):
        self.text = text

    @cached_property
    def _source(self):
        text = unicodedata.normalize("NFC", self.text)
        bullets = {i for m in _BULLET.finditer(text) for i in range(m.start(), m.end())}
        comparable, origin = _comparable(text, bullets)
        boundaries = None
        if text != self.text:
            # So khớp trên NFC nhưng API trả vị trí trong chuỗi gốc. Hai dạng
            # có cùng độ dài sau phân rã chuẩn ở mỗi ranh giới tương ứng.
            raw_offsets = {0: 0}
            offset = 0
            for i, ch in enumerate(self.text, 1):
                offset += len(unicodedata.normalize("NFD", ch))
                raw_offsets[offset] = i
            boundaries = [0]
            offset = 0
            for ch in text:
                offset += len(unicodedata.normalize("NFD", ch))
                boundaries.append(raw_offsets.get(offset))
        return comparable, origin, text, boundaries

    def find(self, quote: str) -> tuple[int, int] | None:
        needle, _ = _comparable(unicodedata.normalize("NFC", quote).strip())
        needle = needle.strip()
        if not needle:
            return None
        haystack, origin, text, boundaries = self._source
        at = haystack.find(needle)
        while at >= 0:
            start, end = origin[at], origin[at + len(needle) - 1] + 1
            if boundaries is None:
                return start, end
            first, last = boundaries[start], boundaries[end]
            if first is not None and last is not None and unicodedata.normalize("NFC", self.text[first:last]) == text[start:end]:
                return first, last
            at = haystack.find(needle, at + 1)
        return None


def find_quote(text: str, quote: str) -> tuple[int, int] | None:
    return QuoteIndex(text).find(quote)
