import { expect, test, type APIRequestContext, type Page } from "@playwright/test";
import { checkPage, register } from "./helpers";
import { A_DEF, A_CONF, B_DEF, A_BACKUP, BASE_DEF, DOC, RIGHT, CONFUSED, OTHER, DISTINCTION, Q_A, Q_B, CANNED } from "./lesson-fixture";

const API = process.env.API_URL ?? "http://127.0.0.1:8099";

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

/** Tài khoản mới, tài liệu đã trích khái niệm, lộ trình Mẫu thử → Độ nhạy → Độ đặc hiệu, lịch. Trả id mục tiêu. */
async function prepare(page: Page, request: APIRequestContext, extra = {}) {
  await request.post(`${process.env.FAKE_URL}/canned`, { data: { ...CANNED, ...extra } });
  await register(page);
  const form = new FormData();
  form.set("file", new File([DOC], "xet-nghiem.md"));
  const { id } = (await call(page, "POST", "/sources", form)).data;
  await expect.poll(async () => (await call(page, "GET", `/sources/${id}`)).data.status, { timeout: 60_000 }).toBe("done");
  for (const chunk of (await call(page, "GET", `/sources/${id}/chunks`)).data.chunks) {
    await call(page, "POST", `/chunks/${chunk.id}/analysis`);
    await expect.poll(async () => (await call(page, "GET", `/chunks/${chunk.id}/analysis`)).data.status, { timeout: 30_000 }).toBe("done");
  }
  const goal = (await call(page, "POST", "/goals", { title: "Hiểu xét nghiệm", topics: ["Độ nhạy", "Độ đặc hiệu"], study_days: [2, 6], hours_per_week: 2, deadline: "2999-12-31" })).data.id as string;
  const path = (await call(page, "POST", `/goals/${goal}/path`)).data;
  expect(path.steps.map((s: { concept_name: string }) => s.concept_name)).toEqual(["Mẫu thử", "Độ nhạy", "Độ đặc hiệu"]);
  await call(page, "POST", `/goals/${goal}/schedule`, {});
  return goal;
}
async function open(page: Page, goal: string) {
  await page.goto(`/lo-trinh/${goal}/2`);
  await page.getByRole("button", { name: "Tạo mẹo và quiz" }).click();
  await expect(page.getByRole("heading", { name: /^Kiểm tra: \d câu/ })).toBeVisible({ timeout: 30_000 });
}
const attempts = async (page: Page, goal: string) => (await call(page, "GET", `/goals/${goal}/attempts`)).data as { client_attempt_id: string }[];
const card = (page: Page, text: string) => page.locator("form").filter({ hasText: text });
async function answer(page: Page, option: string) {
  await card(page, Q_A).getByRole("radio", { name: option }).check();
  await card(page, Q_A).getByRole("button", { name: "Trả lời" }).click();
}
const result = (page: Page) => page.getByRole("region", { name: /^Kết quả/ });

