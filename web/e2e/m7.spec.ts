import { readFileSync } from "node:fs";
import { expect, test, type Locator, type Page } from "@playwright/test";
import { checkPage, register } from "./helpers";
import { A_CONF, A_DEF, CANNED, CONFUSED, DISTINCTION, DOC, Q_A, RIGHT } from "./lesson-fixture";

const API = process.env.API_URL ?? "http://127.0.0.1:8099";
type Attempt = { correct: boolean; mastery_before: number; mastery_after: number; concept_key: string };
type Session = { status: string; date: string; minutes: number; items: { review_id?: string }[] };

/** Chỉ để đối chiếu: mọi thao tác trong bài này đều qua giao diện. */
async function read<T>(page: Page, path: string): Promise<T> {
  const token = (await page.context().cookies()).find((c) => c.name === "sc_session")!.value;
  return (await fetch(API + path, { headers: { Authorization: `Bearer ${token}` } })).json() as Promise<T>;
}
const percent = (share: number) => share.toLocaleString("vi-VN", { style: "percent", maximumFractionDigits: 1 });
const show = (iso: string) => iso.split("-").reverse().join("/");
const today = () => new Date().toLocaleDateString("sv-SE", { timeZone: "Asia/Ho_Chi_Minh" });
const box = (page: Page, title: string) => page.getByRole("heading", { name: title, exact: true }).locator("..");
const mastery = (page: Page) => page.getByRole("region", { name: "Mức nắm vững theo khái niệm" }).getByRole("listitem");

async function dashboard(page: Page, goal: string) {
  await page.goto(`/tien-do?muc-tieu=${goal}`);
  await expect(page.getByRole("heading", { name: "Tổng quan" })).toBeVisible();
}

/** Tự tính từ lịch và các lần trả lời, không qua /progress, rồi so với chữ trên dashboard. */
async function compare(page: Page, goal: string) {
  const attempts = await read<Attempt[]>(page, `/goals/${goal}/attempts`);
  const { sessions } = await read<{ sessions: Session[] }>(page, `/goals/${goal}/schedule`);
  const open = sessions.filter((s) => s.status === "planned" && s.date >= today());
  const minutes = open.reduce((sum, s) => sum + s.minutes, 0);
  await expect(box(page, "Buổi học")).toContainText(`Còn lại${open.length} buổi, ${minutes} phút`);
  await expect(box(page, "Buổi học")).toContainText("Đã họcChưa đo");
  await expect(box(page, "Buổi học")).toContainText(`${show(open[0].date)}, ${open[0].minutes} phút`);
  const correct = attempts.filter((a) => a.correct).length;
  const quiz = box(page, "Điểm quiz quan sát được");
  const step = mastery(page).nth(1);
  if (!attempts.length) {
    await expect(quiz).toContainText("Chưa đủ dữ liệu");
    await expect(step).toContainText("Mức nắm vững ước tính: Chưa đủ dữ liệu");
    await expect(page.getByTestId("bar")).toHaveCount(1); // Chỉ thanh 0/3 bước của lộ trình, số API trả.
  } else {
    await expect(quiz).toContainText(`${correct}/${attempts.length} lần trả lời đúng`);
    const score = ((100 * correct) / attempts.length).toLocaleString("vi-VN", { maximumFractionDigits: 1 });
    await expect(quiz).toContainText(`${score}%`);
    await expect(step).toContainText(`Mức nắm vững ước tính: ${percent(attempts.at(-1)!.mastery_after)}`);
    await expect(step).toContainText(`${correct}/${attempts.length} lần trả lời đúng`);
    await expect(step).toContainText("Đang học");
  }
  await expect(mastery(page).nth(0)).toContainText("Chưa đủ dữ liệu");
  await expect(mastery(page).nth(0)).not.toContainText("%");
  await expect(box(page, "Hoàn thành lộ trình")).toContainText("0/3 bước");
  await expect(page.locator("main")).not.toContainText(/undefined|NaN|null|Invalid Date/);
  return { attempts, open };
}

async function shots(page: Page, info: Parameters<typeof checkPage>[1], name: string) {
  for (const [width, scheme] of [[320, "light"], [320, "dark"], [768, "light"], [1280, "light"], [1280, "dark"]] as const) {
    await page.setViewportSize({ width, height: 800 });
    await page.emulateMedia({ colorScheme: scheme, reducedMotion: "reduce" });
    await checkPage(page, info, `${name}-${width}-${scheme}`);
    // Giá trị không gãy dòng; nút ôn đủ vùng chạm.
    for (const value of await box(page, "Buổi học").locator("dd").all()) expect((await value.boundingBox())!.height).toBeLessThan(32);
    for (const link of await page.getByRole("link", { name: /^Ôn: / }).all()) {
      const size = (await link.boundingBox())!;
      expect(Math.min(size.width, size.height)).toBeGreaterThanOrEqual(44);
    }
  }
  await page.emulateMedia({ colorScheme: "light", reducedMotion: "reduce" });
}

