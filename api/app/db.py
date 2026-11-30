from contextlib import contextmanager
from uuid import UUID

from psycopg.rows import dict_row
from psycopg_pool import ConnectionPool


def _refuse_rls_bypass(conn):
    bypass = conn.execute(
        "SELECT rolsuper OR rolbypassrls AS bypass FROM pg_roles WHERE rolname = current_user"
    ).fetchone()["bypass"]
    conn.rollback()
    if bypass:
        raise RuntimeError("Vai trò PostgreSQL này bỏ qua phân quyền theo dòng")


# Thông số kết nối lấy từ biến môi trường PG*.
pool = ConnectionPool(
    kwargs={"row_factory": dict_row},
    configure=_refuse_rls_bypass,
    check=ConnectionPool.check_connection,
    open=False,
)


def act_as(conn, user_id: UUID):
    conn.execute("SELECT set_config('app.user_id', %s, true)", [str(user_id)])


@contextmanager
def as_user(user_id: UUID):
    """Mở transaction chỉ thấy dữ liệu của user_id."""
    with pool.connection() as conn:
        act_as(conn, user_id)
        yield conn
