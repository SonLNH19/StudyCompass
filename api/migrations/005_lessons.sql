-- Mốc 5: trang học, mẹo và quiz có kiểm chứng.
-- Một bài học là nội dung sinh cho một khái niệm từ đúng một đoạn nguồn, lưu để mở lại không sinh lại.
CREATE TABLE lessons (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    owner_id uuid NOT NULL,
    chunk_id uuid NOT NULL,
    concept_key text NOT NULL,
    concept_name text NOT NULL,
    text_sha256 bytea NOT NULL,
    model text NOT NULL,
    prompt_version text NOT NULL,
    context jsonb NOT NULL,                    -- khái niệm liên quan gửi kèm, để analyzer dùng đúng ngữ cảnh lúc yêu cầu
    status text NOT NULL CHECK (status IN ('queued', 'done', 'error')),
    error text,
    result jsonb,                              -- cách luyện, trạng thái quiz, phần bị loại kèm lý do
    generate_call_id uuid REFERENCES llm_calls ON DELETE SET NULL,
    verify_call_id uuid REFERENCES llm_calls ON DELETE SET NULL,
    requested_at timestamptz NOT NULL DEFAULT now(),
    finished_at timestamptz,
    UNIQUE (chunk_id, concept_key, text_sha256, model, prompt_version),
    UNIQUE (id, owner_id),
    FOREIGN KEY (chunk_id, owner_id) REFERENCES chunks (id, owner_id) ON DELETE CASCADE
);

CREATE TABLE lesson_jobs (
    lesson_id uuid PRIMARY KEY,
    owner_id uuid NOT NULL,
    attempts integer NOT NULL DEFAULT 0,
    not_before timestamptz NOT NULL DEFAULT now(),
    created_at timestamptz NOT NULL DEFAULT now(),
    FOREIGN KEY (lesson_id, owner_id) REFERENCES lessons (id, owner_id) ON DELETE CASCADE
);

-- Chỉ mẹo đã qua cả hai lớp kiểm tra mới được lưu ở đây.
CREATE TABLE tips (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    owner_id uuid NOT NULL,
    lesson_id uuid NOT NULL,
    role text NOT NULL CHECK (role IN ('opening', 'alternative', 'distinction')),
    kind text NOT NULL,                        -- analogy, example, mnemonic, distinction
    text text NOT NULL,
    quote jsonb NOT NULL,                      -- câu trích trong đoạn đang học, kèm vị trí
    holds text,                                -- ẩn dụ đúng ở đâu
    breaks text,                               -- ẩn dụ sai ở đâu
    mnemonic jsonb,
    other_concept_key text,
    other_concept_name text,
    other_chunk_id uuid,
    other_quote jsonb,
    position integer NOT NULL,
    UNIQUE (id, owner_id),
    FOREIGN KEY (lesson_id, owner_id) REFERENCES lessons (id, owner_id) ON DELETE CASCADE
);

CREATE TABLE quiz_items (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    owner_id uuid NOT NULL,
    lesson_id uuid NOT NULL,
    position integer NOT NULL,
    kind text NOT NULL CHECK (kind IN ('multiple_choice', 'fill_blank')),
    question text NOT NULL,
    options text[] NOT NULL,
    answer_index integer,
    answer_text text NOT NULL,
    quote jsonb NOT NULL,
    explanation text NOT NULL,
    distractors jsonb NOT NULL,                -- lựa chọn sai, lỗi nhầm với khái niệm nào
    UNIQUE (id, owner_id),
    FOREIGN KEY (lesson_id, owner_id) REFERENCES lessons (id, owner_id) ON DELETE CASCADE
);

CREATE TABLE tip_feedback (
    tip_id uuid NOT NULL,
    owner_id uuid NOT NULL,
    rating text NOT NULL CHECK (rating IN ('helpful', 'confusing', 'wrong')),
    note text,
    updated_at timestamptz NOT NULL DEFAULT now(),
    PRIMARY KEY (tip_id, owner_id),
    FOREIGN KEY (tip_id, owner_id) REFERENCES tips (id, owner_id) ON DELETE CASCADE
);

-- Trạng thái trang học của từng bước trong lộ trình: nguồn đang dùng, đã xem giải thích khác chưa.
CREATE TABLE step_state (
    path_id uuid NOT NULL,
    position integer NOT NULL,
    owner_id uuid NOT NULL,
    active_chunk_id uuid NOT NULL,
    tried_chunk_ids uuid[] NOT NULL,
    alternative_shown boolean NOT NULL DEFAULT false,
    not_understood_count integer NOT NULL DEFAULT 0,
    updated_at timestamptz NOT NULL DEFAULT now(),
    PRIMARY KEY (path_id, position),
    FOREIGN KEY (path_id, owner_id) REFERENCES paths (id, owner_id) ON DELETE CASCADE,
    FOREIGN KEY (active_chunk_id, owner_id) REFERENCES chunks (id, owner_id) ON DELETE CASCADE
);

ALTER TABLE lessons ENABLE ROW LEVEL SECURITY;
ALTER TABLE lessons FORCE ROW LEVEL SECURITY;
ALTER TABLE tips ENABLE ROW LEVEL SECURITY;
ALTER TABLE tips FORCE ROW LEVEL SECURITY;
ALTER TABLE quiz_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE quiz_items FORCE ROW LEVEL SECURITY;
ALTER TABLE tip_feedback ENABLE ROW LEVEL SECURITY;
ALTER TABLE tip_feedback FORCE ROW LEVEL SECURITY;
ALTER TABLE step_state ENABLE ROW LEVEL SECURITY;
ALTER TABLE step_state FORCE ROW LEVEL SECURITY;
CREATE POLICY lessons_owner ON lessons USING (owner_id = nullif(current_setting('app.user_id', true), '')::uuid);
CREATE POLICY tips_owner ON tips USING (owner_id = nullif(current_setting('app.user_id', true), '')::uuid);
CREATE POLICY quiz_items_owner ON quiz_items USING (owner_id = nullif(current_setting('app.user_id', true), '')::uuid);
CREATE POLICY tip_feedback_owner ON tip_feedback USING (owner_id = nullif(current_setting('app.user_id', true), '')::uuid);
CREATE POLICY step_state_owner ON step_state USING (owner_id = nullif(current_setting('app.user_id', true), '')::uuid);

GRANT SELECT, INSERT ON lessons TO studycompass_app;
GRANT UPDATE (status, error, result, generate_call_id, verify_call_id, requested_at, finished_at) ON lessons TO studycompass_app;
GRANT SELECT, INSERT, UPDATE, DELETE ON lesson_jobs TO studycompass_app;
GRANT SELECT, INSERT, DELETE ON tips TO studycompass_app;
GRANT SELECT, INSERT, DELETE ON quiz_items TO studycompass_app;
GRANT SELECT, INSERT ON tip_feedback TO studycompass_app;
GRANT UPDATE (rating, note, updated_at) ON tip_feedback TO studycompass_app;
GRANT SELECT, INSERT ON step_state TO studycompass_app;
GRANT UPDATE (active_chunk_id, tried_chunk_ids, alternative_shown, not_understood_count, updated_at) ON step_state TO studycompass_app;
