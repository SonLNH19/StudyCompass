// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, expect, test } from "vitest";
import { MathText, PassageText } from "@/components/passage-text";
import type { FormulaExample } from "@/lib/api";
import { evaluateAt, plotFunction } from "@/lib/function-plot";

afterEach(cleanup);

test("dựng trọn công thức khi trích dẫn bắt đầu ở giữa biểu thức", () => {
  const text = "📘 Với $x^2$ và $$y=3$$.";
  const start = Array.from(text.slice(0, text.indexOf("2"))).length;
  const { container } = render(<PassageText text={text} quotes={[{ text: "2", start, end: start + 1 }]} />);
  expect(container.querySelector("mark annotation")?.textContent).toBe("x^2");
  expect(container.querySelector(".katex-display annotation")?.textContent).toBe("y=3");
  expect(container.querySelectorAll(".katex")).toHaveLength(2);
});

test.each([
  ["y = {a^x}", { kind: "exp", base: null }],
  ["y = {2^x}", { kind: "exp", base: 2 }],
  ["y = {\\left( {\\frac{1}{2}} \\right)^x}", { kind: "exp", base: 0.5 }],
  ["y = {e^x}", { kind: "exp", base: Math.E }],
  ["y = {\\log _a}x", { kind: "log", base: null }],
  ["y = \\log_{10} x", { kind: "log", base: 10 }],
  ["y = \\ln x", { kind: "log", base: Math.E }],
])("nhận ra hàm số: %s", (tex, expected) => expect(plotFunction(tex)).toMatchObject(expected));

test.each(["{a^x} = b", "y = {1^x}", "y = {0^x}", "x = {\\log _a}b", "y = {x^2}", "y = 2x + 1"])("không vẽ: %s", (tex) =>
  expect(plotFunction(tex)).toBeNull());

test("giá trị đúng của hàm mũ và lôgarit", () => {
  expect(evaluateAt({ kind: "exp" }, 0.5, -2)).toBe(4);
  expect(evaluateAt({ kind: "log" }, 2, 8)).toBeCloseTo(3);
});

const TEXT = [
  "1. Hàm số mũ",
  "Cho số thực a (a > 0, a \\( \\ne \\) 1). Hàm số \\(y = {a^x}\\) được gọi là hàm số mũ cơ số a.",
  "- Nếu \\(b > 0\\) thì phương trình có nghiệm duy nhất \\(x = {\\log _a}b\\).",
  "Nhắc lại \\(y = {a^x}\\).",
].join("\n\n");
const EXAMPLE: FormulaExample = {
  formula: "x = {\\log _a}b", example: "Với \\(a = 2, b = 8\\): \\(x = \\log_2 8 = 3\\).",
  quote: { text: "", start: 0, end: 0 }, checks: [{ expression: "log(8, 2)", value: 3 }],
};

test("dưới khối có công thức: đồ thị cho hàm số (một lần), ví dụ đã kiểm chứng cho đúng công thức", () => {
  render(<PassageText text={TEXT} quotes={[]} examples={[EXAMPLE]} />);
  const [graph] = screen.getAllByRole("figure");
  expect(screen.getAllByRole("figure")).toHaveLength(1);
  expect(graph.textContent).toContain("Với a = 2: khi x tăng thì y tăng");
  fireEvent.change(within(graph).getByRole("slider"), { target: { value: "0.5" } });
  expect(graph.textContent).toContain("Với a = 0,5: khi x tăng thì y giảm");
  expect(within(graph).getAllByRole("cell").map((c) => c.textContent)).toEqual(["-2", "-1", "0", "1", "2", "4", "2", "1", "0,5", "0,25"]);
  fireEvent.change(within(graph).getByRole("slider"), { target: { value: "1" } });
  expect(graph.textContent).toContain("a = 1 thì không phải hàm số mũ");

  const example = screen.getByRole("complementary", { name: "Ví dụ thay số" });
  expect(example.closest("li")?.textContent).toContain("nghiệm duy nhất");
  expect(example.textContent).toContain("Đã tính lại: log(8, 2) = 3");
});

test("câu hỏi và lựa chọn có công thức được dựng thành công thức, không còn dấu mở công thức", () => {
  const { container } = render(<MathText text={"Phương trình \\({a^x} = b\\left( {a > 0,a \\ne 1} \\right)\\) có dạng nào?"} />);
  expect(container.querySelector(".katex")).not.toBeNull();
  expect(container.textContent).not.toContain("\\(");
  expect(container.textContent).toContain("Phương trình");
});
