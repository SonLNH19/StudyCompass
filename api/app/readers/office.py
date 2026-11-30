"""Phần chung của Word và PowerPoint.

Đi trực tiếp trên XML vì API của python-docx/python-pptx bỏ qua content control, chữ chèn khi
theo dõi thay đổi, hộp chữ và mc:AlternateContent (nơi chứa công thức), làm mất nội dung không báo.
"""
import io
import zipfile

from . import ReadError

MAX_UNZIPPED_BYTES = 200 * 1024 * 1024

A = "{http://schemas.openxmlformats.org/drawingml/2006/main}"
M = "{http://schemas.openxmlformats.org/officeDocument/2006/math}"
MC = "{http://schemas.openxmlformats.org/markup-compatibility/2006}"
W = "{http://schemas.openxmlformats.org/wordprocessingml/2006/main}"

FALLBACK = MC + "Fallback"
# Thuộc tính, chữ đã xóa, và hộp chữ (được đọc thành đoạn riêng).
SKIP = {FALLBACK, W + "del", W + "moveFrom", W + "txbxContent", W + "pPr", W + "rPr", A + "pPr", A + "rPr"}
PIECES = {
    M + "oMath": "[công thức]",
    W + "sym": "[ký hiệu]",
    W + "noBreakHyphen": "-",
    **dict.fromkeys([W + "br", W + "cr", A + "br"], "\n"),
    W + "tab": "\t",
}


def check_package(data: bytes):
    if data.startswith(b"\xd0\xcf\x11\xe0"):
        raise ReadError("File có mật khẩu hoặc là định dạng Office cũ. Hãy lưu lại thành .docx hoặc .pptx không mật khẩu.")
    entries = zipfile.ZipFile(io.BytesIO(data)).infolist()
    if sum(e.file_size for e in entries) > MAX_UNZIPPED_BYTES:
        raise ReadError("File quá lớn sau khi giải nén. Hãy chia nhỏ file rồi tải lên lại.")
    if any(e.filename.lower().endswith("vbaproject.bin") for e in entries):
        raise ReadError("File chứa macro. Hãy lưu lại file không có macro rồi tải lên lại.")


def find(element, tag):
    """Các phần tử tag gần nhất bên trong element, bỏ bản dự phòng trùng nội dung."""
    for child in element:
        if child.tag == tag:
            yield child
        elif child.tag != FALLBACK:
            yield from find(child, tag)


def text_of(element) -> str:
    return "".join(_pieces(element)).strip()


def _pieces(element):
    for child in element:
        if child.tag in PIECES:
            yield PIECES[child.tag]
        elif child.tag in (W + "t", A + "t"):
            yield child.text or ""
        elif child.tag not in SKIP:
            yield from _pieces(child)


def table_text(table, ns) -> str:
    rows = (
        " | ".join(
            " ".join(filter(None, map(text_of, find(cell, ns + "p")))) for cell in find(row, ns + "tc")
        )
        for row in find(table, ns + "tr")
    )
    return "\n".join(row for row in rows if row.strip(" |"))


def warnings_for(formulas, pictures):
    warnings = []
    if formulas:
        warnings.append(f"Có {formulas} công thức chưa đọc được; chỗ đó ghi [công thức].")
    if pictures:
        warnings.append(
            f"Có {pictures} hình, biểu đồ hoặc SmartArt chưa được đọc."
            " Nếu chúng có chữ cần học, hãy tải riêng từng ảnh lên."
        )
    return warnings
