// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { ScheduleScreen } from "@/components/schedule/schedule-screen";
import type { LearningPath, MissedOptions, Schedule, StudySession } from "@/lib/api";
import { addDays, diffSchedules, formatDay, groupWeeks, weekdayOf } from "@/lib/schedule";

vi.mock("next/navigation", () => ({ useSearchParams: () => new URLSearchParams() }));
vi.mock("@/lib/goal-form", async (original) => ({ ...(await original<typeof import("@/lib/goal-form")>()), today: () => "2027-01-06" }));

const api = vi.fn<typeof fetch>();
const json = (data: unknown, status = 200) => Promise.resolve(Response.json(data, { status }));
const posts = () =>
  api.mock.calls.filter(([, i]) => i?.method === "POST").map(([url, i]) => [url, i?.body ? JSON.parse(String(i.body)) : undefined]);

beforeEach(() => {
  api.mockReset();
  vi.stubGlobal("fetch", api);
});
afterEach(cleanup);

const WEEK: Record<string, string> = { "2027-01-05": "2027-W01", "2027-01-09": "2027-W01", "2027-01-12": "2027-W02", "2027-01-16": "2027-W02", "2027-01-19": "2027-W03" };
const session = (date: string, name = "Logarit", minutes = 60, over: Partial<StudySession> = {}): StudySession => ({
  id: `b-${date}-${over.status ?? "planned"}`, date, week: WEEK[date], weekday: weekdayOf(date), minutes, status: "planned", after_deadline: false, makeup: false,
  items: [{ step: 1, minutes, concept_key: name.toLowerCase(), concept_name: name, chunk_id: "c1", source_id: "s1", citation: "bai.pdf, trang 2" }],
  ...over,
});
function schedule(sessions: StudySession[], over: Partial<Schedule> = {}): Schedule {
  const open = sessions.filter((s) => s.status === "planned");
  const weeks = [...new Set(open.map((s) => s.week))].map((week) => ({
    week, minutes: open.filter((s) => s.week === week).reduce((sum, s) => sum + s.minutes, 0),
  }));
  return {
    goal_id: "g1", path_id: "p1", stale: false, start_date: "2027-01-04", deadline: "2027-03-31", study_days: [2, 6], minutes_per_week: 120,
    minutes_per_study_day: 60, estimate_note: "Thời lượng là ước lượng.", total_planned_minutes: open.reduce((sum, s) => sum + s.minutes, 0),
    weeks, sessions, deadline_check: { feasible: true, shortfall_minutes: 0, message: "Kịp", options: [] }, ...over,
  };
}
const goal = {
  id: "g1", title: "Nắm logarit", topics: ["Logarit"], study_days: [2, 6], minutes_per_week: 120, hours_per_week: 2, deadline: "2027-03-31",
  created_at: "2026-12-01T03:00:00Z", updated_at: "2026-12-01T03:00:00Z",
};
const BASE = schedule([session("2027-01-05", "Mũ"), session("2027-01-09"), session("2027-01-12")]);

const OPTIONS: MissedOptions = {
  session_id: "x", planned_end: "2027-01-12", minutes_per_week: 120, minutes_per_study_day: 60, remaining: 2, options: [
    { option: "longer", minutes_per_week: 180, minutes_per_study_day: 90, ends_on: "2027-01-12", meets_deadline: true },
    { option: "extra", days: [
      { day: "2027-01-07", minutes: 60, at_end: false, ends_on: "2027-01-12", meets_deadline: true },
      { day: "2027-01-16", minutes: 60, at_end: true, ends_on: "2027-01-16", meets_deadline: false },
    ] },
  ],
};

// Màn Lịch học đọc lộ trình trước; chỉ cần lộ trình có bước để hiện phần lịch.
const PATH = { id: "p1", goal_id: "g1", stale: false, message: null, missing: [], steps: [{ position: 1 }] } as unknown as LearningPath;

