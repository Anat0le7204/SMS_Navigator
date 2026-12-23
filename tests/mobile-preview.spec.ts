import { mkdirSync } from "node:fs";
import { resolve } from "node:path";
import { expect, test } from "./support/fixtures";

const screenshotDir = resolve(process.env.MOBILE_PREVIEW_SCREENSHOT_DIR || "artifacts/mobile-preview");
mkdirSync(screenshotDir, { recursive: true });

const NO_PROMPT = "compass=unsupported";
const WECHAT_UA =
  "Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 MicroMessenger/8.0.49(0x18003138) NetType/WIFI Language/zh_CN";

test.describe("手机端：路线摘要与路线详情抽屉（MobilePreview）", () => {
  test.use({
    viewport: { width: 390, height: 844 },
    isMobile: true,
    hasTouch: true,
    deviceScaleFactor: 2
  });

  test("真实路线摘要、顶部 pill、详情折叠/展开、拖拽、步骤聚焦与截图基线", async ({ page }) => {
    await page.goto(`/?start=南门&end=D202&${NO_PROMPT}`);
    const summary = page.getByRole("region", { name: "路线预览摘要" });
    await expect(summary).toBeVisible();
    await expect(page.locator("#mPreview")).toHaveCount(0);
    await expect(page.locator(".m-preview")).toHaveCount(0);

    const pill = page.getByRole("button", { name: "编辑路线起点和终点" });
    await expect(pill).toBeVisible();
    await expect(pill).toContainText("南门");
    await expect(pill).toContainText("D202");
    await expect(pill).toContainText("编辑");
    await expect(page.getByRole("button", { name: "打开设置" })).toBeVisible();
    await expect(page.locator("#map")).toBeVisible();

    const text = (await summary.innerText()).replace(/\s+/g, " ");
    expect(text).toMatch(/\d+\s*(米|公里)/);
    expect(text).toMatch(/约\s*\d+\s*分钟/);
    expect(text).toContain("南门");
    expect(text).toContain("D202");
    expect(text).toContain("L1");
    expect(text).toContain("L2");
    expect(text).toContain("楼层变化");
    expect(text).toContain("换层次数");
    expect(text).toContain("楼梯");
    expect(text).toContain("电梯");
    expect(text).toMatch(/步行路线|室内路线|校内路线/);
    expect(text).toMatch(/楼梯为主|含电梯/);
    await expect(summary.getByRole("button", { name: "查看路线" })).toBeVisible();
    await expect(summary.getByRole("button", { name: "开始导航" })).toBeVisible();

    const pillBox = await pill.boundingBox();
    const settingsBox = await page.getByRole("button", { name: "打开设置" }).boundingBox();
    expect(pillBox).not.toBeNull();
    expect(settingsBox).not.toBeNull();
    expect(pillBox!.x + pillBox!.width).toBeLessThanOrEqual(settingsBox!.x);
    await page.screenshot({ path: resolve(screenshotDir, "mobile-route-summary.png"), animations: "disabled" });

    await summary.getByRole("button", { name: "查看路线" }).click();
    const details = page.getByRole("dialog", { name: "路线详情" });
    await expect(details).toBeVisible();
    await expect(details.getByRole("button", { name: "展开全部路线" })).toBeVisible();
    const stepButtons = details.getByRole("button", { name: /^第 \d+ 步：/ });
    await expect(stepButtons.first()).toBeVisible();
    const totalSteps = await stepButtons.count();
    expect(totalSteps).toBeGreaterThanOrEqual(2);
    const detailsText = (await details.innerText()).replace(/\s+/g, " ");
    expect(detailsText).toContain(`${totalSteps} 步`);
    expect(detailsText).toMatch(/\d+\s*(米|公里)/);
    expect(detailsText).toContain("L1");
    expect(detailsText).toContain("L2");
    await expect(details.getByRole("region", { name: /^L\d+，\d+ 步$/ })).toHaveCount(2);
    await page.waitForTimeout(350);
    await page.screenshot({
      path: resolve(screenshotDir, "mobile-route-details-collapsed.png"),
      animations: "disabled"
    });

    await details.getByRole("button", { name: "展开全部路线" }).click();
    await expect(details.getByRole("button", { name: "折叠面板", exact: true })).toHaveAttribute(
      "aria-expanded",
      "true"
    );
    await page.waitForTimeout(350);
    await page.screenshot({
      path: resolve(screenshotDir, "mobile-route-details-expanded.png"),
      animations: "disabled"
    });

    const finalStep = details.getByRole("button", { name: /到达 D202/ });
    await finalStep.scrollIntoViewIfNeeded();
    await expect(finalStep).toBeInViewport();

    const focusStep = details.getByRole("button", { name: /^第 9 步：/ });
    await expect(focusStep).toHaveCount(1);
    await focusStep.click();
    await expect(details).toHaveCount(0);
    await expect(summary).toBeVisible();
    await expect(page.locator("#routeLayer .step-glow")).not.toHaveCount(0);
    await expect(page.locator('#rail button[data-f="L2"]')).toHaveClass(/active/);
    await page.screenshot({ path: resolve(screenshotDir, "mobile-step-focused.png"), animations: "disabled" });

    await summary.getByRole("button", { name: "查看路线" }).click();
    const reopened = page.getByRole("dialog", { name: "路线详情" });
    await expect(reopened).toBeVisible();
    await expect(reopened.locator('[aria-current="step"]')).toHaveCount(1);
    await reopened.getByRole("button", { name: "关闭路线详情" }).click();
    await expect(reopened).toHaveCount(0);
    await expect(summary).toBeVisible();
  });

  test("顶部 pill 进入搜索抽屉、交换起终点、修改端点与返回首页", async ({ page }) => {
    await page.goto(`/?start=南门&end=D202&${NO_PROMPT}`);
    const summary = page.getByRole("region", { name: "路线预览摘要" });
    const pill = page.getByRole("button", { name: "编辑路线起点和终点" });
    await expect(summary).toBeVisible();

    await pill.click();
    const search = page.getByRole("dialog", { name: "规划路线" });
    await expect(search).toBeVisible();
    const endInput = page.getByRole("combobox", { name: "搜索终点" });
    await expect(endInput).toBeVisible();
    await expect(endInput).not.toBeFocused();

    await page.getByRole("button", { name: "交换起点和终点" }).click();
    await search.getByRole("button", { name: "关闭搜索" }).click();
    await expect(search).toHaveCount(0);
    await expect(summary).toBeVisible();
    await expect(pill).toContainText("D202");
    await expect(pill).toContainText("南门");

    await pill.click();
    const search2 = page.getByRole("dialog", { name: "规划路线" });
    await expect(search2).toBeVisible();
    await page.getByRole("button", { name: "编辑起点" }).click();
    const startInput = page.getByRole("combobox", { name: "搜索起点" });
    await expect(startInput).toBeVisible();
    await startInput.fill("x");
    await page.getByRole("button", { name: "关闭搜索建议" }).click();
    await expect(search2).toHaveCount(0);

    const home = page.getByRole("region", { name: "开始规划路线" });
    await expect(home).toBeVisible();
    await expect(page.getByRole("region", { name: "路线预览摘要" })).toHaveCount(0);
    await expect(page.getByRole("button", { name: "修改起点或终点" })).toHaveCount(0);
    await expect(home.getByRole("button", { name: "起点：选择起点" })).toBeVisible();
    await expect(home.getByRole("button", { name: /终点：南门/ })).toBeVisible();
  });

  test("?nav=1 直接导航与 Esc 退出返回新摘要", async ({ page }) => {
    await page.goto(`/?start=南门&end=D202&nav=1&${NO_PROMPT}`);
    const nav = page.getByRole("banner", { name: "当前导航指令" });
    await expect(nav).toBeVisible();
    await expect(nav.locator(".nav-step-count")).toHaveText(/^1\/\d+$/);
    await page.keyboard.press("Escape");
    await expect(nav).toHaveCount(0);
    await expect(page.getByRole("region", { name: "路线预览摘要" })).toBeVisible();
    await expect(page.getByRole("button", { name: "编辑路线起点和终点" })).toBeVisible();
    await expect(page.locator("#mPreview")).toHaveCount(0);
  });

  test("点击步骤后地图取景与楼层切换，重新打开详情保留选中态", async ({ page }) => {
    await page.goto(`/?start=南门&end=D202&${NO_PROMPT}`);
    const summary = page.getByRole("region", { name: "路线预览摘要" });
    const viewBefore = await page.locator("#world").getAttribute("transform");
    await summary.getByRole("button", { name: "查看路线" }).click();
    const details = page.getByRole("dialog", { name: "路线详情" });
    await expect(details).toBeVisible();
    await details.getByRole("button", { name: "展开面板，可向上拖动" }).click();
    await expect(details.getByRole("button", { name: "折叠面板", exact: true })).toBeVisible();
    const l2Step = details.getByRole("button", { name: /出楼梯后直行/ });
    await expect(l2Step).toHaveCount(1);
    await l2Step.focus();
    await page.keyboard.press("Enter");
    await expect(details).toHaveCount(0);
    await expect(summary).toBeVisible();
    await expect(page.locator("#routeLayer .step-glow")).not.toHaveCount(0);
    expect(await page.locator("#world").getAttribute("transform")).not.toBe(viewBefore);
    await expect(page.locator("#rail button.active")).toHaveCount(1);
    await expect(page.locator('#rail button[data-f="L2"]')).toHaveClass(/active/);
  });
});

