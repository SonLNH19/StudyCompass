// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { ChunkDetail } from "@/components/sources/chunk-detail";
import { ChunkLocation } from "@/components/sources/chunk-location";
import { Library } from "@/components/sources/library";
import { SourceView } from "@/components/sources/source-view";
import { rejection } from "@/components/sources/uploader";
import type { Analysis, Chunk, Source } from "@/lib/api";
import { UPLOAD_LIMITS } from "@/lib/upload-limits";

const { query } = vi.hoisted(() => ({ query: { value: "" } }));
vi.mock("next/navigation", () => ({ useSearchParams: () => new URLSearchParams(query.value) }));

const api = vi.fn<typeof fetch>();
const json = (data: unknown, status = 200) => Promise.resolve(Response.json(data, { status }));
const posts = () => api.mock.calls.filter(([, init]) => init?.method === "POST").map(([url]) => url);

beforeEach(() => {
  query.value = "";
  api.mockReset();
  vi.stubGlobal("fetch", api);
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

const source = (over: Partial<Source> = {}): Source => ({
  id: "s1", filename: "bai.md", status: "done", error: null, warning: null, url: null, created_at: "2026-12-01T03:00:00Z", ...over,
});
const TEXT = "𝑥 là ẩn. Logarit là phép toán ngược của hàm mũ.";
const chunk = (over: Partial<Chunk> = {}): Chunk => ({
  id: "c1", source_id: "s1", filename: "bai.md", position: 1, text: TEXT,
  location: { heading_path: ["Logarit"], paragraph: 1 }, citation: "bai.md, mục Logarit, đoạn 1", ...over,
});
const analysis = (over: Partial<Analysis> = {}): Analysis => ({
  id: "a1", chunk_id: "c1", status: "done", error: null, model: "m", prompt_version: "v", requested_at: "2026-12-01T03:00:00Z",
  finished_at: null, call_id: null, chunk: chunk(), concepts: [], rejected: [], usage: null, ...over,
});

const file = (name: string, size = 1) => {
  const f = new File(["x"], name);
  Object.defineProperty(f, "size", { value: size });
  return f;
};

test.each([
  ["bai.MD", 1, null],
  ["bai.pdf", UPLOAD_LIMITS.max_bytes, null],
  ["bai.pdf", UPLOAD_LIMITS.max_bytes + 1, "File vượt quá 20 MB."],
  ["bai.exe", 1, `Chỉ nhận file ${UPLOAD_LIMITS.extensions.join(", ")}.`],
  ["khong-duoi", 1, `Chỉ nhận file ${UPLOAD_LIMITS.extensions.join(", ")}.`],
  [".pdf", 1, `Chỉ nhận file ${UPLOAD_LIMITS.extensions.join(", ")}.`],
])("giới hạn file %s (%i byte)", (name, size, expected) => expect(rejection(file(name, size), UPLOAD_LIMITS)).toBe(expected));

test("thư viện: skeleton rồi trạng thái rỗng", async () => {
  api.mockImplementation(() => json([]));
  render(<Library limits={UPLOAD_LIMITS} />);
  expect(screen.getByText("Đang tải danh sách tài liệu…")).toBeTruthy();
  expect(await screen.findByText("Bạn chưa có tài liệu nào.")).toBeTruthy();
});

test("thư viện: lỗi tải danh sách, thử lại được", async () => {
  api.mockImplementationOnce(() => json({ detail: "Hỏng" }, 502)).mockImplementation(() => json([]));
  render(<Library limits={UPLOAD_LIMITS} />);
  expect(await screen.findByText("Hỏng")).toBeTruthy();
  expect(screen.queryByText("Bạn chưa có tài liệu nào.")).toBeNull();
  fireEvent.click(screen.getByRole("button", { name: "Thử lại" }));
  expect(await screen.findByText("Bạn chưa có tài liệu nào.")).toBeTruthy();
});

test("thư viện: tự cập nhật khi đang xử lý, dừng hỏi khi xong", async () => {
  vi.useFakeTimers();
  api.mockImplementationOnce(() => json([source({ status: "processing" })])).mockImplementation(() => json([source()]));
  render(<Library limits={UPLOAD_LIMITS} />);
  await act(() => vi.advanceTimersByTimeAsync(0));
  expect(screen.getByText("Đang xử lý")).toBeTruthy();
  await act(() => vi.advanceTimersByTimeAsync(2000));
  expect(screen.getByText("Hoàn tất")).toBeTruthy();
  await act(() => vi.advanceTimersByTimeAsync(20000));
  expect(api).toHaveBeenCalledTimes(2);
});

test("thư viện: mất kết nối giữa chừng giữ danh sách và tự thử lại", async () => {
  vi.useFakeTimers();
  api.mockImplementationOnce(() => json([source({ status: "processing" })]))
    .mockImplementationOnce(() => Promise.reject(new TypeError("mất mạng")))
    .mockImplementation(() => json([source()]));
  render(<Library limits={UPLOAD_LIMITS} />);
  await act(() => vi.advanceTimersByTimeAsync(2000));
  expect(screen.getByText(/Chưa kết nối được máy chủ/)).toBeTruthy();
  expect(screen.getByText("bai.md")).toBeTruthy();
  await act(() => vi.advanceTimersByTimeAsync(5000));
  expect(screen.queryByText(/Chưa kết nối được máy chủ/)).toBeNull();
  expect(screen.getByText("Hoàn tất")).toBeTruthy();
});

test("thư viện: lỗi đọc và cảnh báo nguyên văn từ API; xử lý lại được", async () => {
  api.mockImplementation((_, init) =>
    init?.method === "POST" ? json(source(), 202)
      : json([source({ status: "error", error: "PDF không có lớp chữ." }), source({ id: "s2", warning: "Trang 3 chưa đọc được." })]));
  render(<Library limits={UPLOAD_LIMITS} />);
  expect((await screen.findByRole("alert")).textContent).toContain("PDF không có lớp chữ.");
  expect(screen.getByText("Trang 3 chưa đọc được.")).toBeTruthy();
  fireEvent.click(screen.getByRole("button", { name: "Xử lý lại" }));
  await waitFor(() => expect(posts()).toEqual(["/api/backend/sources/s1/reprocess"]));
});

test("kéo thả nhiều file: file hợp lệ được gửi, file sai có lý do, lỗi API hiện nguyên văn", async () => {
  api.mockImplementation((_, init) => {
    if (init?.method !== "POST") return json([]);
    const sent = (init.body as FormData).get("file") as File;
    return sent.name === "hong.pdf" ? json({ detail: "Lý do từ API" }, 415) : json(source(), 202);
  });
  render(<Library limits={UPLOAD_LIMITS} />);
  const files = [file("a.md"), file("b.exe"), file("hong.pdf"), file("c.docx")];
  fireEvent.drop(screen.getByTestId("dropzone"), { dataTransfer: { files } });
  const alert = await screen.findByRole("alert");
  expect(within(alert).getAllByRole("listitem").map((li) => li.textContent)).toEqual([
    `b.exe: Chỉ nhận file ${UPLOAD_LIMITS.extensions.join(", ")}.`, "hong.pdf: Lý do từ API",
  ]);
  expect(posts()).toHaveLength(3);
});

test.each<[Chunk["location"], string[]]>([
  [{ page: 2 }, []],
  [{ heading_path: ["A", "B"], paragraph: 1 }, []],
  [{ slide: 2, heading_path: ["Logarit"] }, ["Tiêu đề slide: Logarit"]],
  [{ slide: 2, heading_path: [] }, []],
  [{ paragraph: 1, box: [0, 20, 300, 40], ocr_confidence: 0 },
    ["Ô chữ: trái 0, trên 20, rộng 300, cao 40 px", "Nhận dạng chữ 0/100. Hãy đối chiếu với ảnh gốc."]],
])("vị trí %j: nhãn của API và chỉ phần API trả", (location, extra) => {
  const { container } = render(<ChunkLocation chunk={chunk({ location, citation: "nhãn API" })} />);
  expect([...container.querySelectorAll("p")].map((p) => p.textContent)).toEqual(["nhãn API", ...extra]);
});

test("đoạn chưa trích: mở đoạn không gọi model; bấm nút mới gọi, rồi tự hiện kết quả", async () => {
  vi.useFakeTimers();
  let state: Analysis | null = null;
  api.mockImplementation((_, init) => {
    if (init?.method === "POST") return json((state = analysis({ status: "queued" })), 202);
    return state ? json(state) : json({ detail: "Đoạn này chưa được yêu cầu phân tích" }, 404);
  });
  render(<ChunkDetail chunk={chunk()} />);
  await act(() => vi.advanceTimersByTimeAsync(0));
  expect(screen.queryByRole("alert")).toBeNull();
  expect(posts()).toEqual([]);

  fireEvent.click(screen.getByRole("button", { name: "Trích khái niệm" }));
  await act(() => vi.advanceTimersByTimeAsync(0));
  expect(screen.getByText(/Đang trích khái niệm/)).toBeTruthy();
  expect(screen.queryByRole("button")).toBeNull();

  const at = (text: string) => ({ text, start: [...TEXT.slice(0, TEXT.indexOf(text))].length, end: [...TEXT.slice(0, TEXT.indexOf(text) + text.length)].length });
  state = analysis({
    concepts: [{ name: "Logarit", aliases: ["log"], defined_here: true, quote: at("Logarit là phép toán ngược"),
      prerequisites: [{ name: "hàm mũ", quote: at("hàm mũ") }] }],
    rejected: [{ item: { name: "Lũy thừa" }, reason: "không có nguyên văn" }, { item: null, reason: "sai dạng" }],
  });
  await act(() => vi.advanceTimersByTimeAsync(2000));
  const row = screen.getByRole("heading", { name: "Logarit" }).closest("li")!;
  expect(within(row).getByText("“Logarit là phép toán ngược”")).toBeTruthy();
  expect(within(row).getByText("“hàm mũ”")).toBeTruthy();
  expect(within(row).getAllByText("bai.md, mục Logarit, đoạn 1")).toHaveLength(2);
  expect([...document.querySelectorAll("mark")].map((m) => m.textContent)).toEqual(["Logarit là phép toán ngược", "hàm mũ"]);
  expect(screen.getByText("Lũy thừa: không có nguyên văn")).toBeTruthy();
  expect(screen.getByText("Mục không tên: sai dạng")).toBeTruthy();
});

test.each([
  "Máy chủ chưa cấu hình OPENAI_API_KEY nên chưa gọi được model. Tải và đọc tài liệu vẫn dùng bình thường.",
  "Tài khoản OpenAI đã hết hạn mức. Tải và đọc tài liệu vẫn dùng bình thường.",
])("lượt trích lỗi: %s", async (error) => {
  api.mockImplementation(() => json(analysis({ status: "error", error })));
  render(<ChunkDetail chunk={chunk()} />);
  expect((await screen.findByRole("alert")).textContent).toBe(error);
  expect(screen.getByRole("button", { name: "Thử trích lại" })).toBeTruthy();
  expect(screen.getByText(/Logarit là phép toán ngược/)).toBeTruthy();
});

test.each([
  [429, "Đã dùng hết 50 lượt gọi model trong 24 giờ."],
  [503, "Máy chủ chưa cấu hình OPENAI_MODEL."],
  [422, "Đoạn dài 9000 ký tự, vượt giới hạn 8000 ký tự cho một lần phân tích."],
])("yêu cầu trích bị từ chối %i: hiện lý do, bấm lại được", async (status, detail) => {
  api.mockImplementation((_, init) => (init?.method === "POST" ? json({ detail }, status) : json({ detail: "chưa" }, 404)));
  render(<ChunkDetail chunk={chunk()} />);
  fireEvent.click(await screen.findByRole("button", { name: "Trích khái niệm" }));
  expect((await screen.findByRole("alert")).textContent).toBe(detail);
  expect(screen.getByRole("button", { name: "Trích khái niệm" })).toBeTruthy();
});

test("không có khái niệm đủ căn cứ: nói rõ, không để trống", async () => {
  api.mockImplementation(() => json(analysis()));
  render(<ChunkDetail chunk={chunk()} />);
  expect(await screen.findByText(/Không có khái niệm nào đủ căn cứ/)).toBeTruthy();
});

test("nội dung tài liệu luôn là chữ, không thành HTML", async () => {
  api.mockImplementation(() => json({ detail: "chưa" }, 404));
  render(<ChunkDetail chunk={chunk({ text: '<img src=x onerror="alert(1)">' })} />);
  expect(await screen.findByText('<img src=x onerror="alert(1)">')).toBeTruthy();
  expect(document.querySelector("img")).toBeNull();
});

test("nguồn nhiều đoạn: hiện dần; đoạn không còn thì báo", async () => {
  query.value = "doan=mat";
  const chunks = Array.from({ length: 120 }, (_, i) => chunk({ id: `c${i}`, position: i + 1 }));
  api.mockImplementation(() => json({ ...source(), chunks }));
  render(<SourceView id="s1" />);
  expect(await screen.findByText("120 đoạn")).toBeTruthy();
  expect(screen.getByText(/Đoạn nguồn không còn/)).toBeTruthy();
  expect(screen.getAllByRole("listitem")).toHaveLength(50);
  fireEvent.click(screen.getByRole("button", { name: "Hiện thêm đoạn (50/120)" }));
  expect(screen.getAllByRole("listitem")).toHaveLength(100);
});

test("nguồn không có đoạn, và nguồn không tồn tại", async () => {
  api.mockImplementationOnce(() => json({ ...source(), chunks: [] })).mockImplementation(() => json({ detail: "Không tìm thấy nguồn" }, 404));
  render(<SourceView id="s1" />);
  expect(await screen.findByText(/không có đoạn chữ nào đọc được/)).toBeTruthy();
  cleanup();
  render(<SourceView id="s2" />);
  expect((await screen.findByRole("alert")).textContent).toBe("Không tìm thấy nguồn");
  expect(screen.queryByRole("button")).toBeNull();
});

test("thư viện: trang tìm trên web có link gốc; loại nguồn phải xác nhận rồi mới gọi API", async () => {
  const web = source({ id: "s2", filename: "Logarit (vi.wikipedia.org).html", url: "https://vi.wikipedia.org/wiki/Logarit" });
  let list = [source(), web];
  api.mockImplementation((url, init) => {
    if (init?.method === "DELETE") {
      list = list.filter((s) => !String(url).endsWith(s.id));
      return Promise.resolve(new Response(null, { status: 204 }));
    }
    return json(list);
  });
  render(<Library limits={UPLOAD_LIMITS} />);
  const row = (await screen.findByText("Logarit (vi.wikipedia.org).html")).closest("li")!;
  expect(row.textContent).toContain("Tìm trên web");
  expect(within(row).getByRole("link", { name: /Trang gốc: vi\.wikipedia\.org/ }).getAttribute("target")).toBe("_blank");
  expect(screen.getByText("bai.md").closest("li")!.textContent).toContain("Tải lên");
  fireEvent.click(within(row).getByRole("button", { name: "Loại Logarit (vi.wikipedia.org).html" }));
  expect(api.mock.calls.some(([, init]) => init?.method === "DELETE")).toBe(false);
  fireEvent.click(await screen.findByRole("button", { name: "Loại nguồn" }));
  await waitFor(() => expect(screen.queryByText("Logarit (vi.wikipedia.org).html")).toBeNull());
  expect(api.mock.calls.find(([, init]) => init?.method === "DELETE")![0]).toBe("/api/backend/sources/s2");
});

test("thư viện: loại nguồn lỗi thì hiện lý do của API ở đúng nguồn", async () => {
  api.mockImplementation((_, init) =>
    init?.method === "DELETE" ? json({ detail: "Không tìm thấy nguồn" }, 404) : json([source()]));
  render(<Library limits={UPLOAD_LIMITS} />);
  fireEvent.click(await screen.findByRole("button", { name: "Loại bai.md" }));
  fireEvent.click(await screen.findByRole("button", { name: "Loại nguồn" }));
  expect((await screen.findByRole("alert")).textContent).toBe("Không tìm thấy nguồn");
});

test("dán link: gửi link, báo lỗi của API, thành công thì xóa ô và tải lại danh sách", async () => {
  let added = false;
  api.mockImplementation((url, init) => {
    if (url === "/api/backend/sources/url") {
      const { url: link } = JSON.parse(init!.body as string);
      if (link.includes("hong")) return json({ detail: "Không lấy được tài liệu từ link này: trang trả mã 404." }, 422);
      added = true;
      return json(source({ id: "s2", filename: "Logarit (vi.wikipedia.org).html", status: "processing", url: link }), 202);
    }
    return json(added ? [source({ id: "s2", filename: "Logarit (vi.wikipedia.org).html", status: "processing", url: "https://vi.wikipedia.org/wiki/Logarit" })] : []);
  });
  render(<Library limits={UPLOAD_LIMITS} />);
  const input = screen.getByLabelText("Hoặc dán link tài liệu") as HTMLInputElement;
  fireEvent.change(input, { target: { value: "https://vi.wikipedia.org/hong" } });
  fireEvent.click(screen.getByRole("button", { name: "Lấy tài liệu" }));
  expect((await screen.findByRole("alert")).textContent).toContain("trang trả mã 404");
  expect(input.value).toBe("https://vi.wikipedia.org/hong");

  fireEvent.change(input, { target: { value: " https://vi.wikipedia.org/wiki/Logarit " } });
  fireEvent.click(screen.getByRole("button", { name: "Lấy tài liệu" }));
  expect(await screen.findByText("Logarit (vi.wikipedia.org).html")).toBeTruthy();
  expect(input.value).toBe("");
  expect(screen.queryByRole("alert")).toBeNull();
  const sent = api.mock.calls.filter(([u]) => u === "/api/backend/sources/url").map(([, i]) => JSON.parse(i!.body as string).url);
  expect(sent).toEqual(["https://vi.wikipedia.org/hong", "https://vi.wikipedia.org/wiki/Logarit"]);
});
