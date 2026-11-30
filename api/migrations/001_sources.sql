CREATE TABLE users (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    email text NOT NULL UNIQUE,
    password_hash text NOT NULL,
    created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE auth_sessions (
    token_hash bytea PRIMARY KEY,
    user_id uuid NOT NULL REFERENCES users ON DELETE CASCADE,
    expires_at timestamptz NOT NULL
);

CREATE TABLE sources (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    owner_id uuid NOT NULL REFERENCES users ON DELETE CASCADE,
    filename text NOT NULL,
    content bytea NOT NULL,
    status text NOT NULL DEFAULT 'processing' CHECK (status IN ('processing', 'done', 'error')),
    error text,
    created_at timestamptz NOT NULL DEFAULT now(),
    UNIQUE (id, owner_id)
);

-- Khóa ngoại kép buộc đoạn và tác vụ cùng chủ với nguồn.
CREATE TABLE chunks (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    source_id uuid NOT NULL,
    owner_id uuid NOT NULL,
    position integer NOT NULL,
    text text NOT NULL,
    location jsonb NOT NULL,
    UNIQUE (source_id, position),
    FOREIGN KEY (source_id, owner_id) REFERENCES sources (id, owner_id) ON DELETE CASCADE
);

-- Không bật RLS: worker cần thấy tác vụ của mọi người dùng, bảng chỉ chứa định danh.
CREATE TABLE jobs (
    source_id uuid PRIMARY KEY,
    owner_id uuid NOT NULL,
    created_at timestamptz NOT NULL DEFAULT now(),
    FOREIGN KEY (source_id, owner_id) REFERENCES sources (id, owner_id) ON DELETE CASCADE
);

ALTER TABLE sources ENABLE ROW LEVEL SECURITY;
ALTER TABLE sources FORCE ROW LEVEL SECURITY;
ALTER TABLE chunks ENABLE ROW LEVEL SECURITY;
ALTER TABLE chunks FORCE ROW LEVEL SECURITY;

-- nullif: sau SET LOCAL, biến trở về '' trên kết nối dùng lại.
CREATE POLICY sources_owner ON sources
    USING (owner_id = nullif(current_setting('app.user_id', true), '')::uuid);
CREATE POLICY chunks_owner ON chunks
    USING (owner_id = nullif(current_setting('app.user_id', true), '')::uuid);

GRANT SELECT, INSERT ON users TO studycompass_app;
GRANT SELECT, INSERT, DELETE ON auth_sessions TO studycompass_app;
GRANT SELECT, INSERT ON sources TO studycompass_app;
GRANT UPDATE (status, error) ON sources TO studycompass_app;
GRANT SELECT, INSERT ON chunks TO studycompass_app;
GRANT SELECT, INSERT, UPDATE, DELETE ON jobs TO studycompass_app;
