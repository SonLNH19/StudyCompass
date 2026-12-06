import { NextResponse, type NextRequest } from "next/server";
import type { Session } from "@/lib/api";
import { forwardCredentials } from "@/lib/auth-route";
import { SESSION_COOKIE, SESSION_SECONDS } from "@/lib/session";

export async function POST(request: NextRequest) {
  const result = await forwardCredentials(request, "/auth/login");
  if ("error" in result) return result.error;
  const { token }: Session = await result.ok.json();
  const response = new NextResponse(null, { status: 204 });
  response.cookies.set(SESSION_COOKIE, token, {
    httpOnly: true,
    sameSite: "lax",
    // Chạy cục bộ dùng HTTP; sau proxy HTTPS thì cookie chỉ đi qua HTTPS.
    secure: request.headers.get("x-forwarded-proto") === "https",
    path: "/",
    maxAge: SESSION_SECONDS,
  });
  return response;
}
