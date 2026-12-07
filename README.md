# StudyCompass

**StudyCompass biến mục tiêu học và tài liệu của bạn thành một lộ trình học có trích dẫn, kèm mẹo ghi nhớ và quiz có kiểm chứng.**

Bạn cho biết muốn học gì, mỗi tuần rảnh mấy giờ và hạn chót là ngày nào. Bạn tải giáo trình, slide, ghi chép hoặc ảnh chụp tài liệu lên, hoặc để StudyCompass tự tìm trang giải thích trên web. Từ đó StudyCompass:

- **Đọc tài liệu và giữ vị trí:** chia thành từng đoạn, nhớ số trang, số slide hoặc tên mục, nên mọi thứ về sau đều mở lại được đúng chỗ trong tài liệu.
- **Tìm khái niệm và thứ tự học:** khái niệm nào cần học trước khái niệm nào, mỗi khái niệm kèm câu trích làm căn cứ. Phần tài liệu còn thiếu được gọi tên để bạn bổ sung.
- **Xếp lịch học:** chia các bước vào ngày rảnh theo đúng thứ tự và số giờ của bạn. Nếu không kịp hạn, cho biết thiếu bao nhiêu và để bạn chọn bớt phạm vi, thêm giờ hoặc lùi hạn. Lỡ buổi thì xếp lại.
- **Trang học cho từng bước:** đoạn tài liệu gốc, mẹo mở đầu (ẩn dụ kèm chỗ đúng và chỗ không đúng), cách luyện hợp với loại kiến thức, chỗ hay nhầm, và nút “Chưa hiểu” để nhận cách giải thích khác.
- **Quiz có căn cứ:** mỗi câu hỏi đi kèm đoạn trích thật sự hỗ trợ đáp án; câu nào thiếu căn cứ bị loại trước khi hiển thị. Chọn sai thì có mẹo phân biệt đúng chỗ nhầm.
- **Theo dõi tiến độ:** ghi từng lần trả lời, ước lượng mức nắm vững từng khái niệm, tự thêm lượt ôn hoặc đổi nguồn khi cần và nói rõ lý do, kèm dashboard tiến độ.

Tài liệu của mỗi người chỉ người đó thấy, và xóa được toàn bộ khi muốn.

## Xem nhanh

![Một vòng học trên web StudyCompass: tài liệu, bản đồ kiến thức, lịch học, trang học, trả lời sai, lượt ôn và tiến độ](docs/demo/vong-hoc.gif)

Một vòng học: tải tài liệu và xem trạng thái đọc → bản đồ kiến thức, mỗi cạnh có câu trích làm căn cứ → lịch học theo ngày → trang học với mẹo mở đầu và đoạn nguồn → chọn sai, nhận mẹo phân biệt ngay chỗ nhầm → lộ trình thêm lượt ôn kèm lý do → tiến độ sau lần sai.

<table>
  <tr>
    <td width="50%"><img src="docs/demo/trang-hoc.png" alt="Trang học: mẹo mở đầu dạng ẩn dụ kèm điểm giống và giới hạn, câu trích và vị trí trong tài liệu, đoạn nguồn có đánh dấu chỗ hay nhầm"><br>Trang học: ẩn dụ kèm chỗ đúng, chỗ không đúng và câu trích có vị trí.</td>
    <td width="50%"><img src="docs/demo/tra-loi-sai.png" alt="Chọn sai đáp án: báo nhầm với khái niệm Độ đặc hiệu, mẹo phân biệt kèm câu trích từ nguồn của cả hai khái niệm"><br>Chọn sai: mẹo phân biệt kèm câu trích từ nguồn của cả hai khái niệm.</td>
  </tr>
  <tr>
    <td width="50%"><img src="docs/demo/ban-do-kien-thuc.png" alt="Bản đồ kiến thức Hàm số mũ, Logarit, Đạo hàm của logarit; cạnh kèm độ tin cậy, cạnh bị bỏ để phá chu trình và tài liệu còn thiếu"><br>Bản đồ kiến thức, cạnh bị bỏ để phá chu trình và phần tài liệu còn thiếu.</td>
    <td width="50%"><img src="docs/demo/tien-do.png" alt="Tiến độ: mức nắm vững ước tính từng khái niệm, lượt ôn sắp tới và lịch sử đổi lộ trình kèm lý do"><br>Tiến độ: mức nắm vững ước tính, lượt ôn sắp tới, lý do đổi lộ trình.</td>
  </tr>
  <tr>
    <td width="50%"><img src="docs/demo/lich-hoc.png" alt="Lịch học theo tuần: các bước theo thứ tự tiên quyết, thời lượng dự tính, nút lỡ buổi và kiểm tra cuối ngày"><br>Lịch học: bước theo thứ tự tiên quyết, thời lượng dự tính, lỡ buổi.</td>
    <td></td>
  </tr>
</table>

Ảnh do bài thử trình duyệt `tests/acceptance_web.py` chụp ngày 8/12/2026 (lần chạy đạt toàn bộ 59 bài trình duyệt), trên tài khoản thử và tài liệu thử. Ảnh tiến độ có lời nhắc đầu trang vì hôm chạy thử có buổi học chưa xong. Khái niệm, mẹo và quiz trong ảnh là câu trả lời viết sẵn của máy chủ OpenAI giả (`tests/fake_openai/server.py`, nội dung ở `web/e2e/lesson-fixture.ts`), không phải đầu ra của model thật. Các con số trong ảnh (độ tin cậy cạnh, mức nắm vững 15,4%, thời lượng) do hệ thống tính từ dữ liệu thử đó, không phải số liệu sản phẩm. GIF ghép 7 ảnh chụp, mỗi ảnh 2,5 giây, không phải video quay màn hình. Tạo lại sau khi chạy bài thử trình duyệt: `pip install pillow`, rồi `python scripts/tao_anh_demo.py`.

Kỹ thuật: web Next.js, API FastAPI, dữ liệu PostgreSQL, chạy bằng Docker Compose.

| Màn web | Đường dẫn | Nội dung |
| --- | --- | --- |
| Đăng ký, đăng nhập | `/register`, `/login` | Xác nhận email bằng mã 6 chữ số |
| Tài liệu | `/tai-lieu`, `/tai-lieu/[id]` | Tải file, dán link, trạng thái đọc, đọc đoạn, trích khái niệm |
| Tài liệu theo mục tiêu | `/tai-lieu?muc-tieu=` | Tự tìm trên web, bản đồ kiến thức kèm căn cứ, tài liệu còn thiếu |
| Mục tiêu | `/muc-tieu`, `/muc-tieu/moi` | Tạo, xem, gợi ý chủ đề |
| Lịch học | `/lich?muc-tieu=` | Dựng lộ trình, lịch theo ngày nhóm theo tuần, lỡ buổi, quá hạn, kiểm tra cuối ngày và tổng kết |
| Trang học | `/lo-trinh/[goal]/[position]` | Đoạn nguồn, mẹo, quiz, ôn |
| Tiến độ | `/tien-do?muc-tieu=` | Mức nắm vững, buổi học, lượt ôn sắp tới, lịch sử đổi lộ trình |

