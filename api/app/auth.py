import hashlib
import hmac
import secrets
import os
import smtplib
import ssl
from email.message import EmailMessage
from typing import Annotated
from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from pydantic import BaseModel, Field

from .db import pool

router = APIRouter(prefix="/auth", tags=["auth"])
bearer = HTTPBearer(auto_error=False)


class Credentials(BaseModel):
    email: str = Field(max_length=254, pattern=r"^[^@\s\x00]+@[^@\s\x00]+$")
    password: str = Field(min_length=8, max_length=128)


class Account(BaseModel):
    id: UUID
    email: str


class Session(BaseModel):
    token: str


def _scrypt(password: str, salt: bytes) -> bytes:
    return hashlib.scrypt(password.encode(), salt=salt, n=2**14, r=8, p=1)


def _hash_password(password: str) -> str:
    salt = secrets.token_bytes(16)
    return f"{salt.hex()}:{_scrypt(password, salt).hex()}"


# Email không tồn tại vẫn tốn một lần băm, để thời gian trả lời không lộ email nào đã đăng ký.
_DUMMY_HASH = _hash_password("x")


def _token_hash(token: str) -> bytes:
    return hashlib.sha256(token.encode()).digest()


class Verification(Credentials):
    code: str = Field(pattern=r"^[0-9]{6}$")


def _send_code(email, code):
    sender = os.getenv("SMTP_FROM") or os.getenv("SMTP_USER")
    if not sender:
        raise HTTPException(503, "Máy chủ chưa cấu hình địa chỉ gửi email xác nhận.")
    message = EmailMessage()
    message["From"], message["To"] = sender, email
    message["Subject"] = "Mã xác nhận đăng ký StudyCompass"
    message.set_content(f"Mã xác nhận của bạn là {code}. Mã có hiệu lực 10 phút.\n\nStudyCompass")
    try:
        host = os.getenv("SMTP_HOST") or "smtp.gmail.com"
        port = int(os.getenv("SMTP_PORT") or "587")
        with smtplib.SMTP(host, port, timeout=10) as server:
            if os.getenv("SMTP_SECURITY", "starttls") != "plain" or os.getenv("SMTP_USER"):
                server.starttls(context=ssl.create_default_context())
            if os.getenv("SMTP_USER"):
                server.login(os.environ["SMTP_USER"], os.getenv("SMTP_PASSWORD", ""))
            server.send_message(message, from_addr=sender, to_addrs=[email])
    except (OSError, ValueError, smtplib.SMTPException):
        raise HTTPException(503, "Chưa gửi được email xác nhận. Vui lòng thử lại.")


@router.post("/register", status_code=202)
def register(body: Credentials):
    email = body.email.lower()
    if any(c in email for c in ',;:<>()[]"\\'):
        raise HTTPException(422, "Hãy nhập một địa chỉ email hợp lệ.")
    with pool.connection() as conn:
        conn.execute("SELECT pg_advisory_xact_lock(hashtext(%s))", [email])
        if conn.execute("SELECT 1 FROM users WHERE email=%s", [email]).fetchone():
            raise HTTPException(409, "Email đã được đăng ký")
        if conn.execute("SELECT 1 FROM pending_registrations WHERE email=%s AND sent_at > now()-interval '60 seconds'", [email]).fetchone():
            raise HTTPException(429, "Vui lòng chờ 60 giây giữa hai lần gửi mã.")
        conn.execute("DELETE FROM pending_registrations WHERE sent_at < now()-interval '10 minutes'")
        code = f"{secrets.randbelow(1000000):06d}"
        conn.execute("INSERT INTO pending_registrations (email,password_hash,code_hash) VALUES (%s,%s,%s)"
                     " ON CONFLICT(email) DO UPDATE SET password_hash=EXCLUDED.password_hash,"
                     " code_hash=EXCLUDED.code_hash,sent_at=now(),failures=0",
                     [email, _hash_password(body.password), _hash_password(code)])
        _send_code(email, code)
    return {"email": email}


@router.post("/verify", status_code=201, response_model=Account)
def verify(body: Verification):
    email = body.email.lower()
    with pool.connection() as conn:
        conn.execute("SELECT pg_advisory_xact_lock(hashtext(%s))", [email])
        row = conn.execute("SELECT * FROM pending_registrations WHERE email=%s AND failures < 5"
                           " AND sent_at > now()-interval '10 minutes' FOR UPDATE", [email]).fetchone()
        if row:
            def matches(value, stored):
                salt, digest = stored.split(":")
                return hmac.compare_digest(_scrypt(value, bytes.fromhex(salt)), bytes.fromhex(digest))
            if matches(body.code, row["code_hash"]) and matches(body.password, row["password_hash"]):
                account = conn.execute("INSERT INTO users(email,password_hash) VALUES (%s,%s) RETURNING id,email",
                                       [email, row["password_hash"]]).fetchone()
                conn.execute("DELETE FROM pending_registrations WHERE email=%s", [email])
                return account
            conn.execute("UPDATE pending_registrations SET failures=failures+1 WHERE email=%s", [email])
    raise HTTPException(400, "Mã không đúng hoặc đã hết hiệu lực. Hãy kiểm tra lại hoặc yêu cầu mã mới.")


@router.post("/login", response_model=Session)
def login(body: Credentials):
    with pool.connection() as conn:
        user = conn.execute(
            "SELECT id, password_hash FROM users WHERE email = %s", [body.email.lower()]
        ).fetchone()
    salt, expected = (user["password_hash"] if user else _DUMMY_HASH).split(":")
    matches = hmac.compare_digest(
        _scrypt(body.password, bytes.fromhex(salt)), bytes.fromhex(expected)
    )
    if not (user and matches):
        raise HTTPException(401, "Email hoặc mật khẩu không đúng")
    token = secrets.token_urlsafe(32)
    with pool.connection() as conn:
        conn.execute("DELETE FROM auth_sessions WHERE expires_at < now()")
        conn.execute(
            "INSERT INTO auth_sessions VALUES (%s, %s, now() + interval '7 days')",
            [_token_hash(token), user["id"]],
        )
    return {"token": token}


def current_user(
    credentials: Annotated[HTTPAuthorizationCredentials | None, Depends(bearer)],
) -> UUID:
    if credentials:
        with pool.connection() as conn:
            session = conn.execute(
                "SELECT user_id FROM auth_sessions WHERE token_hash = %s AND expires_at > now()",
                [_token_hash(credentials.credentials)],
            ).fetchone()
        if session:
            return session["user_id"]
    raise HTTPException(401, "Cần đăng nhập", headers={"WWW-Authenticate": "Bearer"})


CurrentUser = Annotated[UUID, Depends(current_user)]


@router.post("/logout", status_code=204)
def logout(
    _: CurrentUser, credentials: Annotated[HTTPAuthorizationCredentials, Depends(bearer)]
):
    with pool.connection() as conn:
        conn.execute(
            "DELETE FROM auth_sessions WHERE token_hash = %s", [_token_hash(credentials.credentials)]
        )
