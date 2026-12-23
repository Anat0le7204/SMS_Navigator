import { test as base, expect } from "@playwright/test";

/**
 * 所有测试默认监听浏览器控制台错误与未捕获异常；
 * 本基线在旧版构建上应当零错误（若旧版存在已知噪音，需在此显式记录并说明）。
 */
export const test = base.extend<{ consoleGuard: void }>({
  consoleGuard: [
    async ({ page }, use) => {
      const errors: string[] = [];
      page.on("pageerror", (error) => errors.push(`pageerror: ${error.message}`));
      page.on("console", (message) => {
        if (message.type() === "error") errors.push(`console.error: ${message.text()}`);
      });
      await use();
      expect(errors, "页面不应出现控制台错误或未捕获异常").toEqual([]);
    },
    { auto: true }
  ]
});

export { expect };
