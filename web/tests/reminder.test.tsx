// @vitest-environment jsdom
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { reminders, StudyReminder } from "@/components/study-reminder";
import type { Dashboard } from "@/lib/api";

const { nav } = vi.hoisted(() => ({ nav: { path: "/muc-tieu" } }));
vi.mock("next/navigation", () => ({ usePathname: () => nav.path }));
vi.mock("@/lib/goal-form", async (original) => ({ ...(await original<typeof import("@/lib/goal-form")>()), today: () => "2027-01-06" }));

const api = vi.fn<typeof fetch>();
beforeEach(() => {
  api.mockReset();
  vi.stubGlobal("fetch", api);
});
afterEach(cleanup);

const goal = (id: string, title: string) => ({
  id, title, topics: ["Logarit"], study_days: [2], minutes_per_week: 60, hours_per_week: 1, deadline: "2027-03-31",
  created_at: "2026-12-01T03:00:00Z", updated_at: "2026-12-01T03:00:00Z",
});
// Chỉ những trường nhắc nhở dùng; phần còn lại của dashboard không liên quan.
const summary = (id: string, title: string, schedule: { next?: string; minutes?: number; past?: number } | null) => ({
  goal: goal(id, title),
  schedule: schedule && {
    next_session: schedule.next ? { id: "b", date: schedule.next, minutes: schedule.minutes ?? 45, status: "planned" } : null,
    sessions: { past: schedule.past ?? 0 },
  },
});
const dashboard = (...goals: ReturnType<typeof summary>[]) => ({ goals, message: null }) as unknown as Dashboard;

test("chỉ nhắc mục tiêu có buổi đã qua chưa hoàn thành hoặc buổi hôm nay chưa xong", () => {
  const data = dashboard(
    summary("g1", "Logarit", { next: "2027-01-06", minutes: 60 }),
    summary("g2", "Tích phân", { next: "2027-01-08", past: 2 }),
    summary("g3", "Đã kịp", { next: "2027-01-08" }),
    summary("g4", "Chưa xếp lịch", null),
    summary("g5", "Xong hết", {}),
  );
  expect(reminders(data, "2027-01-06")).toEqual([
    { goalId: "g1", title: "Logarit", overdue: 0, todayMinutes: 60 },
    { goalId: "g2", title: "Tích phân", overdue: 2, todayMinutes: null },
  ]);
});

test("banner nêu từng mục tiêu và dẫn tới lịch; không có gì thì không hiện", async () => {
  api.mockResolvedValue(Response.json(dashboard(summary("g1", "Logarit", { next: "2027-01-06", minutes: 60, past: 1 }))));
  render(<StudyReminder />);
  const banner = await screen.findByText("Bạn còn buổi học chưa hoàn thành");
  expect(banner.closest("[role=status]")!.textContent).toContain("Logarit: buổi hôm nay (1 tiếng) chưa xong, 1 buổi đã qua chưa hoàn thành.");
  expect(screen.getByRole("link", { name: "Mở lịch học" }).getAttribute("href")).toBe("/lich?muc-tieu=g1");
  expect(api.mock.calls[0][0]).toBe("/api/backend/dashboard");
  cleanup();
  api.mockResolvedValue(Response.json(dashboard(summary("g1", "Logarit", { next: "2027-01-08" }))));
  render(<StudyReminder />);
  await waitFor(() => expect(api).toHaveBeenCalledTimes(2));
  expect(screen.queryByText("Bạn còn buổi học chưa hoàn thành")).toBeNull();
});

test("đổi trang thì đọc lại: vừa làm xong bài cuối ngày là hết nhắc; lỗi tải thì không chặn trang", async () => {
  api.mockResolvedValueOnce(Response.json(dashboard(summary("g1", "Logarit", { next: "2027-01-06" }))));
  const { rerender } = render(<StudyReminder />);
  expect(await screen.findByText("Bạn còn buổi học chưa hoàn thành")).toBeTruthy();
  api.mockResolvedValueOnce(Response.json(dashboard(summary("g1", "Logarit", { next: "2027-01-08" }))));
  nav.path = "/lich";
  rerender(<StudyReminder />);
  await waitFor(() => expect(screen.queryByText("Bạn còn buổi học chưa hoàn thành")).toBeNull());
  expect(api).toHaveBeenCalledTimes(2);
  api.mockResolvedValueOnce(Response.json({ detail: "Cần đăng nhập" }, { status: 401 }));
  nav.path = "/tien-do";
  rerender(<StudyReminder />);
  await waitFor(() => expect(api).toHaveBeenCalledTimes(3));
  expect(screen.queryByRole("alert")).toBeNull();
});
