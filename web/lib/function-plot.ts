/** Hàm số mũ y = aˣ hoặc lôgarit y = logₐx nhận ra từ công thức LaTeX. base null: cơ số là chữ a, người học tự chọn. */
export type PlotFunction = { kind: "exp" | "log"; base: number | null; label: string };

/** Cơ số từ LaTeX đã bỏ ngoặc nhọn: "a", "2", "10", "e", "(1/2)", "0.5". */
function parseBase(text: string): number | null | undefined {
  let t = text;
  while (/^\(.*\)$/.test(t)) t = t.slice(1, -1);
  if (/^[a-z]$/i.test(t) && t !== "e") return null;
  if (t === "e") return Math.E;
  const fraction = t.match(/^(\d+(?:[.,]\d+)?)\/(\d+(?:[.,]\d+)?)$/);
  const value = fraction
    ? Number(fraction[1].replace(",", ".")) / Number(fraction[2].replace(",", "."))
    : /^\d+(?:[.,]\d+)?$/.test(t) ? Number(t.replace(",", ".")) : NaN;
  return value > 0 && value !== 1 ? value : undefined;
}

/** Chỉ nhận đúng hai dạng y = (cơ số)^x và y = log_(cơ số) x; công thức khác trả null. */
export function plotFunction(tex: string): PlotFunction | null {
  const flat = tex
    .replace(/\\(?:d|t)?frac\s*\{([^{}]+)\}\s*\{([^{}]+)\}/g, "($1/$2)")
    .replace(/\\left|\\right|\\,|\\;|\\!|[{}\s]/g, "");
  const exp = flat.match(/^y=(.+)\^x$/);
  if (exp) {
    const base = parseBase(exp[1]);
    return base === undefined ? null : { kind: "exp", base, label: `y = ${exp[1]}^x` };
  }
  const log = flat.match(/^y=\\log_(.+?)x$/) ?? flat.match(/^y=\\(ln|log)x$/);
  if (log) {
    const base = log[1] === "ln" ? Math.E : log[1] === "log" ? 10 : parseBase(log[1]);
    return base === undefined ? null : { kind: "log", base, label: `y = log_${log[1]} x` };
  }
  return null;
}

export const evaluateAt = (f: Pick<PlotFunction, "kind">, base: number, x: number) =>
  f.kind === "exp" ? base ** x : Math.log(x) / Math.log(base);

/** Điểm mẫu cho bảng giá trị: số nguyên với hàm mũ; lũy thừa của cơ số với lôgarit để ra số đẹp. */
export function sampleXs(f: Pick<PlotFunction, "kind">, base: number): number[] {
  return f.kind === "exp" ? [-2, -1, 0, 1, 2] : [-2, -1, 0, 1, 2].map((k) => base ** k);
}

export const formatNumber = (n: number) => n.toLocaleString("vi-VN", { maximumFractionDigits: 3 });