/** Máy chủ giả: GET trả lịch hiện tại, POST trả answer và lấy đó làm lịch hiện tại nếu thành công. */
function serve(current: Schedule | null, answer?: { status?: number; body: unknown }, options: () => Promise<Response> = () => json(OPTIONS)) {
  api.mockImplementation((url, init) => {
    if (url === "/api/backend/goals") return json([goal]);
    if (url === "/api/backend/goals/g1/path") return json(PATH);
    if (init?.method !== "POST" && String(url).endsWith("/missed")) return options();
    if (init?.method !== "POST") return current ? json(current) : json({ detail: "chưa có lịch" }, 404);
    const status = answer?.status ?? 200;
    if (status < 400) current = answer!.body as Schedule;
    return json(answer!.body, status);
  });
}
async function confirm(open: HTMLElement, action: string) {
  fireEvent.click(open);
  fireEvent.click(within(await screen.findByRole("alertdialog")).getByRole("button", { name: action }));
}

test("ngày tháng: qua tháng, qua năm, năm nhuận", () => {
  expect([addDays("2026-12-31", 1), addDays("2028-02-28", 1), addDays("2027-03-01", -1)]).toEqual(["2027-01-01", "2028-02-29", "2027-02-28"]);
  expect([weekdayOf("2027-01-04"), weekdayOf("2027-01-10"), formatDay("2027-01-05")]).toEqual(["Thứ Hai", "Chủ Nhật", "Thứ Ba 05/01/2027"]);
});

test("nhóm theo tuần: đủ bảy ngày, đúng cột, tổng phút lấy của API, tuần chỉ có buổi lỡ là 0", () => {
  const weeks = groupWeeks(schedule([session("2027-01-05", "Mũ", 60, { status: "missed" }), session("2027-01-12"), session("2027-01-16")]));
  expect(weeks.map((w) => [w.key, w.start, w.minutes])).toEqual([["2027-W01", "2027-01-04", 0], ["2027-W02", "2027-01-11", 120]]);
  expect(weeks[1].days.map((d) => d.sessions.length)).toEqual([0, 1, 0, 0, 0, 1, 0]);
  expect(weeks[1].days[6].date).toBe("2027-01-17");
  expect(groupWeeks(schedule([]))).toEqual([]);
});

test("thay đổi: so theo khái niệm và lượt ôn, bỏ qua phần không đổi và buổi đã lỡ", () => {
  const review = (date: string) => session(date, "Ôn: Mũ", 10);
  const withReview = (s: StudySession, id: string) => ({ ...s, items: s.items.map((i) => ({ ...i, review_id: id })) });
  const before = schedule([session("2027-01-05", "Mũ"), session("2027-01-09"), withReview(review("2027-01-12"), "r1")]);
  const after = schedule([session("2027-01-05", "Mũ"), session("2027-01-09", "Logarit", 60, { status: "missed" }), session("2027-01-12"),
    withReview(review("2027-01-16"), "r2")]);
  expect(diffSchedules(before, after)).toEqual([
    { key: "logarit", name: "Logarit", before: ["Thứ Bảy 09/01/2027 (60 phút)"], after: ["Thứ Ba 12/01/2027 (60 phút)"] },
    { key: "r2", name: "Ôn: Mũ", before: [], after: ["Thứ Bảy 16/01/2027 (10 phút)"] },
    { key: "r1", name: "Ôn: Mũ", before: ["Thứ Ba 12/01/2027 (10 phút)"], after: [] },
  ]);
  expect(diffSchedules(before, before)).toEqual([]);
});

