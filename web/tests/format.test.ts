import { expect, test } from "vitest";
import { formatMinutes } from "@/lib/format";

test.each([[0, "0 phút"], [40, "40 phút"], [60, "1 tiếng"], [100, "1 tiếng 40 phút"], [900, "15 tiếng"]])("%i phút → %s", (m, text) =>
  expect(formatMinutes(m)).toBe(text));
