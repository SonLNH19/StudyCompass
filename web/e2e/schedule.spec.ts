import { expect, test, type APIRequestContext, type Page } from "@playwright/test";
import { checkPage, register } from "./helpers";
import { formatMinutes } from "../lib/format";

const API = process.env.API_URL ?? "http://127.0.0.1:8099";
type Session = { id: string; date: string; week: string; minutes: number; status: string; items: { concept_name: string; minutes: number; citation: string }[] };
type Schedule = {
  sessions: Session[]; weeks: { week: string; minutes: number }[]; minutes_per_week: number; deadline: string;
  deadline_check: { feasible: boolean; shortfall_minutes: number; options: { option: string; minutes_per_week?: number; deadline?: string }[] };
};

const SECTIONS = [
  ["Cấp số cộng", "Cấp số cộng là dãy số có hiệu hai số liên tiếp không đổi.", []],
  ["Cấp số nhân", "Cấp số nhân là dãy số có tỉ số không đổi, nên học cấp số cộng trước cấp số nhân.", ["cấp số cộng"]],
  ["Chuỗi số", "Chuỗi số là tổng vô hạn của một dãy, cần nắm cấp số nhân trước chuỗi số.", ["cấp số nhân"]],
] as const;
const FILLER = Array.from({ length: 100 }, (_, i) => `Bài luyện số ${i} củng cố phần này bằng một ví dụ ngắn.`).join(" ");
const DOC = "# Dãy số\n\n" + SECTIONS.map(([name, text]) => `## ${name}\n\n${text} ${FILLER}`).join("\n\n") + "\n";
const CANNED = Object.fromEntries(
  SECTIONS.map(([name, text, before]) => [text.slice(0, 30), { concepts: [
    { name, aliases: [], defined_here: true, quote: text, prerequisites: before.map((p) => ({ name: p, quote: text })) },
  ] }]),
);
const localDay = (offset = 0) => new Date(Date.now() + offset * 86_400_000).toLocaleDateString("sv-SE", { timeZone: "Asia/Ho_Chi_Minh" });
const show = (iso: string) => iso.split("-").reverse().join("/");

/** Gọi thẳng API bằng phiên của trang, để chuẩn bị dữ liệu và đối chiếu với giao diện. */
async function call(page: Page, method: string, path: string, body?: unknown) {
  const token = (await page.context().cookies()).find((c) => c.name === "sc_session")!.value;
  const form = body instanceof FormData;
  const response = await fetch(API + path, {
    method,
    headers: { Authorization: `Bearer ${token}`, ...(!form && body !== undefined && { "Content-Type": "application/json" }) },
    body: form ? body : body === undefined ? undefined : JSON.stringify(body),
  });
  return { status: response.status, data: await response.json() };
}

async function prepare(page: Page, request: APIRequestContext) {
  await request.post(`${process.env.FAKE_URL}/canned`, { data: CANNED });
  await register(page);
  const form = new FormData();
  form.set("file", new File([DOC], "day-so.md"));
  const { id } = (await call(page, "POST", "/sources", form)).data;
  await expect.poll(async () => (await call(page, "GET", `/sources/${id}`)).data.status, { timeout: 60_000 }).toBe("done");
  for (const chunk of (await call(page, "GET", `/sources/${id}/chunks`)).data.chunks) {
    await call(page, "POST", `/chunks/${chunk.id}/analysis`);
    await expect.poll(async () => (await call(page, "GET", `/chunks/${chunk.id}/analysis`)).data.status, { timeout: 30_000 }).toBe("done");
  }
}

async function newGoal(page: Page, over = {}) {
  const goal = { title: "Nắm dãy số", topics: ["Cấp số cộng", "Chuỗi số"], study_days: [1, 2, 3, 4, 5, 6, 7], hours_per_week: 2, deadline: "2999-12-31", ...over };
  const { id } = (await call(page, "POST", "/goals", goal)).data;
  await call(page, "POST", `/goals/${id}/path`);
  return id as string;
}
const get = async (page: Page, id: string) => (await call(page, "GET", `/goals/${id}/schedule`)).data as Schedule;
const confirm = (page: Page, name: string) => page.getByRole("alertdialog").getByRole("button", { name, exact: true }).click();
const changes = (page: Page) => page.getByRole("region", { name: "Lịch đã được xếp lại" });