test("chưa có lịch: 404 không phải lỗi; xếp lịch gửi {} để bắt đầu hôm nay", async () => {
  serve(null, { status: 201, body: BASE });
  render(<ScheduleScreen />);
  expect(await screen.findByText(/chưa được xếp theo ngày/)).toBeTruthy();
  expect(screen.queryByRole("alert")).toBeNull();
  fireEvent.click(screen.getByRole("button", { name: "Xếp lịch" }));
  expect(await screen.findByRole("heading", { name: "Tuần 04/01 – 10/01/2027" })).toBeTruthy();
  expect(posts()).toEqual([["/api/backend/goals/g1/schedule", {}]]);
  expect(screen.queryByText("Lịch đã được xếp lại")).toBeNull();
});

test("xếp lịch bị từ chối: hiện lý do của API", async () => {
  serve(null, { status: 409, body: { detail: "Mục tiêu chưa có lộ trình. Hãy tạo lộ trình trước." } });
  render(<ScheduleScreen />);
  fireEvent.click(await screen.findByRole("button", { name: "Xếp lịch" }));
  expect((await screen.findByRole("alert")).textContent).toContain("Hãy tạo lộ trình trước.");
});

test("skeleton, rồi lỗi tải có nút thử lại", async () => {
  api.mockImplementation((url) =>
    url === "/api/backend/goals" ? json([goal]) : String(url).endsWith("/path") ? json(PATH) : json({ detail: "Hỏng" }, 502));
  render(<ScheduleScreen />);
  expect(await screen.findByText("Đang tải lịch học…")).toBeTruthy();
  expect((await screen.findByRole("alert")).textContent).toContain("Hỏng");
  expect(screen.getByRole("button", { name: "Thử lại" })).toBeTruthy();
  expect(screen.queryByRole("button", { name: "Xếp lịch" })).toBeNull();
});

test("theo ngày, nhóm theo tuần: tổng phút trên ngân sách; mỗi phần việc chỉ có một link vào học", async () => {
  serve(BASE);
  render(<ScheduleScreen />);
  expect(await screen.findByText("Tuần 1/2 · đã xếp 2 tiếng trên 2 tiếng")).toBeTruthy();
  expect(screen.queryByText(/nhiều hơn số giờ bạn đặt/)).toBeNull();
  expect(screen.getAllByTestId("session")).toHaveLength(3); // cả ba buổi của hai tuần
  expect(screen.getByText("Hôm nay").closest("h3")?.textContent).toContain("Thứ Tư");
  const item = screen.getAllByTestId("session")[0].querySelector("li")!;
  expect(within(item).getAllByRole("link").map((l) => l.getAttribute("aria-label"))).toEqual(["Vào học: Mũ"]);
  expect(item.textContent).not.toContain("bai.pdf");
  // Mọi tuần hiện liền nhau, không phải lật từng tuần.
  expect(screen.getByText("Tuần 2/2 · đã xếp 1 tiếng trên 2 tiếng")).toBeTruthy();
  expect(screen.getAllByTestId("ngay").map((d) => d.id)).toEqual(["ngay-2027-01-05", "ngay-2027-01-06", "ngay-2027-01-09", "ngay-2027-01-12"]);
  expect(screen.queryByRole("button", { name: "Tuần sau" })).toBeNull();
});

test("tuần vượt ngân sách (buổi cũ được giữ lại) bị nêu rõ, không bị che", async () => {
  serve({ ...BASE, minutes_per_week: 90 });
  render(<ScheduleScreen />);
  expect(await screen.findByText(/Tuần này nhiều hơn số giờ bạn đặt 30 phút/)).toBeTruthy();
});

test("buổi: đã lỡ, sau deadline, chia phần, đoạn nguồn đã mất", async () => {
  const lost = session("2027-01-09", "Logarit", 60, { after_deadline: true });
  lost.items = [{ ...lost.items[0], part: 2, parts: 3, source_id: null, citation: null }];
  serve(schedule([session("2027-01-05", "Mũ", 60, { status: "missed" }), lost]));
  render(<ScheduleScreen />);
  const [missed, late] = await screen.findAllByTestId("session");
  expect(within(missed).getByText("Đã lỡ")).toBeTruthy();
  expect(within(missed).queryByRole("button")).toBeNull();
  for (const text of ["Sau deadline", "1 tiếng · phần 2/3", "Đoạn nguồn không còn"]) expect(within(late).getByText(text)).toBeTruthy();
  expect(within(late).queryByRole("link", { name: /^Mở đoạn nguồn/ })).toBeNull();
  expect(within(late).getByRole("link", { name: "Vào học: Logarit" }).getAttribute("href")).toBe("/lo-trinh/g1/1?ngay=2027-01-09");
  expect(within(missed).queryByRole("link", { name: /^Vào học/ })).toBeNull();
});

