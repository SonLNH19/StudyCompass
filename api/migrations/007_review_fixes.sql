-- Sửa theo review 30/11/2026.

-- Lời giải (explanation) chỉ hiện khi đã được model kiểm chứng với câu trích. Bài lưu trước khi có bước này
-- mặc định là chưa kiểm chứng: người học chỉ thấy câu trích làm căn cứ.
ALTER TABLE quiz_items ADD COLUMN explanation_verified boolean NOT NULL DEFAULT false;

-- Câu tự luận ngắn: thang điểm gồm các ý, mỗi ý có câu trích hỗ trợ và từ khóa chấm.
ALTER TABLE quiz_items ADD COLUMN rubric jsonb NOT NULL DEFAULT '[]';
ALTER TABLE quiz_items DROP CONSTRAINT quiz_items_kind_check;
ALTER TABLE quiz_items ADD CONSTRAINT quiz_items_kind_check CHECK (kind IN ('multiple_choice', 'fill_blank', 'short_answer'));

-- Điểm từng phần (0..1) của mỗi lần trả lời; trắc nghiệm và điền chỗ trống là 0 hoặc 1.
ALTER TABLE attempts ADD COLUMN score double precision;
UPDATE attempts SET score = CASE WHEN correct THEN 1 ELSE 0 END;
ALTER TABLE attempts ALTER COLUMN score SET NOT NULL;
ALTER TABLE mastery ADD COLUMN score_sum double precision NOT NULL DEFAULT 0;
UPDATE mastery SET score_sum = correct;
GRANT UPDATE (score_sum) ON mastery TO studycompass_app;

-- Khi lộ trình được dựng lại, lượt ôn đang chờ chuyển sang lộ trình mới.
GRANT UPDATE (path_id, position) ON path_reviews TO studycompass_app;

-- Người học xóa toàn bộ dữ liệu của mình. Các bảng còn lại xóa theo khóa ngoại ON DELETE CASCADE.
GRANT DELETE ON sources, goals, llm_calls, mastery TO studycompass_app;
