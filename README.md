# StudyCompass

Từ mục tiêu và tài liệu của người học tới lộ trình có trích dẫn, mẹo học và quiz có kiểm chứng. Xem [đặc tả](StudyCompass.md) và [các mốc triển khai](IMPLEMENTATION.md).

**Đã có: mốc 1 tới 4, cùng phần nhận ảnh.** Người học đăng nhập, tải tài liệu, đọc lại từng đoạn cùng vị trí trong file (mốc 1, 2); chọn một đoạn để trích khái niệm, xem từng khái niệm cạnh câu trích làm căn cứ, nhập mục tiêu và nhận lộ trình theo thứ tự tiên quyết kèm phần tài liệu còn thiếu (mốc 3); xếp lịch theo ngày rảnh, giờ rảnh và deadline, xếp lại khi lỡ buổi (mốc 4). Giao diện hiện tại là API và trang Swagger; web Next.js thuộc mốc 7.

| Định dạng | Mỗi đoạn là | Vị trí trong `location` |
| --- | --- | --- |
| Markdown (`.md`, `.markdown`) | một khối: đoạn văn, danh sách, bảng, code, trích dẫn | `heading_path`, `paragraph`, `line_start`, `line_end` |
| PDF (`.pdf`) | chữ của một trang | `page` |
| Word (`.docx`) | một đoạn văn hoặc một bảng | `heading_path`, `paragraph` |
| PowerPoint (`.pptx`) | chữ của một slide, hoặc ghi chú của slide | `slide`, `heading_path` (tiêu đề slide), `notes` |
| Ảnh (`.png`, `.jpg`, `.jpeg`, `.webp`) | một khối chữ nhận dạng được | `paragraph`, `box` (trái, trên, rộng, cao, tính bằng pixel), `ocr_confidence` (0–100) |

`heading_path` là đường dẫn tiêu đề, `paragraph` là thứ tự đoạn trong mục (với ảnh là trong cả ảnh).

## Chạy

Cần Docker có Compose v2. Tải và đọc tài liệu không cần OpenAI API key; chỉ phần trích khái niệm cần. Trong thư mục này:

```powershell
Copy-Item .env.example .env   # rồi đổi hai mật khẩu trong .env
docker compose up -d --build --wait
```

Mở <http://127.0.0.1:8000/docs>. Đổi cổng bằng `API_PORT` trong `.env`. Lần dựng đầu tải thêm Tesseract nên lâu hơn.

### OpenAI

Thêm khóa vào `.env` (file này không vào Git), rồi `docker compose up -d --wait`:

```
OPENAI_API_KEY=sk-...
OPENAI_MODEL=gpt-6-luna
```