test("lộ trình chưa có bước: báo rõ, không có nút xếp lịch; không xem được lịch của người khác", async ({ page, browser, baseURL }) => {
  await register(page);
  await page.goto("/lich");
  await expect(page.getByRole("link", { name: "Tạo mục tiêu" })).toBeVisible();
  const id = await newGoal(page);
  await page.goto("/lich");
  await expect(page.getByText(/Chưa có bước nào/)).toBeVisible();
  await expect(page.getByRole("button", { name: "Xếp lịch" })).toHaveCount(0);
  const other = await browser.newPage({ baseURL });
  await register(other);
  await newGoal(other);
  await other.goto(`/lich?muc-tieu=${id}`);
  await expect(other.getByText("Không tìm thấy mục tiêu này.")).toBeVisible();
  expect((await call(other, "GET", `/goals/${id}/schedule`)).status).toBe(404);
  await other.close();
});

test("@co-khoa xếp lịch: mọi tuần trong ngân sách, số trên màn hình khớp API; lỡ buổi thì xếp lại và hiện thay đổi", async ({ page, request }) => {
  test.setTimeout(150_000);
  await prepare(page, request);
  const id = await newGoal(page);
  await page.goto("/lich");
  await page.getByRole("button", { name: "Xếp lịch" }).click();
  await expect(page.getByRole("heading", { name: /^Tuần / }).first()).toBeVisible();

  const before = await get(page, id);
  expect(before.weeks.length).toBeGreaterThan(1);
  // Mọi tuần hiện liền nhau trên một trang.
  for (const [i, week] of before.weeks.entries()) {
    const section = page.getByRole("region", { name: /^Tuần \d/ }).nth(i);
    await expect(section.getByText(`Tuần ${i + 1}/${before.weeks.length} · đã xếp ${formatMinutes(week.minutes)} trên 2 tiếng`)).toBeVisible();
    expect(week.minutes).toBeLessThanOrEqual(before.minutes_per_week);
    const cards = section.getByTestId("session");
    await expect(cards).toHaveCount(before.sessions.filter((s) => s.week === week.week).length);
    const minutes = await cards.locator("> p:first-child").allTextContents();
    expect(minutes.reduce((sum, text) => sum + parseInt(text), 0)).toBe(week.minutes);
  }
  // Buổi hôm nay chưa làm bài cuối ngày: mọi trang đều nhắc và dẫn tới lịch.
  expect(before.sessions[0].date).toBe(localDay());
  await page.goto("/muc-tieu");
  const reminder = page.getByRole("status").filter({ hasText: "Bạn còn buổi học chưa hoàn thành" });
  await expect(reminder).toContainText(`Nắm dãy số: buổi hôm nay (${formatMinutes(before.sessions[0].minutes)}) chưa xong.`);
  await reminder.getByRole("link", { name: "Mở lịch học" }).click();
  await expect(page).toHaveURL(new RegExp(`/lich\\?muc-tieu=${id}$`));
  await page.goto("/lich");

  // Hủy: không đổi gì. Escape cũng là hủy.
  const first = before.sessions[0];
  const button = page.getByRole("button", { name: /^Lỡ buổi này/ }).first();
  await button.click();
  await page.getByRole("button", { name: "Giữ buổi này" }).click();
  await button.click();
  await page.keyboard.press("Escape");
  await expect(page.getByRole("alertdialog")).toBeHidden();
  await expect(button).toBeFocused();
  expect(await get(page, id)).toEqual(before);

  await button.click();
  const options = (await call(page, "GET", `/sessions/${first.id}/missed`)).data;
  const longer = options.options.find((o: { option: string }) => o.option === "longer");
  await expect(page.getByRole("alertdialog")).toContainText(`mỗi tuần 120 → ${longer.minutes_per_week} phút`);
  await confirm(page, "Tăng thời gian");
  await expect(changes(page).getByRole("heading")).toBeFocused();
  const after = await get(page, id);
  expect(after.sessions.filter((s) => s.status === "missed").map((s) => s.id)).toEqual([first.id]);
  for (const week of after.weeks) expect(week.minutes).toBeLessThanOrEqual(after.minutes_per_week);
  const last = (s: Schedule) => s.sessions.filter((x) => x.status === "planned").at(-1)!.date;
  expect(after.minutes_per_week).toBe(longer.minutes_per_week);
  expect(last(after) <= last(before)).toBe(true);
  await expect(changes(page)).toContainText(`${longer.minutes_per_week} phút`);
  await expect(page.getByRole("region", { name: "Mục tiêu đang xem" })).not.toContainText("2 giờ mỗi tuần");
  await expect(page.getByText("Đã lỡ", { exact: true })).toBeVisible();
  // Mỗi phần việc chỉ có tên khái niệm, mở trang học của bước đó.
  const item = after.sessions[1].items[0];
  await page.getByRole("link", { name: `Vào học: ${item.concept_name}` }).first().click();
  await expect(page.getByRole("heading", { level: 1 })).toContainText(item.concept_name);

  // Buổi đã được đánh dấu lỡ ở nơi khác: hiện lý do và lấy lại lịch mới.
  await page.goto("/lich");
  const stale = (await get(page, id)).sessions.find((s) => s.status === "planned")!;
  const again = page.getByRole("button", { name: /^Lỡ buổi này/ }).first();
  await again.click();
  await expect(page.getByRole("button", { name: "Tăng thời gian" })).toBeVisible();
  expect((await call(page, "POST", `/sessions/${stale.id}/missed`, { option: "longer" })).status).toBe(200);
  await confirm(page, "Tăng thời gian");
  await expect(page.locator("main [role=alert]")).toContainText("đã được đánh dấu lỡ");
  await expect(page.getByText("Đã lỡ", { exact: true })).toHaveCount((await get(page, id)).sessions.filter((s) => s.status === "missed").length);
});

