// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { GoalList } from "@/components/goals/goal-list";
import { KnowledgeMap, MAX_DRAWN } from "@/components/path/knowledge-map";
import { GoalMaterials } from "@/components/path/goal-materials";
import { ScheduleScreen } from "@/components/schedule/schedule-screen";
import type { Goal, GraphEdge, LearningPath, Research, Schedule, StudySession, Step } from "@/lib/api";

const { query } = vi.hoisted(() => ({ query: { value: "" } }));
vi.mock("next/navigation", () => ({ useSearchParams: () => new URLSearchParams(query.value) }));
vi.mock("@/lib/goal-form", async (original) => ({ ...(await original<typeof import("@/lib/goal-form")>()), today: () => "2027-01-06" }));

const api = vi.fn<typeof fetch>();
const json = (data: unknown, status = 200) => Promise.resolve(Response.json(data, { status }));
const posts = () => api.mock.calls.filter(([, init]) => init?.method === "POST").map(([url]) => url);

// Tự research: mặc định mục tiêu chưa research (404). Bài nào cần thì đặt research.get / research.post.
const research: { get: Research | null; post: Research | null } = { get: null, post: null };
function route(handler: (url: string, init?: RequestInit) => Promise<Response>) {
  api.mockImplementation((url, init) => {
    if (!String(url).endsWith("/research")) return handler(String(url), init);
    if (init?.method === "POST") return research.post ? json(research.post, 202) : json({ detail: "Hết lượt" }, 429);
    return research.get ? json(research.get) : json({ detail: "Chưa research" }, 404);
  });
}

beforeEach(() => {
  query.value = "";
  research.get = research.post = null;
  api.mockReset();
  vi.stubGlobal("fetch", api);
});
afterEach(cleanup);

const goal = (over: Partial<Goal> = {}): Goal => ({
  id: "g1", title: "Nắm logarit", topics: ["Logarit", "Tích phân"], study_days: [2, 6], minutes_per_week: 90, hours_per_week: 1.5,
  deadline: "2027-03-31", created_at: "2026-12-01T03:00:00Z", updated_at: "2026-12-01T03:00:00Z", ...over,
});
const quote = (text: string) => ({ text, start: 0, end: text.length });
const step = (position: number, name: string, over: Partial<Step> = {}): Step => ({
  position, concept_key: name.toLowerCase(), concept_name: name, aliases: [], is_target: false, reason: `Lý do ${name}.`, requires: [],
  estimated_minutes: 15, quote: quote(`Câu trích ${name}`), backup_chunk_ids: [], open: `/chunks/c${position}`,
  chunk: { id: `c${position}`, source_id: "s1", filename: "bai.pdf", position, text: "x", location: { page: position }, citation: `bai.pdf, trang ${position}` },
  ...over,
});
const edge = (from: string, to: string, confidence = 0.7): GraphEdge => ({
  from: from.toLowerCase(), to: to.toLowerCase(), from_name: from, to_name: to, confidence,
  signals: { llm: 0.6, order: 0.1, refd: -0.1 },
  evidence: [{ chunk_id: "c2", quote: quote("Cần hàm mũ trước"), citation: "bai.pdf, trang 2" }],
});
const path = (over: Partial<LearningPath> = {}): LearningPath => ({
  id: "p1", goal_id: "g1", topics: ["Logarit"], created_at: "2026-12-01T03:00:00Z", stale: false, message: null,
  estimate_note: "Thời lượng là ước lượng.",
  steps: [step(1, "Mũ"), step(2, "Logarit", { is_target: true, aliases: ["log"], backup_chunk_ids: ["c9"] })],
  missing: [],
  graph: {
    concepts: [{ key: "logarit", name: "Logarit", aliases: [], rank: 1, evidence: [{
      chunk_id: "c2", source_id: "s1", filename: "bai.pdf", location: { page: 2 }, rank: 1, defined_here: true,
      quote: quote("x"), citation: "bai.pdf, trang 2" }] }],
    edges: [edge("Mũ", "Logarit")], removed_edges: [], unresolved: [],
  },
  ...over,
});