test.describe("手机端：微信 UA 安全区", () => {
  test.use({
    userAgent: WECHAT_UA,
    viewport: { width: 390, height: 844 },
    isMobile: true,
    hasTouch: true,
    deviceScaleFactor: 2
  });

  test("微信内置浏览器顶部不重复留白，摘要卡与详情抽屉不溢出", async ({ page }) => {
    await page.goto(`/?start=南门&end=D202&${NO_PROMPT}`);
    const summary = page.getByRole("region", { name: "路线预览摘要" });
    await expect(summary).toBeVisible();
    await expect(page.locator("body")).toHaveClass(/wechat/);
    expect(await page.evaluate(() => getComputedStyle(document.body).getPropertyValue("--safe-top").trim())).toBe(
      "0px"
    );

    const topBar = page.locator(".mobile-top-bar");
    const pill = page.getByRole("button", { name: "编辑路线起点和终点" });
    const rail = page.locator("#rail");
    await expect(topBar).toBeVisible();
    const topBarBox = await topBar.boundingBox();
    const pillBox = await pill.boundingBox();
    const railBox = await rail.boundingBox();
    const cardBox = await summary.boundingBox();
    expect(topBarBox).not.toBeNull();
    expect(pillBox).not.toBeNull();
    expect(railBox).not.toBeNull();
    expect(cardBox).not.toBeNull();
    expect(pillBox!.y).toBeLessThanOrEqual(12);
    expect(railBox!.y).toBeGreaterThanOrEqual(pillBox!.y + pillBox!.height);
    expect(cardBox!.y).toBeGreaterThan(topBarBox!.y + topBarBox!.height);
    expect(cardBox!.y + cardBox!.height).toBeLessThanOrEqual(844);
    expect(cardBox!.x).toBeGreaterThanOrEqual(0);
    expect(cardBox!.x + cardBox!.width).toBeLessThanOrEqual(390);
    expect(
      await page.evaluate(() => {
        const shell = document.querySelector<HTMLElement>(".app-shell");
        return shell ? shell.scrollWidth <= shell.clientWidth + 1 : false;
      })
    ).toBe(true);
    await page.screenshot({ path: resolve(screenshotDir, "wechat-mobile-route-summary.png"), animations: "disabled" });

    await summary.getByRole("button", { name: "查看路线" }).click();
    const details = page.getByRole("dialog", { name: "路线详情" });
    await expect(details).toBeVisible();
    await page.waitForTimeout(350);
    const expand = details.getByRole("button", { name: "展开全部路线" });
    await expect(expand).toBeVisible();
    const expandBox = await expand.boundingBox();
    expect(expandBox).not.toBeNull();
    expect(expandBox!.y + expandBox!.height).toBeLessThanOrEqual(844);
    await expect(details.getByRole("button", { name: "关闭路线详情" })).toBeVisible();
  });
});

