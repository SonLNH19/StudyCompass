import csv
import io
import subprocess

from PIL import Image, ImageOps

from . import ReadError

MAX_PIXELS = 50_000_000
MIN_CONFIDENCE = 50
OCR_TIMEOUT = 90


def _open(data):
    try:
        image = Image.open(io.BytesIO(data), formats=("JPEG", "PNG", "WEBP"))
        if image.width * image.height > MAX_PIXELS:
            raise Image.DecompressionBombError
        image = ImageOps.exif_transpose(image)
        image.load()
    except Image.DecompressionBombError:
        raise ReadError("Ảnh quá lớn (giới hạn 50 triệu điểm ảnh). Hãy thu nhỏ ảnh rồi tải lên lại.")
    except (OSError, SyntaxError):
        raise ReadError("Ảnh bị hỏng hoặc không phải PNG, JPG, WebP. Hãy chụp hoặc xuất lại ảnh.")
    if image.has_transparency_data:
        # Chữ đen trên nền trong suốt sẽ mất nếu bỏ kênh alpha.
        image = image.convert("RGBA")
        image = Image.alpha_composite(Image.new("RGBA", image.size, "white"), image)
    return image.convert("L")


def _ocr(image):
    png = io.BytesIO()
    image.save(png, "PNG", compress_level=1)
    try:
        result = subprocess.run(
            # thresholding_method=2 (Sauvola): ngưỡng theo vùng, nếu không phần ảnh bị bóng mất chữ.
            ["/usr/bin/tesseract", "stdin", "stdout", "-l", "vie+eng", "--psm", "1", "--dpi", "300",
             "-c", "thresholding_method=2", "tsv"],
            input=png.getvalue(),
            stdout=subprocess.PIPE,
            stderr=subprocess.DEVNULL,
            env={"OMP_THREAD_LIMIT": "1"},
            timeout=OCR_TIMEOUT,
            check=True,
        )
    except subprocess.TimeoutExpired:
        raise ReadError("Nhận dạng ảnh quá lâu. Hãy cắt nhỏ ảnh rồi tải lên lại.")
    return csv.DictReader(io.StringIO(result.stdout.decode()), delimiter="\t", quoting=csv.QUOTE_NONE)


def read(data: bytes):
    image = _open(data)
    longest = max(image.size)
    scale = 2 if longest < 1500 else min(1, 4000 / longest)
    if scale != 1:
        image = image.resize([max(1, round(side * scale)) for side in image.size])

    paragraphs = {}
    for row in _ocr(image):
        if row["level"] == "5" and row["text"].strip():
            paragraphs.setdefault((int(row["block_num"]), int(row["par_num"])), []).append(row)

    chunks, skipped = [], 0
    for words in paragraphs.values():
        confidence = sum(float(w["conf"]) for w in words) / len(words)
        if confidence < MIN_CONFIDENCE:
            skipped += 1
            continue
        lines = {}
        for w in words:
            lines.setdefault(int(w["line_num"]), []).append(w["text"])
        left, top = (min(int(w[side]) for w in words) for side in ("left", "top"))
        right = max(int(w["left"]) + int(w["width"]) for w in words)
        bottom = max(int(w["top"]) + int(w["height"]) for w in words)
        location = {
            "paragraph": len(chunks) + 1,
            # Pixel trên ảnh gốc sau khi xoay theo EXIF: trái, trên, rộng, cao.
            "box": [round(v / scale) for v in (left, top, right - left, bottom - top)],
            "ocr_confidence": round(confidence),
        }
        chunks.append({"text": "\n".join(map(" ".join, lines.values())), "location": location})
    if not chunks:
        raise ReadError("Không đọc được chữ trong ảnh. Hãy chụp lại rõ, đủ sáng, thẳng, hoặc tải ảnh có chữ in.")
    warnings = ["Chữ được nhận dạng từ ảnh nên có thể sai hoặc thiếu. Hãy đối chiếu với ảnh gốc."]
    if skipped:
        warnings.append(f"Đã bỏ {skipped} đoạn không đọc rõ.")
    return chunks, warnings
