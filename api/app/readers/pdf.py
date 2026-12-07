import io
import unicodedata

from pypdf import PdfReader

from . import ReadError, numbers


def _page_text(page):
    try:
        text = unicodedata.normalize("NFC", page.extract_text()).strip()
    except Exception:
        return ""  # Một trang hỏng không làm mất các trang khác; trang này được nêu trong cảnh báo.
    # Font thiếu bảng mã cho ra ký tự điều khiển hoặc vùng riêng: không phải chữ đọc được.
    bad = sum(unicodedata.category(c) in ("Cc", "Co", "Cn") and c not in "\n\r\t" or c == "�" for c in text)
    return "" if bad > 0.3 * len(text) else text


def read(data: bytes):
    pdf = PdfReader(io.BytesIO(data))
    if pdf.is_encrypted and not pdf.decrypt(""):
        raise ReadError("PDF có mật khẩu. Hãy tải lên bản đã bỏ mật khẩu.")
    chunks, unread = [], []
    for number, page in enumerate(pdf.pages, 1):
        text = _page_text(page)
        if text:
            # Chỉ ghi số trang: lớp chữ PDF không cho biết ranh giới mục hay đoạn văn.
            chunks.append({"text": text, "location": {"page": number}})
        else:
            unread.append(number)
    if unread and not chunks:
        raise ReadError(
            "PDF không có lớp chữ đọc được, có thể là bản quét."
            " Hãy tải lên PDF có lớp chữ hoặc ảnh chụp từng trang (PNG, JPG)."
        )
    if unread:
        return chunks, [
            f"Không đọc được chữ ở trang {numbers(unread)} (trang trống hoặc bản quét)."
            " Nếu trang có nội dung, hãy tải lên ảnh chụp trang đó."
        ]
    return chunks, []
