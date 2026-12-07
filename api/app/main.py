from contextlib import asynccontextmanager

from fastapi import FastAPI, Request
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse

from . import analysis_api, assessments, auth, goals, lessons, privacy, progress, research_api, sources, topic_suggestions
from .db import pool


@asynccontextmanager
async def lifespan(_):
    pool.open(wait=True)
    yield
    pool.close()


app = FastAPI(title="StudyCompass", lifespan=lifespan)
app.include_router(auth.router)
app.include_router(sources.router)
app.include_router(analysis_api.router)
app.include_router(goals.router)
app.include_router(topic_suggestions.router)
app.include_router(lessons.router)
app.include_router(progress.router)
app.include_router(assessments.router)
app.include_router(research_api.router)
app.include_router(privacy.router)


@app.middleware("http")
async def limit_body(request: Request, call_next):
    # FastAPI đọc hết body trước khi chạy route, nên phải chặn kích thước tại đây.
    if "transfer-encoding" in request.headers:
        return JSONResponse({"detail": "Cần Content-Length"}, 411)
    if int(request.headers.get("content-length", 0)) > sources.MAX_FILE_BYTES + 64 * 1024:
        return JSONResponse({"detail": "File vượt quá 20 MB"}, 413)
    return await call_next(request)


@app.exception_handler(RequestValidationError)
async def validation_error(_, error: RequestValidationError):
    # Mặc định FastAPI lặp lại đầu vào (gồm mật khẩu) và trả 500 nếu nó không mã hóa được UTF-8.
    detail = [{"loc": e["loc"], "msg": e["msg"], "type": e["type"]} for e in error.errors()]
    return JSONResponse({"detail": detail}, 422)


@app.get("/health")
def health():
    with pool.connection() as conn:
        conn.execute("SELECT 1")
    return {"status": "ok"}