Đầu mọi trang có lời nhắc khi còn buổi học chưa hoàn thành.

| Định dạng | Mỗi đoạn là | Vị trí trong `location` |
| --- | --- | --- |
| Markdown (`.md`, `.markdown`) | một khối: đoạn văn, danh sách, bảng, code, trích dẫn | `heading_path`, `paragraph`, `line_start`, `line_end` |
| PDF (`.pdf`) | chữ của một trang | `page` |
| Word (`.docx`) | một đoạn văn hoặc một bảng | `heading_path`, `paragraph` |
| PowerPoint (`.pptx`) | chữ của một slide, hoặc ghi chú của slide | `slide`, `heading_path` (tiêu đề slide), `notes` |
| Ảnh (`.png`, `.jpg`, `.jpeg`, `.webp`) | một khối chữ nhận dạng được | `paragraph`, `box` (trái, trên, rộng, cao, tính bằng pixel), `ocr_confidence` (0–100) |
| Trang web (do tự research tải về hoặc người học dán link, không tải file lên được) | các khối chữ liền nhau trong một mục, tối đa khoảng 2.500 ký tự; bỏ script, menu, đầu và chân trang, biểu mẫu, khối có quá nửa chữ là liên kết; tên mục là dòng đầu của thẻ tiêu đề | `heading_path`, `paragraph`, `paragraph_end` |

`heading_path` là đường dẫn tiêu đề, `paragraph` là thứ tự đoạn trong mục (với ảnh là trong cả ảnh). Nơi API trả đoạn nguồn hoặc căn cứ có kèm `citation`, ví dụ `hai-muc.pdf, trang 2`; giao diện dùng nguyên chuỗi này. `citation` là `null` khi đoạn làm căn cứ không còn. Quy định giao diện: [design-system/studycompass/MASTER.md](design-system/studycompass/MASTER.md).

## Cấu trúc

| Thư mục | Nội dung |
| --- | --- |
| [api/app](api/app) | API FastAPI, worker, analyzer, bộ tải trang |
| [api/app/readers](api/app/readers) | Bộ đọc file chạy trong container cô lập |
| [api/migrations](api/migrations) | Lược đồ PostgreSQL theo thứ tự |
| [web](web) | Web Next.js, test Vitest và Playwright |
| [design-system](design-system/studycompass/MASTER.md) | Quy định giao diện |
| [tests](tests) | Bài nghiệm thu qua API thật, máy chủ OpenAI và hộp thư giả |
| [samples](samples) | File mẫu cho bài thử |
| [scripts](scripts) | Thử một đoạn với OpenAI thật; tạo ảnh demo cho README |
| [docs/demo](docs/demo) | Ảnh và GIF demo trong README |

## Chạy

Cần Docker có Compose v2 (trên Windows là Docker Desktop). Tải và đọc tài liệu không cần OpenAI API key; trích khái niệm, tạo mẹo và quiz, tự research và gợi ý chủ đề thì cần. Các lệnh dưới đây chạy trong PowerShell, ở thư mục này.

1. Tạo `.env` rồi đổi `POSTGRES_PASSWORD` và `APP_DB_PASSWORD` trong đó:

   ```powershell
   Copy-Item .env.example .env
   ```

