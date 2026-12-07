import { readFileSync } from "node:fs";
import { expect, test, type Page } from "@playwright/test";
import { checkPage, register } from "./helpers";

const sample = (name: string) => `../samples/${name}`;
const pick = (page: Page, files: string | string[]) => page.getByTestId("file-input").setInputFiles(files);
const row = (page: Page, name: string) => page.locator("li").filter({ has: page.getByRole("link", { name, exact: true }) });
const ANALYSIS = /\/analysis$/;

async function library(page: Page) {
  await register(page);
  await page.goto("/tai-lieu");
  await expect(page.getByText("Bạn chưa có tài liệu nào.")).toBeVisible();
}

async function openChunk(page: Page, file: string, text: string) {
  await pick(page, sample(file));
  await expect(row(page, file)).toContainText("Hoàn tất", { timeout: 60_000 });
  await page.getByRole("link", { name: file, exact: true }).click();
  await page.getByRole("link").filter({ hasText: text }).first().click();
}

test("tải mọi định dạng, trạng thái tự cập nhật, vị trí đúng định dạng", async ({ page }) => {
  test.setTimeout(150_000);
  await library(page);
  const files = ["hai-muc.md", "hai-muc.pdf", "hai-muc.docx", "hai-muc.pptx", "hai-muc.png"];
  await pick(page, files.map(sample));
  for (const name of files) await expect(row(page, name)).toContainText("Hoàn tất", { timeout: 90_000 });
  for (const [name, places] of [
    ["hai-muc.md", [/mục .*Logarit, đoạn \d+, dòng \d+/]],
    ["hai-muc.pdf", [/hai-muc\.pdf, trang 2/]],
    ["hai-muc.docx", [/mục .*Logarit, đoạn 1/]],
    ["hai-muc.pptx", [/slide 2/, /Tiêu đề slide: /]],
    ["hai-muc.png", [/khối chữ \d+/, /Ô chữ: trái \d+, trên \d+, rộng \d+, cao \d+ px/, /Nhận dạng chữ \d+\/100/]],
  ] as const) {
    await page.goto("/tai-lieu");
    await page.getByRole("link", { name, exact: true }).click();
    await page.getByRole("link").filter({ hasText: "Logarit cơ số a" }).first().click();
    const detail = page.getByRole("region", { name: /^Đoạn \d+/ });
    await expect(detail.getByRole("heading", { level: 2 })).toBeFocused();
    for (const place of places) await expect(detail.getByText(place).first(), `${name} ${place}`).toBeVisible();
    await expect(detail).not.toContainText(/undefined|null|NaN/);
  }
});

test("kéo thả file bằng sự kiện thật của trình duyệt", async ({ page }) => {
  await library(page);
  const content = readFileSync(sample("hai-muc.md"), "utf8");
  const transfer = await page.evaluateHandle((text) => {
    const data = new DataTransfer();
    data.items.add(new File([text], "keo-tha.md"));
    data.items.add(new File(["x"], "sai.exe"));
    return data;
  }, content);
  await page.getByTestId("dropzone").dispatchEvent("drop", { dataTransfer: transfer });
  await expect(row(page, "keo-tha.md")).toContainText("Hoàn tất", { timeout: 60_000 });
  await expect(page.locator("main [role=alert]")).toContainText("sai.exe: Chỉ nhận file .md");
});

test("file đọc lỗi: lý do từ API, xử lý lại; tài khoản khác không mở được", async ({ page, browser, baseURL }) => {
  await library(page);
  await pick(page, sample("trang-quet.pdf"));
  await expect(row(page, "trang-quet.pdf").getByRole("alert")).toContainText("lớp chữ", { timeout: 60_000 });
  await row(page, "trang-quet.pdf").getByRole("button", { name: "Xử lý lại" }).click();
  await expect(row(page, "trang-quet.pdf")).toContainText("Lỗi", { timeout: 60_000 });
  const url = await page.getByRole("link", { name: "trang-quet.pdf" }).getAttribute("href");

  const other = await browser.newPage({ baseURL });
  await register(other);
  await other.goto(url!);
  await expect(other.locator("main [role=alert]")).toHaveText("Không tìm thấy nguồn");
  await other.goto("/tai-lieu");
  await expect(other.getByText("Bạn chưa có tài liệu nào.")).toBeVisible();
  await other.close();
});

test("file đúng 20 MB đi qua web tới API; lớn hơn bị chặn ở trình duyệt", async ({ page }) => {
  test.setTimeout(90_000);
  await library(page);
  const max = 20 * 1024 * 1024;
  const put = (name: string, size: number) =>
    page.evaluate(([fileName, bytes]) => {
      const data = new DataTransfer();
      data.items.add(new File([new Uint8Array(bytes as number)], fileName as string));
      const input = document.querySelector<HTMLInputElement>("[data-testid=file-input]")!;
      input.files = data.files;
      input.dispatchEvent(new Event("change", { bubbles: true }));
    }, [name, size] as const);
  await put("vua-du.pdf", max);
  await expect(row(page, "vua-du.pdf")).toBeVisible({ timeout: 60_000 });
  await put("qua-lon.pdf", max + 1);
  await expect(page.getByText("qua-lon.pdf: File vượt quá 20 MB.")).toBeVisible();
});

