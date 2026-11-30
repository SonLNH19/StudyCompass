# StudyCompass

Từ mục tiêu và tài liệu của người học tới lộ trình có trích dẫn, mẹo học và quiz có kiểm chứng. Xem [đặc tả](StudyCompass.md) và [các mốc triển khai](IMPLEMENTATION.md).

**Đã có: mốc 1 và 2, cùng phần nhận ảnh.** Người học đăng nhập, tải tài liệu, xem trạng thái xử lý, đọc lại từng đoạn cùng vị trí trong file, và chạy lại việc xử lý. Giao diện hiện tại là API và trang Swagger; web Next.js thuộc mốc 7.

| Định dạng | Mỗi đoạn là | Vị trí trong `location` |
| --- | --- | --- |
| Markdown (`.md`, `.markdown`) | một khối: đoạn văn, danh sách, bảng, code, trích dẫn | `heading_path`, `paragraph`, `line_start`, `line_end` |
| PDF (`.pdf`) | chữ của một trang | `page` |
| Word (`.docx`) | một đoạn văn hoặc một bảng | `heading_path`, `paragraph` |
| PowerPoint (`.pptx`) | chữ của một slide, hoặc ghi chú của slide | `slide`, `heading_path` (tiêu đề slide), `notes` |
| Ảnh (`.png`, `.jpg`, `.jpeg`, `.webp`) | một khối chữ nhận dạng được | `paragraph`, `box` (trái, trên, rộng, cao, tính bằng pixel), `ocr_confidence` (0–100) |

`heading_path` là đường dẫn tiêu đề, `paragraph` là thứ tự đoạn trong mục (với ảnh là trong cả ảnh).

## Chạy

Cần Docker có Compose v2. Không cần OpenAI API key. Trong thư mục này:

```powershell
Copy-Item .env.example .env   # rồi đổi hai mật khẩu trong .env
docker compose up -d --build --wait
```

Mở <http://127.0.0.1:8000/docs>. Đổi cổng bằng `API_PORT` trong `.env`. Lần dựng đầu tải thêm Tesseract nên lâu hơn.

Dừng và giữ dữ liệu: `docker compose down`. Khởi động lại: `docker compose up -d --wait`. Dữ liệu nằm trong volume `studycompass_db-data`. Khi cập nhật mã, chạy lại `docker compose up -d --build --wait`: lược đồ được nâng cấp, dữ liệu cũ giữ nguyên.

## Chạy lại ví dụ từ đầu

Trên trang `/docs`, bấm "Try it out" ở từng mục:

1. `POST /auth/register` với `{"email": "an@example.com", "password": "mat-khau-thu"}`.
2. `POST /auth/login` với cùng nội dung, chép `token`, bấm **Authorize** và dán vào.
3. `POST /sources`, chọn một file `hai-muc.*` trong [samples](samples). Phản hồi có `id` và `status: processing`.
4. `GET /sources/{source_id}` cho tới khi `status` là `done` hoặc `error`. Trường `error` nêu lý do và cách xử lý. Trường `warning` nêu phần chưa đọc được dù đã xong, ví dụ trang PDF không có lớp chữ.
5. `GET /sources/{source_id}/chunks` trả các đoạn. Mỗi đoạn có `id`, `source_id`, `filename`, `position`, `text` và `location`; `GET /chunks/{chunk_id}` trả một đoạn với cùng các trường. `GET /sources/{source_id}/file` trả file gốc để đối chiếu. Với `hai-muc.pdf`, câu "Logarit cơ số a…" nằm ở trang 2; với `hai-muc.pptx`, ở slide 2; với `hai-muc.docx`, ở đoạn 1 của mục Logarit.
6. `POST /sources/{source_id}/reprocess` rồi làm lại bước 4 và 5: số đoạn và `id` từng đoạn không đổi.
7. Tải [samples/trang-quet.pdf](samples/trang-quet.pdf): `status` là `error`, `error` cho biết PDF không có lớp chữ.
8. `docker compose down`, rồi `docker compose up -d --wait`, và làm lại bước 5: kết quả giữ nguyên.
9. Đăng ký và đăng nhập tài khoản thứ hai, Authorize bằng token mới. Gọi lại các đường ở bước 4, 5 và 6 với cùng ID: đều trả 404.

Để xóa sạch và chạy lại từ đầu: `docker compose down -v`. Lệnh này **xóa mọi tài khoản và tài liệu**.

## Kiểm thử

```powershell
python tests/acceptance_m1.py   # Markdown, phiên, quyền truy cập
python tests/acceptance_m2.py   # PDF, Word, PowerPoint, ảnh, file hỏng, chạy lại, quyền truy cập
```

Cần Python 3.11+ và Docker, không cần cài thư viện. Chạy lần lượt, không chạy song song. Bài thử dựng project Compose riêng `studycompass-test` ở cổng 8099, chạy qua API thật rồi xóa project đó. Dữ liệu ở project `studycompass` không bị đụng tới.

File mẫu: PDF và PNG do Edge xuất, Word và PowerPoint do LibreOffice xuất, `trang-quet.pdf` là PDF chỉ chứa ảnh, `anh-bong.jpg` là ảnh PNG đó thêm bóng giả lập.

## Lựa chọn kỹ thuật

- **Phân quyền.** API và worker dùng vai trò `studycompass_app`, không sở hữu bảng. RLS áp dụng cho `sources` (gồm cả file gốc) và `chunks`, theo người dùng của phiên. Ứng dụng từ chối chạy nếu vai trò bỏ qua được RLS.
- **Phiên.** Token Bearer ngẫu nhiên, hạn 7 ngày. Cơ sở dữ liệu chỉ lưu SHA-256 của token. Mật khẩu băm bằng scrypt.
- **File gốc** lưu trong PostgreSQL để dùng chung RLS và transaction với đoạn. Giới hạn 20 MB, 10.000 đoạn.
- **Hàng đợi** là bảng `jobs` trong PostgreSQL (`FOR UPDATE SKIP LOCKED`) thay cho Redis: lưu file và xếp tác vụ cùng một transaction, worker chết thì tác vụ trở lại hàng đợi. File làm bộ đọc chết ba lần thì báo lỗi, không chặn file khác.
- **Chạy lại** giữ `id` của đoạn không đổi nội dung. Nếu lần chạy lại lỗi, các đoạn đã có vẫn còn.
- **Cách ly.** Chỉ container `reader` mở file của người dùng. Container này không có mạng, không có thông tin cơ sở dữ liệu, hệ thống file chỉ đọc, và nói chuyện với worker qua Unix socket. Mỗi file được đọc trong một tiến trình riêng có giới hạn RAM, CPU, thời gian và không được ghi đĩa.
- **Bộ đọc:** markdown-it-py, pypdf, python-docx, python-pptx, Tesseract (tiếng Việt và tiếng Anh). File chứa macro, file có mật khẩu và file giải nén quá 200 MB bị từ chối.
- **Giới hạn đã biết.** PDF quét chưa được OCR tự động: tải ảnh từng trang. Công thức Word/PowerPoint hiện là `[công thức]`; hình, biểu đồ và SmartArt bên trong được đếm trong `warning` nhưng chưa đọc. Đầu/chân trang và chú thích cuối trang của Word chưa đọc. OCR dành cho chữ in, chụp thẳng (lệch dưới khoảng 3°): chữ viết tay, công thức và hình vẽ có thể sai hoặc bị bỏ.
- **Thay đổi lược đồ:** thêm file SQL đánh số vào [api/migrations](api/migrations). Dịch vụ `migrate` chạy các file chưa áp dụng mỗi lần khởi động. Không sửa file đã áp dụng.