2. Chọn cách nhận mã xác nhận. Đăng ký tài khoản mới cần mã 6 chữ số gửi qua email; chưa cấu hình gửi thư thì nút Đăng ký báo “Máy chủ chưa cấu hình địa chỉ gửi email xác nhận.”
   - **Gửi email thật:** điền `SMTP_USER`, `SMTP_PASSWORD`, `SMTP_FROM` trong `.env` (xem [Gửi email xác nhận](#gửi-email-xác-nhận)), rồi:

     ```powershell
     docker compose up -d --build --wait
     ```

   - **Chỉ thử trên máy, không gửi email:** thêm hộp thư thử mà các bài nghiệm thu dùng:

     ```powershell
     docker compose -f compose.yaml -f tests/mailbox/compose.yaml up -d --build --wait
     ```

     Sau khi bấm Đăng ký, mở `http://127.0.0.1:8096/<email vừa đăng ký>` để đọc mã. Mọi chương trình trên máy đều đọc được mã ở cổng này, nên chỉ dùng cách này để thử. Các lệnh `docker compose up` về sau cũng phải kèm hai `-f` như trên; chạy không kèm thì API được dựng lại với cấu hình gửi email thật.

3. Mở web ở <http://127.0.0.1:3000>, trang thử API ở <http://127.0.0.1:8000/docs>. Đổi cổng bằng `WEB_PORT` và `API_PORT` trong `.env`. Lần dựng đầu tải thêm Tesseract nên lâu hơn.

Mọi mật khẩu và khóa chỉ nằm trong `.env`, file này nằm trong `.gitignore`. Không đưa `.env` lên Git.

### Dùng thử trên web

1. Mở **Đăng ký** (`/register`), nhập email và mật khẩu, nhập mã ở màn **Xác nhận email**. Xác nhận xong, web tự đăng nhập và mở màn Mục tiêu.
2. Màn **Tài liệu**: bấm **Chọn file** và chọn [samples/hai-muc.md](samples/hai-muc.md) (hoặc bản `.pdf`, `.docx`, `.pptx`, `.png` cùng tên). Chờ nhãn **Hoàn tất**, rồi mở tài liệu để đọc từng đoạn kèm vị trí. Thử [samples/trang-quet.pdf](samples/trang-quet.pdf) để xem nhãn **Lỗi** và cách xử lý.
3. Mở một đoạn giải thích khái niệm và bấm **Trích khái niệm**. Bước này cần khóa OpenAI (xem [OpenAI](#openai)) và mỗi đoạn tốn một lượt gọi model có tính phí; chưa có khóa thì màn này báo thiếu khóa.
4. Màn **Mục tiêu** → **Tạo mục tiêu**: tiêu đề, chủ đề cần đạt (tên khái niệm đã trích, ví dụ `Logarit`), ngày học, số giờ mỗi tuần và deadline. Bỏ chọn **Tự tìm tài liệu trên web cho mục tiêu này** nếu không muốn gọi thêm model.
5. Màn **Lịch học**: chọn mục tiêu, bấm **Dựng lộ trình**, rồi **Xếp lịch**. Phần tài liệu còn thiếu và bản đồ kiến thức nằm ở màn **Tài liệu**, mục **Tài liệu theo mục tiêu**.
6. Bấm **Vào học** ở một bước, rồi **Tạo mẹo và quiz** (hai lượt gọi model). Trả lời quiz; chọn sai để xem mẹo phân biệt, lượt ôn mới và lý do đổi lộ trình.
7. Màn **Tiến độ**: mức nắm vững ước tính, lượt ôn sắp tới và lịch sử đổi lộ trình, lấy từ các lần trả lời đã lưu.

Các màn web chưa được kiểm tra với OpenAI thật; ảnh ở [Xem nhanh](#xem-nhanh) dùng máy chủ OpenAI giả.

### Gửi email xác nhận

Đăng ký mới cần xác nhận email trước khi đăng nhập. Để gửi mã qua Gmail, điền `SMTP_USER` bằng địa chỉ Gmail gửi thư, `SMTP_PASSWORD` bằng mật khẩu ứng dụng do tài khoản Google cấp và `SMTP_FROM` trong `.env`. Cấu hình mặc định dùng `smtp.gmail.com`, cổng 587 và STARTTLS. Sau khi cập nhật cấu hình, chạy `docker compose up -d --build --wait`. Thông tin SMTP chỉ API nhận. Mã gồm 6 chữ số, có hiệu lực 10 phút, cho phép 5 lần thử và gửi lại sau 60 giây. Tài khoản tạo trước khi có bước xác nhận vẫn đăng nhập như cũ.

### Phát triển web

Cần Node 24 (hoặc 22.12+). API chạy bằng Docker như trên, web chạy ngoài Docker:

```powershell
docker compose up -d --build --wait api   # để cổng 3000 trống, hoặc docker compose stop web
cd web
npm ci
npm run dev         # http://localhost:3000, gọi API ở API_URL (mặc định http://127.0.0.1:8000)
npm run gen:api     # sau khi đổi API: sinh lại lib/openapi.json và lib/api-schema.d.ts, không sửa tay
npm run typecheck; npm run lint; npm test
```

### OpenAI

Thêm khóa vào `.env` (file này không vào Git), rồi `docker compose up -d --wait`:

```
OPENAI_API_KEY=sk-...
OPENAI_MODEL=gpt-6-luna
```

- **Model:** `gpt-6-luna`, model văn bản rẻ nhất còn được hỗ trợ khi chọn (30/11/2026). Giá chuẩn: 0,10 USD / 1 triệu token vào, 0,01 USD / 1 triệu token vào đã cache, 0,50 USD / 1 triệu token ra. Nguồn: [trang model](https://developers.openai.com/api/docs/models/gpt-6-luna) và [bảng giá chính thức](https://developers.openai.com/api/docs/pricing). `gpt-5-nano` rẻ hơn nhưng bị tắt ngày 11/12/2026 theo [trang ngừng hỗ trợ](https://developers.openai.com/api/docs/deprecations).
- **Giới hạn mỗi lượt:** đoạn tối đa 8.000 ký tự (dài hơn thì bị từ chối trước khi gọi), tối đa 2.000 token ra, `reasoning.effort = none`, `store = false`. Mỗi người dùng tối đa `OPENAI_MAX_CALLS_PER_DAY` lượt gọi trong 24 giờ (mặc định 50).
- **Khi nào gọi:** chỉ khi người học gọi `POST /chunks/{chunk_id}/analysis` (1 lượt), `POST /goals/{goal_id}/steps/{position}/lesson` (2 lượt: sinh mẹo, quiz và ví dụ thay số cho công thức tối đa 4.000 token ra, kiểm chứng tối đa 1.500 token ra), hoặc tự research cho mục tiêu (1 lượt tìm có công cụ `web_search`, tối đa 3.000 token ra, rồi tối đa 12 lượt trích khái niệm, không vượt số lượt còn lại trong ngày), hoặc gợi ý chủ đề khi tài liệu có ít khái niệm khớp mục tiêu (1 lượt, tối đa 800 token ra, mỗi lần đổi tiêu đề mục tiêu). Không có phân tích hàng loạt nào khác. Mở trang học, bấm “Chưa hiểu”, ghi lần trả lời, đánh giá mẹo, xem tiến độ đều không gọi model. Cùng đoạn, model và phiên bản lời nhắc thì dùng lại kết quả đã lưu, không gọi lại.
- **Khóa:** chỉ dịch vụ `analyzer` nhận `OPENAI_API_KEY`. API, worker đọc file và bộ đọc không có khóa. Log chỉ ghi "có" hoặc "không có" khóa.
- **Thiếu khóa hoặc hết hạn mức:** yêu cầu phân tích báo lỗi rõ ràng; tải và đọc tài liệu vẫn chạy.
- **Tự research với OpenAI thật: Chưa đo.** Mọi bài thử dùng máy chủ giả. Chưa kiểm tra `gpt-6-luna` có nhận công cụ `web_search` cùng định dạng `json_schema` hay không, chưa đo chất lượng trang tìm được và chi phí. Phí công cụ web search tính riêng với phí token, theo [bảng giá chính thức](https://developers.openai.com/api/docs/pricing).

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

1. Gọi `POST /auth/register` bằng email nhận được thư và mật khẩu. Sau phản hồi 202, gọi `POST /auth/verify` với cùng email, mật khẩu và trường `code` chứa sáu chữ số trong email. Phản hồi 201 xác nhận tài khoản đã được tạo.
2. `POST /auth/login` với cùng nội dung, chép `token`, bấm **Authorize** và dán vào.
3. `POST /sources`, chọn một file `hai-muc.*` trong [samples](samples). Phản hồi có `id` và `status: processing`.
4. `GET /sources/{source_id}` cho tới khi `status` là `done` hoặc `error`. Trường `error` nêu lý do và cách xử lý. Trường `warning` nêu phần chưa đọc được dù đã xong, ví dụ trang PDF không có lớp chữ.
5. `GET /sources/{source_id}/chunks` trả các đoạn. Mỗi đoạn có `id`, `source_id`, `filename`, `position`, `text` và `location`; `GET /chunks/{chunk_id}` trả một đoạn với cùng các trường. `GET /sources/{source_id}/file` trả file gốc để đối chiếu. Với `hai-muc.pdf`, câu "Logarit cơ số a…" nằm ở trang 2; với `hai-muc.pptx`, ở slide 2; với `hai-muc.docx`, ở đoạn 1 của mục Logarit.
6. `POST /sources/{source_id}/reprocess` rồi làm lại bước 4 và 5: số đoạn và `id` từng đoạn không đổi.
7. Tải [samples/trang-quet.pdf](samples/trang-quet.pdf): `status` là `error`, `error` cho biết PDF không có lớp chữ.
8. `docker compose down`, rồi `docker compose up -d --wait`, và làm lại bước 5: kết quả giữ nguyên.
9. Đăng ký và đăng nhập tài khoản thứ hai, Authorize bằng token mới. Gọi lại các đường ở bước 4, 5 và 6 với cùng ID: đều trả 404.

### Mục tiêu, khái niệm, lộ trình và lịch

Tiếp tục với tài khoản và `hai-muc.md` ở trên, sau khi đã cấu hình khóa:

10. `POST /chunks/{chunk_id}/analysis` với một đoạn ở bước 5. Phản hồi `202` (đang chờ) hoặc `200` (đã có kết quả). `GET /chunks/{chunk_id}/analysis` trả `concepts`: mỗi khái niệm có `name`, `aliases`, `quote` (câu trích nguyên văn, `start`/`end` là vị trí trong `chunk.text`) và `prerequisites`. `rejected` liệt kê phần model đưa ra nhưng bị loại, kèm lý do. `usage` là số token của lượt gọi. Gọi lại `POST` với cùng đoạn: `200`, không thêm lượt gọi.
11. `GET /concepts`: khái niệm đã gộp tên đồng nghĩa, cạnh tiên quyết `from` → `to` kèm `confidence` và `signals`, cạnh bị bỏ để phá chu trình (`removed_edges`), phần được nhắc tới nhưng chưa có đoạn giải thích (`unresolved`).
12. `POST /goals` với `{"title": "...", "topics": ["Logarit"], "study_days": [2, 6], "hours_per_week": 2, "deadline": "2027-03-31"}`. `study_days`: 1 là thứ Hai, 7 là Chủ Nhật. `topics` là các khái niệm cần đạt.
Sửa mục tiêu bằng `PATCH /goals/{goal_id}`. Đổi ngày học hoặc số giờ: các buổi sắp tới được xếp lại, buổi đã qua và buổi đã lỡ giữ nguyên. Đổi chủ đề: lộ trình được dựng lại, nguồn đang học và lượt ôn đang chờ của khái niệm còn trong lộ trình được chuyển sang, lịch xếp lại theo lộ trình mới. Trường `sync` cho biết đã làm gì. Nếu thay đổi khiến không xếp được lịch (ví dụ mỗi ngày học dưới 10 phút), API trả `409` nêu lý do và không lưu thay đổi nào.

13. `POST /goals/{goal_id}/path`: các bước theo thứ tự tiên quyết. Mỗi bước có `chunk` (đoạn nguồn, vị trí), `quote`, `open` (đường dẫn `GET /chunks/{id}`), `reason` và `estimated_minutes`. `missing` nêu chủ đề hoặc phần nền chưa có trong các đoạn đã phân tích, kèm đoạn chưa phân tích có nhắc tới tên đó nếu có. Bước này không gọi model.
14. `POST /goals/{goal_id}/schedule` với `{"start_date": "2027-01-04"}`: các buổi học. `deadline_check` cho biết có kịp không; nếu không, nêu số phút thiếu và `options`: giảm phạm vi (`scope`), tăng giờ (`hours`), dời hạn (`deadline`), mỗi lựa chọn kèm con số cụ thể. Chỉ đưa ra cách mà áp dụng xong thì kịp hạn: khi buổi trễ hạn đã qua, hoặc nằm trước buổi lỡ gần nhất (nên không được xếp lại), thì chỉ còn dời hạn. Mỗi phần việc của buổi có `source_id` và `citation` để mở đoạn nguồn.
15. Lỡ một buổi: `GET /sessions/{session_id}/missed` nêu các cách bù (chỉ tính, chưa đổi gì), rồi `POST` cùng đường dẫn với cách người học chọn. `{"option": "longer"}` tăng thời gian các buổi còn lại: ngân sách tuần nhỏ nhất để học xong không muộn hơn ngày cũ, được lưu vào mục tiêu. `{"option": "extra", "day": "..."}` thêm một buổi bù vào một ngày trống được đề xuất, ngoài ngày học thường lệ nhưng vẫn trong ngân sách tuần; không có ngày nào kịp thì đề xuất dồn về cuối lịch (`at_end`). Chỉ các buổi còn lại được xếp lại, buổi đã qua giữ nguyên. Không hoàn tác được.
16. `POST /goals/{goal_id}/schedule/adjust` với `{"option": "hours"}` (hoặc `scope`, `deadline`): áp dụng lựa chọn rồi xếp lại.

### Trang học

17. `GET /goals/{goal_id}/steps/1/lesson`: trang học của bước 1. `source` có đoạn nguồn, `citation` (ví dụ `hai-muc.md, mục Lũy thừa và logarit › Logarit, đoạn 1, dòng 12`). Chưa tạo nội dung thì `quiz.status` là `not_generated`.
18. `POST` cùng đường dẫn: tạo mẹo và quiz cho đoạn đang học (`202`), rồi `GET` lại tới khi `lesson.status` là `done`. Trang có `opening_tip` (ẩn dụ kèm `limits.holds` và `limits.breaks`), `practice` (cách luyện theo loại kiến thức kèm lý do), `highlights` (chỗ hay nhầm, vị trí trong `source.text`), `quiz.questions` (không lộ đáp án) và `rejected` (phần bị loại kèm lý do). Nếu đoạn không đủ thông tin, `quiz.status` là `insufficient` kèm lý do. Gọi `POST` lần nữa: `200`, dùng lại nội dung đã lưu.
19. Trả lời một câu: xem bước 22. Câu tự luận ngắn (`kind: short_answer`, `points` là số ý) gửi `{"answer": "..."}`; phản hồi có `score` (số ý đạt ÷ số ý), `points_met`, `points_missing`, mỗi ý kèm câu trích, vị trí và đường mở đoạn hỗ trợ. Trong phản hồi, `result` cho biết đúng hay sai, đáp án, câu trích và vị trí. Chọn lựa chọn lấy từ khái niệm dễ nhầm thì có `misconception` và `tip` là mẹo phân biệt đúng cặp đó.
20. `POST /goals/{goal_id}/steps/1/not-understood`: lần đầu hiện `alternative_tip` (giải thích khác, cùng nguồn); lần sau chuyển sang nguồn dự phòng (đoạn khác cũng giải thích khái niệm); hết thì báo cần thêm tài liệu.
21. `POST /tips/{tip_id}/feedback` với `{"rating": "helpful"}`, `"confusing"` hoặc `"wrong"`. Mẹo bị báo sai được ẩn khỏi trang học của bạn.

### Tiến độ

22. `POST /goals/{goal_id}/steps/2/attempts` với `{"client_attempt_id": "<uuid mới cho mỗi lần bấm>", "question_id": "...", "choice": 1}`: ghi lần trả lời (`201`). Phản hồi có `result` (chấm và căn cứ), `mastery` (mức nắm vững ước tính trước và sau), `observed` (số lần trả lời, số câu đúng), `decision` (bước tiếp theo) và `adjustments` (thay đổi lộ trình kèm lý do). Gửi lại đúng yêu cầu đó: `200`, `duplicate: true`, không tính thêm. Dùng lại khóa cho câu trả lời khác: `409`.
23. Sai do nhầm với khái niệm khác: thêm lượt ôn mẹo phân biệt. Sai mà khái niệm nền chưa nắm: thêm lượt ôn khái niệm nền. Còn lại: đọc lại đoạn nguồn. Sai lần thứ hai với câu hỏi từ cùng một nguồn: chuyển sang nguồn dự phòng (trang học đổi theo), hoặc báo cần thêm tài liệu nếu không còn nguồn. Mỗi thay đổi được lưu kèm lý do và lịch được xếp lại, lượt ôn nằm ngay trước phần còn lại của bước.
24. `POST /goals/{goal_id}/reviews/{review_id}/done`: đã ôn xong, lượt ôn rời khỏi lịch.
25. `GET /goals/{goal_id}/progress`: dashboard của mục tiêu. `next_action` dùng cùng quy tắc với `next_action` trong phản hồi ghi lần trả lời: xét toàn lộ trình theo thứ tự tiên quyết, ôn trước nếu có lượt ôn chờ, rồi bước đầu tiên chưa đạt ngưỡng; chỉ báo hoàn thành khi mọi bước đã đạt. `GET /dashboard`: mọi mục tiêu. `GET /goals/{goal_id}/attempts`: lịch sử trả lời. Tài khoản mới chưa có mục tiêu thì `goals` rỗng kèm hướng dẫn; mục tiêu chưa làm bài thì mỗi bước là “Chưa làm bài”, mức nắm vững “Chưa có lần trả lời”, điểm quiz “Chưa đủ dữ liệu”. `upcoming_reviews`: lượt ôn đang chờ kèm ngày của buổi (`null` khi chưa xếp) và đoạn cần đọc. `adjustments` gồm cả lý do của lộ trình cũ (`in_current_path: false`); `path_versions` là các lần dựng lộ trình, `reason` là `null` khi hệ thống không lưu lý do. `schedule.sessions`: buổi còn lại tính từ hôm nay, buổi đã qua, buổi đã lỡ; `studied` là `null` (“Chưa đo”) vì lịch không ghi nhận bạn có học hay không.

### Tự tìm tài liệu trên web

26. `POST /goals` với thêm `"research": true`, hoặc `POST /goals/{goal_id}/research` cho mục tiêu có sẵn (`202`; đang chạy thì trả trạng thái hiện tại). Không gọi được model (chưa đặt `OPENAI_MODEL`, hết lượt trong ngày) thì trả `503`/`429` và không tạo gì. Thiếu khóa thì lượt research kết thúc với `status: error` và lý do.
27. `GET /goals/{goal_id}/research`: `status` lần lượt `searching` (model tìm, bộ tải tải từng trang), `reading` (worker đọc trang thành đoạn), `analyzing` (trích khái niệm, `analyses` là số đoạn thật), rồi `done` hoặc `error`. `sources` là trang đã lưu thành nguồn (link gốc, chủ đề, trạng thái đọc); `rejected` là trang bị bỏ kèm lý do: trùng, địa chỉ nội bộ (kể cả sau chuyển hướng), kiểu nội dung không đọc được, mã lỗi HTTP, quá lớn, quá lâu. `message` nêu phần chưa làm được, ví dụ đoạn trích lỗi hoặc trang không nhắc tới chủ đề. Xong thì lộ trình đã được dựng lại từ mọi đoạn đã phân tích, cả file người học tải lên.
28. `GET /sources`: nguồn từ web có `url` (link gốc), file tải lên có `url: null`. `DELETE /sources/{source_id}` (`204`): loại một nguồn cùng đoạn, kết quả phân tích, bài học và bước lộ trình dùng nó; lộ trình có bước bị mất được báo là cũ.

Bộ tải trang chạy trong container `fetcher`: có Internet, không có mật khẩu cơ sở dữ liệu hay khóa OpenAI, nằm ở mạng `egress` không chung với cơ sở dữ liệu; analyzer (tự research) và API (người học dán link ở màn Tài liệu, `POST /sources/url`: `202`, link sai hoặc không tải được `422`, link đã có `409`) gọi nó qua Unix socket. Mỗi lần chuyển hướng đều kiểm tra lại: chỉ `http`/`https`, chỉ địa chỉ IP công cộng (kết nối thẳng tới IP vừa kiểm, không phân giải lại), tối đa 5 lần chuyển hướng, 20 giây, 5 MB, chỉ HTML hoặc PDF. Trang được phân tích trong bộ đọc cô lập như file tải lên, và chữ của trang chỉ nằm trong khối dữ liệu của lời nhắc.

### Gợi ý chủ đề khi tạo mục tiêu

29. `POST /topic-suggestions` với `{"title": "..."}`: gợi ý chủ đề cho form mục tiêu. Trước hết lấy khái niệm đã trích từ tài liệu của người học có chung từ với mục tiêu (`origin: "tai_lieu"`, không gọi model). Khớp ít hơn 3 khái niệm thì xếp một lượt hỏi model cho analyzer (`status: "queued"`, có `id`; tính vào giới hạn lượt gọi mỗi ngày, hết lượt thì trả ngay `message` nêu lý do) và đọc lại bằng `GET /topic-suggestions/{id}` tới khi `done` hoặc `error`. Tên model trả trùng một khái niệm đã trích thì dùng tên khái niệm đó; tên còn lại có `origin: "model"` và sẽ là phần còn thiếu nếu tài liệu không nói về nó. Lời nhắc gồm mục tiêu và tên các khái niệm đã trích, cả hai nằm trong khối dữ liệu. Web hỏi khi người học rời ô mục tiêu, mỗi tiêu đề một lần.

### Xóa dữ liệu của bạn

30. `DELETE /me/data` xóa file gốc (cả trang tự research tải về), lượt research, lượt gợi ý chủ đề, đoạn, tác vụ chờ, kết quả và cache của model, lượt gọi model, mục tiêu, lộ trình, lịch, bài học, mẹo, quiz, bài cuối ngày, bài tổng kết, đánh giá mẹo, lần trả lời và mức nắm vững của tài khoản đang đăng nhập. Tác vụ nền đang chạy được chờ cho xong rồi xóa cả kết quả của nó. Tài khoản và phiên đăng nhập được giữ. Phản hồi liệt kê số dòng đã xóa theo bảng.

Để xóa sạch và chạy lại từ đầu: `docker compose down -v`. Lệnh này **xóa mọi tài khoản và tài liệu**.

## Học theo ngày và kiểm tra tổng kết

Màn **Lịch học** (`/lich`, gộp màn Lộ trình và Lịch cũ; link `/lo-trinh` cũ chuyển về đây) có ô chọn mục tiêu, nút **Dựng lộ trình**/**Dựng lại lộ trình** và link tới tài liệu còn thiếu. Bên dưới là lịch theo ngày, nhóm theo tuần kèm số giờ đã xếp so với số giờ mỗi tuần; chưa có lịch thì bấm **Xếp lịch**. Lộ trình chưa có bước nào (chủ đề không khớp khái niệm đã trích) thì màn này hiện ô **Chọn lại chủ đề cần đạt** kèm gợi ý; lưu thì gọi `PATCH /goals/{goal_id}` với `topics`, API tự dựng lại lộ trình. Phần tài liệu của mục tiêu (tìm trên web, bản đồ kiến thức kèm căn cứ, tài liệu còn thiếu) nằm ở màn **Tài liệu**, mục **Tài liệu theo mục tiêu**. Tạo mục tiêu có bật tự research thì mở màn Tài liệu để theo dõi. Mỗi ngày liệt kê nội dung theo thứ tự, thời lượng và liên kết tới đúng đoạn cần đọc. Khi học xong, mở **Kiểm tra cuối ngày**. Nộp bài ghi nhận buổi đã học và cập nhật tiến độ, kể cả khi còn câu sai.

Đầu mọi trang có lời nhắc khi còn buổi học chưa hoàn thành: buổi hôm nay chưa làm bài cuối ngày, hoặc buổi đã qua chưa làm bài cuối ngày và chưa đánh dấu lỡ. Số liệu lấy từ `GET /dashboard` (`schedule.next_session`, `schedule.sessions.past`), đọc lại mỗi lần đổi trang. Chỉ nhắc trong ứng dụng, chưa gửi thông báo của trình duyệt hay email.

**Kiểm tra tổng kết** mở sau khi hoàn thành bài cuối ngày của các buổi học chính. Mỗi bài lấy một câu đã kiểm chứng cho từng khái niệm trong phạm vi. Hệ thống ưu tiên câu đã xuất hiện ít hơn và có thể dùng lại câu khi ngân hàng còn ít. Nếu thiếu câu có căn cứ, màn kiểm tra chỉ rõ khái niệm cần chuẩn bị. Điểm là trung bình điểm các câu, có tính điểm từng ý tự luận. Kết quả dẫn trực tiếp đến câu sai, đoạn nguồn và bước luyện lại. Có thể ôn rồi làm lại bài tổng kết.

Hai điểm vào API là `GET /goals/{goal_id}/assessments/{slot}` để xem trạng thái, câu hỏi hoặc kết quả và `POST` cùng đường dẫn để nộp toàn bộ câu trả lời. `slot` là ngày trong lịch theo dạng `YYYY-MM-DD` hoặc `final`. Lần nộp và cập nhật tiến độ được ghi trong một giao dịch. Dùng lại cùng mã lần nộp và nội dung trả lời sẽ nhận kết quả đã lưu.

## Kiểm thử

```powershell
python tests/acceptance_m1.py   # Markdown, phiên, quyền truy cập
python tests/acceptance_m2.py   # PDF, Word, PowerPoint, ảnh, file hỏng, chạy lại, quyền truy cập
python tests/acceptance_m3.py   # trích khái niệm, kiểm câu trích, cache, usage, gộp tên, chu trình, lộ trình, thiếu nguồn
python tests/acceptance_m4.py   # lịch thứ Ba và thứ Bảy 2 giờ/tuần, lỡ buổi, deadline không kịp, ba cách điều chỉnh
python tests/acceptance_m5.py   # trang học, quiz có căn cứ, mẹo phân biệt, Chưa hiểu, tái sử dụng nội dung đã lưu
python tests/acceptance_m6.py   # trả lời sai, ôn, làm đúng, gửi trùng, đổi nguồn, dashboard, tài khoản độc lập
python tests/acceptance_assessments.py   # học theo ngày, câu có căn cứ, nộp đồng thời, tổng kết, phần yếu và ôn lại
python tests/acceptance_regressions.py   # hồi quy: sửa mục tiêu, bước tiếp theo, xóa dữ liệu, lời giải, tự luận ngắn
python tests/acceptance_m8.py   # tự research: tìm, chặn địa chỉ nội bộ và chuyển hướng, trùng, sai kiểu, lộ trình tự dựng, loại nguồn, quyền; gợi ý chủ đề
python tests/acceptance_web.py  # web: mọi màn đã dựng, bằng trình duyệt; cần npm ci trong web/
python -m unittest tests/test_logic.py tests/test_lesson.py tests/test_mastery.py tests/test_research.py   # logic thuần, không cần Docker
```

Lần chạy gần nhất (6/12/2026): cả 9 bài `acceptance_*.py` qua API đạt; `acceptance_web.py` đạt 59/59 bài trình duyệt; 58/58 test Python; `npm test` 253/253; `typecheck` và `lint` đạt. Đây là kết quả với dữ liệu mẫu và OpenAI giả, không phải chỉ số đo trên tập đánh giá độc lập.

Các bài về khái niệm, lộ trình, lịch, trang học, tiến độ, tự research và bài web **không gọi OpenAI thật và không ra Internet**: analyzer gọi máy chủ giả `tests/fake_openai/server.py` trả câu trả lời viết sẵn; trang web của bài tự research cũng nằm ở máy chủ giả, và chỉ trong bài thử tên máy đó được miễn chặn địa chỉ nội bộ (`FETCH_ALLOW_PRIVATE_HOSTS` trong `tests/fake_openai/compose.yaml`). Các bài này kiểm tra logic của hệ thống, không đo chất lượng model. Mọi bài thử đặt `OPENAI_API_KEY` rỗng hoặc khóa giả, nên khóa thật trong `.env` không được dùng.

Cần Python 3.11+ và Docker, không cần cài thư viện Python. Riêng `acceptance_web.py` cần Node và dùng Edge có sẵn trên Windows; nơi khác chạy trước `npx playwright install chromium` trong `web/`. Test form và route handler: `npm test` trong `web/`. Chạy lần lượt, không chạy song song. Bài thử dựng project Compose riêng `studycompass-test` ở cổng 8099 (API) và 8097 (web), chạy qua API thật rồi xóa project đó. Dữ liệu ở project `studycompass` không bị đụng tới.

File mẫu: PDF và PNG do Edge xuất, Word và PowerPoint do LibreOffice xuất, `trang-quet.pdf` là PDF chỉ chứa ảnh, `anh-bong.jpg` là ảnh PNG đó thêm bóng giả lập.

## Lựa chọn kỹ thuật

- **Phân quyền.** API và worker dùng vai trò `studycompass_app`, không sở hữu bảng. RLS áp dụng cho `sources` (gồm cả file gốc), `chunks`, kết quả phân tích, lượt gọi model và cache (`chunk_analyses`, `llm_calls`), `goals`, `paths`, `path_steps`, `schedules`, `study_sessions`, `lessons`, `tips`, `quiz_items`, `tip_feedback`, `step_state`, `attempts`, `mastery`, `path_reviews`, `research`, `topic_suggestions`, theo người dùng của phiên. Kết quả model lưu theo chủ sở hữu, nên cache không dùng chung giữa hai người dù cùng nội dung. Ứng dụng từ chối chạy nếu vai trò bỏ qua được RLS.
- **Phiên.** Token Bearer ngẫu nhiên, hạn 7 ngày. Cơ sở dữ liệu chỉ lưu SHA-256 của token. Mật khẩu băm bằng scrypt.
- **Phiên trên web.** Trình duyệt chỉ gọi web. Route handler của Next.js gọi API và giữ token trong cookie `sc_session` (`httpOnly`, `SameSite=Lax`, 7 ngày; thêm `Secure` khi `X-Forwarded-Proto` là `https`, nên proxy phía trước phải đặt header này). Yêu cầu có `Origin` khác host bị từ chối. Mỗi trang cần đăng nhập hỏi lại API, không chỉ xem cookie có tồn tại. Chưa giới hạn số lần thử đăng nhập: cần có trước khi mở ra Internet.
- **Web.** Next.js App Router, Tailwind 4, shadcn/ui (Radix), `next-themes` cho sáng/tối, `openapi-typescript` sinh kiểu. Test bằng Vitest, Testing Library, Playwright và axe. Font được tải lúc build rồi phục vụ từ chính web.
- **Web gọi API** qua `/api/backend`, chỉ cho các đường trong danh sách ở `web/app/api/backend`; không bao giờ cho `/auth` (phản hồi chứa token). Giới hạn kiểu và dung lượng file lấy từ `x-upload` trong OpenAPI. File tải lên được giữ trong RAM của web rồi mới chuyển tiếp, vì API cần `Content-Length`. Màn Tài liệu hỏi lại API mỗi 2 giây khi còn tác vụ đang chạy.
- **Công thức trong đoạn nguồn** dùng `katex` (MIT) để dựng `\(…\)` và `\[…\]` thành công thức; `trust` để mặc định tắt nên chữ từ tài liệu không thành liên kết hay HTML. Đoạn được chia khối theo dòng trống: tiêu đề mục thành thẻ, ý gạch đầu dòng thành danh sách, công thức đứng riêng thành ô riêng (`web/lib/passage.ts`).
- **Minh họa công thức** dưới đúng khối chứa công thức: (1) công thức dạng `y = aˣ` hoặc `y = logₐx` có đồ thị SVG và bảng giá trị tính ngay trên trình duyệt, có thanh kéo đổi `a` khi cơ số là chữ (`web/lib/function-plot.ts`, không gọi model); (2) ví dụ thay số do model viết cùng lượt sinh mẹo và quiz. Ví dụ chỉ được hiện khi công thức có nguyên văn trong câu trích, mọi phép tính được máy chủ tính lại bằng bộ tính chỉ nhận số, `+ - * / ^`, ngoặc, `log`, `ln`, `sqrt`, `exp` (không dùng `eval`) và ra đúng kết quả model ghi, rồi model kiểm chứng ví dụ chỉ thay số vào công thức đó (`api/app/lesson_generation.py`). Bài học tạo trước `lesson-v3` không có ví dụ cho tới khi tạo lại.
- **Bản đồ kiến thức** dùng `@dagrejs/dagre` (MIT, 17 KB nén) chỉ để tính vị trí, còn nút là liên kết HTML và cạnh là SVG do web tự vẽ. Lý do: A → B là đồ thị có hướng không chu trình nên cần xếp tầng; nút HTML dùng được bàn phím, trình đọc màn hình và token màu. Không chọn Cytoscape.js (vẽ canvas, nội dung không tới được trình đọc màn hình), React Flow (dựng cho việc chỉnh sửa đồ thị, vẫn cần thêm thư viện xếp tầng), ELK (gói cài đặt lớn hơn khoảng sáu lần, giấy phép EPL/GPL), Mermaid (kéo theo hàng chục gói). Đo trên máy phát triển: 50 khái niệm 30 ms, 200 khái niệm 239 ms. Bản đồ chỉ gồm khái niệm thuộc lộ trình, trên 100 bước thì không vẽ; danh sách quan hệ bên dưới luôn có đủ nội dung tương đương.
- **Trang học trên web.** Câu trích làm căn cứ chỉ hiện sau khi trả lời vì nó chứa đáp án. Một lần trả lời chỉ tính một lần: nút và đáp án bị khóa khi đang gửi, và `client_attempt_id` được giữ trong `sessionStorage` tới khi biết kết quả, nên gửi lại cùng câu trả lời sau khi mất mạng hay tải lại trang vẫn dùng khóa cũ. Khi nguồn bị đổi giữa bài, kết quả đang đọc được giữ tới khi người học mở nguồn mới. `GET .../lesson` trả thêm `reviews`: lượt ôn đang chờ của bước kèm lý do, đoạn cần đọc và mẹo cần ôn.
- **Màn Lịch học** liệt kê các ngày có buổi theo tuần, kèm bài kiểm tra của mỗi ngày. Các buổi đã nộp bài được giữ khi xếp lại cùng lộ trình. Sau khi xếp lại, thay đổi được so theo khái niệm và lượt ôn. Khi báo lỡ buổi, người học chọn tăng thời gian hoặc thêm buổi bù. Buổi bù lưu ở `schedules.extra_days` qua các lần tính lại lịch, đến khi người học chọn xếp lại từ đầu.
- **Ràng buộc mục tiêu** trên form lấy từ OpenAPI. Số giờ nhỏ nhất là một phút mỗi tuần; tiêu đề được cắt khoảng trắng và không được rỗng.
- **File gốc** lưu trong PostgreSQL để dùng chung RLS và transaction với đoạn. Giới hạn 20 MB, 10.000 đoạn.
- **Hàng đợi** là bảng `jobs` trong PostgreSQL (`FOR UPDATE SKIP LOCKED`) thay cho Redis: lưu file và xếp tác vụ cùng một transaction, worker chết thì tác vụ trở lại hàng đợi. File làm bộ đọc chết ba lần thì báo lỗi, không chặn file khác.
- **Chạy lại** giữ `id` của đoạn không đổi nội dung. Nếu lần chạy lại lỗi, các đoạn đã có vẫn còn.
- **Cách ly.** Chỉ container `reader` mở file của người dùng. Container này không có mạng, không có thông tin cơ sở dữ liệu, hệ thống file chỉ đọc, và nói chuyện với worker qua Unix socket. Mỗi file được đọc trong một tiến trình riêng có giới hạn RAM, CPU, thời gian và không được ghi đĩa.
- **Bộ đọc:** markdown-it-py, pypdf, python-docx, python-pptx, Tesseract (tiếng Việt và tiếng Anh). File chứa macro, file có mật khẩu và file giải nén quá 200 MB bị từ chối.
- **Giới hạn đã biết của tiến độ.** Tham số BKT chưa hiệu chỉnh trên dữ liệu thật; cần khoảng 3 câu đúng liên tiếp từ đầu để đạt 95%. Trả lời lại cùng một câu vẫn được tính vào mức nắm vững. Chưa có nhảy cóc khi làm đúng nhanh và chưa kiểm tra nhanh nhiều khái niệm nền cùng lúc. Hiệu quả của điều chỉnh lộ trình: Chưa đo.
- **Giới hạn đã biết của trang học.** Tự luận ngắn chấm bằng từ khóa, không gọi model: diễn đạt bằng từ đồng nghĩa có thể bị chấm thiếu ý. Chưa có mẹo “cầu nối từ thứ bạn đã biết” (cần hồ sơ người học, Bản 2). Tỉ lệ quiz có căn cứ và tỉ lệ mẹo đúng của `gpt-6-luna` trên tài liệu thật: Chưa đo.
- **Giới hạn của việc xóa dữ liệu.** Chưa có thao tác xóa hẳn tài khoản. Bản sao lưu cơ sở dữ liệu (nếu bạn tự tạo) không bị xóa theo.
- **Giới hạn đã biết của lộ trình và lịch.** Chủ đề mục tiêu được nhập thành danh sách `topics`; hệ thống chưa tự tách chủ đề từ câu mục tiêu. Thời lượng chưa học từ tốc độ thực tế. Từ mốc 6, bước đã nắm theo ước tính được bỏ khỏi lịch khi xếp lại. Chất lượng trích khái niệm của `gpt-6-luna` trên tài liệu tiếng Việt: Chưa đo.
- **Giới hạn đã biết.** PDF quét chưa được OCR tự động: tải ảnh từng trang. Công thức Word/PowerPoint hiện là `[công thức]`; hình, biểu đồ và SmartArt bên trong được đếm trong `warning` nhưng chưa đọc. Đầu/chân trang và chú thích cuối trang của Word chưa đọc. OCR dành cho chữ in, chụp thẳng (lệch dưới khoảng 3°): chữ viết tay, công thức và hình vẽ có thể sai hoặc bị bỏ.
- **Trích khái niệm.** Model đề xuất khái niệm, tên khác, câu trích và quan hệ tiên quyết theo lược đồ JSON (Structured Outputs). Backend chỉ giữ khái niệm có câu trích nằm nguyên văn trong đoạn (bỏ qua khác biệt khoảng trắng, dấu nháy, ký hiệu Markdown) và câu đó nhắc tới khái niệm; tên khác phải xuất hiện trong đoạn; quan hệ tiên quyết phải có câu trích nhắc cả hai khái niệm. Phần bị loại được lưu kèm lý do. Đoạn tài liệu được gửi như dữ liệu, kèm chỉ dẫn bỏ qua mọi câu lệnh bên trong.
- **Gộp tên và đồ thị.** Hai khái niệm là một khi chung một tên, không phân biệt hoa thường và kiểu đặt dấu ("lũy"/"luỹ"). Cạnh A → B chỉ có khi model nêu và câu trích được kiểm tra. Độ tin cậy = 0,6 (+0,1 mỗi căn cứ thêm, tối đa 2) ± 0,1 theo thứ tự xuất hiện trong tài liệu ± 0,1 theo việc đoạn giải thích B có nhắc A mà không ngược lại (ý tưởng RefD). Khi có chu trình, bỏ cạnh yếu nhất rồi kiểm tra lại. Tìm chu trình bằng ngăn xếp tường minh nên chuỗi tiên quyết dài (đã thử 1.200 khái niệm) không làm tràn ngăn xếp. Viết bằng Python thuần thay cho NetworkX vì đồ thị nhỏ.
- **Quiz có căn cứ.** Dạng câu: trắc nghiệm, điền chỗ trống, tự luận ngắn. Mỗi câu có đáp án và câu trích, qua hai lớp. Lớp một tại máy chủ: câu trích có nguyên văn trong đoạn nguồn, và ít nhất 60% từ nội dung của đáp án nằm trong câu trích (câu điền chỗ trống: đáp án nằm nguyên văn trong câu trích). Lớp hai: model kiểm chứng chỉ thấy câu trích và câu hỏi (không thấy đoạn, không thấy đáp án) và phải chọn ra đúng đáp án. Không đạt lớp nào thì câu bị loại, lý do được lưu. Lựa chọn sai chỉ được gắn nhãn “nhầm với B” khi lấy từ câu định nghĩa của B và mẹo phân biệt A–B đã qua kiểm chứng. Lời giải (`explanation`) và lý do sai của từng lựa chọn được kiểm chứng riêng với câu trích; phần chưa qua (kể cả bài lưu trước khi có bước này) không được hiện, người học chỉ thấy câu trích làm căn cứ. Câu tự luận ngắn: mỗi ý phải có câu trích chứa nội dung của ý đó và được model kiểm chứng, ý không đạt bị loại trước khi chấm; khi chấm, một ý đạt nếu câu trả lời nhắc đủ từ khóa của ý (từ khóa phải nằm trong câu trích và không có sẵn trong câu hỏi).
- **Mẹo có kiểm chứng.** Câu trích của mẹo có nguyên văn trong đoạn và nhắc tới khái niệm; ẩn dụ phải có cả “đúng ở đâu” và “sai ở đâu”; câu ghi nhớ phải ứng từng gợi nhớ với một thuật ngữ có trong đoạn, đúng thứ tự, đúng chữ đầu; mẹo phân biệt phải nêu tên cả hai khái niệm và có câu trích nguyên văn từ nguồn của cả hai. Sau đó model kiểm chứng xác nhận mẹo khớp các câu trích. Cách luyện được chọn bằng code theo loại kiến thức (tự kiểm tra, ôn giãn cách, tự giảng lại, học xen kẽ); model chỉ phân loại.
- **Tiến độ.** Mỗi lần trả lời ghi một lần theo `client_attempt_id` (duy nhất theo người học), cùng transaction với việc cập nhật mức nắm vững; gửi trùng trả lại đúng phản hồi đã lưu. Mức nắm vững là **ước tính** theo Bayesian Knowledge Tracing cho từng người học và khái niệm (bắt đầu 30%, trượt tay 10%, đoán đúng 1/số lựa chọn, học thêm 10% mỗi lần; tham số đặt tay, chưa hiệu chỉnh). **Điểm quiz quan sát được** là số lần đúng ÷ số lần trả lời, hiển thị riêng. **Phần trăm hoàn thành** = số bước có mức ước tính ≥ 95% ÷ tổng số bước của lộ trình mới nhất. Điểm tự luận ngắn là số ý đạt ÷ số ý; mức nắm vững cập nhật bằng cách trộn hai nhánh đúng và sai theo tỉ lệ đó, và chỉ câu đạt đủ ý mới tính là đúng hoàn toàn. Bước đã nắm được bỏ khỏi lịch; phần học chính của mỗi bước mở cùng đoạn với trang học (đoạn dự phòng nếu đã đổi nguồn); lượt ôn đang chờ được thêm vào lịch, giữ đoạn riêng của lượt ôn (ôn mẹo, đọc lại nguồn 10 phút; ôn khái niệm nền nửa thời lượng của bước đó; đổi nguồn bằng thời lượng đọc nguồn mới, đều là ước lượng).
- **Gọi OpenAI** bằng thư viện chuẩn (`urllib`), không thêm SDK. Mỗi lượt gọi, kể cả lỗi, được ghi vào `llm_calls` với usage nguyên văn từ API. Lượt gọi được ghi trong transaction riêng, nên nếu analyzer chết sau khi có kết quả thì lần chạy lại dùng lại kết quả đó.
- **Lịch.** Mỗi ngày học nhận tối đa phút mỗi tuần chia cho số ngày học; mỗi tuần (thứ Hai tới Chủ Nhật) tối đa phút mỗi tuần. Bước dài được chia qua nhiều buổi, mỗi phần ít nhất 10 phút. Thời lượng là ước lượng: 10 phút tự kiểm tra cộng thời gian đọc đoạn lần đầu với 50 từ/phút, làm tròn 5 phút. "Hôm nay" tính theo giờ Việt Nam (UTC+7).
- **Thay đổi lược đồ:** thêm file SQL đánh số vào [api/migrations](api/migrations). Dịch vụ `migrate` chạy các file chưa áp dụng mỗi lần khởi động. Không sửa file đã áp dụng.

## Giấy phép

[MIT](LICENSE).