const TUESDAY = "Lỡ buổi này: Thứ Ba 05/01/2027";
async function openDialog() {
  fireEvent.click(await screen.findByRole("button", { name: TUESDAY }));
  return screen.findByRole("alertdialog", { name: "Lỡ buổi Thứ Ba 05/01/2027?" });
}

test("lỡ buổi: hỏi hai cách bù kèm con số; hủy thì không đổi gì", async () => {
  let release!: () => void;
  const gate = new Promise<void>((resolve) => (release = resolve));
  serve(BASE, undefined, () => gate.then(() => json(OPTIONS)));
  render(<ScheduleScreen />);
  const dialog = await openDialog();
  expect(dialog.textContent).toContain("Bạn muốn bù 60 phút của buổi này thế nào?");
  expect(within(dialog).getByText("Đang tính các cách bù…")).toBeTruthy();
  release();
  const longer = await within(dialog).findByRole("region", { name: "Tăng thời gian các buổi còn lại" });
  expect(longer.textContent).toContain("Mỗi buổi tối đa 60 → 90 phút, mỗi tuần 120 → 180 phút. 2 buổi còn lại được xếp lại, học xong ngày 12/01/2027.");
  const extra = within(dialog).getByRole("region", { name: "Thêm một buổi bù" });
  expect(within(extra).getAllByRole("option").map((o) => o.textContent)).toEqual(["Thứ Năm 07/01/2027", "Thứ Bảy 16/01/2027 (cuối lịch)"]);
  expect(extra.textContent).toContain("Buổi bù 60 phút, ngoài các ngày học thường lệ; học xong ngày 12/01/2027. Ngân sách tuần giữ nguyên.");
  expect(within(dialog).queryByText(/muộn hơn deadline/)).toBeNull();
  fireEvent.click(within(dialog).getByRole("button", { name: "Giữ buổi này" }));
  await waitFor(() => expect(screen.queryByRole("alertdialog")).toBeNull());
  expect(posts()).toEqual([]);
});

test("tăng thời gian: gửi đúng lựa chọn, hiện thay đổi, đưa focus tới đó, làm mới mục tiêu", async () => {
  const after = schedule([session("2027-01-05", "Mũ", 60, { status: "missed" }), session("2027-01-09", "Mũ", 90), session("2027-01-12", "Logarit", 90)],
    { minutes_per_week: 180 });
  serve(BASE, { body: after });
  render(<ScheduleScreen />);
  fireEvent.click(await within(await openDialog()).findByRole("button", { name: "Tăng thời gian" }));
  const region = await screen.findByRole("region", { name: "Lịch đã được xếp lại" });
  expect(posts()).toEqual([["/api/backend/sessions/b-2027-01-05-planned/missed", { option: "longer" }]]);
  await waitFor(() => expect(document.activeElement).toBe(within(region).getByRole("heading")));
  expect(region.textContent).toContain("Đã đánh dấu lỡ buổi Thứ Ba 05/01/2027. Đã tăng thời gian các buổi còn lại.");
  expect(region.textContent).toContain("Trước: 120 phút →; sau:  180 phút");
  expect(within(region).getByText("2 phần việc thay đổi")).toBeTruthy();
  expect(screen.getByText("Đã lỡ")).toBeTruthy();
  await waitFor(() => expect(api.mock.calls.filter(([u]) => u === "/api/backend/goals")).toHaveLength(2));
});