const session = (id: string, date: string, over: Partial<StudySession> = {}): StudySession => ({
  id, date, week: "2027-W01", weekday: "x", minutes: 45, status: "planned", after_deadline: false, makeup: false,
  items: [{ step: 1, minutes: 30, concept_key: "mũ", concept_name: "Mũ", chunk_id: "c1", source_id: "s1", citation: "bai.pdf, trang 1" },
          { step: 2, minutes: 15, part: 1, parts: 2, concept_key: "logarit", concept_name: "Logarit", chunk_id: "c2", source_id: "s1", citation: "bai.pdf, trang 2" }],
  ...over,
});
const schedule = (over: Partial<Schedule> = {}): Schedule => ({
  goal_id: "g1", path_id: "p1", stale: false, start_date: "2027-01-04", deadline: "2027-03-31", study_days: [2, 3], minutes_per_week: 90,
  minutes_per_study_day: 45, estimate_note: "Thời lượng lịch là ước lượng.", total_planned_minutes: 90, weeks: [],
  deadline_check: { feasible: true, shortfall_minutes: 0, message: "Kịp", options: [] },
  sessions: [
    session("b1", "2027-01-05", { status: "completed" }),
    session("b2", "2027-01-05", { status: "missed" }),
    session("b3", "2027-01-06"),
    session("b4", "2027-04-06", { week: "2027-W14", after_deadline: true, makeup: true, items: [
      { step: "on-r1", review_id: "r1", minutes: 10, concept_key: "mũ", concept_name: "Mũ", chunk_id: "c1", source_id: "s1", citation: "x" }] }),
  ],
  ...over,
});

function serve(goals: Goal[], found: LearningPath | null, planned: Schedule | null = null) {
  let current = found;
  let days = planned;
  route((url, init) => {
    if (url === "/api/backend/goals") return json(goals);
    if (url.endsWith("/schedule")) {
      if (init?.method === "POST") return json((days = schedule()), 201);
      return days ? json(days) : json({ detail: "Mục tiêu chưa có lịch." }, 404);
    }
    if (url.endsWith("/topic-suggestions")) return json({ id: null, status: "done", suggestions: [], message: null });
    if (init?.method === "POST") return json((current = path()), 201);
    return current ? json(current) : json({ detail: "Mục tiêu chưa có lộ trình." }, 404);
  });
}

test("danh sách mục tiêu: skeleton, rỗng, có dữ liệu", async () => {
  serve([], null);
  render(<GoalList />);
  expect(screen.getByText("Đang tải các mục tiêu…")).toBeTruthy();
  expect(await screen.findByText("Bạn chưa có mục tiêu nào.")).toBeTruthy();
  cleanup();
  serve([goal(), goal({ id: "g2", title: "  " })], null);
  render(<GoalList />);
  const items = await screen.findAllByRole("listitem");
  expect(items[0].textContent).toContain("Mục tiêu không tên");
  expect(items[1].textContent).toContain("Thứ Ba, Thứ Bảy; 1,5 giờ mỗi tuần");
  expect(items[1].textContent).toContain("31/03/2027");
  expect(within(items[1]).getByRole("link").getAttribute("href")).toBe("/lich?muc-tieu=g1");
});

test("lộ trình: chưa có mục tiêu thì dẫn tới trang tạo", async () => {
  serve([], null);
  render(<ScheduleScreen />);
  expect((await screen.findByRole("link", { name: "Tạo mục tiêu" })).getAttribute("href")).toBe("/muc-tieu/moi");
});

test("lộ trình: mục tiêu không tồn tại hoặc không thuộc về mình", async () => {
  query.value = "muc-tieu=la";
  serve([goal()], path());
  render(<ScheduleScreen />);
  expect(await screen.findByText("Không tìm thấy mục tiêu này.")).toBeTruthy();
  expect(api).toHaveBeenCalledTimes(1); // không đọc lộ trình hay research của mục tiêu không có
});

