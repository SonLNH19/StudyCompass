"use client";

import { useId, useState } from "react";
import { evaluateAt, formatNumber, type PlotFunction, sampleXs } from "@/lib/function-plot";

const W = 320;
const H = 220;
// Khung nhìn cố định để người học so sánh được hai cơ số trên cùng một hình.
const VIEW = { exp: { x: [-3, 3], y: [-1, 8] }, log: { x: [-1, 8], y: [-4, 4] } } as const;

/** Đồ thị và bảng giá trị tính trực tiếp từ công thức; không gọi model. Cơ số là chữ a thì cho kéo để đổi. */
export function FunctionGraph({ fn }: { fn: PlotFunction }) {
  const id = useId();
  const [chosen, setChosen] = useState(2);
  const base = fn.base ?? chosen;
  const valid = base > 0 && Math.abs(base - 1) > 1e-9;
  const { x: [x0, x1], y: [y0, y1] } = VIEW[fn.kind];
  const sx = (x: number) => ((x - x0) / (x1 - x0)) * W;
  const sy = (y: number) => H - ((y - y0) / (y1 - y0)) * H;

  // Đường cong tách thành nhiều đoạn ở chỗ ra ngoài khung (gần tiệm cận), để không nối thẳng qua khung.
  const segments: string[][] = [[]];
  for (let i = 0; valid && i <= 240; i++) {
    const x = x0 + ((x1 - x0) * i) / 240;
    const y = fn.kind === "log" && x <= 0 ? NaN : evaluateAt(fn, base, x);
    if (!Number.isFinite(y) || y < y0 - 2 || y > y1 + 2) {
      if (segments.at(-1)!.length) segments.push([]);
      continue;
    }
    segments.at(-1)!.push(`${sx(x).toFixed(1)},${sy(y).toFixed(1)}`);
  }
  const points = valid ? sampleXs(fn, base).map((x) => ({ x, y: evaluateAt(fn, base, x) })) : [];
  const rising = base > 1;
  const name = fn.kind === "exp" ? "Hàm số mũ" : "Hàm số lôgarit";
  const baseText = fn.base === null ? `a = ${formatNumber(base)}` : `cơ số ${formatNumber(base)}`;

  return (
    <figure className="space-y-3 rounded-md border border-dashed bg-background p-3 font-sans text-base">
      <figcaption className="font-medium">
        Đồ thị minh họa: {fn.label} {fn.base === null && `(kéo để đổi a)`}
      </figcaption>
      {fn.base === null && (
        <div className="flex items-center gap-3">
          <label htmlFor={id} className="shrink-0 text-sm">
            a = {formatNumber(chosen)}
          </label>
          <input
            id={id}
            type="range"
            min={0.2}
            max={4}
            step={0.1}
            value={chosen}
            onChange={(e) => setChosen(Number(e.target.value))}
            className="h-11 w-full accent-primary"
          />
        </div>
      )}
      <svg
        viewBox={`0 0 ${W} ${H}`}
        role="img"
        aria-label={valid ? `${name} với ${baseText}: ${rising ? "đường đi lên" : "đường đi xuống"} khi x tăng.` : "Không vẽ được khi a = 1."}
        className="h-auto w-full max-w-md text-muted-foreground"
      >
        {Array.from({ length: x1 - x0 + 1 }, (_, i) => x0 + i).map((x) => (
          <line key={`x${x}`} x1={sx(x)} x2={sx(x)} y1={0} y2={H} className="stroke-border" strokeWidth={0.5} />
        ))}
        {Array.from({ length: y1 - y0 + 1 }, (_, i) => y0 + i).map((y) => (
          <line key={`y${y}`} y1={sy(y)} y2={sy(y)} x1={0} x2={W} className="stroke-border" strokeWidth={0.5} />
        ))}
        <line x1={sx(0)} x2={sx(0)} y1={0} y2={H} stroke="currentColor" strokeWidth={1} />
        <line y1={sy(0)} y2={sy(0)} x1={0} x2={W} stroke="currentColor" strokeWidth={1} />
        <text x={W - 10} y={sy(0) - 4} fontSize={12} fill="currentColor">x</text>
        <text x={sx(0) + 4} y={12} fontSize={12} fill="currentColor">y</text>
        {segments.filter((s) => s.length > 1).map((s, i) => (
          <polyline key={i} points={s.join(" ")} fill="none" className="stroke-primary" strokeWidth={2.5} />
        ))}
        {points
          .filter((p) => p.x >= x0 && p.x <= x1 && p.y >= y0 && p.y <= y1)
          .map((p, i) => (
            <circle key={i} cx={sx(p.x)} cy={sy(p.y)} r={3.5} className="fill-primary" />
          ))}
      </svg>
      {valid ? (
        <>
          <table className="w-full max-w-md text-center text-sm tabular-nums">
            <caption className="sr-only">Bảng giá trị</caption>
            <tbody>
              <tr className="border-b">
                <th scope="row" className="py-1 pr-2 text-left font-medium">x</th>
                {points.map((p, i) => <td key={i}>{formatNumber(p.x)}</td>)}
              </tr>
              <tr>
                <th scope="row" className="py-1 pr-2 text-left font-medium">y</th>
                {points.map((p, i) => <td key={i}>{formatNumber(p.y)}</td>)}
              </tr>
            </tbody>
          </table>
          <p className="text-sm">
            Với {baseText}: khi x tăng thì y {rising ? "tăng" : "giảm"} (đường {rising ? "đi lên" : "đi xuống"} từ trái sang phải).
          </p>
        </>
      ) : (
        <p className="text-sm text-warn">a = 1 thì không phải {name.toLowerCase()}: chọn a khác 1.</p>
      )}
    </figure>
  );
}
