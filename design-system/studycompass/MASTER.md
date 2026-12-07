# Design system StudyCompass: hướng C, "Sáng gọn"

Màu và hiệu ứng tham khảo phong cách Prep: nền xám xanh nhạt, thẻ trắng có bóng mềm, xanh dương tươi làm màu chính. Bố cục, font và mọi quy tắc khác giữ như hướng B.

Áp dụng cho web Next.js App Router + Tailwind v4 + shadcn/ui. Chữ của tài liệu dùng font có chân, chữ của ứng dụng dùng font không chân, để nhìn là biết đâu là trích nguyên văn. Khi khác với quy tắc dự án (`AGENTS.md`, chỉ có ở bản làm việc), theo quy tắc dự án.

## Nền tảng

| Mục | Quy định |
| --- | --- |
| Font giao diện (`--font-sans`) | Be Vietnam Pro, 16px / 1,6; chữ nhỏ nhất 14px |
| Font đoạn nguồn (`--font-source`) | Source Serif 4, 18px / 1,75 |
| Nạp font | `next/font/google`, `subsets: ['latin', 'vietnamese']` |
| Bo góc | `--radius` 12px |
| Mật độ | Đệm thẻ 24px, điện thoại 16px; cột đọc tối đa 68ch |
| Sáng / tối | Theo hệ thống, người học đổi bằng nút tròn ở đầu trang: hệ thống (`Monitor`, nền `muted`) → sáng (`Sun`, `warn` trên `warn-bg`) → tối (`Moon`, `info` trên `info-bg`) |

## Token

Khai báo ở `:root` và `.dark`, ánh xạ trong `@theme inline` (`--color-primary: var(--primary)`). Component chỉ dùng token, không dùng mã màu trực tiếp.

| Token | Sáng | Tối |
| --- | --- | --- |
| `background` | `#F4F6FB` | `#0E1525` |
| `foreground`, `card-foreground`, `popover-foreground` | `#0F172A` | `#E7ECF5` |
| `card`, `popover` | `#FFFFFF` | `#172033` |
| `muted`, `secondary` | `#EEF2F9` | `#1F2A40` |
| `accent` (nền mục đang chọn, nút viền khi trỏ) | `#EAF1FE` | `#1A2A4A` |
| `secondary-foreground`, `accent-foreground` | `#0F172A` | `#E7ECF5` |
| `muted-foreground` | `#4B5568` | `#A9B4C7` |
| `primary`, `ring` | `#1F5FE0` | `#8AB4FF` |
| `primary-foreground` | `#FFFFFF` | `#0A1A3A` |
| `border` (chỉ trang trí) | `#E3E8F0` | `#2A3550` |
| `input` (viền ô nhập) | `#7D8799` | `#7A879E` |
| `info` / `info-bg` | `#1E4E8C` / `#E8F0FA` | `#A9CBF5` / `#182B45` |
| `error` / `error-bg` | `#A61B1B` / `#FDECEC` | `#F7B0B0` / `#421B1D` |
| `warn` / `warn-bg` | `#7A4A00` / `#FDF3DC` | `#F0C878` / `#3A2B10` |
| `success` / `success-bg` | `#1B6237` / `#E6F4EA` | `#97D6AC` / `#15321F` |
| `neutral` / `neutral-bg` | `#4A5160` / `#ECEEF1` | `#BCC4CF` / `#2A3038` |

`border` không đủ 3:1, nên không dùng làm dấu hiệu duy nhất của thành phần bấm được.

Tương phản tính từ mã màu, lấy mức thấp hơn giữa sáng và tối: chữ chính 15,4; chữ phụ 6,7; chữ trên nút 5,6; `primary` trên `accent` 4,9; viền ô nhập 3,6; vòng focus trên `muted` 5,0. Tương phản trên giao diện thật: Chưa đo.

## Thẻ trích dẫn