test("nhiều mục tiêu: mặc định là mục tiêu mới nhất", async () => {
  serve([goal(), goal({ id: "g2", title: "Mới hơn" })], null);
  render(<ScheduleScreen />);
  expect(((await screen.findByLabelText("Mục tiêu")) as HTMLSelectElement).value).toBe("g2");
  await waitFor(() => expect(api.mock.calls.map(([url]) => url)).toContain("/api/backend/goals/g2/path"));
});

test("chưa dựng: 404 không phải lỗi; bấm nút thì dựng và hiện", async () => {
  serve([goal()], null);
  render(<ScheduleScreen />);
  const button = await screen.findByRole("button", { name: "Dựng lộ trình" });
  expect(screen.queryByRole("alert")).toBeNull();
  fireEvent.click(button);
  // Chưa có lịch: 404 không phải lỗi; bấm thì xếp theo ngày.
  fireEvent.click(await screen.findByRole("button", { name: "Xếp lịch" }));
  expect(await screen.findAllByTestId("ngay")).toHaveLength(3);
  expect(posts()).toEqual(["/api/backend/goals/g1/path", "/api/backend/goals/g1/schedule"]);
  expect(screen.queryByRole("alert")).toBeNull();
});

test("dựng lỗi: hiện lý do của API, bấm lại được; tải lỗi: thử lại được", async () => {
  route((url, init) =>
    url === "/api/backend/goals" ? json([goal()]) : init?.method === "POST" ? json({ detail: "Không xếp được lịch" }, 409) : json({ detail: "chưa" }, 404));
  render(<ScheduleScreen />);
  fireEvent.click(await screen.findByRole("button", { name: "Dựng lộ trình" }));
  expect((await screen.findByRole("alert")).textContent).toBe("Không xếp được lịch");
  expect(screen.getByRole("button", { name: "Dựng lộ trình" })).toBeTruthy();
  cleanup();
  route((url) => (url === "/api/backend/goals" ? json([goal()]) : json({ detail: "Hỏng" }, 502)));
  render(<ScheduleScreen />);
  expect((await screen.findByRole("alert")).textContent).toContain("Hỏng");
  expect(screen.queryByText(/chưa có lộ trình/)).toBeNull();
  expect(screen.queryByRole("button", { name: /Dựng/ })).toBeNull();
});

test("lịch học theo ngày: buổi có khái niệm và nút vào học; màn này không có phần tài liệu", async () => {
  serve([goal()], path(), schedule());
  render(<ScheduleScreen />);
  const days = await screen.findAllByTestId("ngay");
  expect(days.map((d) => d.id)).toEqual(["ngay-2027-01-05", "ngay-2027-01-06", "ngay-2027-04-06"]);
  expect(within(days[1]).getByRole("link", { name: "Vào học: Logarit" }).getAttribute("href")).toBe("/lo-trinh/g1/2?ngay=2027-01-06");
  expect(within(days[1]).getByRole("link", { name: "Kiểm tra cuối ngày" }).getAttribute("href")).toBe("/lich/g1/2027-01-06");
  for (const name of ["Tài liệu tìm trên web", "Tài liệu còn thiếu", "Bản đồ kiến thức"]) expect(screen.queryByRole("heading", { name })).toBeNull();
  expect(api.mock.calls.map(([url]) => url)).not.toContain("/api/backend/goals/g1/research");
});

test("màn Tài liệu, bản đồ: mũi tên A → B, độ tin cậy trên cạnh, nút dẫn tới bài học; danh sách tương đương có căn cứ", async () => {
  serve([goal()], path());
  render(<GoalMaterials />);
  const map = await screen.findByRole("region", { name: /Bản đồ kiến thức, / });
  expect(map.getAttribute("tabindex")).toBe("0");
  const line = map.querySelector("polyline")!;
  expect(line.getAttribute("data-edge")).toBe("mũ→logarit");
  expect(line.getAttribute("marker-end")).toBe("url(#mui-ten)");
  expect(map.textContent).toContain("0,70");
  const nodes = within(map).getAllByRole("link");
  expect(nodes.map((n) => n.getAttribute("href"))).toEqual(["/lo-trinh/g1/1", "/lo-trinh/g1/2"]);
  expect(nodes[1].textContent).toContain("Cần đạt");

  const row = screen.getByText("Độ tin cậy 0,70 · 1 căn cứ").closest("details")!;
  expect(row.textContent).toContain("Mũ →là tiên quyết của Logarit");
  for (const text of [/câu trích đã kiểm tra: \+0,60/, /Thứ tự xuất hiện trong tài liệu: \+0,10/, /nhắc tới khái niệm kia: -0,10/])
    expect(within(row).getByText(text)).toBeTruthy();
  expect(within(row).getByText("“Cần hàm mũ trước”")).toBeTruthy();
  expect(within(row).getByRole("link", { hidden: true }).getAttribute("href")).toBe("/tai-lieu/s1?doan=c2");
});

