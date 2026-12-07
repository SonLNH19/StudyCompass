-- Mốc 6: lần trả lời, mức nắm vững, ôn tập và điều chỉnh lộ trình.

-- Mỗi lần trả lời được ghi một lần theo client_attempt_id (khóa do ứng dụng tạo cho mỗi lần bấm).
-- Gửi lại cùng khóa thì trả lại response đã lưu, không tính thêm.
-- question_id không có khóa ngoại: lịch sử trả lời giữ nguyên khi bài học được tạo lại.
CREATE TABLE attempts (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    owner_id uuid NOT NULL,
    client_attempt_id uuid NOT NULL,
    goal_id uuid NOT NULL,
    path_id uuid NOT NULL,
    position integer NOT NULL,
    question_id uuid NOT NULL,
    concept_key text NOT NULL,
    chunk_id uuid NOT NULL,
    choice integer,
    answer text,
    correct boolean NOT NULL,
    mastery_before double precision NOT NULL,
    mastery_after double precision NOT NULL,
    response jsonb NOT NULL,
    created_at timestamptz NOT NULL DEFAULT now(),
    UNIQUE (owner_id, client_attempt_id),
    FOREIGN KEY (goal_id, owner_id) REFERENCES goals (id, owner_id) ON DELETE CASCADE
);
CREATE INDEX attempts_concept ON attempts (owner_id, concept_key, created_at);

-- Mức nắm vững ước tính theo người học và khái niệm, cập nhật cùng transaction với lần trả lời.
CREATE TABLE mastery (
    owner_id uuid NOT NULL REFERENCES users ON DELETE CASCADE,
    concept_key text NOT NULL,
    concept_name text NOT NULL,
    p_known double precision NOT NULL,
    attempts integer NOT NULL,
    correct integer NOT NULL,
    updated_at timestamptz NOT NULL DEFAULT now(),
    PRIMARY KEY (owner_id, concept_key)
);

-- Thay đổi lộ trình do kết quả làm bài: ôn mẹo, ôn khái niệm nền, đọc lại nguồn, đổi nguồn. Lưu lý do.
CREATE TABLE path_reviews (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    seq bigserial NOT NULL,                    -- thứ tự tạo, kể cả nhiều mục trong cùng một transaction
    owner_id uuid NOT NULL,
    goal_id uuid NOT NULL,
    path_id uuid NOT NULL,
    position integer NOT NULL,                 -- bước đang học khi sai; phần ôn được xếp ngay trước phần còn lại của bước này
    kind text NOT NULL CHECK (kind IN ('review_tip', 'review_prerequisite', 'review_source', 'switch_source', 'need_source')),
    concept_key text NOT NULL,                 -- khái niệm cần ôn
    concept_name text NOT NULL,
    tip_id uuid,
    chunk_id uuid,
    minutes integer NOT NULL,                  -- ước lượng
    reason text NOT NULL,
    status text NOT NULL CHECK (status IN ('pending', 'done', 'info')),
    attempt_id uuid NOT NULL,
    created_at timestamptz NOT NULL DEFAULT now(),
    done_at timestamptz,
    FOREIGN KEY (goal_id, owner_id) REFERENCES goals (id, owner_id) ON DELETE CASCADE,
    FOREIGN KEY (path_id, owner_id) REFERENCES paths (id, owner_id) ON DELETE CASCADE
);
CREATE INDEX path_reviews_goal ON path_reviews (goal_id, seq);

ALTER TABLE attempts ENABLE ROW LEVEL SECURITY;
ALTER TABLE attempts FORCE ROW LEVEL SECURITY;
ALTER TABLE mastery ENABLE ROW LEVEL SECURITY;
ALTER TABLE mastery FORCE ROW LEVEL SECURITY;
ALTER TABLE path_reviews ENABLE ROW LEVEL SECURITY;
ALTER TABLE path_reviews FORCE ROW LEVEL SECURITY;
CREATE POLICY attempts_owner ON attempts USING (owner_id = nullif(current_setting('app.user_id', true), '')::uuid);
CREATE POLICY mastery_owner ON mastery USING (owner_id = nullif(current_setting('app.user_id', true), '')::uuid);
CREATE POLICY path_reviews_owner ON path_reviews USING (owner_id = nullif(current_setting('app.user_id', true), '')::uuid);

GRANT SELECT, INSERT ON attempts TO studycompass_app;
GRANT SELECT, INSERT ON mastery TO studycompass_app;
GRANT UPDATE (concept_name, p_known, attempts, correct, updated_at) ON mastery TO studycompass_app;
GRANT SELECT, INSERT ON path_reviews TO studycompass_app;
GRANT USAGE ON SEQUENCE path_reviews_seq_seq TO studycompass_app;
GRANT UPDATE (status, done_at) ON path_reviews TO studycompass_app;
