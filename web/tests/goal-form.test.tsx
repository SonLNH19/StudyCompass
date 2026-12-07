// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { GoalForm } from "@/components/goals/goal-form";
import type { GoalIn } from "@/lib/api";
import { formatDate, formatHours, formatScore } from "@/lib/format";
import { goalFieldErrors, readGoal, today, validateGoal } from "@/lib/goal-form";
import { GOAL_LIMITS } from "@/lib/goal-limits";

const { router } = vi.hoisted(() => ({ router: { push: vi.fn() } }));
vi.mock("next/navigation", () => ({ useRouter: () => router }));

const NOW = "2026-12-01";
const good: GoalIn = { title: "Nắm logarit", topics: ["Logarit"], study_days: [2, 6], hours_per_week: 2, deadline: "2027-03-31", research: false };

test.each<[string, Partial<GoalIn>, string[]]>([
  ["hợp lệ", {}, []],
  ["tiêu đề trống", { title: "" }, ["title"]],
  ["tiêu đề 500 ký tự", { title: "x".repeat(500) }, []],
  ["tiêu đề 501 ký tự", { title: "x".repeat(501) }, ["title"]],
  ["đếm theo điểm mã", { title: "😀".repeat(500) }, []],
  ["không chủ đề", { topics: [] }, ["topics"]],
  ["30 chủ đề", { topics: Array(30).fill("a") }, []],
  ["31 chủ đề", { topics: Array(31).fill("a") }, ["topics"]],
  ["chủ đề 120 ký tự", { topics: ["x".repeat(120)] }, []],
  ["chủ đề 121 ký tự", { topics: ["x".repeat(121)] }, ["topics"]],
  ["không ngày học", { study_days: [] }, ["study_days"]],
  ["0 giờ", { hours_per_week: 0 }, ["hours_per_week"]],
  ["dưới một phút", { hours_per_week: 0.016 }, ["hours_per_week"]],
  ["đúng một phút", { hours_per_week: 1 / 60 }, []],
  ["168 giờ", { hours_per_week: 168 }, []],
  ["quá 168 giờ", { hours_per_week: 168.1 }, ["hours_per_week"]],
  ["không phải số", { hours_per_week: NaN }, ["hours_per_week"]],
  ["deadline hôm nay", { deadline: NOW }, []],
  ["deadline hôm qua", { deadline: "2026-11-30" }, ["deadline"]],
  ["chưa chọn deadline", { deadline: "" }, ["deadline"]],
  ["năm sáu chữ số", { deadline: "102027-03-31" }, ["deadline"]],
  ["nhiều lỗi, theo thứ tự trên form", { deadline: "", title: "", study_days: [] }, ["title", "study_days", "deadline"]],
])("%s", (_, over, fields) => expect(Object.keys(validateGoal({ ...good, ...over }, GOAL_LIMITS, NOW))).toEqual(fields));

test("đọc form: cắt khoảng trắng, mỗi dòng một chủ đề, ô giờ trống không thành 0", () => {
  const data = new FormData();
  data.set("title", "  a  ");
  data.set("topics", " Logarit \r\n\r\n  Hàm mũ\n");
  data.append("study_days", "2");
  data.append("study_days", "7");
  data.set("hours_per_week", "");
  expect(readGoal(data)).toEqual({ title: "a", topics: ["Logarit", "Hàm mũ"], study_days: [2, 7], hours_per_week: NaN, deadline: "", research: false });
  data.set("research", "on");
  expect(readGoal(data).research).toBe(true);
});

test("hôm nay tính theo giờ Việt Nam", () => {
  vi.useFakeTimers();
  vi.setSystemTime("2026-12-01T16:59:59Z");
  expect(today()).toBe("2026-12-01");
  vi.setSystemTime("2026-12-01T17:00:00Z");
  expect(today()).toBe("2026-12-02");
  vi.useRealTimers();
});

