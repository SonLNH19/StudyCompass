import { expect, test, type Page } from "@playwright/test";
import { checkPage, register } from "./helpers";

const GOAL = { title: "Nắm vững logarit", topics: ["Logarit"], study_days: [2, 6], hours_per_week: 2, deadline: "2999-03-31" };
const EXP = "Hàm số mũ là hàm số có dạng lũy thừa với số mũ thay đổi.";
const LOG = "Logarit đảo ngược hàm số mũ nên cần học hàm số mũ trước.";
const DER = "Đạo hàm của logarit dùng giới hạn, cần biết logarit và giới hạn trước.";
const LOOP = "Có ý kiến cho rằng hàm số mũ chỉ rõ khi đã học logarit.";
const INT = "Tích phân là phép toán ngược của đạo hàm.";
const DOC = ["# Giải tích", "## Hàm số mũ", EXP, "## Logarit", LOG, "## Đạo hàm của logarit", DER, "## Ghi chú", LOOP, "## Tích phân", INT].join("\n\n");

const concept = (name: string, quote: string, prerequisites: string[] = [], defined_here = true) => ({
  name, aliases: [], defined_here, quote, prerequisites: prerequisites.map((p) => ({ name: p, quote })),
});
const CANNED = {
  [EXP]: { concepts: [concept("Hàm số mũ", EXP)] },
  [LOG]: { concepts: [concept("Logarit", LOG, ["hàm số mũ"])] },
  [DER]: { concepts: [concept("Đạo hàm của logarit", DER, ["logarit", "giới hạn"])] },
  [LOOP]: { concepts: [concept("Hàm số mũ", LOOP, ["logarit"], false)] },
};

/** Gọi API bằng chính phiên của trang, như giao diện làm. */
const backend = (page: Page, method: string, path: string, body?: unknown) =>
  page.evaluate(
    async ([m, p, b]) => {
      const init: RequestInit = { method: m };
      if (b !== undefined) Object.assign(init, { body: JSON.stringify(b), headers: { "Content-Type": "application/json" } });
      const response = await fetch(`/api/backend${p}`, init);
      return { status: response.status, data: await response.json() };
    },
    [method, path, body] as [string, string, unknown],
  );

async function upload(page: Page) {
  await page.goto("/tai-lieu");
  await page.getByTestId("file-input").setInputFiles({ name: "giai-tich.md", mimeType: "text/markdown", buffer: Buffer.from(DOC) });
  const row = page.locator("li").filter({ hasText: "giai-tich.md" });
  await expect(row).toContainText("Hoàn tất", { timeout: 60_000 });
  const href = (await row.getByRole("link").getAttribute("href"))!;
  return (await backend(page, "GET", `/sources/${href.split("/").at(-1)}/chunks`)).data.chunks as { id: string; text: string }[];
}

async function analyzed(page: Page) {
  const chunks = await upload(page);
  for (const { id, text } of chunks) {
    if (text.includes(INT)) continue;
    await backend(page, "POST", `/chunks/${id}/analysis`);
    await expect
      .poll(async () => (await backend(page, "GET", `/chunks/${id}/analysis`)).data.status, { timeout: 30_000 })
      .toBe("done");
  }
  return chunks;
}

async function fillGoal(page: Page, topics: string) {
  await page.getByLabel("Mục tiêu của bạn").fill("Nắm vững đạo hàm của logarit trước kỳ thi");
  await page.getByLabel("Chủ đề cần đạt").fill(topics);
  await page.getByLabel("Thứ Ba").check();
  await page.getByLabel("Thứ Bảy").check();
  await page.getByLabel("Số giờ học mỗi tuần").fill("1.5");
  await page.getByLabel("Deadline").fill("2999-03-31");
  // Bài này kiểm lộ trình từ tài liệu tải lên; tự research có bài riêng (research.spec.ts).
  await page.getByLabel("Tự tìm tài liệu trên web cho mục tiêu này").uncheck();
  await page.getByRole("button", { name: "Tạo mục tiêu" }).click();
}

