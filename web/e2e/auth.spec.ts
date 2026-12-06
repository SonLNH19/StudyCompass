import { expect, test, type Page } from "@playwright/test";
import { checkPage, PASSWORD, register, submit } from "./helpers";

const API = process.env.API_URL ?? "http://127.0.0.1:8099";
const session = async (page: Page) => (await page.context().cookies()).find((c) => c.name === "sc_session");
// Next.js có sẵn một vùng role="alert" để đọc tên trang; chỉ lấy thông báo của ứng dụng.
const alert = (page: Page) => page.locator("main [role=alert]");

test("OTP qua email trên điện thoại", async ({ page }, info) => {
  await page.setViewportSize({ width: 360, height: 800 });
  const email = `${crypto.randomUUID()}@example.com`;
  await page.goto("/register");
  await expect(page.locator("header").getByText("StudyCompass", { exact: true })).toBeVisible();
  await expect(page.locator("header img")).toHaveCount(0);
  await submit(page, "/register", email);
  const otp = page.getByLabel("Mã OTP 6 chữ số");
  await expect(otp).toBeFocused();
  await expect(page.getByRole("button", { name: /Gửi lại sau/ })).toBeDisabled();
  await checkPage(page, info, "xac-nhan-email");
  const inbox = await fetch(`http://127.0.0.1:8096/${encodeURIComponent(email)}`);
  expect(inbox.ok).toBe(true);
  const code = await inbox.text();
  await otp.fill(code === "000000" ? "000001" : "000000");
  await page.getByRole("button", { name: "Xác nhận tài khoản" }).click();
  await expect(alert(page)).toContainText("Mã không đúng");
  expect(await session(page)).toBeUndefined();
  await otp.fill(code);
  await page.getByRole("button", { name: "Xác nhận tài khoản" }).click();
  await expect(page).toHaveURL(/\/muc-tieu$/);
});

test("đăng ký, tải lại, đăng xuất, đăng nhập lại", async ({ page }) => {
  const email = await register(page);
  const cookie = (await session(page))!;
  expect([cookie.httpOnly, cookie.sameSite, cookie.path]).toEqual([true, "Lax", "/"]);
  const visible = await page.evaluate(() => JSON.stringify([{ ...localStorage }, { ...sessionStorage }, document.cookie]));
  expect(visible + (await page.content())).not.toContain(cookie.value);

  await page.reload();
  await expect(page.getByRole("heading", { name: "Mục tiêu" })).toBeVisible();
  const authorized = { headers: { Authorization: `Bearer ${cookie.value}` } };
  expect((await fetch(`${API}/goals`, authorized)).status).toBe(200);

  await page.getByRole("button", { name: "Đăng xuất" }).click();
  await expect(page).toHaveURL(/\/login$/);
  expect(await session(page)).toBeUndefined();
  expect((await fetch(`${API}/goals`, authorized)).status).toBe(401);
  await page.goBack();
  await page.goto("/muc-tieu");
  await expect(page).toHaveURL(/\/login$/);

  await submit(page, "/login", email);
  await expect(page).toHaveURL(/\/muc-tieu$/);
});

test("sai mật khẩu và trùng email", async ({ page }) => {
  const email = await register(page);
  await page.context().clearCookies();
  await submit(page, "/login", email, "sai-mat-khau");
  await expect(alert(page)).toHaveText("Email hoặc mật khẩu không đúng");
  expect(await session(page)).toBeUndefined();
  await submit(page, "/register", email);
  await expect(page.locator("#email-error")).toHaveText("Email đã được đăng ký");
  await expect(page.getByLabel("Email")).toBeFocused();
});

test("mọi mục cần đăng nhập; phiên không hợp lệ quay về đăng nhập", async ({ page, context, baseURL }) => {
  for (const path of ["/", "/muc-tieu", "/tai-lieu", "/lo-trinh", "/lich", "/tien-do"]) {
    await page.goto(path);
    await expect(page, path).toHaveURL(/\/login$/);
  }
  await context.addCookies([{ name: "sc_session", value: "gia-mao", url: baseURL! }]);
  await page.goto("/lich");
  await expect(page).toHaveURL(/\/login$/);
});

