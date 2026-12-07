// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, expect, test, vi } from "vitest";
import { AssessmentScreen } from "@/components/schedule/assessment-screen";
import type { Assessment, AssessmentResult } from "@/lib/api";

const question = {
  id: "q1", position: 1, step: 2, concept_name: "Logarit",
  kind: "multiple_choice" as const, question: "Hàm số nào ngược với hàm mũ?", options: ["Logarit", "Bậc hai"], points: null,
};
const ready: Assessment = {
  path_id: "p1", status: "ready", message: null, preparation: [], next_day: null, questions: [question], result: null,
};
const result: AssessmentResult = {
  id: "r1", correct: 0, score_percent: 0, schedule_recomputed: true,
  marks: [{
    question, answer: { question_id: question.id, choice: 1 }, chunk_id: "c1", source_id: "s1",
    review_reasons: ["Đọc lại định nghĩa vì bạn chọn hàm bậc hai."],
    result: {
      kind: question.kind, correct: false, score: 0, correct_answer: "Logarit", explanation: "", explanation_verified: false,
      quote: { text: "Logarit là hàm ngược của hàm mũ.", start: 0, end: 34 }, citation: "bai.pdf, trang 2",
      misconception: null, tip: null, message: "Chưa đúng.",
    },
  }],
};

afterEach(() => { cleanup(); vi.unstubAllGlobals(); });

test("bài cuối ngày chỉ hiện lời giải sau khi nộp, dẫn về đoạn cần ôn và tải lại được kết quả", async () => {
  let saved = false;
  const api = vi.fn<typeof fetch>((_, init) => {
    if (init?.method === "POST") {
      saved = true;
      return Promise.resolve(Response.json(result));
    }
    return Promise.resolve(Response.json(saved ? { ...ready, status: "completed", questions: [], result } : ready));
  });
  vi.stubGlobal("fetch", api);
  const first = render(<AssessmentScreen goalId="g1" slot="2027-01-09" />);
  fireEvent.click(await screen.findByRole("button", { name: "Bắt đầu làm bài" }));
  const citation = `“${result.marks[0].result.quote.text}”`;
  expect(screen.queryByText(citation)).toBeNull();
  const submit = screen.getByRole<HTMLButtonElement>("button", { name: "Nộp bài" });
  expect(submit.disabled).toBe(true);
  fireEvent.click(screen.getByRole("radio", { name: "Bậc hai" }));
  fireEvent.click(submit);
  expect(await screen.findByRole("heading", { name: "Phần cần ôn lại" })).toBeTruthy();
  expect(screen.getByText(citation)).toBeTruthy();
  expect(screen.getByRole("link", { name: "Đọc lại đoạn nguồn của Logarit" }).getAttribute("href")).toBe("/tai-lieu/s1?doan=c1");
  const post = api.mock.calls.find(([, init]) => init?.method === "POST");
  expect(JSON.parse(String(post?.[1]?.body))).toMatchObject({ path_id: "p1", answers: [{ question_id: "q1", choice: 1 }] });
  first.unmount();
  render(<AssessmentScreen goalId="g1" slot="2027-01-09" />);
  expect(await screen.findByRole("heading", { name: "Kết quả cuối ngày" })).toBeTruthy();
  expect(screen.queryByRole("button", { name: "Bắt đầu làm bài" })).toBeNull();
});

test("bài tổng kết đang khóa dẫn về đúng ngày còn thiếu", async () => {
  vi.stubGlobal("fetch", vi.fn(async () => Response.json({
    ...ready, status: "blocked", message: "Hãy hoàn thành bài kiểm tra cuối ngày của các buổi học chính trước.",
    next_day: "2027-01-09", questions: [],
  })));
  render(<AssessmentScreen goalId="g1" slot="final" />);
  expect(await screen.findByText(/Hãy hoàn thành bài kiểm tra cuối ngày/)).toBeTruthy();
  expect(screen.getByRole("link", { name: /Về lịch ngày/ }).getAttribute("href")).toBe("/lich?muc-tieu=g1&ngay=2027-01-09#ngay-2027-01-09");
  expect(within(screen.getByRole("article")).queryByRole("button", { name: "Bắt đầu làm bài" })).toBeNull();
});
