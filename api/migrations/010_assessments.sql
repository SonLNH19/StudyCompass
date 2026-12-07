ALTER TABLE study_sessions DROP CONSTRAINT study_sessions_status_check;
ALTER TABLE study_sessions ADD CHECK (status IN ('planned', 'missed', 'completed'));

CREATE TABLE assessments (
    owner_id uuid NOT NULL,
    id uuid NOT NULL,
    goal_id uuid NOT NULL,
    path_id uuid NOT NULL,
    slot text NOT NULL,
    answers jsonb NOT NULL,
    result jsonb NOT NULL,
    created_at timestamptz NOT NULL DEFAULT now(),
    PRIMARY KEY (owner_id, id),
    FOREIGN KEY (goal_id, owner_id) REFERENCES goals (id, owner_id) ON DELETE CASCADE,
    FOREIGN KEY (path_id, owner_id) REFERENCES paths (id, owner_id) ON DELETE CASCADE
);
CREATE INDEX assessments_latest ON assessments (path_id, slot, created_at DESC);
ALTER TABLE assessments ENABLE ROW LEVEL SECURITY;
ALTER TABLE assessments FORCE ROW LEVEL SECURITY;
CREATE POLICY assessments_owner ON assessments USING (owner_id = nullif(current_setting('app.user_id', true), '')::uuid);
GRANT SELECT, INSERT ON assessments TO studycompass_app;