test("trang khác không gửi được yêu cầu đăng nhập", async ({ request }) => {
  const response = await request.post("/api/auth/login", {
    data: { email: "an@example.com", password: PASSWORD },
    headers: { Origin: "http://ke-gian.test" },
  });
  expect(response.status()).toBe(403);
});

test("chưa có JavaScript: mật khẩu không lọt vào URL", async ({ browser, baseURL }) => {
  const page = await browser.newPage({ javaScriptEnabled: false, baseURL });
  await page.goto("/login");
  await page.getByLabel("Email").fill("an@example.com");
  await page.getByLabel("Mật khẩu").fill(PASSWORD);
  await page.locator("button[type=submit]").click();
  expect(page.url()).not.toContain(PASSWORD);
  await page.close();
});

for (const { width, scheme } of [
  { width: 320, scheme: "light" },
  { width: 320, scheme: "dark" },
  { width: 768, scheme: "light" },
  { width: 1280, scheme: "light" },
  { width: 1280, scheme: "dark" },
] as const) {
  test(`giao diện ${width}px ${scheme}: AA, không cuộn ngang, đủ năm mục`, async ({ page }, info) => {
    await page.setViewportSize({ width, height: 720 });
    await page.emulateMedia({ colorScheme: scheme, reducedMotion: "reduce" });
    const errors: string[] = [];
    page.on("pageerror", (e) => errors.push(e.message));

    const check = (name: string) => checkPage(page, info, name);

    await submit(page, "/register", "sai", "ngan");
    await check("register-loi");
    await page.goto("/login");
    await check("login");
    await register(page);
    const nav = page.getByRole("navigation", { name: "Điều hướng chính" });
    for (const name of ["Tài liệu", "Lịch học", "Tiến độ", "Mục tiêu"]) {
      const link = nav.getByRole("link", { name });
      expect((await link.boundingBox())!.height).toBeGreaterThanOrEqual(44);
      await link.click();
      await expect(page.getByRole("heading", { name, level: 1 })).toBeVisible();
      await expect(link).toHaveAttribute("aria-current", "page");
    }
    const bottom = width < 768;
    expect((await nav.boundingBox())!.y > 360).toBe(bottom);
    // Đầu trang nằm trên một hàng.
    expect((await page.locator("header").boundingBox())!.height).toBeLessThan(80);
    await check("muc-tieu");
    expect(errors).toEqual([]);
  });
}

test("bàn phím: liên kết bỏ qua, vòng focus 2px, đổi giao diện được giữ lại", async ({ page }) => {
  await register(page);
  await page.goto("/muc-tieu");
  await page.keyboard.press("Tab");
  const skip = page.getByRole("link", { name: "Tới nội dung chính" });
  await expect(skip).toBeFocused();
  await expect(skip).toHaveCSS("outline-width", "2px");
  await page.keyboard.press("Enter");
  await expect(page.locator("#noi-dung")).toBeFocused();

  // Nút tròn: hệ thống → sáng → tối, tên nút nêu chế độ hiện tại và chế độ kế tiếp.
  const toggle = page.getByRole("button", { name: /^Giao diện:/ });
  await expect(toggle).toHaveAccessibleName("Giao diện: Theo hệ thống. Bấm để chuyển sang sáng");
  await toggle.click();
  await expect(page.locator("html")).toHaveClass(/light/);
  await toggle.click();
  await expect(toggle).toHaveAccessibleName("Giao diện: Tối. Bấm để chuyển sang theo hệ thống");
  expect((await toggle.boundingBox())!.height).toBeGreaterThanOrEqual(44);
  await page.reload();
  await expect(page.locator("html")).toHaveClass(/dark/);
  await expect(page.getByRole("button", { name: /^Giao diện: Tối/ })).toBeVisible();
  await expect(page.locator("body")).toHaveCSS("background-color", "rgb(14, 21, 37)");
});
