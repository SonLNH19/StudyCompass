// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { LessonScreen } from "@/components/lesson/lesson-screen";
import type { Attempt, LessonView, Question, Review, Tip } from "@/lib/api";
import { attemptBody, settleAttempt } from "@/lib/attempts";

const api = vi.fn<typeof fetch>();
const json = (data: unknown, status = 200) => Promise.resolve(Response.json(data, { status }));
const posts = (end: string) =>
  api.mock.calls.filter(([url, i]) => i?.method === "POST" && String(url).endsWith(end)).map(([, i]) => (i?.body ? JSON.parse(String(i.body)) : undefined));

beforeEach(() => {
  api.mockReset();
  sessionStorage.clear();
  vi.stubGlobal("fetch", api);
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

const TEXT = "𝑥 Độ chính xác là tỉ lệ đúng. Nhiều người nhầm với độ phủ.";
const at = (text: string) => {
  const start = [...TEXT.slice(0, TEXT.indexOf(text))].length;
  return { text, start, end: start + [...text].length };
};
const tip = (over: Partial<Tip> = {}): Tip => ({
  id: "t1", role: "opening", kind: "analogy", text: "Giống mẻ lưới.", quote: at("Độ chính xác là tỉ lệ đúng"), citation: "bai.md, đoạn 1", my_feedback: null,
  limits: { holds: "Chỉ xét cái đã kéo lên.", breaks: "Không biết cá dưới nước.", note: "Theo tài liệu." }, ...over,
});
const distinction = tip({
  id: "t2", role: "distinction", kind: "distinction", text: "Một bên hỏi báo đúng, một bên hỏi tìm ra.", limits: undefined,
  other_concept: { key: "do phu", name: "Độ phủ", chunk_id: "c2", quote: { text: "Độ phủ là tỉ lệ tìm ra", start: 0, end: 5 }, citation: "bai.md, đoạn 2" },
});
const OPTIONS = ["Tỉ lệ đúng", "Tỉ lệ tìm ra", "Số mẫu"];
const question = (over: Partial<Question> = {}): Question => ({ id: "q1", position: 1, kind: "multiple_choice", question: "Độ chính xác là gì?", options: OPTIONS, points: null, ...over });
const FILL = question({ id: "q2", position: 2, kind: "fill_blank", question: "Độ chính xác là ___.", options: [] });
const SHORT = question({ id: "q3", position: 3, kind: "short_answer", question: "Nêu hai ý.", options: [], points: 2 });

const view = (over: Partial<LessonView> = {}): LessonView => ({
  goal_id: "g1", path_id: "p1", position: 2, concept: { key: "k", name: "Độ chính xác", aliases: ["precision"] }, is_target: true, reason: "Khái niệm trong mục tiêu.",
  source: { chunk_id: "c1", source_id: "s1", filename: "bai.md", location: { heading_path: ["A"], paragraph: 1 }, citation: "bai.md, mục A, đoạn 1", text: TEXT,
    is_backup: false, backup_sources_left: 1 },
  lesson: { id: "l1", status: "done", error: null, model: "m", prompt_version: "v", requested_at: "2026-12-01T03:00:00Z", finished_at: null, usage: null },
  opening_tip: tip(), alternative_tip: null,
  practice: [{ knowledge_type: "term", label: "Thuật ngữ cần thuộc", method: "Làm flashcard.", why: "Nhớ lâu hơn.", quote: null }],
  highlights: [{ ...at("Nhiều người nhầm với độ phủ."), label: "Hay nhầm với Độ phủ", tip_id: "t2" }],
  formula_examples: [],
  distinctions: [distinction], quiz: { status: "ready", message: null, questions: [question()] }, rejected: [], hidden_tips: [], reviews: [],
  not_understood: { count: 0, last_action: null }, ...over,
});
const pending = (status: LessonView["quiz"]["status"], message: string | null = null): Partial<LessonView> => ({
  opening_tip: null, practice: [], highlights: [], formula_examples: [], distinctions: [], lesson: null, quiz: { status, message, questions: [] },
});
const attempt = (correct: boolean, over: Partial<Attempt> = {}, result: Partial<Attempt["result"]> = {}): Attempt => ({
  attempt_id: "a1", client_attempt_id: "k1", duplicate: false, goal_id: "g1", position: 2, question_id: "q1", concept: { key: "k", name: "Độ chính xác" },
  result: { kind: "multiple_choice", correct, score: correct ? 1 : 0, correct_answer: OPTIONS[0], explanation: "Vì câu trích nói vậy.", explanation_verified: true,
    quote: at("Độ chính xác là tỉ lệ đúng"), citation: "bai.md, mục A, đoạn 1", misconception: null, tip: null, message: correct ? "Đúng." : "Chưa đúng. Xem lại câu trích.", ...result },
  mastery: { estimated_before: 0.3, estimated_after: correct ? 0.65 : 0.12, label: correct ? "Đang tiến bộ" : "Chưa vững", mastered: false, note: "Ước tính BKT." },
  observed: { attempts: 3, correct: 2, accuracy_percent: 66.7, note: "Điểm quan sát." },
  decision: { action: correct ? "more_practice" : "review_tip", message: correct ? "Đúng, nhưng chưa tới 95%." : "Ôn mẹo." },
  next_action: { action: "study", position: 2, message: "Làm tiếp bước 2: Độ chính xác." }, adjustments: [], schedule_recomputed: false, ...over,
});
const REVIEW = { kind: "review_tip", concept_name: "Độ chính xác và Độ phủ", minutes: 10, reason: "Ôn mẹo phân biệt vì bạn chọn “Tỉ lệ tìm ra”." };
const CONFUSED = attempt(false, { adjustments: [REVIEW], schedule_recomputed: true, next_action: { action: "review", position: 2, review_id: "r1", message: "Ôn: Độ chính xác và Độ phủ." } },
  { misconception: { option_index: 1, option: OPTIONS[1], confused_with: "Độ phủ", why_wrong: "Đó là độ phủ." }, tip: distinction, message: "Chưa đúng: lựa chọn này là của “Độ phủ”." });
const waiting: Review = { id: "r1", kind: "review_tip", status: "pending", concept_name: "Độ chính xác và Độ phủ", minutes: 10, reason: REVIEW.reason,
  source: { chunk_id: "c1", source_id: "s1", citation: "bai.md, mục A, đoạn 1" }, tip: distinction };

/** Máy chủ giả: GET trả trang học hiện tại; POST theo phần cuối đường dẫn. */
function serve(current: LessonView, answers: Record<string, (body: unknown) => Promise<Response>> = {}) {
  const server = { current };
  api.mockImplementation((url, init) => {
    if (init?.method !== "POST") return json(server.current);
    const end = Object.keys(answers).find((e) => String(url).endsWith(e));
    return end ? answers[end](init.body ? JSON.parse(String(init.body)) : undefined) : json({ detail: "không có" }, 404);
  });
  return server;
}
const show = () => render(<LessonScreen goalId="g1" position={2} />);
const choose = async (option: string) => fireEvent.click(await screen.findByRole("radio", { name: new RegExp(`^${option}`) }));
const send = () => fireEvent.click(screen.getByRole("button", { name: "Trả lời" }));

test("thứ tự trang: mẹo mở đầu, đoạn nguồn kèm vị trí, cách luyện, Chưa hiểu, quiz", async () => {
  serve(view());
  const { container } = show();
  expect(screen.getByText("Đang tải trang học…")).toBeTruthy();
  await screen.findByRole("heading", { level: 1, name: "2. Độ chính xác" });
  const text = container.textContent!;
  const order = ["Mẹo mở đầu", "Đoạn nguồn", "Gợi ý cách luyện", "Chưa hiểu", "Kiểm tra: 1 câu"].map((t) => text.indexOf(t));
  expect(order).toEqual([...order].sort((a, b) => a - b));
  expect(Math.min(...order)).toBeGreaterThan(-1);
  expect(screen.getByText("bai.md, mục A, đoạn 1")).toBeTruthy();
  expect(screen.getByRole("link", { name: /^Mở đoạn này trong tài liệu/ }).getAttribute("href")).toBe("/tai-lieu/s1?doan=c1");
  expect([...container.querySelectorAll("mark")].map((m) => m.textContent)).toEqual(["Nhiều người nhầm với độ phủ."]);
  expect(within(screen.getByRole("list", { name: "Chỗ hay nhầm" })).getByText(/Hay nhầm với Độ phủ/)).toBeTruthy();
  for (const t of ["Thuật ngữ cần thuộc", "Làm flashcard.", "Nhớ lâu hơn."]) expect(screen.getByText(t)).toBeTruthy();
});

test("ẩn dụ: điểm tương đồng và giới hạn; câu ghi nhớ: từng thành phần theo thứ tự", async () => {
  serve(view({ alternative_tip: tip({ id: "t3", kind: "mnemonic", limits: undefined, mnemonic: [{ cue: "B", term: "báo" }, { cue: "Đ", term: "đúng" }] }) }));
  show();
  const opening = await screen.findByRole("region", { name: "Mẹo mở đầu: Ẩn dụ" });
  expect(within(opening).getByText("Giống ở điểm nào").nextSibling?.textContent).toBe("Chỉ xét cái đã kéo lên.");
  expect(within(opening).getByText("Giới hạn: khác ở điểm nào").nextSibling?.textContent).toBe("Không biết cá dưới nước.");
  expect(within(opening).getByText("“Độ chính xác là tỉ lệ đúng”")).toBeTruthy();
  const other = screen.getByRole("region", { name: "Cách giải thích khác: Câu ghi nhớ" });
  expect(within(other).getAllByRole("listitem").map((l) => l.textContent)).toEqual(["B gợi nhớ báo", "Đ gợi nhớ đúng"]);
});

test.each([
  [view({ opening_tip: null }), /chưa có mẹo mở đầu nào qua được kiểm chứng/],
  [view({ opening_tip: null, hidden_tips: [{ id: "t1", message: "x" }] }), /Mẹo bạn báo sai đã được ẩn/],
])("không có mẹo mở đầu thì nói rõ", async (v, text) => {
  serve(v);
  show();
  expect(await screen.findByText(text)).toBeTruthy();
});

test("đánh giá mẹo: khó hiểu thì giữ, báo sai phải xác nhận rồi ẩn; lỗi thì báo", async () => {
  let fail = false;
  serve(view(), { "/feedback": () => (fail ? json({ detail: "Không ghi được" }, 502) : json({})) });
  show();
  const card = within(await screen.findByRole("region", { name: "Mẹo mở đầu: Ẩn dụ" }));
  fireEvent.click(card.getByRole("button", { name: "Khó hiểu" }));
  await card.findByText("Đã ghi đánh giá của bạn.");
  expect(card.getByRole("button", { name: "Khó hiểu" }).getAttribute("aria-pressed")).toBe("true");
  expect(card.getByText("Giống mẻ lưới.")).toBeTruthy();
  fail = true;
  fireEvent.click(card.getByRole("button", { name: "Mẹo này giúp mình" }));
  expect((await card.findByRole("alert")).textContent).toBe("Không ghi được");
  expect(card.getByRole("button", { name: "Khó hiểu" }).getAttribute("aria-pressed")).toBe("true");
  fail = false;
  fireEvent.click(card.getByRole("button", { name: "Mẹo sai" }));
  fireEvent.click(within(await screen.findByRole("alertdialog")).getByRole("button", { name: "Báo mẹo sai" }));
  expect(await screen.findByText("Bạn đã báo mẹo này sai nên mẹo bị ẩn.")).toBeTruthy();
  expect(screen.queryByText("Giống mẻ lưới.")).toBeNull();
  expect(posts("/tips/t1/feedback")).toEqual([{ rating: "confusing" }, { rating: "helpful" }, { rating: "wrong" }]);
});

test("câu trích không hiện trước khi trả lời; trả lời xong mới hiện làm căn cứ", async () => {
  serve(view({ opening_tip: null }), { "/attempts": () => json(attempt(true), 201) });
  const { container } = show();
  await choose("Tỉ lệ đúng");
  expect(container.querySelector("blockquote")).toBeNull();
  send();
  await waitFor(() => expect(document.activeElement?.textContent).toBe("Đúng."));
  const form = container.querySelector("form")!;
  expect(form.querySelector("blockquote")?.textContent).toBe("“Độ chính xác là tỉ lệ đúng”");
  expect(within(form).getByText("Vì câu trích nói vậy.")).toBeTruthy();
  expect(within(form).getByText("Đáp án đúng")).toBeTruthy();
  expect(screen.queryByRole("button", { name: "Trả lời" })).toBeNull();
  expect(posts("/attempts")).toEqual([{ question_id: "q1", choice: 0, client_attempt_id: expect.any(String) }]);
});

test("chọn sai do nhầm: mẹo phân biệt nằm ngay dưới lựa chọn sai, báo được mẹo khó hiểu", async () => {
  serve(view({ opening_tip: null }), { "/attempts": () => json(CONFUSED, 201), "/feedback": () => json({}) });
  show();
  await choose("Tỉ lệ tìm ra");
  send();
  const card = await screen.findByRole("region", { name: "Phân biệt ngay chỗ vừa nhầm: Mẹo phân biệt" });
  const item = card.closest("li")!;
  expect(within(item).getByRole("radio", { name: /^Tỉ lệ tìm ra/ })).toBeTruthy();
  expect(within(item).getAllByRole("radio")).toHaveLength(1);
  expect(within(item).getByText("Bạn đã chọn")).toBeTruthy();
  expect(within(item).getByText("Đó là độ phủ.")).toBeTruthy();
  expect(within(card).getByText("“Độ phủ là tỉ lệ tìm ra”")).toBeTruthy();
  expect(within(card).getByText("bai.md, đoạn 2")).toBeTruthy();
  await waitFor(() => expect(document.activeElement?.textContent).toContain("lựa chọn này là của “Độ phủ”"));
  fireEvent.click(within(card).getByRole("button", { name: "Khó hiểu" }));
  await waitFor(() => expect(posts("/tips/t2/feedback")).toEqual([{ rating: "confusing" }]));
});

test("sai mà không do nhầm khái niệm: không gắn mẹo bừa; lời giải chưa kiểm chứng không hiện", async () => {
  serve(view(), { "/attempts": () => json(attempt(false, {}, { explanation_verified: false, explanation: "Căn cứ trong tài liệu: x" }), 201) });
  show();
  await choose("Số mẫu");
  send();
  expect(await screen.findByText("Chưa đúng. Xem lại câu trích.")).toBeTruthy();
  expect(screen.queryByRole("region", { name: /Phân biệt ngay/ })).toBeNull();
  expect(screen.queryByText(/Căn cứ trong tài liệu: x/)).toBeNull();
});

test("điền chỗ trống và tự luận ngắn: đáp án, ý đạt, ý thiếu đều kèm căn cứ", async () => {
  const point = (name: string) => ({ point: name, quote: at("tỉ lệ đúng"), chunk_id: "c1", citation: "bai.md, mục A, đoạn 1", open: "/chunks/c1" });
  serve(view({ quiz: { status: "ready", message: null, questions: [FILL, SHORT] } }), {
    "/attempts": (body) => (body as { question_id: string }).question_id === "q2"
      ? json(attempt(false, { question_id: "q2" }, { kind: "fill_blank", correct_answer: "tỉ lệ đúng" }), 201)
      : json(attempt(false, { question_id: "q3" }, { kind: "short_answer", message: "Đạt 1/2 ý.", points_met: [point("ý một")], points_missing: [point("ý hai")] }), 201),
  });
  const { container } = show();
  fireEvent.change(await screen.findByLabelText("Điền vào chỗ trống"), { target: { value: "  sai  " } });
  fireEvent.click(screen.getAllByRole("button", { name: "Trả lời" })[0]);
  const [fill, short] = [...container.querySelectorAll("form")];
  expect((await within(fill).findByText("tỉ lệ đúng")).tagName).toBe("STRONG");
  fireEvent.change(screen.getByLabelText("Trả lời ngắn, cần đủ 2 ý"), { target: { value: "câu trả lời" } });
  fireEvent.click(screen.getByRole("button", { name: "Trả lời" }));
  expect(await within(short).findByText("Đạt 1/2 ý.")).toBeTruthy();
  expect(within(short).getByText("Ý đã đạt").parentElement?.textContent).toContain("ý một");
  expect(within(short).getByText("Ý còn thiếu").parentElement?.textContent).toContain("ý hai");
  expect(short.querySelectorAll("blockquote")).toHaveLength(2);
  expect(posts("/attempts").map((b) => b.answer)).toEqual(["sai", "câu trả lời"]);
});

test("chưa chọn hoặc chỉ gõ khoảng trắng: báo tại câu, không gửi", async () => {
  serve(view({ quiz: { status: "ready", message: null, questions: [question(), FILL] } }));
  show();
  await screen.findByRole("heading", { name: "Kiểm tra: 2 câu" });
  fireEvent.click(screen.getAllByRole("button", { name: "Trả lời" })[0]);
  expect((await screen.findByRole("alert")).textContent).toBe("Hãy chọn một đáp án.");
  fireEvent.change(screen.getByLabelText("Điền vào chỗ trống"), { target: { value: "   " } });
  fireEvent.click(screen.getAllByRole("button", { name: "Trả lời" })[1]);
  expect(await screen.findByText("Hãy nhập câu trả lời.")).toBeTruthy();
  expect(posts("/attempts")).toEqual([]);
});

test("đang gửi: khóa nút và đáp án; bấm dồn dập chỉ gửi một lần", async () => {
  let finish!: (r: Response) => void;
  serve(view(), { "/attempts": () => new Promise((resolve) => (finish = resolve)) });
  const { container } = show();
  await choose("Tỉ lệ đúng");
  const form = container.querySelector("form")!;
  act(() => {
    fireEvent.submit(form);
    fireEvent.submit(form);
    fireEvent.submit(form);
  });
  const button = screen.getByRole("button", { name: "Đang gửi…" }) as HTMLButtonElement;
  expect(button.disabled).toBe(true);
  for (const radio of screen.getAllByRole("radio")) expect((radio as HTMLInputElement).disabled).toBe(true);
  fireEvent.submit(form);
  expect(posts("/attempts")).toHaveLength(1);
  finish(Response.json(attempt(true), { status: 201 }));
  await screen.findByText("Đúng.");
  fireEvent.submit(form);
  expect(posts("/attempts")).toHaveLength(1);
});

test("mất mạng rồi gửi lại cùng câu trả lời: dùng đúng khóa cũ, kể cả sau khi tải lại trang", async () => {
  let online = false;
  serve(view(), { "/attempts": () => (online ? json(attempt(true, { duplicate: true })) : Promise.reject(new TypeError("mất mạng"))) });
  show();
  await choose("Tỉ lệ đúng");
  send();
  expect((await screen.findByRole("alert")).textContent).toMatch(/Chưa kết nối được máy chủ/);
  await waitFor(() => expect(document.activeElement).toBe(screen.getByRole("button", { name: "Trả lời" })));
  send();
  await waitFor(() => expect(posts("/attempts")).toHaveLength(2));
  cleanup();
  online = true;
  show();
  await choose("Tỉ lệ đúng");
  send();
  expect(await screen.findByText(/đã được ghi từ lần gửi trước, không tính thêm/)).toBeTruthy();
  const keys = posts("/attempts").map((b) => b.client_attempt_id);
  expect(keys).toHaveLength(3);
  expect(new Set(keys).size).toBe(1);
});

test("khóa gửi: câu trả lời khác dùng khóa khác; đã rõ kết quả thì lần sau dùng khóa mới; chặn lưu trữ vẫn gửi được", () => {
  const first = attemptBody({ question_id: "q1", choice: 0 });
  expect(attemptBody({ question_id: "q1", choice: 0 })).toEqual(first);
  expect(attemptBody({ question_id: "q2", choice: 0 }).client_attempt_id).not.toBe(first.client_attempt_id);
  const other = attemptBody({ question_id: "q1", choice: 1 });
  expect(other.client_attempt_id).not.toBe(first.client_attempt_id);
  settleAttempt("q1");
  expect(attemptBody({ question_id: "q1", choice: 1 }).client_attempt_id).not.toBe(other.client_attempt_id);
  sessionStorage.setItem("sc_attempt_q1", "{hỏng");
  expect(attemptBody({ question_id: "q1", choice: 0 }).choice).toBe(0);
  vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => { throw new Error("chặn"); });
  expect(attemptBody({ question_id: "q9", choice: 2 }).client_attempt_id).toBeTruthy();
});

test.each([[422, 2], [409, 2], [502, 1]])("máy chủ trả %i: gửi lại dùng %i khóa khác nhau", async (status, distinct) => {
  serve(view(), { "/attempts": () => json({ detail: "Lý do" }, status) });
  show();
  await choose("Tỉ lệ đúng");
  send();
  expect((await screen.findByRole("alert")).textContent).toBe("Lý do");
  send();
  await waitFor(() => expect(posts("/attempts")).toHaveLength(2));
  expect(new Set(posts("/attempts").map((b) => b.client_attempt_id)).size).toBe(distinct);
});

test("kết quả: điểm, mức nắm vững, lý do đổi lộ trình, lịch, bước tiếp theo; ôn ngay dẫn tới lượt ôn vừa thêm", async () => {
  const server = serve(view(), { "/attempts": () => { server.current = view({ reviews: [waiting] }); return json(CONFUSED, 201); } });
  show();
  await choose("Tỉ lệ tìm ra");
  send();
  const result = await screen.findByRole("region", { name: "Kết quả bài" });
  for (const text of ["Đã trả lời 1/1 câu, đúng 0 câu.", "Mức nắm vững “Độ chính xác” (ước tính): 30% → 12%, chưa vững.",
    "Điểm quan sát được: 66,7% (2/3 lần trả lời đúng).", `${REVIEW.reason} (10 phút)`, "Lịch đã được xếp lại.", "Ôn: Độ chính xác và Độ phủ."])
    expect(result.textContent).toContain(text);
  expect(within(result).getByRole("link", { name: "Xem lịch" }).getAttribute("href")).toBe("/lich?muc-tieu=g1");
  const go = within(result).getByRole("link", { name: "Ôn ngay" });
  await waitFor(() => expect(document.querySelector(go.getAttribute("href")!)).toBeTruthy());
  expect(screen.getByText("Bạn đã chọn")).toBeTruthy();
  // Lượt vừa thêm nằm sau kết quả, không chèn lên trên câu đang đọc.
  const added = screen.getByRole("region", { name: "Cần ôn (vừa thêm)" });
  expect(result.compareDocumentPosition(added) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  expect(screen.queryByRole("region", { name: "Cần ôn trước khi làm tiếp" })).toBeNull();
});

test("lượt ôn đã có từ trước vẫn ở trên quiz khi có lượt mới", async () => {
  const fresh = { ...waiting, id: "r9", reason: "Lượt mới." };
  const server = serve(view({ reviews: [waiting] }), { "/attempts": () => { server.current = view({ reviews: [waiting, fresh] }); return json(CONFUSED, 201); } });
  show();
  await choose("Tỉ lệ tìm ra");
  send();
  const added = await screen.findByRole("region", { name: "Cần ôn (vừa thêm)" });
  expect(within(added).getAllByText(/Lượt mới|vì bạn chọn/).map((p) => p.textContent)).toEqual(["Lượt mới."]);
  expect(within(screen.getByRole("region", { name: "Cần ôn trước khi làm tiếp" })).getByText(REVIEW.reason)).toBeTruthy();
});

test("lượt ôn: lý do, mẹo, đoạn cần đọc; ôn xong thì mất; thông báo thiếu nguồn không có nút ôn xong", async () => {
  const info: Review = { ...waiting, id: "r2", kind: "need_source", status: "info", minutes: 0, reason: "Nên tải thêm tài liệu.", source: null, tip: null };
  const server = serve(view({ reviews: [waiting, info] }), { "/reviews/r1/done": () => { server.current = view({ reviews: [info] }); return json({}); } });
  show();
  const region = await screen.findByRole("region", { name: "Cần ôn trước khi làm tiếp" });
  expect(within(region).getByText(REVIEW.reason)).toBeTruthy();
  expect(within(region).getByText(distinction.text)).toBeTruthy();
  expect(within(region).getByRole("link", { name: "Mở đoạn cần ôn: bai.md, mục A, đoạn 1" }).getAttribute("href")).toBe("/tai-lieu/s1?doan=c1");
  expect(within(region).getByRole("link", { name: "Tải thêm tài liệu" })).toBeTruthy();
  fireEvent.click(within(region).getByRole("button", { name: /^Đã ôn xong/ }));
  await waitFor(() => expect(screen.queryByText(REVIEW.reason)).toBeNull());
  expect(screen.getByText("Nên tải thêm tài liệu.")).toBeTruthy();
});

test("đổi nguồn giữa bài: giữ kết quả đang đọc, chỉ mở nguồn mới khi bấm", async () => {
  const reason = "Đổi sang nguồn bai.md, đoạn 9 vì bạn đã sai 2 lần.";
  const switched = attempt(false, { adjustments: [{ kind: "switch_source", concept_name: "x", minutes: 15, reason }],
    decision: { action: "switch_source", message: reason, switched_source: { chunk_id: "c9", citation: "bai.md, đoạn 9" } } });
  const next = view({ source: { ...view().source, chunk_id: "c9", text: "Nguồn mới.", citation: "bai.md, đoạn 9", is_backup: true }, ...pending("not_generated") });
  const server = serve(view(), {
    "/attempts": () => { server.current = { ...next, reviews: [waiting] }; return json(switched, 201); },
    "/reviews/r1/done": () => { server.current = next; return json({}); },
  });
  show();
  await choose("Số mẫu");
  send();
  expect((await screen.findByRole("region", { name: "Kết quả bài" })).textContent).toContain(reason);
  // Lượt ôn mới hiện ra, và ôn xong cũng không làm mất kết quả đang đọc.
  fireEvent.click(await screen.findByRole("button", { name: /^Đã ôn xong/ }));
  await waitFor(() => expect(screen.queryByRole("button", { name: /^Đã ôn xong/ })).toBeNull());
  expect(screen.queryByText("Nguồn mới.")).toBeNull();
  expect(screen.getByRole("region", { name: "Kết quả bài" }).textContent).toContain(reason);
  fireEvent.click(screen.getByRole("button", { name: "Mở nguồn mới: bai.md, đoạn 9" }));
  expect(await screen.findByText("Nguồn mới.")).toBeTruthy();
  expect(screen.getByRole("heading", { name: "Đoạn nguồn (nguồn dự phòng)" })).toBeTruthy();
  expect(document.activeElement).toBe(screen.getByRole("heading", { level: 1 }));
});

test.each<[Attempt["next_action"], string, string]>([
  [{ action: "study", position: 3, message: "Bắt đầu bước 3: Độ phủ." }, "Sang bước 3", "/lo-trinh/g1/3"],
  [{ action: "review", position: 1, review_id: "r", message: "Ôn bước 1." }, "Sang bước 1", "/lo-trinh/g1/1"],
  [{ action: "done", position: null, message: "Bạn đã nắm mọi khái niệm." }, "Xem lịch học", "/lich?muc-tieu=g1"],
])("bước tiếp theo %j", async (next, label, href) => {
  serve(view(), { "/attempts": () => json(attempt(true, { next_action: next }), 201) });
  show();
  await choose("Tỉ lệ đúng");
  send();
  const result = await screen.findByRole("region", { name: "Kết quả bài" });
  expect(within(result).getByText(next.message)).toBeTruthy();
  expect(within(result).getByRole("link", { name: label }).getAttribute("href")).toBe(href);
});

test("trả lời dở: kết quả tới lúc này, chưa có Làm lại; xong hết thì làm lại với câu trống và khóa mới", async () => {
  serve(view({ quiz: { status: "ready", message: null, questions: [question(), FILL] } }), { "/attempts": () => json(attempt(true), 201) });
  show();
  await choose("Tỉ lệ đúng");
  fireEvent.click(screen.getAllByRole("button", { name: "Trả lời" })[0]);
  const partial = await screen.findByRole("region", { name: "Kết quả tới lúc này" });
  expect(partial.textContent).toContain("Đã trả lời 1/2 câu");
  expect(within(partial).queryByRole("button", { name: "Làm lại bài" })).toBeNull();
  fireEvent.change(screen.getByLabelText("Điền vào chỗ trống"), { target: { value: "x" } });
  send();
  fireEvent.click(await screen.findByRole("button", { name: "Làm lại bài" }));
  expect(screen.getAllByRole("button", { name: "Trả lời" })).toHaveLength(2);
  expect((screen.getByRole("radio", { name: /^Tỉ lệ đúng/ }) as HTMLInputElement).checked).toBe(false);
  await choose("Tỉ lệ đúng");
  fireEvent.click(screen.getAllByRole("button", { name: "Trả lời" })[0]);
  await waitFor(() => expect(posts("/attempts")).toHaveLength(3));
  const [a, , c] = posts("/attempts").map((b) => b.client_attempt_id);
  expect(a).not.toBe(c);
});

test("chưa tạo: mở trang không gọi model; bấm mới tạo, tự hiện khi xong", async () => {
  vi.useFakeTimers();
  const server = serve(view(pending("not_generated", "Gọi POST cùng đường dẫn để tạo.")), { "/lesson": () => { server.current = view(pending("generating")); return json(server.current, 202); } });
  show();
  await act(() => vi.advanceTimersByTimeAsync(0));
  expect(screen.queryByText(/Gọi POST/)).toBeNull();
  expect(posts("/lesson")).toHaveLength(0);
  fireEvent.click(screen.getByRole("button", { name: "Tạo mẹo và quiz" }));
  await act(() => vi.advanceTimersByTimeAsync(0));
  expect(screen.getByText(/Đang tạo mẹo và quiz…/)).toBeTruthy();
  server.current = view();
  await act(() => vi.advanceTimersByTimeAsync(2000));
  expect(screen.getByRole("heading", { name: "Kiểm tra: 1 câu" })).toBeTruthy();
});

test.each<[Partial<LessonView>, string, string | null]>([
  [pending("error", "Máy chủ chưa cấu hình OPENAI_API_KEY."), "Máy chủ chưa cấu hình OPENAI_API_KEY.", "Thử tạo lại"],
  [pending("insufficient", "Đoạn nguồn chưa đủ thông tin."), "Đoạn nguồn chưa đủ thông tin.", null],
])("quiz lỗi hoặc thiếu căn cứ: nguyên văn lý do, có thao tác tiếp theo", async (over, message, button) => {
  serve(view(over));
  show();
  expect(await screen.findByText(message)).toBeTruthy();
  if (button) expect(screen.getByRole("button", { name: button })).toBeTruthy();
  else expect(screen.getByRole("link", { name: "Tải thêm tài liệu" }).getAttribute("href")).toBe("/tai-lieu");
});

test("hết hạn mức ngày khi tạo: hiện lý do của API, đoạn vẫn đọc được", async () => {
  serve(view(pending("not_generated")), { "/lesson": () => json({ detail: "Đã dùng hết 50 lượt gọi model trong 24 giờ." }, 429) });
  show();
  fireEvent.click(await screen.findByRole("button", { name: "Tạo mẹo và quiz" }));
  expect((await screen.findByRole("alert")).textContent).toBe("Đã dùng hết 50 lượt gọi model trong 24 giờ.");
  expect(screen.getByText(/Độ chính xác là tỉ lệ đúng/)).toBeTruthy();
});

test.each([
  ["alternative_tip", "Đây là cách giải thích khác.", false],
  ["exhausted", "Đã dùng hết nguồn dự phòng.", true],
] as const)("Chưa hiểu: %s", async (action, message, upload) => {
  serve(view(), { "/not-understood": () => json(view({ alternative_tip: action === "alternative_tip" ? tip({ id: "t5", kind: "example", limits: undefined, text: "Ví dụ khác." }) : null,
    not_understood: { count: 1, last_action: { action, message } } })) });
  show();
  const button = await screen.findByRole("button", { name: "Chưa hiểu" });
  fireEvent.click(button);
  fireEvent.click(button);
  expect(await screen.findByText(message)).toBeTruthy();
  expect(posts("/not-understood")).toHaveLength(1);
  expect(screen.queryAllByText("Ví dụ khác.")).toHaveLength(action === "alternative_tip" ? 1 : 0);
  expect(screen.queryAllByRole("link", { name: "Tải thêm tài liệu" })).toHaveLength(upload ? 1 : 0);
  expect(document.activeElement?.textContent).toContain(message);
});

test("Chưa hiểu đổi sang nguồn dự phòng: trang chuyển sang đoạn mới", async () => {
  serve(view(), { "/not-understood": () => json(view({ source: { ...view().source, chunk_id: "c9", text: "Đoạn dự phòng.", is_backup: true }, ...pending("not_generated"),
    not_understood: { count: 2, last_action: { action: "backup_source", message: "Đã chuyển sang nguồn dự phòng." } } })) });
  show();
  fireEvent.click(await screen.findByRole("button", { name: "Chưa hiểu" }));
  expect(await screen.findByText("Đoạn dự phòng.")).toBeTruthy();
  expect(screen.getByRole("button", { name: "Tạo mẹo và quiz" })).toBeTruthy();
});

test("bước không tồn tại: báo lý do, không mời thử lại vô ích; lỗi máy chủ thì thử lại được", async () => {
  api.mockImplementation(() => json({ detail: "Không tìm thấy bước học" }, 404));
  show();
  expect((await screen.findByRole("alert")).textContent).toBe("Không tìm thấy bước học");
  cleanup();
  api.mockImplementation(() => json({ detail: "Đoạn nguồn của bước này không còn." }, 409));
  show();
  expect((await screen.findByRole("alert")).textContent).toContain("Đoạn nguồn của bước này không còn.");
  expect(screen.getByRole("button", { name: "Thử lại" })).toBeTruthy();
});