- `<blockquote>` dùng font đoạn nguồn, vạch trái màu `primary`, không cắt bớt câu trích. Bên dưới: icon file, `citation`, nút "Mở trong tài liệu".
- Dùng nguyên chuỗi `citation` của API, không tự ghép từ `location`. Tên file dài thì xuống dòng.
- Khi mở nguồn, tô sáng câu theo `start`/`end` bằng nền `warn-bg` và gạch chân. Phần tử là `<mark>`.
- Không có câu trích thì không hiện nội dung đó. `citation` là `null`: ghi "Đoạn nguồn không còn" và ẩn nút mở.
- Tài liệu là dữ liệu: hiển thị dạng văn bản, không render HTML từ nguồn.

## Nhãn độ tin cậy

| Đại lượng | Dữ liệu | Hiển thị |
| --- | --- | --- |
| Quan hệ tiên quyết | `confidence`, `evidence`, `signals` | "Độ tin cậy 0,70 · 1 căn cứ", mở ra thấy `signals` |
| Chữ nhận dạng từ ảnh | `ocr_confidence` | "Nhận dạng chữ 82/100" và nhắc đối chiếu ảnh gốc |
| Mức nắm vững | `estimated_mastery` | Nhãn của API kèm "ước tính", tách khỏi điểm quiz |

Số trong bảng chỉ minh họa định dạng. Dùng màu `neutral`; không chia cao/thấp và không tô xanh/vàng/đỏ vì chưa có ngưỡng hiệu chỉnh. Quiz và mẹo ghi "Có căn cứ trong tài liệu" kèm thẻ trích dẫn, không gắn phần trăm.

## Trạng thái

Mỗi trạng thái có icon, chữ và thao tác tiếp theo (nếu có); không chỉ dựa vào màu.

| Trạng thái | Dữ liệu | Hiển thị | Thao tác | ARIA |
| --- | --- | --- | --- | --- |
| Đang xử lý | `processing`, `queued`, `generating` | `info`, không có phần trăm giả | Rời trang được | `role="status"` |
| Lỗi đọc | nguồn `error` | `error`, nguyên văn lý do | Xử lý lại, tải file khác | `role="alert"` |
| Lỗi phân tích, tạo bài | phân tích hoặc quiz `error` | `error`, nguyên văn lý do | Thử lại | `role="alert"` |
| Đọc xong, có phần sót | `done` + `warning` | `warn`, nêu phần chưa đọc | Xem đoạn đã đọc | `role="status"` |
| Thiếu căn cứ | quiz `insufficient` | `warn`, nguyên văn `message` | Chưa hiểu, tải thêm tài liệu | `role="status"` |
| Thiếu tài liệu | `missing` của lộ trình | `warn`, tên phần thiếu | Tải thêm, phân tích đoạn gợi ý | văn bản thường |
| Chưa tạo | `not_generated` | `neutral` | Tạo mẹo và quiz | văn bản thường |
| Chưa đủ dữ liệu | giá trị `null` | `neutral`, không vẽ thanh 0% | Làm quiz | văn bản thường |
| Chưa đo | chỉ số chưa đo | `neutral`, "Chưa đo" | Không có | văn bản thường |

Chỉ hiện 0 khi API trả 0. Mức nắm vững chưa có dữ liệu giữ nhãn API "Chưa có lần trả lời". Bước đã nắm hoặc câu đúng dùng `success`; câu sai dùng `error`.

## Trợ năng và chuyển động (WCAG 2.2 AA)

- Vòng focus 2px, cách viền 2px, không bị header che. Vùng chạm 44px trên điện thoại.
- Dùng được ở rộng 320px và khi phóng chữ 200%. Bản đồ khái niệm luôn có danh sách tương đương.
- `<html lang="vi">`. Lỗi của ô nhập nằm cạnh ô và nối bằng `aria-describedby`.
- Hiệu ứng: thẻ (`Card` và khối `border bg-card`) có bóng mềm; nút chính có bóng màu `primary`, đậm hơn khi trỏ; nút lún 1px khi nhấn; mục điều hướng có nền khi trỏ và khi đang chọn.
- Chuyển động 150–200ms, chỉ đổi màu, độ mờ, bóng và dịch 1px khi nhấn. `prefers-reduced-motion: reduce`: tắt hết, icon xoay thành icon tĩnh kèm chữ.
