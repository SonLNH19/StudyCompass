"""Nhãn trích dẫn của đoạn nguồn. Hàm thuần; API gắn nhãn lúc trả về để giao diện không tự ghép vị trí."""


def citation(filename: str, location: dict) -> str:
    """Vị trí đọc như người học thấy trong file gốc; chỉ dùng thông tin bộ đọc xác định được."""
    # Trang web lưu tên "tiêu đề (tên miền).html"; đuôi file không giúp người đọc tìm vị trí.
    parts = [filename.removesuffix(".html")]
    if "page" in location:
        parts.append(f"trang {location['page']}")
    if "slide" in location:
        parts.append(f"slide {location['slide']}" + (" (ghi chú)" if location.get("notes") else ""))
    if location.get("heading_path") and "slide" not in location:
        parts.append("mục " + " › ".join(location["heading_path"]))
    if "paragraph" in location:
        end = f"–{location['paragraph_end']}" if "paragraph_end" in location else ""
        parts.append(f"{'khối chữ' if 'box' in location else 'đoạn'} {location['paragraph']}{end}")
    if "line_start" in location:
        lines = location["line_start"], location["line_end"]
        parts.append(f"dòng {lines[0]}" if lines[0] == lines[1] else f"dòng {lines[0]}–{lines[1]}")
    return ", ".join(parts)


def with_citations(view):
    """Gắn citation vào mọi đoạn (có filename và location) và mọi căn cứ (chunk_id, quote) trỏ tới đoạn có trong view.
    Làm lúc trả về để lộ trình đã lưu từ trước cũng có nhãn."""
    known = {}

    def dicts(value):
        if isinstance(value, dict):
            yield value
        for v in value.values() if isinstance(value, dict) else value if isinstance(value, list) else ():
            yield from dicts(v)

    found = list(dicts(view))
    for d in found:
        if "filename" in d and "location" in d:
            d["citation"] = citation(d["filename"], d["location"])
            known[str(d.get("chunk_id") or d.get("id"))] = d["citation"]
    for d in found:
        if "chunk_id" in d and "quote" in d and "location" not in d:
            d["citation"] = known.get(str(d["chunk_id"]))
    return view
