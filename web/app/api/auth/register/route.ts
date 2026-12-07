import { NextResponse, type NextRequest } from "next/server";
import { forwardCredentials } from "@/lib/auth-route";

export async function POST(request: NextRequest) {
  const result = await forwardCredentials(request, "/auth/register");
  return "error" in result ? result.error : new NextResponse(null, { status: 202 });
}
