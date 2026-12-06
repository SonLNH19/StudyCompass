import { NextResponse, type NextRequest } from "next/server";
import { callApi } from "@/lib/api";
import { crossOrigin, fail } from "@/lib/auth-route";
import { SESSION_COOKIE } from "@/lib/session";

export async function POST(request: NextRequest) {
  const blocked = crossOrigin(request);
  if (blocked) return blocked;
  const token = request.cookies.get(SESSION_COOKIE)?.value;
  if (token) {
    const response = await callApi("/auth/logout", { method: "POST", token });
    // Giữ cookie khi token chưa bị thu hồi, để người học biết và thử lại.
    if (!response?.ok && response?.status !== 401) return fail(502, "Chưa đăng xuất được. Hãy thử lại.");
  }
  const response = new NextResponse(null, { status: 204 });
  response.cookies.delete(SESSION_COOKIE);
  return response;
}