test.each([
  ["2027-01-07", "Đã thêm buổi bù Thứ Năm 07/01/2027."],
  ["2027-01-16", "Đã dồn phần việc về cuối lịch."],
])("buổi bù: gửi đúng ngày %s", async (day, cause) => {
  serve(BASE, { body: schedule([session("2027-01-05", "Mũ", 60, { status: "missed" }), session("2027-01-09", "Mũ", 60, { makeup: true })]) });
  render(<ScheduleScreen />);
  const dialog = await openDialog();
  fireEvent.change(await within(dialog).findByLabelText("Ngày bù"), { target: { value: day } });
  expect(within(dialog).queryAllByText("Vẫn muộn hơn deadline của mục tiêu.")).toHaveLength(day === "2027-01-16" ? 1 : 0);
  fireEvent.click(within(dialog).getByRole("button", { name: "Thêm buổi bù" }));
  expect((await screen.findByRole("region", { name: "Lịch đã được xếp lại" })).textContent).toContain(cause);
  expect(posts()).toEqual([["/api/backend/sessions/b-2027-01-05-planned/missed", { option: "extra", day }]]);
  expect(screen.getByText("Buổi bù")).toBeTruthy();
});

test.each<[string, Partial<MissedOptions>, RegExp, string[]]>([
  ["buổi cuối", { remaining: 0, options: OPTIONS.options.slice(1) }, /Không còn buổi nào sau buổi này/, ["Thêm buổi bù"]],
  ["kéo dài không kịp", { options: OPTIONS.options.slice(1) }, /vẫn không học xong trước ngày 12\/01\/2027/, ["Thêm buổi bù"]],
  ["không có ngày bù", { options: OPTIONS.options.slice(0, 1) }, /Không còn ngày trống nào/, ["Tăng thời gian"]],
  ["không cần tăng ngân sách", { options: [{ option: "longer", minutes_per_week: 120, minutes_per_study_day: 60, ends_on: "2027-01-12", meets_deadline: true }] },
    /không cần tăng ngân sách tuần/, ["Tăng thời gian"]],
])("cách không khả thi được giải thích, không có nút: %s", async (_, over, text, buttons) => {
  serve(BASE, undefined, () => json({ ...OPTIONS, ...over }));
  render(<ScheduleScreen />);
  const dialog = await openDialog();
  expect(await within(dialog).findByText(text)).toBeTruthy();
  expect(within(dialog).getAllByRole("button").map((b) => b.textContent)).toEqual([...buttons, "Giữ buổi này"]);
});

test("không tính được cách bù: hiện lý do, thử lại được, không có nút xếp lại", async () => {
  let broken = true;
  serve(BASE, undefined, () => (broken ? json({ detail: "Buổi này đã được đánh dấu lỡ." }, 409) : json(OPTIONS)));
  render(<ScheduleScreen />);
  const dialog = await openDialog();
  expect((await within(dialog).findByRole("alert")).textContent).toContain("Buổi này đã được đánh dấu lỡ.");
  expect(within(dialog).queryByRole("button", { name: "Tăng thời gian" })).toBeNull();
  broken = false;
  fireEvent.click(within(dialog).getByRole("button", { name: "Thử lại" }));
  expect(await within(dialog).findByRole("button", { name: "Tăng thời gian" })).toBeTruthy();
});

test("lựa chọn bị từ chối vì lịch đã đổi: hiện lý do, đọc lại lịch, không báo đã xếp lại", async () => {
  serve(BASE, { status: 409, body: { detail: "Cách này không còn phù hợp." } });
  render(<ScheduleScreen />);
  fireEvent.click(await within(await openDialog()).findByRole("button", { name: "Tăng thời gian" }));
  expect((await screen.findByRole("alert")).textContent).toBe("Cách này không còn phù hợp.");
  expect(screen.queryByText("Lịch đã được xếp lại")).toBeNull();
  await waitFor(() => expect(api.mock.calls.filter(([u, i]) => u === "/api/backend/goals/g1/schedule" && !i?.method)).toHaveLength(2));
});

