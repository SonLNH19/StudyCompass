// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { ProgressScreen } from "@/components/progress/progress-screen";
import type { Progress } from "@/lib/api";

vi.mock("next/navigation", () => ({ useSearchParams: () => new URLSearchParams() }));

const api = vi.fn<typeof fetch>();
const json = (data: unknown, status = 200) => Promise.resolve(Response.json(data, { status }));

beforeEach(() => {
  api.mockReset();
  vi.stubGlobal("fetch", api);
});
afterEach(cleanup);

const goal = {
  id: "g1", title: "Nắm logarit", topics: ["Logarit"], study_days: [2, 6], minutes_per_week: 120, hours_per_week: 2, deadline: "2027-03-31",
  created_at: "2026-12-01T03:00:00Z", updated_at: "2026-12-01T03:00:00Z",
};
const definitions = { completion: "Cách tính hoàn thành.", estimated_mastery: "BKT.", observed_score: "Điểm quan sát.", sessions: "Cách đếm buổi." };
const EMPTY: Progress = {
  goal, definitions, path_id: null, path_message: null, completion: null, observed: null, steps: [], upcoming_reviews: [], adjustments: [],
  path_versions: [], schedule: null, next_action: { action: "create_path", position: null, message: "Chưa có lộ trình." },
};
const none = { attempts: 0, correct: 0, accuracy_percent: null, label: "Chưa đủ dữ liệu" };
const FRESH: Progress = {
  ...EMPTY, path_id: "p1", completion: { percent: 0, completed_steps: 0, total_steps: 1, text: "0/1 bước" }, observed: none,
  steps: [{ position: 1, concept: { key: "logarit", name: "Logarit" }, status: "Chưa làm bài", estimated_mastery: { value: null, label: "Chưa có lần trả lời" },
    observed: { ...none, last_attempt_at: null }, pending_reviews: [], estimated_minutes: 20 }],
  path_versions: [{ id: "p1", created_at: "2026-12-01T03:00:00Z", step_count: 1, added_topics: [], removed_topics: [], reason: "Dựng lộ trình lần đầu cho mục tiêu." }],
  next_action: { action: "study", position: 1, message: "Bắt đầu bước 1: Logarit." },
};
const REASON = "Ôn mẹo phân biệt vì bạn chọn “B”.";
const review = { id: "r1", kind: "review_tip" as const, concept_name: "Logarit và Mũ", minutes: 10, reason: REASON };
const BUSY: Progress = {
  ...FRESH, completion: { percent: 50, completed_steps: 1, total_steps: 2, text: "1/2 bước" }, observed: { attempts: 3, correct: 2, accuracy_percent: 66.7, label: null },
  steps: [
    { ...FRESH.steps[0], status: "Đã nắm", estimated_mastery: { value: 0.9612, label: "Đã nắm" }, observed: { attempts: 2, correct: 2, accuracy_percent: 100, label: null, last_attempt_at: "2026-12-01T03:00:00Z" } },
    { ...FRESH.steps[0], position: 2, concept: { key: "mu", name: "Mũ" }, status: "Đang học", estimated_mastery: { value: 0.3971, label: "Chưa vững" },
      observed: { attempts: 1, correct: 0, accuracy_percent: 0, label: null, last_attempt_at: "2026-12-01T03:00:00Z" } },
  ],
  upcoming_reviews: [
    { ...review, position: 2, date: "2027-01-05", source: { chunk_id: "c1", source_id: "s1", citation: "bai.pdf, trang 2" } },
    { ...review, id: "r2", concept_name: "Mũ", position: 2, date: null, source: null },
  ],
  adjustments: [
    { ...review, position: 2, status: "pending", created_at: "2026-12-01T18:30:00Z", done_at: null, attempt_id: "a1", in_current_path: true },
    { ...review, id: "r0", kind: "switch_source", reason: "Đổi nguồn vì sai 2 lần.", position: 1, status: "done", created_at: "2026-12-01T04:00:00Z", done_at: "2026-12-01T05:00:00Z", attempt_id: "a0", in_current_path: false },
  ],
  path_versions: [
    { id: "p2", created_at: "2026-12-01T06:00:00Z", step_count: 2, added_topics: [], removed_topics: [], reason: null },
    FRESH.path_versions[0],
  ],
  schedule: {
    next_session: { id: "b1", date: "2027-01-05", week: "2027-W01", weekday: "Thứ Ba", minutes: 60, status: "planned", after_deadline: false, makeup: false, items: [] },
    total_planned_minutes: 180, deadline_check: { feasible: true, shortfall_minutes: 0, message: "Kịp" },
    sessions: { studied: null, studied_label: "Chưa đo", remaining: 2, remaining_minutes: 120, past: 1, missed: 1 },
  },
  next_action: { action: "review", position: 2, review_id: "r1", message: "Ôn: Logarit và Mũ." },
};

async function show(progress: Progress) {
  api.mockImplementation((url) => (url === "/api/backend/goals" ? json([goal]) : json(progress)));
  render(<ProgressScreen />);
  await screen.findByRole("heading", { name: "Tổng quan" });
  expect(api.mock.calls.map(([url]) => url)).toContain("/api/backend/goals/g1/progress");
}
const region = (name: string) => within(screen.getByRole("region", { name }));
const card = (name: string) => screen.getByRole("heading", { name }).parentElement!;

