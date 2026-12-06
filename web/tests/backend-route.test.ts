import { NextRequest } from "next/server";
import { beforeEach, expect, test, vi } from "vitest";
import { DELETE, GET, PATCH, POST } from "@/app/api/backend/[...path]/route";

const ID = "0190f3a0-1111-4222-8333-444455556666";
const api = vi.fn<typeof fetch>();

beforeEach(() => {
  api.mockReset();
  vi.stubGlobal("fetch", api);
});

function send(method: "GET" | "POST" | "DELETE" | "PATCH", path: string, headers: Record<string, string> = {}, body?: string) {
  const request = new NextRequest(`http://web.test/api/backend/${path}`, {
    method,
    body,
    headers: { host: "web.test", origin: "http://web.test", cookie: "sc_session=bi-mat", ...headers },
  });
  return { GET, POST, DELETE, PATCH }[method](request, { params: Promise.resolve({ path: path.split("/") }) });
}

test("chuyển yêu cầu kèm token của cookie, giữ nguyên mã và lý do của API", async () => {
  api.mockResolvedValue(Response.json({ detail: "Đã dùng hết 1 lượt gọi model trong 24 giờ." }, { status: 429 }));
  const response = await send("POST", `chunks/${ID}/analysis`);
  expect([response.status, (await response.json()).detail]).toEqual([429, "Đã dùng hết 1 lượt gọi model trong 24 giờ."]);
  expect(String(api.mock.calls[0][0])).toMatch(new RegExp(`/chunks/${ID}/analysis$`));
  expect(new Headers(api.mock.calls[0][1]?.headers).get("authorization")).toBe("Bearer bi-mat");
  expect(response.headers.get("cache-control")).toBe("no-store");
});

test.each([
  ["POST", "auth/login"],
  ["POST", "auth/register"],
  ["POST", `sources/${ID}/file`],
  ["GET", "dashboard/x"],
  ["GET", "topic-suggestions"],
  ["GET", "topic-suggestions/khong-phai-uuid"],
  ["POST", `topic-suggestions/${ID}`],
  ["GET", "sources/../auth/login"],
  ["GET", `sources/${ID}/chunks/`],
  ["GET", "goals/khong-phai-uuid/path"],
  ["GET", `goals/${ID}/attempts`],
  ["POST", `goals/${ID}/steps/0/attempts`],
  ["POST", `goals/${ID}/steps/1/attempts/x`],
  ["GET", `tips/${ID}/feedback`],
  ["GET", `sessions/${ID}`],
  ["POST", "sources/khong-phai-uuid/reprocess"],
  ["GET", `sources/${ID}/reprocess`],
  ["DELETE", "sources"],
  ["DELETE", `goals/${ID}`],
  ["PATCH", `sources/${ID}`],
  ["PATCH", `goals/${ID}/path`],
  ["DELETE", `sources/${ID}/chunks`],
  ["GET", `goals/${ID}/research/x`],
] as const)("ngoài danh sách cho phép: %s %s", async (method, path) => {
  expect((await send(method, path)).status).toBe(404);
  expect(api).not.toHaveBeenCalled();
});

test("chưa đăng nhập, hoặc POST, DELETE từ trang khác, không tới API", async () => {
  expect((await send("GET", "sources", { cookie: "" })).status).toBe(401);
  expect((await send("POST", "sources", { origin: "http://ke-gian.test", "content-length": "4" }, "file")).status).toBe(403);
  expect((await send("DELETE", `sources/${ID}`, { origin: "http://ke-gian.test" })).status).toBe(403);
  expect(api).not.toHaveBeenCalled();
});

test("file quá lớn hoặc thiếu Content-Length bị chặn trước khi đọc", async () => {
  expect((await send("POST", "sources", { "content-length": String(21 * 1024 * 1024) }, "x")).status).toBe(413);
  expect((await send("POST", "sources", {}, "x")).status).toBe(411);
  expect(api).not.toHaveBeenCalled();
});