test("mục tiêu mới: kiểm tra trên form khớp với API thật", async ({ page }) => {
  await register(page);
  const now = new Date().toLocaleDateString("sv-SE", { timeZone: "Asia/Ho_Chi_Minh" });
  const yesterday = new Date(Date.now() - 86_400_000).toLocaleDateString("sv-SE", { timeZone: "Asia/Ho_Chi_Minh" });
  for (const [over, status] of [
    [{ title: "x".repeat(500) }, 201], [{ title: "x".repeat(501) }, 422], [{ title: "  " }, 422], [{ title: "a\0b" }, 422],
    [{ topics: Array(30).fill("a") }, 201], [{ topics: Array(31).fill("a") }, 422], [{ topics: [] }, 422],
    [{ topics: ["x".repeat(120)] }, 201], [{ topics: ["x".repeat(121)] }, 422], [{ topics: ["a\0b"] }, 422],
    [{ study_days: [] }, 422], [{ study_days: [1, 2, 3, 4, 5, 6, 7] }, 201],
    [{ hours_per_week: 0 }, 422], [{ hours_per_week: 0.016 }, 422], [{ hours_per_week: 1 / 60 }, 201],
    [{ hours_per_week: 168 }, 201], [{ hours_per_week: 168.1 }, 422],
    [{ deadline: now }, 201], [{ deadline: yesterday }, 422],
  ] as const) {
    const result = await backend(page, "POST", "/goals", { ...GOAL, ...over });
    expect(result.status, JSON.stringify(over).slice(0, 60)).toBe(status);
  }
});

