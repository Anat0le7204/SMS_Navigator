import { mkdirSync } from "node:fs";
import { resolve } from "node:path";
import type { Page } from "@playwright/test";
import { expect, test } from "./support/fixtures";

const baselineDir = resolve(process.env.VISUAL_BASELINE_DIR || "artifacts/visual-baseline");
mkdirSync(baselineDir, { recursive: true });

const NO_PROMPT = "compass=unsupported";

async function capture(page: Page, name: string): Promise<void> {
  await page.screenshot({
    path: resolve(baselineDir, name),
    animations: "disabled",
    caret: "hide"
  });
}

test.describe("最终视觉基线：桌面", () => {
  test.use({ viewport: { width: 1440, height: 900 }, reducedMotion: "reduce" });

  test("桌面规划页、设置弹窗与导航", async ({ page }) => {
    await page.goto(`/?start=南门&end=D202&${NO_PROMPT}`);
    const planner = page.getByRole("complementary", { name: "路线规划面板" });
    const summary = page.getByRole("region", { name: "路线摘要" });
    await expect(planner).toBeVisible();
    await expect(summary).toBeVisible();
    await expect(page.locator("#routeLayer .route-line")).not.toHaveCount(0);
    await capture(page, "desktop-planning.png");

    await planner.getByRole("button", { name: "打开设置" }).click();
    const settings = page.getByRole("dialog", { name: "设置" });
    await expect(settings).toBeVisible();
    await expect(settings.getByRole("button", { name: "关闭设置" })).toBeFocused();
    await page.waitForTimeout(250);
    await capture(page, "desktop-settings.png");
    await page.keyboard.press("Escape");
    await expect(settings).toBeHidden();

    const transformBefore = await page.locator("#world").getAttribute("transform");
    await summary.getByRole("button", { name: "开始导航" }).click();
    const nav = page.getByRole("banner", { name: "当前导航指令" });
    const segment = page.getByRole("contentinfo", { name: "当前路段控制" });
    await expect(nav).toBeVisible();
    await expect(segment.getByRole("img", { name: /当前路段缩略图/ }).locator(".route-thumb-svg svg")).toHaveCount(1);
    await expect.poll(async () => await page.locator("#world").getAttribute("transform")).not.toBe(transformBefore);
    await page.waitForTimeout(250);
    await capture(page, "desktop-navigation.png");
  });
});

test.describe("最终视觉基线：手机", () => {
  test.use({
    viewport: { width: 390, height: 844 },
    isMobile: true,
    hasTouch: true,
    deviceScaleFactor: 2,
    reducedMotion: "reduce"
  });

  test("手机首页、搜索推荐/建议、路线摘要/详情、导航与设置", async ({ page }) => {
    await page.goto(`/?${NO_PROMPT}`);
    const home = page.getByRole("region", { name: "开始规划路线" });
    await expect(home).toBeVisible();
    await expect(home.locator('img[alt="深圳中学校徽"]')).toBeVisible();
    await capture(page, "mobile-home.png");

    await home.getByRole("button", { name: "终点：选择终点" }).click();
    const search = page.getByRole("dialog", { name: "规划路线" });
    await expect(search).toBeVisible();
    await expect(page.getByRole("region", { name: "推荐校门" })).toBeVisible();
    await capture(page, "mobile-search-recommend.png");

    const endInput = page.getByRole("combobox", { name: "搜索终点" });
    await endInput.click();
    await endInput.fill("高一1班");
    const overlay = page.getByRole("region", { name: /搜索建议/ });
    await expect(overlay).toBeVisible();
    await expect(page.getByRole("option").first()).toContainText("高一(1)班");
    await expect
      .poll(async () => {
        const [overlayBox, dialogBox] = await Promise.all([overlay.boundingBox(), search.boundingBox()]);
        return Boolean(
          overlayBox &&
          dialogBox &&
          overlayBox.y < dialogBox.y &&
          overlayBox.y >= 0 &&
          overlayBox.x >= 0 &&
          overlayBox.x + overlayBox.width <= 390
        );
      })
      .toBe(true);
    await capture(page, "mobile-search-suggestions.png");
    await page.getByRole("button", { name: "关闭搜索建议" }).click();
    await expect(search).toHaveCount(0);

    await page.goto(`/?start=南门&end=D202&${NO_PROMPT}`);
    const summary = page.getByRole("region", { name: "路线预览摘要" });
    await expect(summary).toBeVisible();
    await expect(summary.getByRole("button", { name: "开始导航" })).toBeVisible();
    await page.waitForTimeout(300);
    await capture(page, "mobile-route-preview-summary.png");

    await summary.getByRole("button", { name: "查看路线" }).click();
    const details = page.getByRole("dialog", { name: "路线详情" });
    await expect(details).toBeVisible();
    await expect(details.getByRole("button", { name: "展开全部路线" })).toBeVisible();
    await page.waitForTimeout(350);
    await capture(page, "mobile-route-details-collapsed.png");

    await details.getByRole("button", { name: "展开全部路线" }).click();
    await expect(details.getByRole("button", { name: "折叠面板", exact: true })).toHaveAttribute(
      "aria-expanded",
      "true"
    );
    await page.waitForTimeout(350);
    await capture(page, "mobile-route-details-expanded.png");
    await details.getByRole("button", { name: "关闭路线详情" }).click();
    await expect(details).toHaveCount(0);

    await summary.getByRole("button", { name: "开始导航" }).click();
    const nav = page.getByRole("banner", { name: "当前导航指令" });
    const segment = page.getByRole("contentinfo", { name: "当前路段控制" });
    await expect(nav).toBeVisible();
    await expect(segment.getByRole("img", { name: /当前路段缩略图/ }).locator(".route-thumb-svg svg")).toHaveCount(1);
    await page.waitForTimeout(250);
    await capture(page, "mobile-navigation.png");
    await nav.getByRole("button", { name: "退出导航" }).click();
    await expect(summary).toBeVisible();

    await page.getByRole("button", { name: "打开设置" }).click();
    const settings = page.getByRole("dialog", { name: "设置" });
    await expect(settings).toBeVisible();
    await page.waitForTimeout(350);
    await capture(page, "mobile-settings.png");
  });
});
