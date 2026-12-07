"""Tạo ảnh và GIF demo cho README từ ảnh chụp của bài thử trình duyệt.

Ảnh nguồn do `python -X utf8 tests/acceptance_web.py` chụp vào `web/test-results/<lượt>/`
(lượt `co-khoa` dùng máy chủ OpenAI giả và file mẫu). Script chỉ cắt, thu nhỏ và giảm màu,
không vẽ thêm gì lên ảnh.

    pip install pillow
    python scripts/tao_anh_demo.py              # ghi vào docs/demo/
    python scripts/tao_anh_demo.py --phase co-khoa

Vùng cắt tính theo bố cục ở bề rộng 1280 px. Khi giao diện đổi, chạy lại bài thử trình duyệt,
chạy script này rồi mở ảnh ra xem; nếu ảnh nguồn ngắn hơn vùng cắt, script dừng và báo file nào.
"""
import argparse
import sys
from pathlib import Path

from PIL import Image

ROOT = Path(__file__).resolve().parent.parent

# Tên thư mục của Playwright có mã băm và chữ có dấu, nên tìm theo mẫu.
SOURCES = {
    "tai-lieu": "sources--*1280px-light/danh-sach.png",
    "ban-do": "path--*1280px-light/tai-lieu-muc-tieu.png",
    "lich": "path--*1280px-light/lich-hoc.png",
    "bai-hoc": "lesson--*1280px-light/doc.png",
    "tra-loi-sai": "lesson--*1280px-light/tra-loi-sai.png",
    "tien-do": "m7--*/sau-khi-sai-1280-light.png",
}

# Ảnh tĩnh trong README: (tên file, nguồn, đỉnh, đáy) theo pixel của ảnh nguồn.
STILLS = [
    ("ban-do-kien-thuc.png", "ban-do", 1150, 2700),
    ("lich-hoc.png", "lich", 0, 1310),
    ("trang-hoc.png", "bai-hoc", 90, 940),
    ("tra-loi-sai.png", "tra-loi-sai", 1500, 2430),
    ("tien-do.png", "tien-do", 0, 2060),
]

# Các khung của GIF, theo thứ tự một vòng học: (nguồn, đỉnh). Mỗi khung cao 800 px.
FRAMES = [
    ("tai-lieu", 0),
    ("ban-do", 1160),
    ("lich", 220),
    ("bai-hoc", 90),
    ("tra-loi-sai", 1500),
    ("tra-loi-sai", 3010),
    ("tien-do", 900),
]
FRAME_HEIGHT = 800
GIF_SIZE = (960, 600)
FRAME_MS = 2500


REMINDER_FILL = (253, 243, 220)  # nền của lời nhắc "Bạn còn buổi học chưa hoàn thành"
REMINDER_MARGIN = 20  # mb-5 dưới lời nhắc (web/components/study-reminder.tsx)


def reminder_height(image):
    """Chiều cao lời nhắc đầu trang, 0 khi không có.

    Lời nhắc chỉ hiện khi ngày chạy bài thử có buổi học chưa xong, nên cùng một màn có thể dài
    thêm một khoảng tùy ngày chạy. Vùng cắt tính theo bố cục không có lời nhắc rồi dời xuống.
    """
    rgb = image.convert("RGB")
    rows = [y for y in range(60, min(400, rgb.height))
            if all(abs(a - b) <= 6 for a, b in zip(rgb.getpixel((rgb.width // 2, y)), REMINDER_FILL))]
    return rows[-1] - rows[0] + 3 + REMINDER_MARGIN if rows else 0  # nền + hai đường viền + lề


def crop(image, top, bottom, name, fixed=False):
    shift = reminder_height(image)
    # Vùng ở dưới lời nhắc thì dời qua nó. Vùng bắt đầu từ đỉnh trang giữ cả lời nhắc và dài thêm
    # tương ứng, trừ khung GIF (fixed) phải giữ đúng chiều cao.
    if top > 0:
        top, bottom = top + shift, bottom + shift
    elif not fixed:
        bottom += shift
    width, height = image.size
    if width != 1280 or bottom > height:
        sys.exit(f"{name}: ảnh {width}x{height}, không cắt được vùng {top}–{bottom} ở bề rộng 1280. "
                 "Sửa vùng cắt trong scripts/tao_anh_demo.py.")
    return image.crop((0, top, width, bottom))


def reduce(image):
    return image.convert("RGB").quantize(colors=256, method=Image.Quantize.MEDIANCUT,
                                         dither=Image.Dither.NONE)


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--phase", default="co-khoa", help="thư mục lượt chạy trong web/test-results")
    parser.add_argument("--out", default=str(ROOT / "docs" / "demo"))
    args = parser.parse_args()

    base = ROOT / "web" / "test-results" / args.phase
    images = {}
    for key, pattern in SOURCES.items():
        found = sorted(base.glob(pattern))
        if len(found) != 1:
            sys.exit(f"Cần đúng một ảnh khớp {base / pattern}, tìm thấy {len(found)}. "
                     "Chạy python -X utf8 tests/acceptance_web.py trước.")
        images[key] = Image.open(found[0])
        print(f"{key}: {found[0].relative_to(ROOT)}")

    out = Path(args.out)
    out.mkdir(parents=True, exist_ok=True)
    for filename, key, top, bottom in STILLS:
        reduce(crop(images[key], top, bottom, key)).save(out / filename, optimize=True)
        print(f"ghi {out / filename}")

    frames = [
        reduce(crop(images[key], top, top + FRAME_HEIGHT, key, fixed=True).resize(GIF_SIZE, Image.Resampling.LANCZOS))
        for key, top in FRAMES
    ]
    gif = out / "vong-hoc.gif"
    frames[0].save(gif, save_all=True, append_images=frames[1:], duration=FRAME_MS, loop=0, optimize=True)
    print(f"ghi {gif} ({len(frames)} khung, {FRAME_MS / 1000:g} giây mỗi khung)")


if __name__ == "__main__":
    main()