- **Model:** `gpt-6-luna`, model văn bản rẻ nhất còn được hỗ trợ khi chọn (30/11/2026). Giá chuẩn: 0,10 USD / 1 triệu token vào, 0,01 USD / 1 triệu token vào đã cache, 0,50 USD / 1 triệu token ra. Nguồn: [trang model](https://developers.openai.com/api/docs/models/gpt-6-luna) và [bảng giá chính thức](https://developers.openai.com/api/docs/pricing). `gpt-5-nano` rẻ hơn nhưng bị tắt ngày 11/12/2026 theo [trang ngừng hỗ trợ](https://developers.openai.com/api/docs/deprecations).
- **Giới hạn mỗi lượt:** đoạn tối đa 8.000 ký tự (dài hơn thì bị từ chối trước khi gọi), tối đa 2.000 token ra, `reasoning.effort = none`, `store = false`. Mỗi người dùng tối đa `OPENAI_MAX_CALLS_PER_DAY` lượt gọi trong 24 giờ (mặc định 50).
- **Khi nào gọi:** chỉ khi người học gọi `POST /chunks/{chunk_id}/analysis`. Không có phân tích hàng loạt. Cùng đoạn, model và phiên bản lời nhắc thì dùng lại kết quả đã lưu, không gọi lại.
- **Khóa:** chỉ dịch vụ `analyzer` nhận `OPENAI_API_KEY`. API, worker đọc file và bộ đọc không có khóa. Log chỉ ghi "có" hoặc "không có" khóa.
- **Thiếu khóa hoặc hết hạn mức:** yêu cầu phân tích báo lỗi rõ ràng; tải và đọc tài liệu vẫn chạy.

Thử một đoạn bằng API thật (mỗi lần chạy gọi model nhiều nhất một lần) và xem token đã dùng:

```powershell
python scripts/thu_phan_tich.py --email an@example.com --password mat-khau-thu              # đoạn 1 của samples/hai-muc.md
python scripts/thu_phan_tich.py --email an@example.com --password mat-khau-thu --chunk 3    # đoạn khác
python scripts/thu_phan_tich.py --email an@example.com --password mat-khau-thu --usage      # chỉ xem token
```

Số token in ra là `usage` do OpenAI trả về, lưu trong bảng `llm_calls`. Số USD đi kèm chỉ là ước tính theo bảng giá trên; số tiền thật xem ở trang Usage của tài khoản OpenAI.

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

### Mục tiêu, khái niệm, lộ trình và lịch (mốc 3, 4)

Tiếp tục với tài khoản và `hai-muc.md` ở trên, sau khi đã cấu hình khóa:

10. `POST /chunks/{chunk_id}/analysis` với một đoạn ở bước 5. Phản hồi `202` (đang chờ) hoặc `200` (đã có kết quả). `GET /chunks/{chunk_id}/analysis` trả `concepts`: mỗi khái niệm có `name`, `aliases`, `quote` (câu trích nguyên văn, `start`/`end` là vị trí trong `chunk.text`) và `prerequisites`. `rejected` liệt kê phần model đưa ra nhưng bị loại, kèm lý do. `usage` là số token của lượt gọi. Gọi lại `POST` với cùng đoạn: `200`, không thêm lượt gọi.
11. `GET /concepts`: khái niệm đã gộp tên đồng nghĩa, cạnh tiên quyết `from` → `to` kèm `confidence` và `signals`, cạnh bị bỏ để phá chu trình (`removed_edges`), phần được nhắc tới nhưng chưa có đoạn giải thích (`unresolved`).
12. `POST /goals` với `{"title": "...", "topics": ["Logarit"], "study_days": [2, 6], "hours_per_week": 2, "deadline": "2027-03-31"}`. `study_days`: 1 là thứ Hai, 7 là Chủ Nhật. `topics` là các khái niệm cần đạt.
13. `POST /goals/{goal_id}/path`: các bước theo thứ tự tiên quyết. Mỗi bước có `chunk` (đoạn nguồn, vị trí), `quote`, `open` (đường dẫn `GET /chunks/{id}`), `reason` và `estimated_minutes`. `missing` nêu chủ đề hoặc phần nền chưa có trong các đoạn đã phân tích, kèm đoạn chưa phân tích có nhắc tới tên đó nếu có. Bước này không gọi model.
14. `POST /goals/{goal_id}/schedule` với `{"start_date": "2027-01-04"}`: các buổi học. `deadline_check` cho biết có kịp không; nếu không, nêu số phút thiếu và `options`: giảm phạm vi (`scope`), tăng giờ (`hours`), dời hạn (`deadline`), mỗi lựa chọn kèm con số cụ thể.
15. `POST /sessions/{session_id}/missed`: đánh dấu lỡ, phần việc của buổi đó và các buổi sau được xếp lại.
16. `POST /goals/{goal_id}/schedule/adjust` với `{"option": "hours"}` (hoặc `scope`, `deadline`): áp dụng lựa chọn rồi xếp lại.

Để xóa sạch và chạy lại từ đầu: `docker compose down -v`. Lệnh này **xóa mọi tài khoản và tài liệu**.

## Kiểm thử

```powershell
python tests/acceptance_m1.py   # Markdown, phiên, quyền truy cập
python tests/acceptance_m2.py   # PDF, Word, PowerPoint, ảnh, file hỏng, chạy lại, quyền truy cập
python tests/acceptance_m3.py   # trích khái niệm, kiểm câu trích, cache, usage, gộp tên, chu trình, lộ trình, thiếu nguồn
python tests/acceptance_m4.py   # lịch thứ Ba và thứ Bảy 2 giờ/tuần, lỡ buổi, deadline không kịp, ba cách điều chỉnh
python -m unittest tests/test_logic.py   # logic thuần, không cần Docker
```

Bài mốc 3 và 4 **không gọi OpenAI thật**: analyzer gọi máy chủ giả `tests/fake_openai/server.py` trả câu trả lời viết sẵn. Các bài này kiểm tra logic của hệ thống, không đo chất lượng model. Mọi bài thử đặt `OPENAI_API_KEY` rỗng hoặc khóa giả, nên khóa thật trong `.env` không được dùng.

Cần Python 3.11+ và Docker, không cần cài thư viện. Chạy lần lượt, không chạy song song. Bài thử dựng project Compose riêng `studycompass-test` ở cổng 8099, chạy qua API thật rồi xóa project đó. Dữ liệu ở project `studycompass` không bị đụng tới.

File mẫu: PDF và PNG do Edge xuất, Word và PowerPoint do LibreOffice xuất, `trang-quet.pdf` là PDF chỉ chứa ảnh, `anh-bong.jpg` là ảnh PNG đó thêm bóng giả lập.

## Lựa chọn kỹ thuật

- **Phân quyền.** API và worker dùng vai trò `studycompass_app`, không sở hữu bảng. RLS áp dụng cho `sources` (gồm cả file gốc), `chunks`, kết quả phân tích, lượt gọi model và cache (`chunk_analyses`, `llm_calls`), `goals`, `paths`, `path_steps`, `schedules`, `study_sessions`, theo người dùng của phiên. Kết quả model lưu theo chủ sở hữu, nên cache không dùng chung giữa hai người dù cùng nội dung. Ứng dụng từ chối chạy nếu vai trò bỏ qua được RLS.
- **Phiên.** Token Bearer ngẫu nhiên, hạn 7 ngày. Cơ sở dữ liệu chỉ lưu SHA-256 của token. Mật khẩu băm bằng scrypt.
- **File gốc** lưu trong PostgreSQL để dùng chung RLS và transaction với đoạn. Giới hạn 20 MB, 10.000 đoạn.
- **Hàng đợi** là bảng `jobs` trong PostgreSQL (`FOR UPDATE SKIP LOCKED`) thay cho Redis: lưu file và xếp tác vụ cùng một transaction, worker chết thì tác vụ trở lại hàng đợi. File làm bộ đọc chết ba lần thì báo lỗi, không chặn file khác.
- **Chạy lại** giữ `id` của đoạn không đổi nội dung. Nếu lần chạy lại lỗi, các đoạn đã có vẫn còn.
- **Cách ly.** Chỉ container `reader` mở file của người dùng. Container này không có mạng, không có thông tin cơ sở dữ liệu, hệ thống file chỉ đọc, và nói chuyện với worker qua Unix socket. Mỗi file được đọc trong một tiến trình riêng có giới hạn RAM, CPU, thời gian và không được ghi đĩa.
- **Bộ đọc:** markdown-it-py, pypdf, python-docx, python-pptx, Tesseract (tiếng Việt và tiếng Anh). File chứa macro, file có mật khẩu và file giải nén quá 200 MB bị từ chối.
- **Giới hạn đã biết của mốc 3, 4.** Chủ đề mục tiêu được nhập thành danh sách `topics`; hệ thống chưa tự tách chủ đề từ câu mục tiêu. Thời lượng chưa học từ tốc độ thực tế. Chưa có trạng thái "đã học" cho buổi (thuộc mốc 6), nên khi tạo lại lịch, mọi bước được xếp lại. Chất lượng trích khái niệm của `gpt-6-luna` trên tài liệu tiếng Việt: Chưa đo.
- **Giới hạn đã biết.** PDF quét chưa được OCR tự động: tải ảnh từng trang. Công thức Word/PowerPoint hiện là `[công thức]`; hình, biểu đồ và SmartArt bên trong được đếm trong `warning` nhưng chưa đọc. Đầu/chân trang và chú thích cuối trang của Word chưa đọc. OCR dành cho chữ in, chụp thẳng (lệch dưới khoảng 3°): chữ viết tay, công thức và hình vẽ có thể sai hoặc bị bỏ.
- **Trích khái niệm.** Model đề xuất khái niệm, tên khác, câu trích và quan hệ tiên quyết theo lược đồ JSON (Structured Outputs). Backend chỉ giữ khái niệm có câu trích nằm nguyên văn trong đoạn (bỏ qua khác biệt khoảng trắng, dấu nháy, ký hiệu Markdown) và câu đó nhắc tới khái niệm; tên khác phải xuất hiện trong đoạn; quan hệ tiên quyết phải có câu trích nhắc cả hai khái niệm. Phần bị loại được lưu kèm lý do. Đoạn tài liệu được gửi như dữ liệu, kèm chỉ dẫn bỏ qua mọi câu lệnh bên trong.
- **Gộp tên và đồ thị.** Hai khái niệm là một khi chung một tên, không phân biệt hoa thường và kiểu đặt dấu ("lũy"/"luỹ"). Cạnh A → B chỉ có khi model nêu và câu trích được kiểm tra. Độ tin cậy = 0,6 (+0,1 mỗi căn cứ thêm, tối đa 2) ± 0,1 theo thứ tự xuất hiện trong tài liệu ± 0,1 theo việc đoạn giải thích B có nhắc A mà không ngược lại (ý tưởng RefD). Khi có chu trình, bỏ cạnh yếu nhất rồi kiểm tra lại. Viết bằng Python thuần thay cho NetworkX vì đồ thị nhỏ.
- **Gọi OpenAI** bằng thư viện chuẩn (`urllib`), không thêm SDK. Mỗi lượt gọi, kể cả lỗi, được ghi vào `llm_calls` với usage nguyên văn từ API. Lượt gọi được ghi trong transaction riêng, nên nếu analyzer chết sau khi có kết quả thì lần chạy lại dùng lại kết quả đó.
- **Lịch.** Mỗi ngày học nhận tối đa phút mỗi tuần chia cho số ngày học; mỗi tuần (thứ Hai tới Chủ Nhật) tối đa phút mỗi tuần. Bước dài được chia qua nhiều buổi, mỗi phần ít nhất 10 phút. Thời lượng là ước lượng: 10 phút tự kiểm tra cộng thời gian đọc đoạn lần đầu với 50 từ/phút, làm tròn 5 phút. "Hôm nay" tính theo giờ Việt Nam (UTC+7).
- **Thay đổi lược đồ:** thêm file SQL đánh số vào [api/migrations](api/migrations). Dịch vụ `migrate` chạy các file chưa áp dụng mỗi lần khởi động. Không sửa file đã áp dụng.
