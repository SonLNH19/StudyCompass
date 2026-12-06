import { NextResponse, type NextRequest } from "next/server";
import { callApi, type Credentials } from "./api";
import { fieldErrors, type FormError } from "./credentials";

const MAX_BODY = 8 * 1024;

export function fail(status: number, message: string, fields?: FormError["fields"]) {
  return NextResponse.json<FormError>({ message, fields }, { status });
}

/** Trang khác không được đăng nhập, đăng ký hay đăng xuất thay người học (CSRF). */
export function crossOrigin(request: NextRequest) {
  const origin = request.headers.get("origin");
  const host = request.headers.get("x-forwarded-host") ?? request.headers.get("host");
  if (origin && URL.canParse(origin) && new URL(origin).host === host) return null;
  return fail(403, "Yêu cầu không đến từ trang StudyCompass.");
}

/** Chuyển email và mật khẩu tới API. Trả Response của API khi thành công, hoặc lỗi đã sẵn sàng cho form. */
export async function forwardCredentials(
  request: NextRequest,
  path: "/auth/login" | "/auth/register" | "/auth/verify",
): Promise<{ ok: Response } | { error: NextResponse }> {
  const blocked = crossOrigin(request);
  if (blocked) return { error: blocked };
  const size = Number(request.headers.get("content-length"));
  if (!size || size > MAX_BODY) return { error: fail(413, "Yêu cầu quá lớn hoặc thiếu độ dài.") };
  const body: (Partial<Credentials> & { code?: string }) | null = await request.json().catch(() => null);
  if (typeof body?.email !== "string" || typeof body.password !== "string")
    return { error: fail(400, "Thiếu email hoặc mật khẩu.") };

  const response = await callApi(path, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email: body.email, password: body.password, ...(path === "/auth/verify" && { code: body.code }) }),
  });
  if (response?.ok) return { ok: response };
  const data = await response?.json().catch(() => null);
  if (response?.status === 422 && Array.isArray(data?.detail))
    return { error: fail(422, "Hãy sửa các ô được đánh dấu.", fieldErrors(data)) };
  if (response && [400, 401, 409, 429, 503].includes(response.status) && typeof data?.detail === "string")
    return {
      error: fail(response.status, data.detail, response.status === 409 ? { email: data.detail } : undefined),
    };
  return { error: fail(502, "Chưa kết nối được máy chủ. Hãy thử lại sau ít phút.") };
}
