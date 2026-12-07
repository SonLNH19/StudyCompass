-- Mốc 3: mục tiêu, phân tích khái niệm bằng model, lộ trình.
ALTER TABLE chunks ADD CONSTRAINT chunks_id_owner UNIQUE (id, owner_id);

CREATE TABLE goals (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    owner_id uuid NOT NULL REFERENCES users ON DELETE CASCADE,
    title text NOT NULL,
    topics text[] NOT NULL,
    study_days smallint[] NOT NULL,          -- 1 = thứ Hai … 7 = Chủ Nhật
    minutes_per_week integer NOT NULL CHECK (minutes_per_week > 0),
    deadline date NOT NULL,
    created_at timestamptz NOT NULL DEFAULT now(),
    updated_at timestamptz NOT NULL DEFAULT now(),
    UNIQUE (id, owner_id)
);

-- Mỗi lần gọi model, kể cả khi lỗi. Số token lấy nguyên từ usage do API trả về.
-- output giữ kết quả thô để lần yêu cầu sau cùng đoạn, model và phiên bản lời nhắc không gọi lại.
CREATE TABLE llm_calls (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    owner_id uuid NOT NULL REFERENCES users ON DELETE CASCADE,
    purpose text NOT NULL,
    chunk_id uuid,                            -- không khóa ngoại: lượt gọi vẫn được tính khi đoạn bị xóa
    input_sha256 bytea NOT NULL,
    model text NOT NULL,
    prompt_version text NOT NULL,
    status text NOT NULL,
    http_status integer,
    error_code text,
    response_id text,
    response_model text,
    input_tokens integer,
    cached_input_tokens integer,
    output_tokens integer,
    reasoning_tokens integer,
    total_tokens integer,
    usage jsonb,
    output jsonb,
    created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX llm_calls_cache ON llm_calls (chunk_id, input_sha256, model, prompt_version) WHERE status = 'ok';
CREATE INDEX llm_calls_owner_time ON llm_calls (owner_id, created_at);

CREATE TABLE chunk_analyses (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    owner_id uuid NOT NULL,
    chunk_id uuid NOT NULL,
    text_sha256 bytea NOT NULL,
    model text NOT NULL,
    prompt_version text NOT NULL,
    status text NOT NULL CHECK (status IN ('queued', 'done', 'error')),
    error text,
    result jsonb,
    call_id uuid REFERENCES llm_calls ON DELETE SET NULL,
    requested_at timestamptz NOT NULL DEFAULT now(),
    finished_at timestamptz,
    UNIQUE (chunk_id, text_sha256, model, prompt_version),
    UNIQUE (id, owner_id),
    FOREIGN KEY (chunk_id, owner_id) REFERENCES chunks (id, owner_id) ON DELETE CASCADE
);

-- Không bật RLS, như bảng jobs: worker cần thấy tác vụ của mọi người dùng, bảng chỉ chứa định danh.
CREATE TABLE analysis_jobs (
    analysis_id uuid PRIMARY KEY,
    owner_id uuid NOT NULL,
    attempts integer NOT NULL DEFAULT 0,
    not_before timestamptz NOT NULL DEFAULT now(),
    created_at timestamptz NOT NULL DEFAULT now(),
    FOREIGN KEY (analysis_id, owner_id) REFERENCES chunk_analyses (id, owner_id) ON DELETE CASCADE
);

CREATE TABLE paths (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    owner_id uuid NOT NULL,
    goal_id uuid NOT NULL,
    topics text[] NOT NULL,
    graph jsonb NOT NULL,                     -- khái niệm, cạnh giữ, cạnh bỏ, kèm độ tin cậy
    missing jsonb NOT NULL,
    step_count integer NOT NULL,
    created_at timestamptz NOT NULL DEFAULT now(),
    UNIQUE (id, owner_id),
    FOREIGN KEY (goal_id, owner_id) REFERENCES goals (id, owner_id) ON DELETE CASCADE
);

CREATE TABLE path_steps (
    path_id uuid NOT NULL,
    owner_id uuid NOT NULL,
    position integer NOT NULL,
    concept_key text NOT NULL,
    concept_name text NOT NULL,
    aliases text[] NOT NULL,
    is_target boolean NOT NULL,
    chunk_id uuid NOT NULL,
    quote jsonb NOT NULL,
    backup_chunk_ids uuid[] NOT NULL,
    requires text[] NOT NULL,
    reason text NOT NULL,
    PRIMARY KEY (path_id, position),
    FOREIGN KEY (path_id, owner_id) REFERENCES paths (id, owner_id) ON DELETE CASCADE,
    -- Đoạn đổi nội dung khi xử lý lại thì bước mất theo; lộ trình được báo là cũ.
    FOREIGN KEY (chunk_id, owner_id) REFERENCES chunks (id, owner_id) ON DELETE CASCADE
);

ALTER TABLE goals ENABLE ROW LEVEL SECURITY;
ALTER TABLE goals FORCE ROW LEVEL SECURITY;
ALTER TABLE llm_calls ENABLE ROW LEVEL SECURITY;
ALTER TABLE llm_calls FORCE ROW LEVEL SECURITY;
ALTER TABLE chunk_analyses ENABLE ROW LEVEL SECURITY;
ALTER TABLE chunk_analyses FORCE ROW LEVEL SECURITY;
ALTER TABLE paths ENABLE ROW LEVEL SECURITY;
ALTER TABLE paths FORCE ROW LEVEL SECURITY;
ALTER TABLE path_steps ENABLE ROW LEVEL SECURITY;
ALTER TABLE path_steps FORCE ROW LEVEL SECURITY;

CREATE POLICY goals_owner ON goals USING (owner_id = nullif(current_setting('app.user_id', true), '')::uuid);
CREATE POLICY llm_calls_owner ON llm_calls USING (owner_id = nullif(current_setting('app.user_id', true), '')::uuid);
CREATE POLICY chunk_analyses_owner ON chunk_analyses USING (owner_id = nullif(current_setting('app.user_id', true), '')::uuid);
CREATE POLICY paths_owner ON paths USING (owner_id = nullif(current_setting('app.user_id', true), '')::uuid);
CREATE POLICY path_steps_owner ON path_steps USING (owner_id = nullif(current_setting('app.user_id', true), '')::uuid);

GRANT SELECT, INSERT ON goals TO studycompass_app;
GRANT UPDATE (title, topics, study_days, minutes_per_week, deadline, updated_at) ON goals TO studycompass_app;
GRANT SELECT, INSERT ON llm_calls TO studycompass_app;
GRANT SELECT, INSERT ON chunk_analyses TO studycompass_app;
GRANT UPDATE (status, error, result, call_id, requested_at, finished_at) ON chunk_analyses TO studycompass_app;
GRANT SELECT, INSERT, UPDATE, DELETE ON analysis_jobs TO studycompass_app;
GRANT SELECT, INSERT ON paths TO studycompass_app;
GRANT SELECT, INSERT ON path_steps TO studycompass_app;