test("mục tiêu mới: lỗi cạnh ô, tạo xong mở lịch học; chưa có đoạn nào thì nêu phần thiếu", async ({ page }) => {
  test.setTimeout(90_000);
  await register(page);
  await expect(page.getByText("Bạn chưa có mục tiêu nào.")).toBeVisible();
  await upload(page);
  await page.goto("/muc-tieu/moi", { waitUntil: "networkidle" });
  await page.getByRole("button", { name: "Tạo mục tiêu" }).click();
  await expect(page.locator("main [role=alert]")).toHaveCount(5);
  await expect(page.getByLabel("Mục tiêu của bạn")).toBeFocused();

  await fillGoal(page, "Tích phân");
  await expect(page).toHaveURL(/\/lich\?muc-tieu=/);
  await page.getByRole("button", { name: "Dựng lộ trình" }).click();
  await expect(page.getByText(/Chưa có bước nào/)).toBeVisible();
  // Không phải ngõ cụt: chọn lại chủ đề ngay tại Lịch học.
  await expect(page.getByLabel("Chủ đề cần đạt")).toHaveValue("Tích phân");
  await expect(page.getByRole("button", { name: "Lưu chủ đề và dựng lại lộ trình" })).toBeVisible();
  // Phần còn thiếu nằm ở màn Tài liệu.
  await page.getByRole("link", { name: "Xem tài liệu còn thiếu" }).click();
  await expect(page).toHaveURL(/\/tai-lieu\?muc-tieu=.+#con-thieu$/);
  await expect(page.getByRole("heading", { name: "Tài liệu còn thiếu" })).toBeFocused();
  await expect(page.getByRole("heading", { name: "Tích phân", level: 3 })).toBeVisible();
  // Đoạn chưa trích có nhắc tới phần thiếu: mở được ngay đoạn đó.
  await page.getByRole("region", { name: "Tài liệu còn thiếu" }).getByRole("link", { name: /giai-tich\.md, mục .*Tích phân/ }).first().click();
  await expect(page.getByRole("button", { name: "Trích khái niệm" })).toBeVisible();

  await page.goto("/muc-tieu");
  await expect(page.getByText("Nắm vững đạo hàm của logarit trước kỳ thi")).toBeVisible();
  await expect(page.getByText("Thứ Ba, Thứ Bảy; 1,5 giờ mỗi tuần")).toBeVisible();
});

test("lộ trình của người khác không mở được", async ({ page, browser, baseURL }) => {
  await register(page);
  const { data } = await backend(page, "POST", "/goals", GOAL);
  const other = await browser.newPage({ baseURL });
  await register(other);
  await backend(other, "POST", "/goals", GOAL);
  await other.goto(`/lich?muc-tieu=${data.id}`);
  await expect(other.getByText("Không tìm thấy mục tiêu này.")).toBeVisible();
  for (const method of ["GET", "POST"])
    expect((await backend(other, method, `/goals/${data.id}/path`)).status).toBe(404);
  await other.close();
});

test("@co-khoa từ mục tiêu tới lộ trình: đồ thị, thứ tự, mở đúng đoạn, phần còn thiếu", async ({ page, request }) => {
  test.setTimeout(150_000);
  const calls = async () => (await (await request.get(`${process.env.FAKE_URL}/calls`)).json()).count;
  await request.post(`${process.env.FAKE_URL}/canned`, { data: CANNED });
  await register(page);
  await analyzed(page);
  await page.goto("/muc-tieu/moi", { waitUntil: "networkidle" });
  // Nhập xong mục tiêu: gợi ý là khái niệm đã trích, đủ khớp nên không gọi model.
  let before = await calls();
  await page.getByLabel("Mục tiêu của bạn").fill("Nắm vững đạo hàm của logarit trước kỳ thi");
  await page.getByLabel("Chủ đề cần đạt").focus();
  const hints = page.getByRole("region", { name: "Gợi ý chủ đề" });
  await expect(hints.getByRole("button")).toHaveText(["Đạo hàm của logarit", "Hàm số mũ", "Logarit"]);
  await hints.getByRole("button", { name: "Logarit", exact: true }).click();
  await expect(page.getByLabel("Chủ đề cần đạt")).toHaveValue("Logarit");
  await expect(hints.getByRole("button", { name: "Logarit", exact: true })).toHaveAttribute("aria-pressed", "true");
  expect(await calls()).toBe(before);
  await fillGoal(page, "Đạo hàm của logarit\nTích phân");
  before = await calls();
  await page.getByRole("button", { name: "Dựng lộ trình" }).click();

  // Lịch học theo ngày, đúng thứ tự tiên quyết; không có phần tài liệu.
  await page.getByRole("button", { name: "Xếp lịch" }).click();
  const days = page.getByTestId("ngay");
  await expect(days.first()).toBeVisible();
  const order = (await days.getByTestId("session").locator("ol > li p.font-medium").allTextContents()).filter((n, i, all) => all.indexOf(n) === i);
  expect(order).toEqual(["Hàm số mũ", "Logarit", "Đạo hàm của logarit"]);
  await expect(page.getByRole("heading", { name: "Tài liệu còn thiếu" })).toHaveCount(0);
  await expect(page.getByText(/giai-tich\.md/)).toHaveCount(0);
  expect(await calls()).toBe(before); // dựng lộ trình và xếp lịch không gọi model
  const url = page.url();
  await days.first().getByRole("link", { name: /^Vào học: Hàm số mũ/ }).first().click();
  await expect(page).toHaveURL(/\/lo-trinh\/.+\/1\?ngay=/);
  await page.goto(url);
  await page.getByRole("link", { name: "Còn thiếu tài liệu cho 2 phần" }).click();
  await expect(page.getByRole("heading", { name: "Tài liệu còn thiếu" })).toBeFocused();

  const id = new URL(url).searchParams.get("muc-tieu");
  const map = page.getByRole("region", { name: /Bản đồ kiến thức, / });
  const tops = await map.getByRole("link").evaluateAll((all) => all.map((e) => e.getBoundingClientRect().top));
  expect(tops).toEqual([...tops].sort((a, b) => a - b));
  // Số trên bản đồ là đúng số API trả.
  const { data } = await backend(page, "GET", `/goals/${id}/path`);
  const edges = data.graph.edges as { from: string; to: string; from_name: string; to_name: string; confidence: number }[];
  expect(edges.map((e) => `${e.from_name} → ${e.to_name}`).sort()).toEqual(["Hàm số mũ → Logarit", "Logarit → Đạo hàm của logarit"]);
  const drawn = await map.locator("polyline").evaluateAll((all) => all.map((e) => e.getAttribute("data-edge")));
  expect(drawn.sort()).toEqual(edges.map((e) => `${e.from}→${e.to}`).sort());
  for (const e of edges) await expect(map).toContainText(e.confidence.toFixed(2).replace(".", ","));
  await expect(page.getByText(/Lý do: bỏ để phá chu trình/)).toBeVisible();

  const missing = page.getByRole("region", { name: "Tài liệu còn thiếu" });
  await expect(missing.getByRole("heading", { level: 3 })).toHaveText(["Tích phân", "giới hạn"]);
  await expect(missing.locator("blockquote")).toHaveText(`“${DER}”`);
  await missing.getByRole("link", { name: "Tải thêm tài liệu" }).click();
  await expect(page.getByRole("region", { name: "Tải tài liệu lên" })).toBeInViewport();

  // Mỗi khái niệm trên bản đồ mở đúng bài học, bài học mở đúng đoạn nguồn.
  for (const [position, text] of [[1, EXP], [2, LOG], [3, DER]] as const) {
    await map.getByRole("link", { name: new RegExp(`^${position}\\. `) }).click();
    await expect(page).toHaveURL(new RegExp(`/lo-trinh/${id}/${position}$`));
    // Bài học hiện nguyên văn đoạn của khái niệm này, kèm vị trí.
    await expect(page.getByText(text, { exact: false }).first()).toBeVisible();
    await expect(page.getByText(/giai-tich\.md, mục .*đoạn 1, dòng \d+/).first()).toBeVisible();
    await page.goBack();
  }
});

for (const [width, scheme] of [[320, "light"], [320, "dark"], [768, "light"], [1280, "light"], [1280, "dark"]] as const) {
  test(`@co-khoa giao diện mục tiêu, lộ trình ${width}px ${scheme}`, async ({ page, request }, info) => {
    test.setTimeout(150_000);
    await page.setViewportSize({ width, height: 720 });
    await page.emulateMedia({ colorScheme: scheme, reducedMotion: "reduce" });
    await request.post(`${process.env.FAKE_URL}/canned`, { data: CANNED });
    await register(page);
    await analyzed(page);
    await page.goto("/lo-trinh"); // link cũ chuyển sang Lịch học
    await expect(page).toHaveURL(/\/lich$/);
    await expect(page.getByRole("link", { name: "Tạo mục tiêu" })).toBeVisible();
    await checkPage(page, info, "lich-hoc-rong");
    await page.goto("/muc-tieu/moi", { waitUntil: "networkidle" });
    await page.getByRole("button", { name: "Tạo mục tiêu" }).click();
    await checkPage(page, info, "form-loi");
    await fillGoal(page, "Đạo hàm của logarit\nTích phân");
    await page.getByRole("button", { name: "Dựng lộ trình" }).click();
    await page.getByRole("button", { name: "Xếp lịch" }).click();
    await expect(page.getByTestId("ngay").first()).toBeVisible();
    await checkPage(page, info, "lich-hoc");
    await page.getByRole("link", { name: "Còn thiếu tài liệu cho 2 phần" }).click();
    await page.locator("details").first().locator("summary").click();
    await checkPage(page, info, "tai-lieu-muc-tieu");
    // Bàn phím: vùng bản đồ và nút trong nó nhận được focus, có vòng focus.
    const map = page.getByRole("region", { name: /Bản đồ kiến thức, / });
    await map.focus();
    await page.keyboard.press("Tab");
    const first = map.getByRole("link").first();
    await expect(first).toBeFocused();
    await expect(first).toHaveCSS("outline-width", "2px");
    await page.goto("/muc-tieu");
    await expect(page.getByRole("link", { name: /^Xem lịch học/ })).toBeVisible();
    await checkPage(page, info, "muc-tieu");
  });
}
