import { mkdirSync } from "node:fs";
import { resolve } from "node:path";
import { expect, test } from "./support/fixtures";

// 参考截图只作人工对照，不做像素比较，也不应影响测试通过/失败。
const screenshotDir = resolve(process.env.SCREENSHOT_DIR || "artifacts/legacy-baseline");
mkdirSync(screenshotDir, { recursive: true });

test("录制桌面与手机参考截图（无像素断言）", async ({ page }) => {
  test.setTimeout(60_000);
  await page.setViewportSize({ width: 1440, height: 900 });

  await page.goto("/?compass=unsupported");
  await expect(page.getByRole("region", { name: "路线摘要" })).toBeVisible();
  await page.screenshot({ path: resolve(screenshotDir, "desktop-planning.png"), animations: "disabled" });

  await page.getByRole("button", { name: "打开设置" }).click();
  const settingsDialog = page.getByRole("dialog", { name: "设置" });
  await expect(settingsDialog).toBeVisible();
  await page.screenshot({ path: resolve(screenshotDir, "desktop-settings.png"), animations: "disabled" });
  await settingsDialog.getByRole("button", { name: "关闭设置" }).click();
  await expect(settingsDialog).toBeHidden();

  await page.getByRole("region", { name: "路线摘要" }).getByRole("button", { name: "开始导航" }).click();
  const nav = page.getByRole("banner", { name: "当前导航指令" });
  await expect(nav).toBeVisible();
  await page.screenshot({ path: resolve(screenshotDir, "desktop-navigation.png"), animations: "disabled" });
  await nav.getByRole("button", { name: "退出导航" }).click();

  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/?demo=0&compass=unsupported");
  await expect(page.getByRole("region", { name: "开始规划路线" })).toBeVisible();
  await page.screenshot({ path: resolve(screenshotDir, "mobile-home.png"), animations: "disabled" });

  await page.getByRole("button", { name: "终点：选择终点" }).click();
  const endInput = page.getByRole("combobox", { name: "搜索终点" });
  await endInput.click();
  await endInput.fill("高一(1)班");
  await expect(page.getByRole("region", { name: /搜索建议/ })).toBeVisible();
  await page.screenshot({ path: resolve(screenshotDir, "mobile-search.png"), animations: "disabled" });

  await page.goto("/?start=南门&end=D202&compass=unsupported");
  const mobileSummary = page.getByRole("region", { name: "路线预览摘要" });
  await expect(mobileSummary).toBeVisible();
  await page.waitForTimeout(450);
  await page.screenshot({ path: resolve(screenshotDir, "mobile-preview-collapsed.png"), animations: "disabled" });

  await mobileSummary.getByRole("button", { name: "查看路线" }).click();
  const details = page.getByRole("dialog", { name: "路线详情" });
  await expect(details).toBeVisible();
  await details.getByRole("button", { name: "展开全部路线" }).click();
  await expect(details.getByRole("button", { name: "折叠面板", exact: true })).toBeVisible();
  await page.waitForTimeout(450);
  await page.screenshot({ path: resolve(screenshotDir, "mobile-preview-expanded.png"), animations: "disabled" });

  await details.getByRole("button", { name: "关闭路线详情" }).click();
  await expect(details).toHaveCount(0);
  await mobileSummary.getByRole("button", { name: "开始导航" }).click();
  await expect(page.getByRole("banner", { name: "当前导航指令" })).toBeVisible();
  await page.screenshot({ path: resolve(screenshotDir, "mobile-navigation.png"), animations: "disabled" });
});
