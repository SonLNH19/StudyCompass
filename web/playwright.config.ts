import { defineConfig } from "@playwright/test";

// Chạy qua tests/acceptance_web.py: bài thử tự dựng web và API riêng.
export default defineConfig({
  testDir: "e2e",
  workers: 1,
  forbidOnly: true,
  // acceptance_web.py chạy nhiều lượt: giữ ảnh của mọi lượt.
  outputDir: `test-results/${process.env.E2E_PHASE ?? "tay"}`,
  use: {
    baseURL: process.env.WEB_URL ?? "http://127.0.0.1:8097",
    // Windows có sẵn Edge; nơi khác: npx playwright install chromium.
    channel: process.platform === "win32" ? "msedge" : undefined,
    locale: "vi-VN",
  },
});
