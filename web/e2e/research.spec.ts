import { expect, test } from "@playwright/test";
import { checkPage, register } from "./helpers";

// Trang web giả nằm ở máy chủ OpenAI giả; bộ tải trang đi tới đó như với trang thật (xem tests/fake_openai).
const WEB = "http://fake-openai:8080/web";
const TITLE = "Hiểu logarit qua tài liệu trên web";
const LOG = "Logarit cơ số a của b là số mũ cần đặt lên a để được b, đọc trên trang web thử.";
const PRE = "Muốn hiểu logarit cần nắm lũy thừa trước, theo trang web thử.";
const POW = "Lũy thừa bậc n của a là tích của n thừa số a, theo trang web thử.";
const page = (title: string, text: string) => ({
  body: `<html><body><nav><p>Menu</p></nav><main><h1>${title}</h1><p>${text}</p></main></body></html>`,
});
const concept = (name: string, quote: string, prerequisites: { name: string; quote: string }[] = []) => ({
  name, aliases: [], defined_here: true, quote, prerequisites,
});

test("@co-khoa tự research: tạo mục tiêu, lộ trình từ trang web, trang bị bỏ có lý do, loại nguồn", async ({ page: p, request }, info) => {
  test.setTimeout(150_000);
  await request.post(`${process.env.FAKE_URL}/pages`, {
    data: { "/web/e2e-logarit": page("Logarit", `${LOG} ${PRE}`), "/web/e2e-luy-thua": page("Lũy thừa", POW) },
  });
  await request.post(`${process.env.FAKE_URL}/canned`, {
    data: {
      [`nguon_web::${TITLE}`]: { sources: [
        { url: `${WEB}/e2e-logarit`, title: "Logarit", topic: "Logarit", reason: "" },
        { url: `${WEB}/e2e-luy-thua`, title: "Lũy thừa", topic: "", reason: "" },
        { url: "http://169.254.169.254/latest/meta-data/", title: "", topic: "", reason: "" },
      ] },
      "khai_niem::đọc trên trang web thử": { concepts: [concept("Logarit", LOG, [{ name: "Lũy thừa", quote: PRE }])] },
      "khai_niem::Lũy thừa bậc n của a là tích của n thừa số a, theo": { concepts: [concept("Lũy thừa", POW)] },
    },
  });
  await register(p);
  await p.goto("/muc-tieu/moi", { waitUntil: "networkidle" });
  await p.getByLabel("Mục tiêu của bạn").fill(TITLE);
  await p.getByLabel("Chủ đề cần đạt").fill("Logarit");
  await p.getByLabel("Thứ Hai").check();
  await p.getByLabel("Số giờ học mỗi tuần").fill("2");
  await p.getByLabel("Deadline").fill("2999-03-31");
  await expect(p.getByLabel("Tự tìm tài liệu trên web cho mục tiêu này")).toBeChecked();
  await p.getByRole("button", { name: "Tạo mục tiêu" }).click();

  // Đang tự tìm tài liệu: mở màn Tài liệu của mục tiêu để theo dõi.
  await expect(p).toHaveURL(/\/tai-lieu\?muc-tieu=/);
  const goal = new URL(p.url()).searchParams.get("muc-tieu");
  const panel = p.getByRole("region", { name: "Tài liệu tìm trên web" });
  await expect(panel.getByRole("link", { name: "Logarit", exact: true })).toBeVisible({ timeout: 90_000 });
  // Research xong thì lộ trình đã được dựng, không cần bấm gì: bản đồ dẫn chứng bằng trang web.
  const map = p.getByRole("region", { name: /Bản đồ kiến thức, / });
  await expect(map.getByRole("link")).toHaveText([/1\. Lũy thừa/, /2\. Logarit/]);
  await expect(p.getByRole("region", { name: "Bản đồ kiến thức", exact: true })).toContainText("Logarit (fake-openai), mục Logarit, đoạn 1");
  await expect(panel.getByRole("link", { name: /Trang gốc: fake-openai/ }).first()).toHaveAttribute("href", `${WEB}/e2e-logarit`);
  await panel.getByText("1 trang bị bỏ").click();
  await expect(panel).toContainText("http://169.254.169.254/latest/meta-data/: địa chỉ nội bộ hoặc không công khai");
  for (const [width, scheme] of [[1280, "light"], [1280, "dark"], [320, "light"]] as const) {
    await p.setViewportSize({ width, height: 720 });
    await p.emulateMedia({ colorScheme: scheme, reducedMotion: "reduce" });
    await checkPage(p, info, `research-${width}-${scheme}`);
  }

  await p.setViewportSize({ width: 1280, height: 720 });
  await p.goto("/tai-lieu");
  const row = p.locator("li").filter({ hasText: "Lũy thừa (fake-openai).html" });
  await expect(row).toContainText("Tìm trên web");
  // Link trang gốc và nút loại nguồn nằm hai dòng riêng, không dính nhau.
  const link = (await row.getByRole("link", { name: /Trang gốc/ }).boundingBox())!;
  expect((await row.getByRole("button", { name: /^Loại / }).boundingBox())!.y).toBeGreaterThanOrEqual(link.y + link.height);
  await checkPage(p, info, "tai-lieu-web");
  await row.getByRole("button", { name: "Loại Lũy thừa (fake-openai).html" }).click();
  await p.getByRole("button", { name: "Loại nguồn" }).click();
  await expect(row).toHaveCount(0);
  // Màn Lịch học báo lộ trình đã cũ.
  await p.goto(`/lich?muc-tieu=${goal}`);
  await expect(p.getByText(/Một số đoạn nguồn đã đổi/)).toBeVisible();
});
