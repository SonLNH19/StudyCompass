import { NextRequest } from "next/server";
import { beforeEach, expect, test, vi } from "vitest";
import { POST as login } from "@/app/api/auth/login/route";
import { POST as logout } from "@/app/api/auth/logout/route";
import { POST as register } from "@/app/api/auth/register/route";

const api = vi.fn<typeof fetch>();
const account = { email: "an@example.com", password: "mat-khau-thu" };

beforeEach(() => {
  api.mockReset();
  vi.stubGlobal("fetch", api);
});

function request(body: unknown = account, headers: Record<string, string> = {}) {
  const text = JSON.stringify(body);
  return new NextRequest("http://web.test/api/auth/x", {
    method: "POST",
    body: text,
    headers: { host: "web.test", origin: "http://web.test", "content-length": String(text.length), ...headers },
  });
}

test("đăng nhập: token chỉ nằm trong cookie httpOnly, không có trong body", async () => {
  api.mockResolvedValue(Response.json({ token: "bi-mat" }));
  const response = await login(request());
  expect(response.status).toBe(204);
  const cookie = response.headers.get("set-cookie")!;
  expect(cookie).toMatch(/^sc_session=bi-mat;/);
  expect(cookie).toMatch(/HttpOnly/i);
  expect(cookie).toMatch(/SameSite=lax/i);
  expect(cookie).toMatch(/Max-Age=604800/);
  expect(cookie).not.toMatch(/Secure/i);
  expect(await response.text()).toBe("");
  expect(String(api.mock.calls[0][0])).toMatch(/\/auth\/login$/);
});

test("đăng nhập qua HTTPS: cookie có Secure", async () => {
  api.mockResolvedValue(Response.json({ token: "t" }));
  const response = await login(request(account, { "x-forwarded-proto": "https" }));
  expect(response.headers.get("set-cookie")).toMatch(/Secure/i);
});

test("chỉ gửi email và mật khẩu tới API", async () => {
  api.mockResolvedValue(Response.json({ id: "1", email: account.email }, { status: 201 }));
  expect((await register(request({ ...account, admin: true }))).status).toBe(202);
  expect(JSON.parse(String(api.mock.calls[0][1]?.body))).toEqual(account);
});

test.each([
  [401, { detail: "Email hoặc mật khẩu không đúng" }, 401, "Email hoặc mật khẩu không đúng"],
  [500, { detail: "lỗi nội bộ" }, 502, "Chưa kết nối được máy chủ. Hãy thử lại sau ít phút."],
])("API trả %i", async (status, body, expected, message) => {
  api.mockResolvedValue(Response.json(body, { status }));
  const response = await login(request());
  expect(response.status).toBe(expected);
  expect(response.headers.get("set-cookie")).toBeNull();
  expect((await response.json()).message).toBe(message);
});

test("trùng email và lỗi 422 gắn vào ô tương ứng", async () => {
  api.mockResolvedValueOnce(Response.json({ detail: "Email đã được đăng ký" }, { status: 409 }));
  expect((await (await register(request())).json()).fields).toEqual({ email: "Email đã được đăng ký" });
  api.mockResolvedValueOnce(Response.json({ detail: [{ loc: ["body", "password"], msg: "x", type: "x" }] }, { status: 422 }));
  expect(Object.keys((await (await register(request())).json()).fields)).toEqual(["password"]);
});

test("API không kết nối được: 502", async () => {
  api.mockRejectedValue(new TypeError("fetch failed"));
  expect((await login(request())).status).toBe(502);
});

test.each([
  ["trang khác", { origin: "http://ke-gian.test" }],
  ["origin null", { origin: "null" }],
])("%s không gọi được route nào", async (_, headers) => {
  for (const route of [login, register, logout]) expect((await route(request(account, headers))).status).toBe(403);
  expect(api).not.toHaveBeenCalled();
});

test("body quá lớn hoặc sai dạng bị chặn trước khi gọi API", async () => {
  expect((await login(request({ ...account, password: "x".repeat(9000) }))).status).toBe(413);
  expect((await login(request({ email: 1, password: [] }))).status).toBe(400);
  expect((await login(request(null))).status).toBe(400);
  expect(api).not.toHaveBeenCalled();
});

test("đăng xuất thu hồi token rồi xóa cookie", async () => {
  api.mockResolvedValue(new Response(null, { status: 204 }));
  const response = await logout(request({}, { cookie: "sc_session=bi-mat" }));
  expect(new Headers(api.mock.calls[0][1]?.headers).get("authorization")).toBe("Bearer bi-mat");
  expect(response.status).toBe(204);
  expect(response.headers.get("set-cookie")).toMatch(/^sc_session=;/);
});

test("đăng xuất khi phiên đã hết hạn vẫn xóa cookie; khi API lỗi thì giữ cookie", async () => {
  api.mockResolvedValueOnce(new Response(null, { status: 401 }));
  expect((await logout(request({}, { cookie: "sc_session=cu" }))).headers.get("set-cookie")).toMatch(/^sc_session=;/);
  api.mockRejectedValueOnce(new TypeError("fetch failed"));
  const failed = await logout(request({}, { cookie: "sc_session=con" }));
  expect([failed.status, failed.headers.get("set-cookie")]).toEqual([502, null]);
});