test("lỗi 422 của API về đúng ô, kể cả lỗi trong một chủ đề", () => {
  const error = (...loc: (string | number)[]) => ({ loc: ["body", ...loc], msg: "x", type: "x" });
  expect(Object.keys(goalFieldErrors([error("topics", 2), error("deadline"), error("la")], GOAL_LIMITS))).toEqual(["topics", "deadline"]);
  expect(goalFieldErrors("chuỗi", GOAL_LIMITS)).toEqual({});
});

test("định dạng số và ngày", () => {
  expect([formatDate("2027-03-31"), formatHours(1.5), formatHours(2), formatScore(0.7)]).toEqual(["31/03/2027", "1,5 giờ", "2 giờ", "0,70"]);
});

const api = vi.fn<typeof fetch>();
beforeEach(() => {
  api.mockReset();
  router.push.mockReset();
  vi.stubGlobal("fetch", api);
});
afterEach(cleanup);

function fill() {
  render(<GoalForm limits={GOAL_LIMITS} minDeadline={NOW} />);
  fireEvent.change(screen.getByLabelText("Mục tiêu của bạn"), { target: { value: good.title } });
  fireEvent.change(screen.getByLabelText("Chủ đề cần đạt"), { target: { value: "Logarit\nHàm mũ" } });
  fireEvent.click(screen.getByLabelText("Chủ Nhật"));
  fireEvent.click(screen.getByLabelText("Thứ Hai"));
  fireEvent.change(screen.getByLabelText("Số giờ học mỗi tuần"), { target: { value: "1.5" } });
  fireEvent.change(screen.getByLabelText("Deadline"), { target: { value: "2999-03-31" } });
}
const submit = () => fireEvent.click(screen.getByRole("button", { name: "Tạo mục tiêu" }));

test("gửi đúng trường của API rồi mở màn Tài liệu để theo dõi tự research", async () => {
  api.mockResolvedValue(Response.json({ ...good, id: "g1" }, { status: 201 }));
  fill();
  submit();
  await waitFor(() => expect(router.push).toHaveBeenCalledWith("/tai-lieu?muc-tieu=g1"));
  expect(JSON.parse(String(api.mock.calls[0][1]?.body))).toEqual({
    title: good.title, topics: ["Logarit", "Hàm mũ"], study_days: [1, 7], hours_per_week: 1.5, deadline: "2999-03-31",
    research: true, // tự research được chọn sẵn, có ghi rõ là tốn phí OpenAI
  });
  expect(screen.getByRole("checkbox", { name: "Tự tìm tài liệu trên web cho mục tiêu này" }).getAttribute("aria-describedby")).toBe("research-help");
  expect(screen.getByText(/tốn phí OpenAI/).id).toBe("research-help");
});

test("bỏ chọn tự research thì gửi research: false và mở lịch học", async () => {
  api.mockResolvedValue(Response.json({ ...good, id: "g1" }, { status: 201 }));
  fill();
  fireEvent.click(screen.getByLabelText("Tự tìm tài liệu trên web cho mục tiêu này"));
  submit();
  await waitFor(() => expect(router.push).toHaveBeenCalledWith("/lich?muc-tieu=g1"));
  expect(JSON.parse(String(api.mock.calls[0][1]?.body)).research).toBe(false);
});

test("form trống: mọi ô báo lỗi có liên kết, focus ô đầu, không gửi", () => {
  render(<GoalForm limits={GOAL_LIMITS} minDeadline={NOW} />);
  submit();
  expect(screen.getAllByRole("alert")).toHaveLength(5);
  expect(document.activeElement).toBe(screen.getByLabelText("Mục tiêu của bạn"));
  for (const label of ["Mục tiêu của bạn", "Chủ đề cần đạt", "Số giờ học mỗi tuần", "Deadline"]) {
    const id = screen.getByLabelText(label).getAttribute("aria-describedby")!;
    expect(document.getElementById(id)?.getAttribute("role"), label).toBe("alert");
  }
  expect(screen.getByRole("group", { name: "Ngày học trong tuần" }).getAttribute("aria-describedby")).toBe("study_days-error");
  expect(api).not.toHaveBeenCalled();
});

