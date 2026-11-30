# StudyCompass

Từ mục tiêu và tài liệu của người học tới lộ trình có trích dẫn, mẹo học và quiz có kiểm chứng. Xem [đặc tả](StudyCompass.md) và [các mốc triển khai](IMPLEMENTATION.md).

**Đã có: mốc 1.** Người học đăng nhập, tải file Markdown, xem trạng thái xử lý, đọc lại từng đoạn cùng vị trí trong file. Giao diện hiện tại là API và trang Swagger; web Next.js thuộc mốc 7.

## Chạy

Cần Docker có Compose v2. Trong thư mục này:

```powershell
Copy-Item .env.example .env   # rồi đổi hai mật khẩu trong .env
docker compose up -d --build --wait
```

Mở <http://127.0.0.1:8000/docs>. Đổi cổng bằng `API_PORT` trong `.env`.

Dừng và giữ dữ liệu: `docker compose down`. Khởi động lại: `docker compose up -d --wait`. Dữ liệu nằm trong volume `studycompass_db-data`.

## Chạy lại ví dụ từ đầu

Trên trang `/docs`, bấm "Try it out" ở từng mục:

1. `POST /auth/register` với `{"email": "an@example.com", "password": "mat-khau-thu"}`.
2. `POST /auth/login` với cùng nội dung, chép `token`, bấm **Authorize** và dán vào.
3. `POST /sources`, chọn file [samples/hai-muc.md](samples/hai-muc.md). Phản hồi có `id` và `status: processing`.
4. `GET /sources/{source_id}` cho tới khi `status` là `done`. Nếu là `error`, trường `error` nêu lý do và cách xử lý.
5. `GET /sources/{source_id}/chunks` trả bốn đoạn, hai đoạn mỗi mục. `location` gồm `heading_path` (đường dẫn tiêu đề), `paragraph` (đoạn thứ mấy trong mục), `line_start` và `line_end` (dòng trong file). `GET /sources/{source_id}/file` trả file gốc.
6. `docker compose down`, rồi `docker compose up -d --wait`, và làm lại bước 5: kết quả giữ nguyên.
7. Đăng ký và đăng nhập tài khoản thứ hai, Authorize bằng token mới. Gọi lại các đường ở bước 4 và 5 với cùng ID, và `GET /chunks/{chunk_id}`: đều trả 404.

Để xóa sạch và chạy lại từ đầu: `docker compose down -v`. Lệnh này **xóa mọi tài khoản và tài liệu**.

## Kiểm thử

```powershell
python tests/acceptance_m1.py
```

Cần Python 3.11+ và Docker, không cần cài thư viện. Bài thử dựng project Compose riêng `studycompass-test` ở cổng 8099, chạy qua API thật rồi xóa project đó. Dữ liệu ở project `studycompass` không bị đụng tới.

## Lựa chọn kỹ thuật

- **Phân quyền.** API và worker dùng vai trò `studycompass_app`, không sở hữu bảng. RLS áp dụng cho `sources` (gồm cả file gốc) và `chunks`, theo người dùng của phiên. Ứng dụng từ chối chạy nếu vai trò bỏ qua được RLS.
- **Phiên.** Token Bearer ngẫu nhiên, hạn 7 ngày. Cơ sở dữ liệu chỉ lưu SHA-256 của token. Mật khẩu băm bằng scrypt.
- **File gốc** lưu trong PostgreSQL để dùng chung RLS và transaction với đoạn. Giới hạn 5 MB, 10.000 đoạn.
- **Hàng đợi** là bảng `jobs` trong PostgreSQL (`FOR UPDATE SKIP LOCKED`) thay cho Redis: lưu file và xếp tác vụ cùng một transaction, worker chết thì tác vụ trở lại hàng đợi.
- **Đọc file** bằng markdown-it-py trong tiến trình con, không nhận biến môi trường, giới hạn RAM, CPU, thời gian và ghi đĩa. Mỗi đoạn là nguyên văn các dòng của một khối cấp cao nhất: đoạn văn, danh sách, bảng, khối code hoặc trích dẫn. Dòng tiêu đề, đường kẻ ngang, front matter và định nghĩa liên kết không thành đoạn, nhưng vẫn có trong file gốc.
- **Thay đổi lược đồ:** thêm file SQL đánh số vào [api/migrations](api/migrations). Dịch vụ `migrate` chạy các file chưa áp dụng mỗi lần khởi động. Không sửa file đã áp dụng.
