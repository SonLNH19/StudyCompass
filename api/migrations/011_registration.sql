CREATE TABLE pending_registrations (
    email text PRIMARY KEY,
    password_hash text NOT NULL,
    code_hash text NOT NULL,
    sent_at timestamptz NOT NULL DEFAULT now(),
    failures integer NOT NULL DEFAULT 0
);
GRANT SELECT, INSERT, UPDATE, DELETE ON pending_registrations TO studycompass_app;