async function answer(page: Page, form: Locator, option: string) {
  await form.getByRole("radio", { name: option }).check();
  await form.getByRole("button", { name: "Trả lời" }).click();
  await expect(page.getByRole("region", { name: /^Kết quả/ })).toBeVisible();
}

test("@co-khoa mốc 7: tài khoản mới đi hết vòng học trên giao diện, dashboard khớp dữ liệu, trích dẫn về file gốc", async ({ page, request, browser, baseURL }, info) => {
  test.setTimeout(300_000);
  await request.post(`${process.env.FAKE_URL}/canned`, { data: CANNED });

  await test.step("tài khoản mới: dashboard chưa có số nào", async () => {
    await register(page);
    await page.goto("/tien-do");
    await expect(page.getByText("Bạn chưa có mục tiêu nào.")).toBeVisible();
  });

  const goal = await test.step("tạo mục tiêu", async () => {
    await page.goto("/muc-tieu/moi", { waitUntil: "networkidle" });
    await page.getByLabel("Mục tiêu của bạn").fill("Hiểu xét nghiệm");
    await page.getByLabel("Chủ đề cần đạt").fill("Độ nhạy\nĐộ đặc hiệu");
    await page.getByLabel("Thứ Ba").check();
    await page.getByLabel("Thứ Bảy").check();
    await page.getByLabel("Số giờ học mỗi tuần").fill("2");
    await page.getByLabel("Deadline").fill("2999-12-31");
    await page.getByLabel("Tự tìm tài liệu trên web cho mục tiêu này").uncheck();
    await page.getByRole("button", { name: "Tạo mục tiêu" }).click();
    await expect(page).toHaveURL(/\/lich\?muc-tieu=/);
    const id = new URL(page.url()).searchParams.get("muc-tieu")!;
    await dashboard(page, id);
    for (const title of ["Hoàn thành lộ trình", "Buổi học", "Điểm quiz quan sát được"]) {
      await expect(box(page, title)).toContainText("Chưa đủ dữ liệu");
      expect(await box(page, title).innerText()).not.toMatch(/\d/);
    }
    await expect(page.getByTestId("bar")).toHaveCount(0);
    await shots(page, info, "chua-co-lo-trinh");
    return id;
  });

  await test.step("tải tài liệu, trích khái niệm từng đoạn", async () => {
    await page.goto("/tai-lieu");
    await page.getByTestId("file-input").setInputFiles({ name: "xet-nghiem.md", mimeType: "text/markdown", buffer: Buffer.from(DOC) });
    await expect(page.locator("li").filter({ hasText: "xet-nghiem.md" })).toContainText("Hoàn tất", { timeout: 60_000 });
    await page.getByRole("link", { name: "xet-nghiem.md", exact: true }).click();
    const list = page.getByRole("region", { name: /^\d+ đoạn$/ }).getByRole("link");
    await expect(list.first()).toBeVisible();
    for (let i = 0; i < (await list.count()); i++) {
      await list.nth(i).click();
      await page.getByRole("button", { name: "Trích khái niệm" }).click();
      await expect(page.getByRole("heading", { name: "Khái niệm trong đoạn" })).toBeVisible({ timeout: 30_000 });
    }
  });

  await test.step("dựng lộ trình, xếp lịch; chưa học thì dashboard ghi Chưa đủ dữ liệu", async () => {
    await page.goto(`/lich?muc-tieu=${goal}`);
    await page.getByRole("button", { name: "Dựng lộ trình" }).click();
    await page.getByRole("button", { name: "Xếp lịch" }).click();
    await expect(page.getByTestId("session").first()).toBeVisible();
    await dashboard(page, goal);
    await compare(page, goal);
    await expect(page.getByText("Không có lượt ôn nào đang chờ.")).toBeVisible();
    await shots(page, info, "chua-hoc");
  });

  await test.step("mở bước học, xem mẹo, trả lời sai", async () => {
    await mastery(page).nth(1).getByRole("link", { name: "2. Độ nhạy" }).click();
    await page.getByRole("button", { name: "Tạo mẹo và quiz" }).click();
    await expect(page.getByRole("region", { name: "Mẹo mở đầu: Ẩn dụ" })).toContainText("lưới", { timeout: 30_000 });
    const form = page.locator("form").filter({ hasText: Q_A });
    await answer(page, form, CONFUSED);
    await expect(form).toContainText(DISTINCTION);
  });

  await test.step("dashboard sau khi sai: lượt ôn có ngày của lịch, lịch sử có lý do, mở được đoạn cần ôn", async () => {
    await dashboard(page, goal);
    const { attempts, open } = await compare(page, goal);
    expect(attempts.map((a) => a.correct)).toEqual([false]);
    const item = page.getByRole("region", { name: "Lượt ôn sắp tới" }).getByRole("listitem");
    await expect(item).toHaveCount(1);
    const reason = "Ôn mẹo phân biệt “Độ nhạy” và “Độ đặc hiệu” vì bạn chọn";
    await expect(item).toContainText(reason);
    const day = open.find((s) => s.items.some((i) => i.review_id))!.date;
    await expect(item).toContainText(show(day));
    const history = page.getByRole("region", { name: "Lịch sử đổi lộ trình" }).getByRole("listitem");
    await expect(history).toHaveCount(2);
    await expect(history.first()).toContainText(reason);
    await expect(history.first()).toContainText("Đang chờ ôn");
    await expect(history.last()).toContainText("Dựng lộ trình lần đầu cho mục tiêu.");
    await shots(page, info, "sau-khi-sai");
  });

  await test.step("ôn từ dashboard", async () => {
    // Bước nền 1 chưa học nên "Bước tiếp theo" là bước 1; lượt ôn của bước 2 mở từ danh sách.
    await expect(page.getByRole("region", { name: "Bước tiếp theo" })).toContainText("Bắt đầu bước 1: Mẫu thử.");
    await page.getByRole("link", { name: "Ôn: Độ nhạy và Độ đặc hiệu" }).click();
    await expect(page.locator("li:focus")).toContainText("Ôn mẹo phân biệt");
    await expect(page.locator("li:focus")).toBeInViewport();
    await page.getByRole("button", { name: /^Đã ôn xong/ }).click();
    await expect(page.getByRole("button", { name: /^Đã ôn xong/ })).toHaveCount(0);
  });

  await test.step("kiểm tra lại: trả lời đúng", async () => {
    await answer(page, page.locator("form").filter({ hasText: Q_A }), RIGHT);
    await expect(page.locator("form").filter({ hasText: Q_A })).toContainText("Đúng.");
  });

  await test.step("đối chiếu dashboard, giữ nguyên khi tải lại; lượt ôn và lịch sử cập nhật", async () => {
    await dashboard(page, goal);
    const { attempts } = await compare(page, goal);
    expect(attempts.map((a) => a.correct)).toEqual([false, true]);
    expect(attempts[1].mastery_before).toBe(attempts[0].mastery_after);
    expect(attempts[1].mastery_after).toBeGreaterThan(attempts[1].mastery_before);
    console.log("mốc 7, mức nắm vững ước tính:", attempts.map((a) => `${a.mastery_before} → ${a.mastery_after}`).join("; "));
    await expect(page.getByText("Không có lượt ôn nào đang chờ.")).toBeVisible();
    const history = page.getByRole("region", { name: "Lịch sử đổi lộ trình" }).getByRole("listitem");
    await expect(history.first()).toContainText("Đã xong lúc");
    const text = await page.locator("main").innerText();
    await page.reload();
    await expect(page.getByRole("heading", { name: "Tổng quan" })).toBeVisible();
    expect(await page.locator("main").innerText()).toBe(text);
    await shots(page, info, "sau-khi-dung");
  });

  await test.step("mở trích dẫn về tài liệu gốc: đúng đoạn, đúng dòng của file đã tải lên", async () => {
    await mastery(page).nth(1).getByRole("link", { name: "2. Độ nhạy" }).click();
    const link = page.getByRole("link", { name: /^Mở đoạn này trong tài liệu: xet-nghiem\.md/ });
    const label = (await link.getAttribute("aria-label"))!;
    await link.click();
    await expect(page).toHaveURL(/\/tai-lieu\/.+\?doan=/);
    const passage = page.getByRole("region", { name: /^Đoạn \d+/ });
    await expect(passage).toContainText(`${A_DEF} ${A_CONF}`);
    const href = (await page.getByRole("link", { name: "Tải file gốc" }).getAttribute("href"))!;
    const [download] = await Promise.all([page.waitForEvent("download"), page.getByRole("link", { name: "Tải file gốc" }).click()]);
    expect(download.suggestedFilename()).toBe("xet-nghiem.md");
    const original = readFileSync(await download.path(), "utf8");
    expect(original).toBe(DOC);
    const line = Number(/dòng (\d+)/.exec(label)![1]);
    expect(original.split("\n")[line - 1]).toBe(`${A_DEF} ${A_CONF}`);
    console.log("mốc 7, trích dẫn:", label);

    // Tài khoản khác không tải được file này.
    const other = await browser.newPage({ baseURL });
    await register(other);
    expect((await other.request.get(href)).status()).toBe(404);
    await other.close();
  });
});
