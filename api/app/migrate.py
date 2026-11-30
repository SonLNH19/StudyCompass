import os
from pathlib import Path

import psycopg
from psycopg import sql

MIGRATIONS = Path(__file__).parent.parent / "migrations"


def main():
    with psycopg.connect() as conn:
        conn.execute("SELECT pg_advisory_xact_lock(1)")
        if not conn.execute("SELECT 1 FROM pg_roles WHERE rolname = 'studycompass_app'").fetchone():
            conn.execute("CREATE ROLE studycompass_app LOGIN")
        conn.execute(
            sql.SQL("ALTER ROLE studycompass_app PASSWORD {}").format(
                sql.Literal(os.environ["APP_DB_PASSWORD"])
            )
        )
        conn.execute("CREATE TABLE IF NOT EXISTS schema_migrations (name text PRIMARY KEY)")
        applied = {name for (name,) in conn.execute("SELECT name FROM schema_migrations")}
        for path in sorted(MIGRATIONS.glob("*.sql")):
            if path.name not in applied:
                conn.execute(path.read_bytes())
                conn.execute("INSERT INTO schema_migrations VALUES (%s)", [path.name])
                print("applied", path.name)


if __name__ == "__main__":
    main()
