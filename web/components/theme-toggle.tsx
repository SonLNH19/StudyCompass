"use client";

import { useTheme } from "next-themes";
import { useSyncExternalStore } from "react";
import { Monitor, Moon, Sun } from "lucide-react";

const noop = () => () => {};

// Bấm lần lượt: hệ thống → sáng → tối → hệ thống.
const MODES = {
  system: { name: "Theo hệ thống", next: "light", Icon: Monitor, style: "bg-muted text-muted-foreground" },
  light: { name: "Sáng", next: "dark", Icon: Sun, style: "bg-warn-bg text-warn" },
  dark: { name: "Tối", next: "system", Icon: Moon, style: "bg-info-bg text-info" },
} as const;

export function ThemeToggle() {
  const { theme, setTheme } = useTheme();
  // Máy chủ không biết lựa chọn đã lưu trong trình duyệt, nên chỉ hiện lựa chọn thật sau khi hydrate.
  const mounted = useSyncExternalStore(noop, () => true, () => false);
  const current = mounted && theme && theme in MODES ? (theme as keyof typeof MODES) : "system";
  const { name, next, Icon, style } = MODES[current];
  const label = `Giao diện: ${name}. Bấm để chuyển sang ${MODES[next].name.toLowerCase()}`;
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      data-theme-mode={current}
      onClick={() => setTheme(next)}
      className={`grid size-11 shrink-0 place-items-center rounded-full shadow-sm transition-[background-color,box-shadow] duration-150 hover:shadow-md ${style}`}
    >
      <Icon aria-hidden className="size-5" />
    </button>
  );
}
