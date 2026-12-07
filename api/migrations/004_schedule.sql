-- Mốc 4: thời lượng ước lượng của từng bước và buổi học.
ALTER TABLE path_steps ADD COLUMN estimated_minutes integer NOT NULL DEFAULT 0;

CREATE TABLE schedules (
    goal_id uuid PRIMARY KEY,
    owner_id uuid NOT NULL,
    path_id uuid NOT NULL,
    start_date date NOT NULL,
    created_at timestamptz NOT NULL DEFAULT now(),
    UNIQUE (goal_id, owner_id),
    FOREIGN KEY (goal_id, owner_id) REFERENCES goals (id, owner_id) ON DELETE CASCADE,
    FOREIGN KEY (path_id, owner_id) REFERENCES paths (id, owner_id) ON DELETE CASCADE
);

CREATE TABLE study_sessions (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    owner_id uuid NOT NULL,
    goal_id uuid NOT NULL,
    day date NOT NULL,
    minutes integer NOT NULL CHECK (minutes > 0),
    status text NOT NULL DEFAULT 'planned' CHECK (status IN ('planned', 'missed')),
    items jsonb NOT NULL,                     -- [{"step": vị trí bước, "minutes": phút}]
    created_at timestamptz NOT NULL DEFAULT now(),
    FOREIGN KEY (goal_id, owner_id) REFERENCES schedules (goal_id, owner_id) ON DELETE CASCADE
);
CREATE INDEX study_sessions_goal ON study_sessions (goal_id, day);

ALTER TABLE schedules ENABLE ROW LEVEL SECURITY;
ALTER TABLE schedules FORCE ROW LEVEL SECURITY;
ALTER TABLE study_sessions ENABLE ROW LEVEL SECURITY;
ALTER TABLE study_sessions FORCE ROW LEVEL SECURITY;
CREATE POLICY schedules_owner ON schedules USING (owner_id = nullif(current_setting('app.user_id', true), '')::uuid);
CREATE POLICY study_sessions_owner ON study_sessions USING (owner_id = nullif(current_setting('app.user_id', true), '')::uuid);

GRANT SELECT, INSERT ON schedules TO studycompass_app;
GRANT UPDATE (path_id, start_date) ON schedules TO studycompass_app;
GRANT SELECT, INSERT, DELETE ON study_sessions TO studycompass_app;
GRANT UPDATE (status) ON study_sessions TO studycompass_app;
