import { expect, test } from "vitest";
import { segments } from "@/lib/quotes";

const q = (start: number, end: number) => ({ text: "", start, end });
const marked = (text: string, ...quotes: ReturnType<typeof q>[]) =>
  segments(text, quotes).map((s) => (s.mark ? `[${s.text}]` : s.text)).join("");

test.each([
  ["abcdef", [], "abcdef"],
  ["abcdef", [q(1, 3)], "a[bc]def"],
  ["abcdef", [q(3, 5), q(0, 1)], "[a]bc[de]f"],
  ["abcdef", [q(0, 4), q(2, 6)], "[abcdef]"],
  ["abcdef", [q(0, 6), q(1, 2)], "[abcdef]"],
  ["abcdef", [q(1, 2), q(2, 3)], "a[bc]def"],
  ["", [], ""],
])("%j %j", (text, quotes, expected) => expect(marked(text, ...quotes)).toBe(expected));

test("vị trí đếm theo điểm mã: ký tự ngoài BMP không làm lệch câu trích", () => {
  expect(marked("𝑥𝑦 là ẩn số", q(3, 5))).toBe("𝑥𝑦 [là] ẩn số");
});