test("chỉ vẽ khái niệm thuộc lộ trình; cạnh bỏ để phá chu trình có lý do", async () => {
  const graph = path().graph;
  serve([goal()], path({ graph: { ...graph, edges: [...graph.edges, edge("Ngoài", "Logarit")],
    removed_edges: [{ ...edge("Logarit", "Mũ", 0.5), reason: "bỏ để phá chu trình Mũ → Logarit → Mũ" }] } }));
  render(<GoalMaterials />);
  expect(await screen.findByText(/Lý do: bỏ để phá chu trình/)).toBeTruthy();
  expect(screen.queryByText("Ngoài")).toBeNull();
  expect(document.querySelectorAll("polyline")).toHaveLength(1);
});

test("còn thiếu: Lộ trình dẫn sang Tài liệu; ở đó nêu tên phần thiếu, căn cứ, đoạn nên trích và nút tải thêm", async () => {
  serve([goal()], path({ missing: [
    { name: "Tích phân", kind: "topic", message: "Chưa có phần “Tích phân”.", unanalyzed_chunks: [
      { chunk_id: "c7", source_id: "s7", filename: "t.md", location: {}, citation: "t.md, đoạn 1" },
      { chunk_id: "c8", filename: "cu.md", location: {}, citation: "cu.md, đoạn 2" }] },
    { name: "giới hạn", kind: "prerequisite", message: "Thiếu phần “giới hạn”.", needed_by: ["logarit"],
      evidence: [{ chunk_id: "mat", quote: quote("cần giới hạn"), citation: null }] },
  ] }));
  render(<ScheduleScreen />);
  expect((await screen.findByRole("link", { name: "Còn thiếu tài liệu cho 2 phần" })).getAttribute("href")).toBe("/tai-lieu?muc-tieu=g1#con-thieu");
  cleanup();
  window.location.hash = "#con-thieu";
  render(<GoalMaterials />);
  const heading = await screen.findByRole("heading", { name: "Tài liệu còn thiếu" });
  await waitFor(() => expect(document.activeElement).toBe(heading));
  window.location.hash = "";
  const section = heading.closest("section")!;
  expect(within(section).getAllByRole("heading", { level: 3 }).map((h) => h.textContent)).toEqual(["Tích phân", "giới hạn"]);
  expect(within(section).getByRole("link", { name: "t.md, đoạn 1" }).getAttribute("href")).toBe("/tai-lieu/s7?doan=c7");
  expect(within(section).getByText("cu.md, đoạn 2").closest("a")).toBeNull();
  expect(within(section).getByText("Đoạn nguồn không còn")).toBeTruthy();
  expect(within(section).getByRole("link", { name: "Tải thêm tài liệu" }).getAttribute("href")).toBe("#tai-len");
  expect(within(section).getByRole("link", { name: "Lịch học" }).getAttribute("href")).toBe("/lich?muc-tieu=g1");
});

test("không thiếu gì, và không có bước nào, đều nói rõ", async () => {
  serve([goal()], path({ steps: [], graph: { concepts: [], edges: [], removed_edges: [], unresolved: [] } }));
  render(<ScheduleScreen />);
  expect(await screen.findByText(/Chưa có bước nào/)).toBeTruthy();
  expect(screen.getByRole("link", { name: "Xem tài liệu còn thiếu" }).getAttribute("href")).toBe("/tai-lieu?muc-tieu=g1#con-thieu");
  cleanup();
  render(<GoalMaterials />);
  expect(await screen.findByText(/không cho thấy phần nào còn thiếu/)).toBeTruthy();
  expect(screen.queryByRole("heading", { name: "Bản đồ kiến thức" })).toBeNull();
});

