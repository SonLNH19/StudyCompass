import hashlib
import hmac
import secrets
from typing import Annotated
from uuid import UUID

import psycopg
from fastapi import APIRouter, Depends, HTTPException
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from pydantic import BaseModel, Field

from .db import pool

router = APIRouter(prefix="/auth", tags=["auth"])
bearer = HTTPBearer(auto_error=False)


class Credentials(BaseModel):
    email: str = Field(max_length=254, pattern=r"^[^@\s\x00]+@[^@\s\x00]+$")
    password: str = Field(min_length=8, max_length=128)


def _scrypt(password: str, salt: bytes) -> bytes:
    return hashlib.scrypt(password.encode(), salt=salt, n=2**14, r=8, p=1)


def _hash_password(password: str) -> str:
    salt = secrets.token_bytes(16)
    return f"{salt.hex()}:{_scrypt(password, salt).hex()}"


# Email không tồn tại vẫn tốn một lần băm, để thời gian trả lời không lộ email nào đã đăng ký.
_DUMMY_HASH = _hash_password("x")


def _token_hash(token: str) -> bytes:
    return hashlib.sha256(token.encode()).digest()


@router.post("/register", status_code=201)
def register(body: Credentials):
    try:
        with pool.connection() as conn:
            return conn.execute(
                "INSERT INTO users (email, password_hash) VALUES (%s, %s) RETURNING id, email",
                [body.email.lower(), _hash_password(body.password)],
            ).fetchone()
    except psycopg.errors.UniqueViolation:
        raise HTTPException(409, "Email đã được đăng ký")


@router.post("/login")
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
