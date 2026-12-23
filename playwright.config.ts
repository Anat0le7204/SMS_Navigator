import { defineConfig } from "@playwright/test";

const port = Number(process.env.PORT || 4180);
const defaultBaseURL = `http://127.0.0.1:${port}/`;
const baseURL = process.env.BASE_URL || defaultBaseURL;

export default defineConfig({
  testDir: "./tests",
  testMatch: "**/*.spec.ts",
  outputDir: "test-results/",
  timeout: 30_000,
  expect: { timeout: 5_000 },
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  reporter: [["list"], ["html", { outputFolder: "playwright-report", open: "never" }]],
  use: {
    baseURL,
    locale: "zh-CN",
    colorScheme: "light",
    trace: "retain-on-failure",
    screenshot: "only-on-failure",
    video: "off"
  },
  webServer: process.env.BASE_URL
    ? undefined
    : {
        command: `npm run build && vite preview --host 127.0.0.1 --port ${port} --strictPort`,
        url: defaultBaseURL,
        reuseExistingServer: !process.env.CI,
        timeout: 180_000
      },
  projects: [
    {
      name: "chromium",
      use: { browserName: "chromium" }
    }
  ]
});