test.describe("手机端：矮屏 375 × 667", () => {
  test.use({
    viewport: { width: 375, height: 667 },
    isMobile: true,
    hasTouch: true,
    deviceScaleFactor: 2
  });

  test("矮屏下摘要卡与详情折叠 CTA 可见且不重叠不溢出", async ({ page }) => {
    await page.goto(`/?start=南门&end=D202&${NO_PROMPT}`);
    const summary = page.getByRole("region", { name: "路线预览摘要" });
    await expect(summary).toBeVisible();
    const pill = page.getByRole("button", { name: "编辑路线起点和终点" });
    const pillBox = await pill.boundingBox();
    const cardBox = await summary.boundingBox();
    expect(pillBox).not.toBeNull();
    expect(cardBox).not.toBeNull();
    expect(cardBox!.y).toBeGreaterThan(pillBox!.y + pillBox!.height);
    expect(cardBox!.y + cardBox!.height).toBeLessThanOrEqual(667);
    expect(cardBox!.x).toBeGreaterThanOrEqual(0);
    expect(cardBox!.x + cardBox!.width).toBeLessThanOrEqual(375);
    await expect(summary.getByRole("button", { name: "查看路线" })).toBeVisible();
    await expect(summary.getByRole("button", { name: "开始导航" })).toBeVisible();
    expect(
      await page.evaluate(() => {
        const shell = document.querySelector<HTMLElement>(".app-shell");
        return shell ? shell.scrollWidth <= shell.clientWidth + 1 : false;
      })
    ).toBe(true);
    await page.screenshot({ path: resolve(screenshotDir, "mobile-short-route-summary.png"), animations: "disabled" });

    await summary.getByRole("button", { name: "查看路线" }).click();
    const details = page.getByRole("dialog", { name: "路线详情" });
    await expect(details).toBeVisible();
    await page.waitForTimeout(350);
    const expand = details.getByRole("button", { name: "展开全部路线" });
    await expect(expand).toBeVisible();
    const expandBox = await expand.boundingBox();
    expect(expandBox).not.toBeNull();
    expect(expandBox!.y).toBeGreaterThanOrEqual(0);
    expect(expandBox!.y + expandBox!.height).toBeLessThanOrEqual(667);
    await page.screenshot({
      path: resolve(screenshotDir, "mobile-short-route-details-collapsed.png"),
      animations: "disabled"
    });
  });
});
