import { mkdirSync } from "node:fs";
import { resolve } from "node:path";
import { expect, test } from "./support/fixtures";

// 旧版参考截图只作人工对照，不做像素比较，也不应影响测试通过/失败。
const screenshotDir = resolve(process.env.SCREENSHOT_DIR || "artifacts/legacy-baseline");
mkdirSync(screenshotDir, { recursive: true });

test("录制桌面与手机参考截图（无像素断言）", async ({ page }) => {
  test.setTimeout(60_000);
  await page.setViewportSize({ width: 1440, height: 900 });

  await page.goto("/?compass=unsupported");
  await expect(page.locator("#summary")).toBeVisible();
  await page.screenshot({ path: resolve(screenshotDir, "desktop-planning.png"), animations: "disabled" });

  await page.locator("#settingsBtn").click();
  const settingsDialog = page.getByRole("dialog", { name: "设置" });
  await expect(settingsDialog).toBeVisible();
  await page.screenshot({ path: resolve(screenshotDir, "desktop-settings.png"), animations: "disabled" });
  await settingsDialog.getByRole("button", { name: "关闭设置" }).click();
  await expect(settingsDialog).toBeHidden();

  await page.locator("#summary").getByRole("button", { name: "开始导航" }).click();
  await expect(page.locator("#navLayer")).toBeVisible();
  await page.screenshot({ path: resolve(screenshotDir, "desktop-navigation.png"), animations: "disabled" });
  await page.locator("#navExit").click();

  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/?start=南门&end=D202&compass=unsupported");
  await expect(page.locator("#summary")).toBeVisible();
  await page.screenshot({ path: resolve(screenshotDir, "mobile-home.png"), animations: "disabled" });

  await page.locator("#endInput").click();
  await page.locator("#endInput").fill("高一(1)班");
  await expect(page.locator("#suggest")).toBeVisible();
  await page.screenshot({ path: resolve(screenshotDir, "mobile-search.png"), animations: "disabled" });

  await page.goto("/?start=南门&end=D202&compass=unsupported");
  await page.locator("#summary").getByRole("button", { name: "查看路线" }).click();
  await expect(page.locator("#mPreview")).toBeVisible();
  await page.waitForTimeout(450);
  await page.screenshot({ path: resolve(screenshotDir, "mobile-preview-collapsed.png"), animations: "disabled" });

  await page.locator("#mDetailBtn").click();
  await expect(page.locator("#mDetail")).toBeVisible();
  await page.waitForTimeout(450);
  await page.screenshot({ path: resolve(screenshotDir, "mobile-preview-expanded.png"), animations: "disabled" });

  await page.locator("#mCollapse").click();
  await page.locator("#mStartNav").click();
  await expect(page.locator("#navLayer")).toBeVisible();
  await page.screenshot({ path: resolve(screenshotDir, "mobile-navigation.png"), animations: "disabled" });
});