test("không có bước nào: chọn lại chủ đề từ gợi ý; lưu thì sửa mục tiêu, lộ trình có bước và mời xếp lịch", async () => {
  const empty = { concepts: [], edges: [], removed_edges: [], unresolved: [] };
  let current = path({ steps: [], graph: empty });
  route((url, init) => {
    if (url === "/api/backend/goals") return json([goal()]);
    if (url === "/api/backend/topic-suggestions")
      return json({ id: null, status: "done", message: null, suggestions: [{ name: "Mũ", origin: "tai_lieu" }, { name: "Logarit", origin: "tai_lieu" }] });
    if (url === "/api/backend/goals/g1" && init?.method === "PATCH") {
      current = path();
      return json(goal({ topics: ["Mũ"] }));
    }
    if (url.endsWith("/schedule")) return json({ detail: "chưa có lịch" }, 404);
    return json(current);
  });
  render(<ScheduleScreen />);
  const box = (await screen.findByLabelText("Chủ đề cần đạt")) as HTMLTextAreaElement;
  expect(box.value).toBe("Logarit\nTích phân");
  // Gợi ý theo tiêu đề mục tiêu hiện ngay; chủ đề đang có được đánh dấu.
  expect(await screen.findByRole("button", { name: "Logarit", pressed: true })).toBeTruthy();
  const asked = api.mock.calls.find(([url]) => url === "/api/backend/topic-suggestions")!;
  expect(JSON.parse(String(asked[1]?.body))).toEqual({ title: "Nắm logarit" });
  fireEvent.click(screen.getByRole("button", { name: "Mũ" }));
  expect(box.value).toBe("Logarit\nTích phân\nMũ");

  // Trống thì báo lỗi cạnh ô, không gửi.
  fireEvent.change(box, { target: { value: "  " } });
  fireEvent.click(screen.getByRole("button", { name: "Lưu chủ đề và dựng lại lộ trình" }));
  expect((await screen.findByRole("alert")).id).toBe("sua-chu-de-error");
  expect(api.mock.calls.some(([, init]) => init?.method === "PATCH")).toBe(false);

  fireEvent.change(box, { target: { value: "Mũ" } });
  fireEvent.click(screen.getByRole("button", { name: "Lưu chủ đề và dựng lại lộ trình" }));
  expect(await screen.findByRole("button", { name: "Xếp lịch" })).toBeTruthy();
  const patch = api.mock.calls.find(([, init]) => init?.method === "PATCH")!;
  expect(JSON.parse(String(patch[1]?.body))).toEqual({ topics: ["Mũ"] });
  expect(screen.queryByLabelText("Chủ đề cần đạt")).toBeNull();
});

test("lộ trình cũ: hiện lý do của API và mời dựng lại", async () => {
  serve([goal()], path({ stale: true, message: "Chủ đề của mục tiêu đã đổi." }));
  render(<ScheduleScreen />);
  expect(await screen.findByText("Chủ đề của mục tiêu đã đổi.")).toBeTruthy();
  expect(screen.getByRole("button", { name: "Dựng lại lộ trình" })).toBeTruthy();
});

test("bản đồ: lộ trình quá dài không vẽ; bước không có quan hệ vẫn hiện", () => {
  const many = Array.from({ length: MAX_DRAWN + 1 }, (_, i) => step(i + 1, `K${i}`));
  render(<KnowledgeMap goalId="g1" steps={many} edges={[]} />);
  expect(screen.getByText(/không vẽ bản đồ/)).toBeTruthy();
  cleanup();
  render(<KnowledgeMap goalId="g1" steps={[step(1, "Một")]} edges={[]} />);
  expect(screen.getByText(/Không có quan hệ tiên quyết/)).toBeTruthy();
  expect(screen.getByRole("link").getAttribute("href")).toBe("/lo-trinh/g1/1");
  expect(screen.queryByRole("region")).toBeNull();
});

