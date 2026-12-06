import AxeBuilder from "@axe-core/playwright";
import { expect, type Page, type TestInfo } from "@playwright/test";

export const PASSWORD = "mat-khau-thu";
export const newEmail = () => `${crypto.randomUUID()}@example.com`;

export async function submit(page: Page, path: string, email: string, password = PASSWORD) {
  await page.goto(path, { waitUntil: "networkidle" });
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Mật khẩu", { exact: true }).fill(password);
  if (path.startsWith("/register")) await page.getByLabel("Nhập lại mật khẩu").fill(password);
  await page.getByRole("button", { name: path.startsWith("/register") ? "Đăng ký" : "Đăng nhập", exact: true }).click();
}

export async function register(page: Page, email = newEmail()) {
  await submit(page, "/register", email);
  await expect(page.getByLabel("Mã OTP 6 chữ số")).toBeVisible();
  const inbox = await fetch(`http://127.0.0.1:8096/${encodeURIComponent(email)}`);
  expect(inbox.ok).toBe(true);
  await page.getByLabel("Mã OTP 6 chữ số").fill(await inbox.text());
  await page.getByRole("button", { name: "Xác nhận tài khoản" }).click();
  await expect(page).toHaveURL(/\/muc-tieu$/);
  return email;
}

/** axe A/AA, không cuộn ngang, và chụp lại để xem bằng mắt. */
export async function checkPage(page: Page, info: TestInfo, name: string) {
  const axe = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa"]).analyze();
  expect(axe.violations.map((v) => `${name}: ${v.id} ${v.nodes.map((n) => n.target).join(" ")}`)).toEqual([]);
  expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth), name).toBeLessThanOrEqual(0);
  await page.screenshot({ path: info.outputPath(`${name}.png`), fullPage: true });
}
