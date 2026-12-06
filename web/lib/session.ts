import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { callApi } from "./api";

export const SESSION_COOKIE = "sc_session";
/** Bằng hạn phiên của API (api/app/auth.py: 7 ngày). */
export const SESSION_SECONDS = 7 * 24 * 60 * 60;

/** Gọi ở mọi trang cần đăng nhập: cookie chỉ được tin khi API chấp nhận token. */
export async function requireSession(): Promise<string> {
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  if (!token) redirect("/login");
  // API chưa có đường xem phiên; GET /goals là đường cần đăng nhập và chỉ đọc.
  const response = await callApi("/goals", { token });
  if (response?.status === 401) redirect("/login");
  if (!response?.ok) throw new Error("API không phản hồi");
  return token;
}