test("@co-khoa lỡ buổi, thêm buổi bù: đúng ngày đã chọn, đúng ngân sách, còn nguyên sau khi tải lại", async ({ page, request }) => {
  test.setTimeout(120_000);
  await prepare(page, request);
  // Học thứ Ba và thứ Bảy nên trong tuần còn ngày trống; bắt đầu từ thứ Hai của một tuần đủ ngày.
  const id = await newGoal(page, { study_days: [2, 6] });
  const before = (await call(page, "POST", `/goals/${id}/schedule`, { start_date: "2030-01-07" })).data as Schedule;
  await page.goto("/lich");
  await page.getByRole("button", { name: /^Lỡ buổi này/ }).first().click();
  const { data } = await call(page, "GET", `/sessions/${before.sessions[0].id}/missed`);
  const days = data.options.find((o: { option: string }) => o.option === "extra").days as { day: string; at_end: boolean; ends_on: string }[];
  const select = page.getByLabel("Ngày bù");
  expect(await select.locator("option").evaluateAll((all) => all.map((o) => (o as HTMLOptionElement).value))).toEqual(days.map((d) => d.day));
  const chosen = days.filter((d) => !d.at_end).at(-1)!;
  await select.selectOption(chosen.day);
  await confirm(page, "Thêm buổi bù");
  await expect(changes(page)).toContainText(`Đã thêm buổi bù`);
  await expect(changes(page)).toContainText(show(chosen.day));

  const after = await get(page, id);
  const makeup = after.sessions.filter((s) => (s as Session & { makeup: boolean }).makeup);
  expect(makeup.map((s) => s.date)).toEqual([chosen.day]);
  expect(after.minutes_per_week).toBe(120);
  for (const week of after.weeks) expect(week.minutes).toBeLessThanOrEqual(120);
  expect(after.sessions.filter((s) => s.status === "planned").at(-1)!.date).toBe(chosen.ends_on);
  await page.reload();
  await expect(page.getByText("Buổi bù", { exact: true })).toBeVisible();
  await expect(page.getByText(/không còn khớp/)).toHaveCount(0);
});