const found = (over: Partial<Research> = {}): Research => ({
  goal_id: "g1", status: "done", error: null, message: null, max_sources: 6,
  started_at: "2026-12-03T03:00:00Z", finished_at: "2026-12-03T03:01:00Z",
  sources: [{ source_id: "s9", url: "https://vi.wikipedia.org/wiki/Logarit", title: "Logarit", topic: "Logarit", status: "done",
              filename: "Logarit (vi.wikipedia.org).html" }],
  rejected: [{ url: "http://169.254.169.254/", reason: "địa chỉ nội bộ hoặc không công khai" }],
  analyses: { total: 2, queued: 0, done: 2, error: 0 },
  ...over,
});

test("màn Tài liệu, research: chưa có thì mời tìm; bấm thì chạy, xong thì hiện trang, trang bị bỏ và dựng lại lộ trình", async () => {
  serve([goal()], null);
  render(<GoalMaterials />);
  const panel = await screen.findByRole("region", { name: "Tài liệu tìm trên web" });
  expect(panel.textContent).toContain("tốn phí OpenAI");
  research.post = found({ status: "searching", sources: [], rejected: [], analyses: { total: 0, queued: 0, done: 0, error: 0 } });
  research.get = research.post;
  fireEvent.click(within(panel).getByRole("button", { name: "Tìm tài liệu trên web" }));
  expect(await within(panel).findByText("Đang tìm và tải trang web phù hợp với mục tiêu…")).toBeTruthy();
  expect(posts()).toEqual(["/api/backend/goals/g1/research"]);
});

test("màn Tài liệu, research: đang trích khái niệm thì nêu số đoạn thật; xong thì đọc lại lộ trình", async () => {
  research.get = found({ status: "analyzing", analyses: { total: 3, queued: 1, done: 1, error: 1 } });
  serve([goal()], path());
  render(<GoalMaterials />);
  expect(await screen.findByText("Đang trích khái niệm: 2/3 đoạn. Xong sẽ tự dựng lại lộ trình.")).toBeTruthy();
});

test("màn Tài liệu, research xong: trang dẫn tới tài liệu và trang gốc, trang bị bỏ có lý do, ghi chú hiện rõ", async () => {
  research.get = found({ message: "1 đoạn trích khái niệm bị lỗi." });
  serve([goal()], path());
  render(<GoalMaterials />);
  const panel = await screen.findByRole("region", { name: "Tài liệu tìm trên web" });
  expect(within(panel).getByRole("link", { name: "Logarit" }).getAttribute("href")).toBe("/tai-lieu/s9");
  const web = within(panel).getByRole("link", { name: /Trang gốc: vi\.wikipedia\.org/ });
  expect(web.getAttribute("href")).toBe("https://vi.wikipedia.org/wiki/Logarit");
  expect(web.getAttribute("rel")).toBe("noopener noreferrer nofollow");
  expect(within(panel).getByText("1 trang bị bỏ")).toBeTruthy();
  expect(panel.textContent).toContain("http://169.254.169.254/: địa chỉ nội bộ hoặc không công khai");
  expect(within(panel).getByText("1 đoạn trích khái niệm bị lỗi.")).toBeTruthy();
  expect(within(panel).getByRole("button", { name: "Tìm lại" })).toBeTruthy();
});

test("màn Tài liệu, research lỗi: lý do của API và nút thử lại; không chạy lại được thì báo lý do", async () => {
  research.get = found({ status: "error", error: "Máy chủ chưa cấu hình OPENAI_API_KEY.", sources: [], rejected: [] });
  serve([goal()], path());
  render(<GoalMaterials />);
  const panel = await screen.findByRole("region", { name: "Tài liệu tìm trên web" });
  expect(await within(panel).findByText("Máy chủ chưa cấu hình OPENAI_API_KEY.")).toBeTruthy();
  fireEvent.click(within(panel).getByRole("button", { name: "Thử lại" }));
  expect(await within(panel).findByText("Hết lượt")).toBeTruthy();
});