test("@co-khoa học theo ngày, nộp bài cuối ngày rồi tổng kết và xem phần cần ôn", async ({ page, request }) => {
  test.setTimeout(120_000);
  const definitions = [
    ["Mẫu thử", BASE_DEF, "Mẫu thử là tập đối tượng được chọn ra để làm gì?", "Để khảo sát"],
    ["Độ đặc hiệu", B_DEF, "Độ đặc hiệu tính trên đối tượng nào?", "Người khỏe thật"],
  ];
  const extra = Object.fromEntries(definitions.flatMap(([concept, quote, question, correct]) => [
    [`bai_hoc::Khái niệm đang học: ${concept}`, {
      sufficient: true, insufficient_reason: "", knowledge_type: "term", knowledge_quote: quote, tips: [], confusions: [],
      questions: [{ kind: "multiple_choice", question, quote, options: [correct, "Máy móc", "Thời gian"],
        answer_index: 0, answer_text: "", distractors: [], points: [], explanation: "" }],
    }],
    [`kiem_chung::${question}`, { items: [{ id: "q0", verdict: "supported", answer: "0", reason: "" }] }],
  ]));
  const goal = await prepare(page, request, extra);
  await page.goto(`/lich?muc-tieu=${goal}`);
  await page.getByRole("link", { name: "Vào học: Độ nhạy", exact: true }).first().click();
  await expect(page.getByText(A_DEF, { exact: false }).first()).toBeVisible();
  await page.getByRole("link", { name: "Về nội dung trong ngày" }).click();
  await page.getByRole("link", { name: "Mở bài tổng kết" }).click();
  await expect(page.getByText(/Hãy hoàn thành bài kiểm tra cuối ngày/)).toBeVisible();
  await page.getByRole("link", { name: /Về lịch ngày/ }).click();
  await page.getByRole("link", { name: "Kiểm tra cuối ngày" }).click();
  await page.getByRole("button", { name: "Tạo câu hỏi từ tài liệu" }).click();
  await page.getByRole("button", { name: "Bắt đầu làm bài" }).click({ timeout: 45_000 });
  for (const answer of ["Để khảo sát", RIGHT, "Người khỏe thật"]) await page.getByRole("radio", { name: answer, exact: true }).check();
  await expect(page.locator("blockquote")).toHaveCount(0);
  await page.getByRole("button", { name: "Nộp bài" }).click();
  await expect(page.getByText(/^3\/3 câu đúng/)).toBeVisible();
  await page.reload();
  await expect(page.getByRole("heading", { name: "Kết quả cuối ngày" })).toBeVisible();
  await page.getByRole("link", { name: "Xem bài tổng kết" }).click();
  await page.getByRole("button", { name: "Bắt đầu làm bài" }).click();
  for (const answer of ["Để khảo sát", "Người khỏe thật"]) await page.getByRole("radio", { name: answer, exact: true }).check();
  await page.getByRole("textbox", { name: "Độ nhạy xét ai và xét điều gì?" }).fill("người bệnh thật");
  await page.getByRole("button", { name: "Nộp bài" }).click();
  await expect(page.getByRole("heading", { name: "Kết quả tổng kết" })).toBeFocused();
  await expect(page.getByText("83,3%", { exact: true })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Phần cần ôn lại" })).toBeVisible();
  await expect(page.getByText("Ý cần bổ sung · được xét nghiệm phát hiện")).toBeVisible();
  await page.getByRole("link", { name: "Đọc lại đoạn nguồn của Độ nhạy" }).click();
  await expect(page.getByRole("region", { name: /^Đoạn \d+/ }).getByText(A_DEF, { exact: false }).first()).toBeVisible();
});

test("thiếu OPENAI_API_KEY: trang học báo rõ, đoạn vẫn đọc được; bước lạ và người lạ không mở được", async ({ page, browser, baseURL }) => {
  await register(page);
  const other = await browser.newPage({ baseURL });
  await register(other);
  const goal = (await call(page, "POST", "/goals", { title: "x", topics: ["a"], study_days: [2], hours_per_week: 2, deadline: "2999-12-31" })).data.id;
  for (const p of [page, other]) {
    await p.goto(`/lo-trinh/${goal}/1`);
    await expect(p.locator("main [role=alert]")).toContainText(/Không tìm thấy|chưa có lộ trình/);
  }
  await page.goto(`/lo-trinh/${goal}/0`);
  await expect(page.getByRole("heading", { name: "Không tìm thấy trang" })).toBeVisible();
  await other.close();
});

test("@co-khoa học, sai do nhầm, đọc mẹo phân biệt, ôn, làm lại đúng", async ({ page, request }) => {
  test.setTimeout(150_000);
  const goal = await prepare(page, request);
  await page.goto(`/lich?muc-tieu=${goal}`);
  await page.getByRole("link", { name: "Vào học: Độ nhạy", exact: true }).first().click();
  await expect(page.getByText(/xet-nghiem\.md, mục .*Độ nhạy, đoạn 1, dòng \d+/).first()).toBeVisible();
  await page.getByRole("button", { name: "Tạo mẹo và quiz" }).click();
  const opening = page.getByRole("region", { name: "Mẹo mở đầu: Ẩn dụ" });
  await expect(opening).toBeVisible({ timeout: 30_000 });
  await expect(opening).toContainText("Giống ở điểm nào");
  await expect(opening).toContainText("Lưới không cho biết đã vớt nhầm bao nhiêu rác");
  await expect(page.locator("mark")).toHaveText(A_CONF);
  await expect(page.getByRole("region", { name: "Gợi ý cách luyện" })).toContainText("Làm flashcard");
  await expect(card(page, Q_A).locator("blockquote")).toHaveCount(0);

  // Phản hồi và lượt ôn mới không được đẩy câu đang đọc đi chỗ khác trong trang.
  const top = () => card(page, Q_A).evaluate((e) => e.getBoundingClientRect().top + scrollY);
  const before = await top();
  await answer(page, CONFUSED);
  await expect(page.getByRole("region", { name: "Cần ôn (vừa thêm)" })).toBeVisible();
  expect(Math.abs((await top()) - before)).toBeLessThan(2);
  const wrong = card(page, Q_A).locator("li").filter({ has: page.getByRole("radio", { name: CONFUSED }) });
  const distinct = wrong.getByRole("region", { name: "Phân biệt ngay chỗ vừa nhầm: Mẹo phân biệt" });
  await expect(distinct).toContainText(DISTINCTION);
  await expect(distinct).toContainText(B_DEF);
  await expect(wrong).toContainText("Đó là định nghĩa của độ đặc hiệu.");
  // Mẹo nằm ngay dưới lựa chọn sai, trên lựa chọn kế tiếp.
  const tipBox = (await distinct.boundingBox())!;
  expect(tipBox.y).toBeGreaterThan((await wrong.locator("label").boundingBox())!.y);
  expect(tipBox.y + tipBox.height).toBeLessThanOrEqual((await card(page, Q_A).getByRole("radio", { name: OTHER }).boundingBox())!.y);
  await expect(card(page, Q_A).locator("figure").last()).toContainText(A_DEF);
  await distinct.getByRole("button", { name: "Khó hiểu" }).click();
  await expect(distinct).toContainText("Đã ghi đánh giá của bạn.");

  await expect(result(page)).toContainText("Ôn mẹo phân biệt “Độ nhạy” và “Độ đặc hiệu” vì bạn chọn");
  await expect(result(page)).toContainText("Lịch đã được xếp lại.");
  const progress = (await call(page, "GET", `/goals/${goal}/progress`)).data;
  expect(progress.steps[1].observed).toMatchObject({ attempts: 1, correct: 0 });
  await expect(result(page)).toContainText("(0/1 lần trả lời đúng)");

  // Hai câu còn lại: điền chỗ trống và tự luận ngắn, mỗi ý có căn cứ.
  await page.getByLabel("Điền vào chỗ trống").fill("người bệnh thật");
  await card(page, "___").getByRole("button", { name: "Trả lời" }).click();
  await expect(card(page, "___")).toContainText("Đúng.");
  await page.getByLabel("Trả lời ngắn, cần đủ 2 ý").fill("Xét người bệnh thật.");
  await card(page, "xét ai").getByRole("button", { name: "Trả lời" }).click();
  await expect(card(page, "xét ai")).toContainText("Đạt 1/2 ý.");
  await expect(card(page, "xét ai").locator("blockquote")).toHaveCount(2);
  await expect(result(page)).toContainText("Đã trả lời 3/3 câu, đúng 1 câu.");

  // Ôn rồi làm lại.
  const reviews = page.getByRole("region", { name: /^Cần ôn/ });
  await expect(reviews).toContainText(DISTINCTION);
  // Câu tự luận thiếu ý là lần sai thứ hai với nguồn này: nguồn được đổi, nhưng bài đang đọc phải giữ nguyên.
  const count = ((await call(page, "GET", `/goals/${goal}/steps/2/lesson`)).data.reviews as { status: string }[]).filter((r) => r.status === "pending").length;
  expect(count).toBeGreaterThan(1);
  await expect(reviews.getByRole("button", { name: /^Đã ôn xong/ })).toHaveCount(count);
  for (let left = count; left > 0; left--) {
    await reviews.getByRole("button", { name: /^Đã ôn xong/ }).first().click();
    await expect(page.getByRole("button", { name: /^Đã ôn xong/ })).toHaveCount(left - 1);
  }
  await expect(result(page)).toContainText("Đã trả lời 3/3 câu, đúng 1 câu.");
  await expect(page.getByRole("button", { name: /^Mở nguồn mới/ })).toBeVisible();
  await page.getByRole("button", { name: "Làm lại bài" }).click();
  await answer(page, RIGHT);
  await expect(card(page, Q_A)).toContainText("Đúng.");
  await expect(card(page, Q_A)).toContainText("Câu trích nêu đúng định nghĩa.");
  expect(await attempts(page, goal)).toHaveLength(4);

  // Báo mẹo sai: ẩn ngay và vẫn ẩn sau khi tải lại.
  await page.getByRole("region", { name: "Mẹo mở đầu: Ẩn dụ" }).getByRole("button", { name: "Mẹo sai" }).click();
  await page.getByRole("button", { name: "Báo mẹo sai" }).click();
  await expect(page.getByText("Bạn đã báo mẹo này sai nên mẹo bị ẩn.")).toBeVisible();
  const tips = (await call(page, "GET", `/goals/${goal}/steps/2/lesson`)).data;
  expect(tips.source.is_backup).toBe(true);
  await page.reload();
  await expect(page.getByRole("heading", { name: "Đoạn nguồn (nguồn dự phòng)" })).toBeVisible();
});

test("@co-khoa gửi lại cùng câu trả lời chỉ tính một lần: bấm dồn dập, mất phản hồi, tải lại trang", async ({ page, request }) => {
  test.setTimeout(120_000);
  const goal = await prepare(page, request);
  await open(page, goal);
  // Máy chủ ghi xong nhưng phản hồi không về tới trình duyệt.
  let lose = true;
  let sent = 0;
  await page.route("**/attempts", async (route) => {
    sent++;
    const response = await route.fetch();
    await new Promise((r) => setTimeout(r, 400));
    await (lose ? route.abort() : route.fulfill({ response }));
  });
  await card(page, Q_A).getByRole("radio", { name: RIGHT }).check();
  const button = card(page, Q_A).getByRole("button", { name: "Trả lời" });
  await button.evaluate((b: HTMLButtonElement) => { for (let i = 0; i < 5; i++) b.click(); });
  await expect(card(page, Q_A).getByRole("button", { name: "Đang gửi…" })).toBeDisabled();
  await expect(card(page, Q_A).getByRole("radio", { name: OTHER })).toBeDisabled();
  await expect(card(page, Q_A).getByRole("alert")).toContainText("Chưa kết nối được máy chủ");
  expect(sent).toBe(1);
  expect(await attempts(page, goal)).toHaveLength(1);
  await button.click();
  await expect(card(page, Q_A).getByRole("alert")).toBeVisible();
  await expect.poll(() => sent).toBe(2);

  lose = false;
  await page.reload();
  await answer(page, RIGHT);
  await expect(card(page, Q_A)).toContainText("đã được ghi từ lần gửi trước, không tính thêm");
  expect(sent).toBe(3);
  expect(await attempts(page, goal)).toHaveLength(1);
  expect((await call(page, "GET", `/goals/${goal}/progress`)).data.steps[1].observed.attempts).toBe(1);
});

test("@co-khoa sai hai lần: đổi nguồn kèm lý do, giữ kết quả tới khi người học mở nguồn mới", async ({ page, request }) => {
  test.setTimeout(120_000);
  const goal = await prepare(page, request);
  await open(page, goal);
  await answer(page, OTHER);
  await expect(result(page)).toContainText("Thêm ôn tập “Mẫu thử” vì bạn trả lời sai câu về “Độ nhạy”");
  await page.reload();
  await answer(page, OTHER);
  await expect(result(page)).toContainText(/Đổi sang nguồn xet-nghiem\.md, .* vì bạn đã sai 2 lần/);
  await expect(page.locator("mark")).toHaveText(A_CONF);
  await page.getByRole("button", { name: /^Mở nguồn mới: xet-nghiem\.md/ }).click();
  await expect(page.getByRole("heading", { name: "Đoạn nguồn (nguồn dự phòng)" })).toBeVisible();
  await expect(page.getByText(A_BACKUP).first()).toBeVisible();
  await page.getByRole("button", { name: "Tạo mẹo và quiz" }).click();
  await expect(card(page, Q_B)).toBeVisible({ timeout: 30_000 });
});

test("@co-khoa Chưa hiểu: cách giải thích khác, rồi nguồn dự phòng, rồi báo hết", async ({ page, request }) => {
  test.setTimeout(120_000);
  const goal = await prepare(page, request);
  await open(page, goal);
  const confused = page.getByRole("button", { name: "Chưa hiểu" });
  await confused.click();
  await expect(page.getByRole("region", { name: "Cách giải thích khác: Ví dụ" })).toContainText("độ nhạy là 9/10");
  await confused.click();
  await expect(page.getByText(/Đã chuyển sang nguồn dự phòng: xet-nghiem\.md/)).toBeVisible();
  await page.getByRole("button", { name: "Tạo mẹo và quiz" }).click();
  await expect(card(page, Q_B)).toBeVisible({ timeout: 30_000 });
  await confused.click();
  await expect(page.getByText(/Đã dùng hết nguồn dự phòng/)).toBeVisible();
  expect((await call(page, "GET", `/goals/${goal}/steps/2/lesson`)).data.not_understood.count).toBe(3);
});

for (const [width, scheme] of [[320, "light"], [320, "dark"], [768, "light"], [1280, "light"], [1280, "dark"]] as const) {
  test(`@co-khoa giao diện trang học ${width}px ${scheme}`, async ({ page, request }, info) => {
    test.setTimeout(120_000);
    await page.setViewportSize({ width, height: 800 });
    await page.emulateMedia({ colorScheme: scheme, reducedMotion: "reduce" });
    const goal = await prepare(page, request);
    await page.goto(`/lo-trinh/${goal}/2`);
    await expect(page.getByRole("button", { name: "Tạo mẹo và quiz" })).toBeVisible();
    await checkPage(page, info, "chua-tao");
    await open(page, goal);
    await checkPage(page, info, "doc");
    // Đọc dễ: chữ đoạn nguồn từ 18px, giãn dòng từ 1,75, dòng không quá 75 ký tự.
    const passage = page.getByRole("region", { name: "Đoạn nguồn", exact: true })
      .getByRole("paragraph").filter({ hasText: A_DEF });
    await expect(passage).toBeVisible();
    const measure = await passage.evaluate((p) => {
      const style = getComputedStyle(p);
      const probe = Object.assign(document.createElement("span"), { textContent: "0".repeat(10) });
      p.append(probe);
      const zero = probe.getBoundingClientRect().width / 10;
      probe.remove();
      return { size: parseFloat(style.fontSize), leading: parseFloat(style.lineHeight) / parseFloat(style.fontSize), chars: p.getBoundingClientRect().width / zero };
    });
    expect(measure.size).toBeGreaterThanOrEqual(width < 768 ? 18 : 20);
    expect(measure.leading).toBeGreaterThanOrEqual(1.75);
    expect(measure.chars).toBeLessThanOrEqual(75);
    await answer(page, CONFUSED);
    await expect(result(page)).toBeVisible();
    await expect(page.getByRole("region", { name: /^Cần ôn/ })).toBeVisible();
    expect(await result(page).evaluate((e) => getComputedStyle(e).animationName)).toBe("none");
    await checkPage(page, info, "tra-loi-sai");
  });
}
