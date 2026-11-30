"""Chuẩn hóa chữ tiếng Việt để so tên khái niệm và tìm câu trích trong đoạn nguồn. Không phụ thuộc thư viện ngoài."""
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


def find_quote(text: str, quote: str) -> tuple[int, int] | None:
    """Vị trí [đầu, cuối) của câu trích trong đoạn, hoặc None nếu đoạn không chứa câu đó.

    So nguyên văn, chỉ bỏ qua khác biệt về khoảng trắng, kiểu dấu nháy/gạch, ký hiệu Markdown và
    dấu đầu dòng danh sách. Hai chuỗi đều được đưa về NFC trước.
    """
    text, quote = unicodedata.normalize("NFC", text), unicodedata.normalize("NFC", quote)
    bullets = {i for m in _BULLET.finditer(text) for i in range(m.start(), m.end())}
    haystack, origin = _comparable(text, bullets)
    needle, _ = _comparable(quote.strip())
    needle = needle.strip()
    if not needle:
        return None
    at = haystack.find(needle)
    if at < 0:
        return None
    return origin[at], origin[at + len(needle) - 1] + 1
