-- Gợi ý chủ đề cho form mục tiêu khi tài liệu có ít khái niệm khớp: analyzer hỏi model (chỉ analyzer giữ khóa OpenAI).
CREATE TABLE topic_suggestions (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    owner_id uuid NOT NULL REFERENCES users ON DELETE CASCADE,
    title text NOT NULL,
    input text NOT NULL,                      -- nội dung gửi model: mục tiêu và tên khái niệm đã trích lúc yêu cầu
    status text NOT NULL CHECK (status IN ('queued', 'done', 'error')),
    topics jsonb,                             -- tên chủ đề model trả về, chưa gộp với khái niệm đã trích
    error text,
    call_id uuid REFERENCES llm_calls ON DELETE SET NULL,
    created_at timestamptz NOT NULL DEFAULT now(),
    finished_at timestamptz,
    UNIQUE (id, owner_id)
);

-- Không bật RLS, như các bảng tác vụ khác: analyzer cần thấy tác vụ của mọi người dùng, bảng chỉ chứa định danh.
CREATE TABLE topic_suggestion_jobs (
    suggestion_id uuid PRIMARY KEY,
    owner_id uuid NOT NULL,
    attempts integer NOT NULL DEFAULT 0,
    not_before timestamptz NOT NULL DEFAULT now(),
    created_at timestamptz NOT NULL DEFAULT now(),
    FOREIGN KEY (suggestion_id, owner_id) REFERENCES topic_suggestions (id, owner_id) ON DELETE CASCADE
);

ALTER TABLE topic_suggestions ENABLE ROW LEVEL SECURITY;
ALTER TABLE topic_suggestions FORCE ROW LEVEL SECURITY;
CREATE POLICY topic_suggestions_owner ON topic_suggestions
    USING (owner_id = nullif(current_setting('app.user_id', true), '')::uuid);

GRANT SELECT, INSERT, DELETE ON topic_suggestions TO studycompass_app;
GRANT UPDATE (status, topics, error, call_id, finished_at) ON topic_suggestions TO studycompass_app;
GRANT SELECT, INSERT, UPDATE, DELETE ON topic_suggestion_jobs TO studycompass_app;
