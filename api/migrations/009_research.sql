-- Chế độ tự research (mục 6.2 của đặc tả): tìm trang web cho mục tiêu, lưu thành nguồn và đoạn như file tải lên.

-- Link gốc của nguồn lấy từ web; NULL với file người học tải lên.
ALTER TABLE sources ADD COLUMN url text;
-- Người học loại được nguồn (cả file tải lên): đoạn, kết quả phân tích và bước lộ trình dùng nó bị xóa theo.
GRANT DELETE ON sources TO studycompass_app;

-- Một lượt research cho mỗi mục tiêu; chạy lại thì ghi đè trạng thái, giữ các nguồn đã tìm.
CREATE TABLE research (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    owner_id uuid NOT NULL,
    goal_id uuid NOT NULL UNIQUE,
    status text NOT NULL CHECK (status IN ('searching', 'reading', 'analyzing', 'done', 'error')),
    error text,
    message text,                             -- ghi chú khi xong nhưng còn phần chưa làm được
    found jsonb NOT NULL DEFAULT '[]',        -- [{source_id, url, title, topic}] trang đã lưu
    rejected jsonb NOT NULL DEFAULT '[]',     -- [{url, reason}] trang bị bỏ và lý do
    analysis_ids uuid[] NOT NULL DEFAULT '{}',
    call_id uuid REFERENCES llm_calls ON DELETE SET NULL,
    started_at timestamptz NOT NULL DEFAULT now(),
    finished_at timestamptz,
    UNIQUE (id, owner_id),
    FOREIGN KEY (goal_id, owner_id) REFERENCES goals (id, owner_id) ON DELETE CASCADE
);

-- Không bật RLS, như các bảng tác vụ khác: analyzer cần thấy tác vụ của mọi người dùng, bảng chỉ chứa định danh.
CREATE TABLE research_jobs (
    research_id uuid PRIMARY KEY,
    owner_id uuid NOT NULL,
    attempts integer NOT NULL DEFAULT 0,
    not_before timestamptz NOT NULL DEFAULT now(),
    created_at timestamptz NOT NULL DEFAULT now(),
    FOREIGN KEY (research_id, owner_id) REFERENCES research (id, owner_id) ON DELETE CASCADE
);

ALTER TABLE research ENABLE ROW LEVEL SECURITY;
ALTER TABLE research FORCE ROW LEVEL SECURITY;
CREATE POLICY research_owner ON research USING (owner_id = nullif(current_setting('app.user_id', true), '')::uuid);

GRANT SELECT, INSERT ON research TO studycompass_app;
GRANT UPDATE (status, error, message, found, rejected, analysis_ids, call_id, started_at, finished_at) ON research TO studycompass_app;
GRANT SELECT, INSERT, UPDATE, DELETE ON research_jobs TO studycompass_app;
