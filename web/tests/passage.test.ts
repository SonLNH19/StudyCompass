import { expect, test } from "vitest";
import type { Quote } from "@/lib/api";
import { formulas, passage } from "@/lib/passage";

const TEXT = [
  "Mở đầu.",
  "1. Phương trình mũ",
  "Phương trình có dạng \\(a^x = b\\).",
  "- Nếu \\(b \\le 0\\) thì vô nghiệm.",
  "- Nếu \\(b > 0\\) thì có nghiệm.",
  "\\({a^{f(x)}} = b \\Leftrightarrow f(x) = \\log_a b\\)",
  "2. Phương trình lôgarit",
  "Có nghiệm duy nhất.",
].join("\n\n");

const plain = (runs: { text: string }[]) => runs.map((r) => r.text).join("");

test("chia đoạn thành mục có tiêu đề, ý gạch đầu dòng và công thức đứng riêng", () => {
  const groups = passage(TEXT, []);
  expect(groups.map((g) => g.heading && plain(g.heading.runs))).toEqual([undefined, "1. Phương trình mũ", "2. Phương trình lôgarit"]);
  expect(groups[1].blocks.map((b) => b.kind)).toEqual(["text", "item", "item", "math"]);
  expect(plain(groups[1].blocks[1].runs)).toBe("Nếu \\(b \\le 0\\) thì vô nghiệm.");
});

test("chỗ trích giữ đúng vị trí sau khi chia khối và bỏ gạch đầu dòng", () => {
  const word = "vô nghiệm";
  const start = Array.from(TEXT.slice(0, TEXT.indexOf(word))).length;
  const quote = { start, end: start + Array.from(word).length } as Quote;
  const item = passage(TEXT, [quote])[1].blocks[1];
  expect(item.runs.filter((r) => r.mark).map((r) => r.text)).toEqual([word]);
});

test("câu dài có số đầu dòng không bị coi là tiêu đề", () => {
  expect(passage("1. Nếu b > 0 thì phương trình có nghiệm duy nhất.", [])[0].heading).toBeUndefined();
});

test("tách công thức nội dòng", () => {
  expect(formulas(String.raw`Có \(x\) và \[y\], $z$ và $$w$$ nhé`).map((f) => [f.tex, f.display]))
    .toEqual([["x", false], ["y", true], ["z", false], ["w", true]]);
  expect(formulas(String.raw`Giá $5 đến $10 và \$2`)).toEqual([]);
});