for (const [option, label] of [["scope", "Đổi phạm vi"], ["hours", "Tăng giờ học"], ["deadline", "Lùi deadline"]] as const) {
  test(`@co-khoa quá hạn: ${label} làm lịch kịp deadline`, async ({ page, request }) => {
    test.setTimeout(120_000);
    await prepare(page, request);
    const id = await newGoal(page);
    const full = (await call(page, "POST", `/goals/${id}/schedule`, {})).data as Schedule;
    // Deadline đúng ngày học xong chủ đề đầu: chủ đề đó kịp, chủ đề sau thì không.
    const done = full.sessions.filter((s) => s.items.some((i) => i.concept_name === "Cấp số cộng")).at(-1)!.date;
    await call(page, "PATCH", `/goals/${id}`, { deadline: done });
    await page.goto("/lich");
    const late = await get(page, id);
    const banner = page.getByRole("region", { name: `Không kịp deadline ${show(done)}` });
    await expect(banner).toContainText(`Vượt ${late.deadline_check.shortfall_minutes} phút`);
    expect(late.deadline_check.options.map((o) => o.option)).toEqual(["scope", "hours", "deadline"]);
    await expect(banner.getByRole("button")).toHaveText(["Đổi phạm vi", "Tăng giờ học", "Lùi deadline"]);

    await banner.getByRole("button", { name: label }).click();
    expect(await get(page, id)).toEqual(late);
    await confirm(page, label);
    await expect(changes(page)).toBeVisible();
    await expect(banner).toBeHidden();
    const after = await get(page, id);
    expect(after.deadline_check.feasible).toBe(true);
    for (const week of after.weeks) expect(week.minutes).toBeLessThanOrEqual(after.minutes_per_week);
    const chosen = late.deadline_check.options.find((o) => o.option === option)!;
    const goal = (await call(page, "GET", `/goals/${id}`)).data;
    const summary = page.getByRole("region", { name: "Mục tiêu đang xem" });
    if (option === "scope") {
      expect(goal.topics).toEqual(["Cấp số cộng"]);
      await expect(changes(page)).toContainText("Không còn trong lịch");
      await expect(summary).not.toContainText("Chuỗi số");
    } else if (option === "hours") {
      expect(goal.minutes_per_week).toBe(chosen.minutes_per_week);
      await expect(changes(page)).toContainText(`${chosen.minutes_per_week} phút`);
    } else {
      expect(goal.deadline).toBe(chosen.deadline);
      await expect(summary).toContainText(show(chosen.deadline!));
    }
  });
}

for (const [width, scheme] of [[320, "light"], [320, "dark"], [768, "light"], [1024, "light"], [1280, "light"], [1280, "dark"]] as const) {
  test(`@co-khoa giao diện lịch ${width}px ${scheme}`, async ({ page, request }, info) => {
    test.setTimeout(120_000);
    await page.setViewportSize({ width, height: 800 });
    await page.emulateMedia({ colorScheme: scheme, reducedMotion: "reduce" });
    await prepare(page, request);
    const id = await newGoal(page);
    await page.goto("/lich");
    await checkPage(page, info, "chua-xep");
    await call(page, "POST", `/goals/${id}/schedule`, {});
    await call(page, "PATCH", `/goals/${id}`, { deadline: localDay(1) });
    await page.reload();
    await expect(page.getByRole("region", { name: /Không kịp deadline/ })).toBeVisible();
    // Danh sách theo ngày: ngày nọ dưới ngày kia ở mọi độ rộng.
    const boxes = await page.getByTestId("ngay").evaluateAll((all) => all.map((e) => ({ x: e.getBoundingClientRect().x, y: e.getBoundingClientRect().y })));
    expect(boxes.length).toBeGreaterThan(1);
    expect(boxes[1].x).toBe(boxes[0].x);
    expect(boxes[1].y).toBeGreaterThan(boxes[0].y);
    await checkPage(page, info, "qua-han");
    const button = page.getByRole("button", { name: /^Lỡ buổi này/ }).first();
    expect((await button.boundingBox())!.height).toBeGreaterThanOrEqual(44);
    await button.click();
    await expect(page.getByRole("alertdialog")).toBeVisible();
    await expect(page.getByRole("alertdialog").getByRole("button", { name: "Thêm buổi bù" })).toBeVisible();
    await checkPage(page, info, "xac-nhan");
    // Nút cuối của hộp vẫn tới được trên màn hình thấp.
    await page.setViewportSize({ width, height: 400 });
    await page.getByRole("button", { name: "Giữ buổi này" }).scrollIntoViewIfNeeded();
    await expect(page.getByRole("button", { name: "Giữ buổi này" })).toBeInViewport({ ratio: 1 });
    await page.setViewportSize({ width, height: 800 });
    await confirm(page, "Thêm buổi bù");
    await expect(changes(page)).toBeVisible();
    await checkPage(page, info, "thay-doi");
  });
}