test("skeleton khi đang tải; API lỗi thì báo và thử lại được", async ({ page }) => {
  await register(page);
  let release!: () => void;
  const gate = new Promise<void>((resolve) => (release = resolve));
  let broken = true;
  await page.route("**/api/backend/sources", async (route) => {
    await gate;
    await (broken ? route.fulfill({ status: 502, json: { detail: "Chưa kết nối được máy chủ." } }) : route.continue());
  });
  await page.goto("/tai-lieu");
  await expect(page.locator("[data-slot=skeleton]").first()).toBeVisible();
  release();
  await expect(page.locator("main [role=alert]")).toContainText("Chưa kết nối được máy chủ.");
  broken = false;
  await page.getByRole("button", { name: "Thử lại" }).click();
  await expect(page.getByText("Bạn chưa có tài liệu nào.")).toBeVisible();
});

test("thiếu OPENAI_API_KEY: báo rõ, đoạn vẫn đọc được", async ({ page }) => {
  test.setTimeout(90_000);
  await library(page);
  await openChunk(page, "hai-muc.md", "Logarit cơ số a");
  await page.getByRole("button", { name: "Trích khái niệm" }).click();
  await expect(page.locator("main [role=alert]")).toContainText("chưa cấu hình OPENAI_API_KEY", { timeout: 30_000 });
  await expect(page.getByRole("button", { name: "Thử trích lại" })).toBeVisible();
});

test("@co-khoa trích khái niệm cạnh câu trích; tải lại không gọi thêm; hết hạn mức OpenAI", async ({ page, request }) => {
  test.setTimeout(120_000);
  const fake = process.env.FAKE_URL!;
  const calls = async () => (await (await request.get(`${fake}/calls`)).json()).count;
  const quote = "Logarit cơ số a của b là số mũ";
  await request.post(`${fake}/canned`, {
    data: { "Logarit cơ số a của b": { concepts: [
      { name: "Logarit", aliases: [], defined_here: true, quote, prerequisites: [] },
      { name: "Bịa", aliases: [], defined_here: true, quote: "Câu này không có trong đoạn.", prerequisites: [] },
    ] } },
  });
  await library(page);
  await openChunk(page, "hai-muc.md", "Logarit cơ số a");
  const before = await calls();
  await page.getByRole("button", { name: "Trích khái niệm" }).click();
  const concept = page.locator("li").filter({ has: page.getByRole("heading", { name: "Logarit", level: 4 }) });
  await expect(concept.locator("blockquote")).toHaveText(`“${quote}”`, { timeout: 30_000 });
  await expect(concept.locator("figcaption")).toContainText(/hai-muc\.md, mục .*Logarit, đoạn/);
  await expect(page.locator("mark")).toHaveText(quote);
  await page.getByText("1 đề xuất của model bị loại").click();
  await expect(page.getByText(/Bịa: câu trích không có nguyên văn/)).toBeVisible();
  expect(await calls()).toBe(before + 1);
  await page.reload();
  await expect(concept).toBeVisible();
  await expect(page.getByRole("button", { name: /rích/ })).toHaveCount(0);
  expect(await calls()).toBe(before + 1);

  await page.getByRole("link", { name: "Tất cả tài liệu" }).click();
  await request.post(`${fake}/mode`, { data: { quota: true } });
  try {
    await openChunk(page, "hai-muc.docx", "Logarit cơ số a");
    await page.getByRole("button", { name: "Trích khái niệm" }).click();
    await expect(page.locator("main [role=alert]")).toContainText("OpenAI đã hết hạn mức", { timeout: 30_000 });
  } finally {
    await request.post(`${fake}/mode`, { data: { quota: false } });
  }
});

for (const [width, scheme] of [[320, "light"], [320, "dark"], [768, "light"], [1280, "light"], [1280, "dark"]] as const) {
  test(`@co-khoa giao diện tài liệu ${width}px ${scheme}`, async ({ page }, info) => {
    test.setTimeout(120_000);
    await page.setViewportSize({ width, height: 720 });
    await page.emulateMedia({ colorScheme: scheme, reducedMotion: "reduce" });
    await library(page);
    await checkPage(page, info, "rong");
    await pick(page, [sample("trang-quet.pdf"), sample("hai-muc.png")]);
    await expect(row(page, "trang-quet.pdf").getByRole("alert")).toBeVisible({ timeout: 60_000 });
    await expect(row(page, "hai-muc.png")).toContainText("Hoàn tất", { timeout: 60_000 });
    await checkPage(page, info, "danh-sach");
    await openChunk(page, "hai-muc.md", "Logarit cơ số a");
    await page.getByRole("button", { name: "Trích khái niệm" }).click();
    await expect(page.locator("blockquote").first()).toBeVisible({ timeout: 30_000 });
    await checkPage(page, info, "khai-niem");
    if (width < 1024) {
      await page.getByRole("link", { name: "Danh sách đoạn" }).click();
      await expect(page.getByRole("heading", { name: /^\d+ đoạn$/ })).toBeVisible();
      await page.goBack();
      await expect(page.getByRole("heading", { name: /^Đoạn \d+\// })).toBeVisible();
    }
  });
}

test("@het-luot hết hạn mức ngày: hiện đúng lý do của API", async ({ page }) => {
  test.setTimeout(120_000);
  await library(page);
  for (const [file, expected] of [["hai-muc.md", null], ["hai-muc.docx", "Đã dùng hết 1 lượt gọi model trong 24 giờ"]] as const) {
    await openChunk(page, file, "Logarit cơ số a");
    const post = page.waitForResponse((r) => ANALYSIS.test(r.url()) && r.request().method() === "POST");
    await page.getByRole("button", { name: "Trích khái niệm" }).click();
    expect((await post).status()).toBe(expected ? 429 : 202);
    if (expected) await expect(page.locator("main [role=alert]")).toContainText(expected);
    else await expect(page.getByRole("heading", { name: "Khái niệm trong đoạn" })).toBeVisible({ timeout: 30_000 });
    await page.getByRole("link", { name: "Tất cả tài liệu" }).click();
  }
});