test("mục tiêu: giới hạn body nhỏ hơn file, chuyển nguyên JSON", async () => {
  expect((await send("POST", "goals", { "content-length": String(65 * 1024) }, "{}")).status).toBe(413);
  expect(api).not.toHaveBeenCalled();
  api.mockResolvedValueOnce(Response.json([])).mockResolvedValueOnce(Response.json({ id: ID }, { status: 201 }));
  expect((await send("POST", "goals", { "content-length": "2", "content-type": "application/json" }, "{}")).status).toBe(201);
  expect(new TextDecoder().decode(api.mock.calls[1][1]!.body as ArrayBuffer)).toBe("{}");
});

test("phiên hết hạn: không gửi file tới API", async () => {
  api.mockResolvedValue(Response.json({ detail: "Cần đăng nhập" }, { status: 401 }));
  expect((await send("POST", "sources", { "content-length": "4" }, "file")).status).toBe(401);
  expect(api).toHaveBeenCalledTimes(1);
});

test("tải lên: chuyển nguyên body và Content-Type", async () => {
  api.mockResolvedValueOnce(Response.json([])).mockResolvedValueOnce(Response.json({ id: ID }, { status: 202 }));
  const type = "multipart/form-data; boundary=abc";
  expect((await send("POST", "sources", { "content-length": "4", "content-type": type }, "file")).status).toBe(202);
  const init = api.mock.calls[1][1]!;
  expect(new TextDecoder().decode(init.body as ArrayBuffer)).toBe("file");
  expect(new Headers(init.headers).get("content-type")).toBe(type);
});

test("file gốc: chỉ chuyển tiếp khi API trả dạng tải về, giữ nguyên byte", async () => {
  const bytes = new Uint8Array([60, 104, 0, 255]);
  const disposition = "attachment; filename*=UTF-8''b%C3%A0i.md";
  api.mockResolvedValueOnce(new Response(bytes, { headers: { "content-type": "text/markdown", "content-disposition": disposition } }));
  const response = await send("GET", `sources/${ID}/file`);
  expect(response.status).toBe(200);
  expect(new Uint8Array(await response.arrayBuffer())).toEqual(bytes);
  expect(["content-disposition", "x-content-type-options", "cache-control"].map((h) => response.headers.get(h))).toEqual([disposition, "nosniff", "no-store"]);
  api.mockResolvedValueOnce(new Response("<script>", { headers: { "content-type": "text/html", "content-disposition": "inline" } }));
  expect((await send("GET", `sources/${ID}/file`)).status).toBe(502);
  api.mockResolvedValueOnce(Response.json({ detail: "Không tìm thấy nguồn" }, { status: 404 }));
  expect((await send("GET", `sources/${ID}/file`)).status).toBe(404);
});

test("API dừng hoặc trả không phải JSON: 502", async () => {
  api.mockRejectedValueOnce(new TypeError("fetch failed"));
  expect((await send("GET", "sources")).status).toBe(502);
  api.mockResolvedValueOnce(new Response("Internal Server Error", { status: 500 }));
  expect((await send("GET", "sources")).status).toBe(502);
});

test("loại nguồn: 204 của API về nguyên 204; research chuyển tới API", async () => {
  api.mockResolvedValueOnce(new Response(null, { status: 204 }));
  const removed = await send("DELETE", `sources/${ID}`);
  expect(removed.status).toBe(204);
  expect(api.mock.calls[0][1]?.method).toBe("DELETE");
  api.mockResolvedValueOnce(Response.json({ status: "searching" }, { status: 202 }));
  expect((await send("POST", `goals/${ID}/research`)).status).toBe(202);
  api.mockResolvedValueOnce(Response.json({ status: "done" }));
  expect((await send("GET", `goals/${ID}/research`)).status).toBe(200);
});