const OVERDUE: Schedule = {
  ...BASE, deadline: "2027-01-07",
  deadline_check: { feasible: false, shortfall_minutes: 90, message: "x", options: [
    { option: "scope", label: "x", keep_topics: ["Mũ"], drop_topics: ["Logarit"], message: "x" },
    { option: "hours", label: "x", minutes_per_week: 210, hours_per_week: 3.5, message: "x" },
    { option: "deadline", label: "x", deadline: "2027-01-12", message: "x" },
  ] },
};

test.each([
  ["Đổi phạm vi", "scope", "Giữ: Mũ. Bỏ: Logarit."],
  ["Tăng giờ học", "hours", "Từ 120 lên 210 phút (3,5 giờ) mỗi tuần, giữ nguyên ngày học."],
  ["Lùi deadline", "deadline", "Từ 07/01/2027 tới Thứ Ba 12/01/2027."],
])("quá hạn: %s nêu hậu quả, xác nhận rồi gọi API đúng lựa chọn", async (label, option, effect) => {
  serve(OVERDUE, { body: { ...BASE, minutes_per_week: option === "hours" ? 210 : 120 } });
  render(<ScheduleScreen />);
  const banner = await screen.findByRole("region", { name: "Không kịp deadline 07/01/2027" });
  expect(within(banner).getByRole("alert").textContent).toContain("Vượt 90 phút (1,5 giờ) sau deadline.");
  expect(within(banner).getAllByRole("button")).toHaveLength(3);
  expect(within(banner).getByText(effect)).toBeTruthy();
  await confirm(within(banner).getByRole("button", { name: label }), label);
  const region = await screen.findByRole("region", { name: "Lịch đã được xếp lại" });
  expect(posts()).toEqual([["/api/backend/goals/g1/schedule/adjust", { option }]]);
  expect(region.textContent).toContain(`${label}: ${effect}`);
  expect(region.textContent).toContain("Trước: 07/01/2027 →; sau:  31/03/2027");
  expect(screen.queryByText(/Không kịp deadline/)).toBeNull();
});

test("quá hạn: cách không khả thi vẫn được nêu nhưng không có nút", async () => {
  serve({ ...OVERDUE, deadline_check: { ...OVERDUE.deadline_check, options: OVERDUE.deadline_check.options.slice(2) } });
  render(<ScheduleScreen />);
  const banner = await screen.findByRole("region", { name: /Không kịp deadline/ });
  expect(within(banner).getAllByRole("heading", { level: 3 }).map((h) => h.textContent)).toEqual(["Đổi phạm vi", "Tăng giờ học", "Lùi deadline"]);
  expect(within(banner).getAllByRole("button").map((b) => b.textContent)).toEqual(["Lùi deadline"]);
  expect(within(banner).getAllByText(/không giúp kịp deadline/)).toHaveLength(2);
});

test("lịch không còn khớp: xếp lại từ đầu phải xác nhận", async () => {
  serve({ ...BASE, stale: true }, { status: 201, body: BASE });
  render(<ScheduleScreen />);
  await confirm(await screen.findByRole("button", { name: "Xếp lại từ đầu" }), "Xếp lại từ đầu");
  expect(await screen.findByText("Không có phần việc nào đổi ngày.")).toBeTruthy();
  expect(posts()).toEqual([["/api/backend/goals/g1/schedule", {}]]);
});

test("không còn buổi nào: nói rõ, không vẽ tuần rỗng", async () => {
  serve(schedule([]));
  render(<ScheduleScreen />);
  expect(await screen.findByText("Không còn buổi học nào đang chờ trong lịch.")).toBeTruthy();
  expect(screen.queryAllByTestId("ngay")).toHaveLength(0);
});