test("API trả 422 hoặc mất mạng: giữ dữ liệu đã nhập, gửi lại được", async () => {
  api.mockResolvedValueOnce(Response.json({ detail: [{ loc: ["body", "deadline"], msg: "x", type: "x" }] }, { status: 422 }));
  fill();
  submit();
  expect((await screen.findByRole("alert")).id).toBe("deadline-error");
  expect(document.activeElement).toBe(screen.getByLabelText("Deadline"));
  expect((screen.getByLabelText("Mục tiêu của bạn") as HTMLInputElement).value).toBe(good.title);
  api.mockRejectedValueOnce(new TypeError("mất mạng"));
  submit();
  expect((await screen.findByText(/Chưa kết nối được máy chủ/)).textContent).toBeTruthy();
  expect(screen.getByRole("button", { name: "Tạo mục tiêu" })).toBeTruthy();
});

test("nhập xong mục tiêu: gợi ý từ tài liệu có ngay, gợi ý của model tới sau; bấm để thêm, bấm lại để bỏ", async () => {
  const own = { name: "Logarit", origin: "tai_lieu" as const };
  api.mockImplementation((url, init) =>
    Promise.resolve(Response.json(init?.method === "POST"
      ? { id: "t1", status: "queued", suggestions: [own], message: null }
      : { id: "t1", status: "done", suggestions: [own, { name: "Hàm số mũ", origin: "model" }], message: null })));
  render(<GoalForm limits={GOAL_LIMITS} minDeadline={NOW} />);
  const title = screen.getByLabelText("Mục tiêu của bạn");
  fireEvent.change(title, { target: { value: "  Ôn logarit " } });
  fireEvent.blur(title);
  const hints = await screen.findByRole("region", { name: "Gợi ý chủ đề" });
  expect(api.mock.calls[0][0]).toBe("/api/backend/topic-suggestions");
  expect(JSON.parse(String(api.mock.calls[0][1]?.body))).toEqual({ title: "Ôn logarit" });
  expect(await screen.findByRole("button", { name: "Hàm số mũ" })).toBeTruthy();
  expect(api.mock.calls[1][0]).toBe("/api/backend/topic-suggestions/t1");
  expect(hints.textContent).toContain("Chưa có trong tài liệu của bạn");

  const topics = screen.getByLabelText("Chủ đề cần đạt") as HTMLTextAreaElement;
  fireEvent.change(topics, { target: { value: "logarit\nTích phân" } });
  expect(screen.getByRole("button", { name: "Logarit" }).getAttribute("aria-pressed")).toBe("true");
  fireEvent.click(screen.getByRole("button", { name: "Hàm số mũ" }));
  expect(topics.value).toBe("logarit\nTích phân\nHàm số mũ");
  fireEvent.click(screen.getByRole("button", { name: "Logarit" }));
  expect(topics.value).toBe("Tích phân\nHàm số mũ");

  // Cùng mục tiêu thì không hỏi lại.
  fireEvent.blur(title);
  expect(api).toHaveBeenCalledTimes(2);
});

test("gợi ý lỗi hoặc model không trả được: báo lý do, form vẫn dùng được", async () => {
  api.mockResolvedValueOnce(Response.json({ detail: "Cần đăng nhập" }, { status: 401 }));
  render(<GoalForm limits={GOAL_LIMITS} minDeadline={NOW} />);
  const title = screen.getByLabelText("Mục tiêu của bạn");
  fireEvent.change(title, { target: { value: "Ôn logarit" } });
  fireEvent.blur(title);
  expect((await screen.findByText(/Chưa gợi ý được chủ đề: Cần đăng nhập/)).getAttribute("role")).toBe("status");
  api.mockResolvedValueOnce(Response.json({ id: null, status: "done", suggestions: [], message: "Chưa gợi ý thêm được: đã dùng hết 50 lượt gọi model trong 24 giờ." }));
  fireEvent.change(title, { target: { value: "Ôn tích phân" } });
  fireEvent.blur(title);
  expect(await screen.findByText(/đã dùng hết 50 lượt/)).toBeTruthy();
  expect(screen.queryAllByRole("button", { pressed: false })).toHaveLength(0);
});