test("chưa có lộ trình: mọi số ghi Chưa đủ dữ liệu, không có số nào và không vẽ thanh", async () => {
  await show(EMPTY);
  for (const name of ["Hoàn thành lộ trình", "Buổi học", "Điểm quiz quan sát được"]) {
    expect(card(name).textContent).toContain("Chưa đủ dữ liệu");
    expect(card(name).textContent).not.toMatch(/\d/);
  }
  for (const name of ["Mức nắm vững theo khái niệm", "Lượt ôn sắp tới", "Lịch sử đổi lộ trình"]) region(name).getByText(/^Chưa đủ dữ liệu/);
  expect(screen.queryAllByTestId("bar")).toEqual([]);
  expect(screen.getByRole("link", { name: "Dựng lộ trình" }).getAttribute("href")).toBe("/lich?muc-tieu=g1");
});

test("chưa trả lời lần nào: 0/1 bước là số của API; mức nắm vững và điểm quiz không hiện 0%", async () => {
  await show(FRESH);
  expect(card("Hoàn thành lộ trình").textContent).toContain("0/1 bước");
  const mastery = region("Mức nắm vững theo khái niệm");
  mastery.getByText("Mức nắm vững ước tính: Chưa đủ dữ liệu (chưa có lần trả lời)");
  expect(mastery.queryByTestId("bar")).toBeNull();
  expect(mastery.getByRole("listitem").textContent).not.toContain("%");
  expect(card("Điểm quiz quan sát được").textContent).not.toContain("%");
  region("Lượt ôn sắp tới").getByText("Không có lượt ôn nào đang chờ.");
});

test("có dữ liệu: đúng số của API, buổi đã học là Chưa đo, ước tính tách khỏi điểm quiz", async () => {
  await show(BUSY);
  expect(card("Hoàn thành lộ trình").textContent).toContain("50%");
  const sessions = card("Buổi học").textContent!;
  for (const text of ["Đã họcChưa đo", "Còn lại2 buổi, 120 phút", "không rõ có học1 buổi", "Đã báo lỡ1 buổi", "Thứ Ba 05/01/2027, 60 phút"])
    expect(sessions).toContain(text);
  expect(card("Điểm quiz quan sát được").textContent).toContain("66,7%2/3 lần trả lời đúng");
  const [first, second] = region("Mức nắm vững theo khái niệm").getAllByRole("listitem");
  within(first).getByText("Mức nắm vững ước tính: 96,1%, đã nắm");
  // Làm tròn tới phần trăm sẽ thành 40%, trái với nhãn.
  within(second).getByText("Mức nắm vững ước tính: 39,7%, chưa vững");
  // 0% quan sát được là số thật: một lần trả lời, không lần nào đúng.
  within(second).getByText("Điểm quiz quan sát được: 0% (0/1 lần trả lời đúng)");
  expect(screen.getByRole("link", { name: "Ôn ngay" }).getAttribute("href")).toBe("/lo-trinh/g1/2#on-r1");
});

test("lượt ôn: ngày của API, chưa xếp thì nói rõ, mở được đoạn nguồn", async () => {
  await show(BUSY);
  const [dated, undated] = region("Lượt ôn sắp tới").getAllByRole("listitem");
  expect(dated.textContent).toContain("Thứ Ba 05/01/2027 · Logarit và Mũ · dự kiến 10 phút");
  expect(dated.textContent).toContain(REASON);
  expect(within(dated).getByRole("link", { name: "Mở đoạn cần ôn: bai.pdf, trang 2" }).getAttribute("href")).toBe("/tai-lieu/s1?doan=c1");
  expect(undated.textContent).toContain("Chưa nằm trong buổi nào sắp tới");
});

test("lịch sử: mới nhất trước, giờ Việt Nam, lý do nguyên văn; lộ trình cũ không có liên kết bước; thiếu lý do thì nói rõ", async () => {
  await show(BUSY);
  const items = region("Lịch sử đổi lộ trình").getAllByRole("listitem");
  expect(items.map((i) => within(i).getByRole("heading").textContent)).toEqual([
    "Thêm lượt ôn mẹo: Logarit và Mũ", "Dựng lại lộ trình", "Đổi nguồn học: Logarit và Mũ", "Dựng lộ trình",
  ]);
  // 18:30 UTC ngày 1/12 là 01:30 ngày 2/12 ở Việt Nam.
  expect(items[0].textContent).toMatch(/01:30.*02\/12\/2026/);
  expect(items[0].textContent).toContain(`Lý do: ${REASON}`);
  expect(within(items[0]).getByRole("link", { name: "Mở bước 2" })).toBeTruthy();
  expect(items[1].textContent).toContain("Lý do: Chưa đủ dữ liệu");
  expect(items[2].textContent).toContain("Đã xong lúc");
  expect(within(items[2]).queryByRole("link")).toBeNull();
});

test("lộ trình đã cũ được báo; API lỗi thì hiện lý do và thử lại được, không hiện số nào", async () => {
  let broken = true;
  api.mockImplementation((url) =>
    url === "/api/backend/goals" ? json([goal]) : broken ? json({ detail: "Máy chủ bận." }, 503) : json({ ...BUSY, path_message: "Có bước bị mất." }));
  render(<ProgressScreen />);
  expect((await screen.findByRole("alert")).textContent).toContain("Máy chủ bận.");
  expect(screen.queryByRole("heading", { name: "Tổng quan" })).toBeNull();
  broken = false;
  fireEvent.click(screen.getByRole("button", { name: "Thử lại" }));
  await screen.findByText("Có bước bị mất.");
});
