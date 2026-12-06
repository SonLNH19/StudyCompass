import { NextResponse, type NextRequest } from "next/server";
import { callApi, callApiPath } from "@/lib/api";
import { crossOrigin } from "@/lib/auth-route";
import { SESSION_COOKIE } from "@/lib/session";
import { UPLOAD_LIMITS } from "@/lib/upload-limits";
import { UUID } from "@/lib/uuid";

// Chỉ các đường web thật sự dùng. Không bao giờ thêm /auth: phản hồi của nó chứa token.
const STEP = `goals/${UUID}/steps/[1-9]\\d{0,5}`;
const ASSESSMENT = `goals/${UUID}/assessments/(final|\\d{4}-\\d{2}-\\d{2})`;
const ALLOWED = {
  GET: new RegExp(`^/(dashboard|topic-suggestions/${UUID}|sources|sources/${UUID}(/chunks|/file)?|chunks/${UUID}/analysis|goals|goals/${UUID}/(path|schedule|progress|research)|sessions/${UUID}/missed|${STEP}/lesson|${ASSESSMENT})$`),
  POST: new RegExp(`^/(topic-suggestions|sources|sources/${UUID}/reprocess|chunks/${UUID}/analysis|goals|goals/${UUID}/(path|schedule|schedule/adjust|research)|sessions/${UUID}/missed|${STEP}/(lesson|not-understood|attempts)|goals/${UUID}/reviews/${UUID}/done|tips/${UUID}/feedback|${ASSESSMENT})$`),
  DELETE: new RegExp(`^/sources/${UUID}$`),
  PATCH: new RegExp(`^/goals/${UUID}$`),
};
// Các đường có body và giới hạn của nó. Với file, cộng phần bao của multipart bằng mức API chấp nhận thêm (api/app/main.py).
const JSON_BODY = { max: 64 * 1024, tooBig: "Dữ liệu gửi lên quá lớn" };
const BODIES: [RegExp, { max: number; tooBig: string }][] = [
  [/^\/sources$/, { max: UPLOAD_LIMITS.max_bytes + 64 * 1024, tooBig: "File vượt quá 20 MB" }],
  [new RegExp(`^/(topic-suggestions|goals(/${UUID}(/schedule(/adjust)?)?)?|sessions/${UUID}/missed|${STEP}/attempts|tips/${UUID}/feedback)$`), JSON_BODY],
  [new RegExp(`^/${ASSESSMENT}$`), { max: 20 * 1024 * 1024, tooBig: JSON_BODY.tooBig }],
];

const fail = (status: number, detail: string) => NextResponse.json({ detail }, { status });

async function forward(request: NextRequest, context: RouteContext<"/api/backend/[...path]">) {
  const method = request.method as keyof typeof ALLOWED;
  const path = "/" + (await context.params).path.join("/");
  if (!ALLOWED[method].test(path)) return fail(404, "Không tìm thấy");
  if (method !== "GET" && crossOrigin(request)) return fail(403, "Yêu cầu không đến từ trang StudyCompass.");
  const token = request.cookies.get(SESSION_COOKIE)?.value;
  if (!token) return fail(401, "Cần đăng nhập");

  let body: ArrayBuffer | undefined;
  const headers = new Headers();
  const limit = method === "POST" || method === "PATCH" ? BODIES.find(([pattern]) => pattern.test(path))?.[1] : undefined;
  if (limit) {
    const size = Number(request.headers.get("content-length"));
    if (!size) return fail(411, "Cần Content-Length");
    if (size > limit.max) return fail(413, limit.tooBig);
    // Xác nhận phiên trước khi nhận body vào bộ nhớ.
    const session = await callApi("/goals", { token });
    if (!session?.ok) return fail(session?.status === 401 ? 401 : 502, "Chưa xác nhận được phiên. Hãy thử lại.");
    // shortcut: giữ cả file (tối đa 20 MB) trong RAM vì API cần Content-Length, chuyển sang luồng khi nhiều người tải cùng lúc
    body = await request.arrayBuffer();
    headers.set("Content-Type", request.headers.get("content-type") ?? "");
  }
  const response = await callApiPath(path, { method, token, body, headers, signal: AbortSignal.timeout(60_000) });
  // File gốc của người học: chỉ chuyển tiếp dạng tải về, để không bao giờ chạy như trang của StudyCompass.
  const disposition = response?.headers.get("content-disposition");
  if (path.endsWith("/file") && response?.ok && disposition?.startsWith("attachment"))
    return new NextResponse(response.body, {
      headers: {
        "Content-Type": response.headers.get("content-type") ?? "application/octet-stream",
        "Content-Disposition": disposition,
        "X-Content-Type-Options": "nosniff",
        "Cache-Control": "no-store",
      },
    });
  if (response?.status === 204) return new NextResponse(null, { status: 204 });
  if (!response?.headers.get("content-type")?.startsWith("application/json"))
    return fail(502, "Chưa kết nối được máy chủ. Hãy thử lại sau ít phút.");
  return new NextResponse(response.body, {
    status: response.status,
    headers: { "Content-Type": "application/json", "Cache-Control": "no-store" },
  });
}

export { forward as DELETE, forward as GET, forward as PATCH, forward as POST };
