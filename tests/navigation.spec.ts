import { mkdirSync } from "node:fs";
import { resolve } from "node:path";
import type { Page } from "@playwright/test";
import { expect, test } from "./support/fixtures";

const screenshotDir = resolve(process.env.NAVIGATION_SCREENSHOT_DIR || "artifacts/navigation");
mkdirSync(screenshotDir, { recursive: true });

const NO_PROMPT = "compass=unsupported";
const PDR_PATTERN = /惯性|PDR|确认模式|校准|身高|偏移|回到我的位置/;

declare global {
  interface Window {
    __compassSetHeading?: (heading: number) => void;
    __navStatus?: () => {
      active: boolean;
      index: number;
      steps: number;
      preview: boolean;
      floor: string;
      navNext: string;
      navHint: string;
    };
  }
}

function worldRotation(transform: string | null): number {
  if (!transform) return 0;
  const match = /rotate\((-?[\d.]+)\)/.exec(transform);
  return match ? Number(match[1]) : 0;
}

async function navLayout(page: Page): Promise<void> {
  const navBox = await page.getByRole("banner", { name: "当前导航指令" }).boundingBox();
  const cardBox = await page.getByRole("contentinfo", { name: "当前路段控制" }).boundingBox();
  const viewport = page.viewportSize();
  expect(navBox).not.toBeNull();
  expect(cardBox).not.toBeNull();
  expect(viewport).not.toBeNull();
  expect(navBox!.x).toBeGreaterThanOrEqual(0);
  expect(navBox!.y).toBeGreaterThanOrEqual(0);
  expect(navBox!.x + navBox!.width).toBeLessThanOrEqual(viewport!.width + 1);
  expect(cardBox!.x).toBeGreaterThanOrEqual(0);
  expect(cardBox!.y).toBeGreaterThanOrEqual(0);
  expect(cardBox!.x + cardBox!.width).toBeLessThanOrEqual(viewport!.width + 1);
  expect(cardBox!.y + cardBox!.height).toBeLessThanOrEqual(viewport!.height + 1);
  expect(navBox!.y + navBox!.height).toBeLessThan(cardBox!.y);
  expect(navBox!.width).toBeLessThanOrEqual(viewport!.width);
}

test.describe("桌面端：Navigation 新表面", () => {
  test.use({ viewport: { width: 1440, height: 900 } });

  test("指令条、缩略图、剩余与进度、步骤切换、键盘、完成与截图基线", async ({ page }) => {
    await page.goto(`/?start=南门&end=D202&${NO_PROMPT}`);
    const summary = page.getByRole("region", { name: "路线摘要" });
    const startBtn = summary.getByRole("button", { name: "开始导航" });
    await expect(summary).toBeVisible();
    const transformBefore = await page.locator("#world").getAttribute("transform");
    await startBtn.click();

    const nav = page.getByRole("banner", { name: "当前导航指令" });
    const segment = page.getByRole("contentinfo", { name: "当前路段控制" });
    await expect(nav).toBeVisible();
    await expect(segment).toBeVisible();
    await expect(nav).toBeFocused();
    await expect.poll(async () => await page.locator("#world").getAttribute("transform")).not.toBe(transformBefore);

    const count = nav.locator(".nav-step-count");
    await expect(count).toHaveText(/^1\/\d+$/);
    const total = Number((await count.innerText()).split("/")[1]);
    expect(total).toBeGreaterThan(1);
    await expect(nav.getByRole("heading", { level: 2 })).not.toHaveText(/^\s*$/);
    const headerText = await nav.innerText();
    expect(headerText).toMatch(/\d+\s*(米|公里)|换层|出入|已到达/);
    expect(headerText).toMatch(/L\d+|室外|校园地面|B1/);
    expect(headerText).toMatch(/约\s+\d+\s*步/);
    expect(headerText).toMatch(/直行|左转|右转|稍向|步行|楼梯|电梯|出入|到达/);
    const tags = nav.locator(".nav-tag");
    expect(await tags.count()).toBeGreaterThanOrEqual(3);

    const thumb = segment.getByRole("img", { name: /当前路段缩略图/ });
    await expect(thumb).toBeVisible();
    await expect(thumb.locator(".route-thumb-svg svg")).toHaveCount(1);
    expect(await thumb.locator(".route-thumb-svg path").count()).toBeGreaterThan(2);
    await expect(segment).toContainText(/剩余\s+\d+(\.\d+)?\s*(米|公里)/);
    await expect(segment).toContainText(/约\s+\d+\s*分钟/);

    const progress = segment.getByRole("progressbar", { name: /导航进度/ });
    await expect(progress).toHaveAttribute("aria-valuenow", "1");
    await expect(progress).toHaveAttribute("aria-valuemax", String(total));
    await expect(progress).toHaveAttribute("aria-valuetext", `第 1 步，共 ${total} 步`);

    const prev = segment.getByRole("button", { name: "上一步" });
    const next = segment.getByRole("button", { name: "下一步" });
    const finish = segment.getByRole("button", { name: "完成导航" });
    await expect(prev).toBeDisabled();
    await expect(next).toBeEnabled();
    await expect(finish).toBeEnabled();
    await expect(nav.getByRole("button", { name: "打开设置" })).toBeVisible();
    await expect(nav.getByRole("link", { name: "反馈" })).toHaveAttribute("href", "https://v.wjx.cn/vm/euhnZf9.aspx");
    expect(await page.locator(".nav-overlay").innerText()).not.toMatch(PDR_PATTERN);

    await navLayout(page);
    const desktopWidth = await nav.evaluate((el) => el.getBoundingClientRect().width);
    expect(desktopWidth).toBeLessThanOrEqual(720);
    await page.screenshot({ path: resolve(screenshotDir, "desktop-navigation.png"), animations: "disabled" });

    const firstHeader = await nav.innerText();
    const firstSegment = await segment.innerText();
    const stepOneTransform = await page.locator("#world").getAttribute("transform");
    await next.click();
    await expect(count).toHaveText(/^2\/\d+$/);
    await expect(prev).toBeEnabled();
    await expect
      .poll(async () => `${await nav.innerText()}|${await segment.innerText()}`)
      .not.toBe(`${firstHeader}|${firstSegment}`);
    await expect.poll(async () => await page.locator("#world").getAttribute("transform")).not.toBe(stepOneTransform);
    await expect(progress).toHaveAttribute("aria-valuenow", "2");
    await expect(page.locator("#routeLayer .step-glow")).not.toHaveCount(0);

    await prev.click();
    await expect(count).toHaveText(/^1\/\d+$/);
    await page.keyboard.press("ArrowRight");
    await expect(count).toHaveText(/^2\/\d+$/);
    await page.keyboard.press("ArrowLeft");
    await expect(count).toHaveText(/^1\/\d+$/);

    for (let i = 1; i < total; i++) await next.click();
    await expect(count).toHaveText(`${total}/${total}`);
    await expect(next).toBeDisabled();
    await expect(finish).toBeEnabled();
    await expect(progress).toHaveAttribute("aria-valuenow", String(total));
    await expect(segment).toContainText("已到达");
    await expect(segment).toContainText("D202");

    await finish.click();
    await expect(nav).toHaveCount(0);
    await expect(segment).toHaveCount(0);
    await expect(summary).toBeVisible();
    await expect(startBtn).toBeFocused();
  });

  test("设置入口与 Esc 只关闭设置、反馈/仓库入口与无 PDR 控件", async ({ page }) => {
    await page.goto(`/?start=南门&end=D202&${NO_PROMPT}`);
    const summary = page.getByRole("region", { name: "路线摘要" });
    await summary.getByRole("button", { name: "开始导航" }).click();
    const nav = page.getByRole("banner", { name: "当前导航指令" });
    await expect(nav).toBeVisible();
    const trigger = nav.getByRole("button", { name: "打开设置" });
    await trigger.click();

    const dialog = page.getByRole("dialog", { name: "设置" });
    await expect(dialog).toBeVisible();
    await expect(dialog.getByRole("link", { name: /项目仓库/ })).toHaveAttribute(
      "href",
      "https://github.com/Anat0le7204/SMS_Navigator"
    );
    await expect(dialog.getByRole("link", { name: /反馈问题/ })).toHaveAttribute(
      "href",
      "https://v.wjx.cn/vm/euhnZf9.aspx"
    );
    await page.keyboard.press("Escape");
    await expect(dialog).toBeHidden();
    await expect(nav).toBeVisible();
    await expect(trigger).toBeFocused();
    expect(await page.locator(".nav-overlay").innerText()).not.toMatch(PDR_PATTERN);

    await page.keyboard.press("Escape");
    await expect(nav).toHaveCount(0);
    await expect(summary).toBeVisible();
  });

  test("?nav=1 直接导航、ArrowRight 在末步完成退出与公开钩子", async ({ page }) => {
    await page.goto(`/?start=南门&end=D202&nav=1&${NO_PROMPT}`);
    const nav = page.getByRole("banner", { name: "当前导航指令" });
    const segment = page.getByRole("contentinfo", { name: "当前路段控制" });
    await expect(nav).toBeVisible();
    await expect(nav.locator(".nav-step-count")).toHaveText(/^1\/\d+$/);
    expect(await page.evaluate(() => window.__navStatus?.())).toMatchObject({
      active: true,
      index: 0,
      navNext: "下一步"
    });
    const total = await page.evaluate(() => window.__navStatus?.().steps ?? 0);
    for (let i = 0; i < total; i++) await page.keyboard.press("ArrowRight");
    await expect(nav).toHaveCount(0);
    await expect(segment).toHaveCount(0);
    await expect(page.getByRole("region", { name: "路线摘要" })).toBeVisible();
    expect(await page.evaluate(() => window.__navStatus?.().active)).toBe(false);

    await page.goto(`/?start=南门&end=D202&nav=1&${NO_PROMPT}`);
    await expect(nav).toBeVisible();
    await nav.getByRole("button", { name: "退出导航" }).click();
    await expect(nav).toHaveCount(0);
    await expect(page.getByRole("region", { name: "路线摘要" })).toBeVisible();
  });

  test("?compass=sim&heading=90&nav=1 旋转地图、文字与标记正立、模拟钩子与性能探针", async ({ page }) => {
    await page.goto("/?start=南门&end=D202&compass=sim&heading=90&nav=1&perf=1");
    const nav = page.getByRole("banner", { name: "当前导航指令" });
    await expect(nav).toBeVisible();
    await expect
      .poll(async () => worldRotation(await page.locator("#world").getAttribute("transform")), { timeout: 5_000 })
      .toBeCloseTo(-90, 0);
    await expect
      .poll(async () => await page.locator("#labels text:visible").first().getAttribute("transform"), {
        timeout: 5_000
      })
      .toMatch(/^rotate\(90(?:\.00)? /);
    expect(await page.locator("#markerLayer .mk").first().getAttribute("transform")).toContain("rotate(90");
    expect(await page.locator(".nav-overlay").innerText()).not.toMatch(PDR_PATTERN);
    expect(await page.locator(".nav-overlay").getByText(/回到我的位置/)).toHaveCount(0);
    await expect.poll(async () => await page.title(), { timeout: 6_000 }).toMatch(/^PERF (n=|无旋转帧)/);
    await page.screenshot({ path: resolve(screenshotDir, "compass-rotated.png"), animations: "disabled" });

    await page.evaluate(() => window.__compassSetHeading?.(0));
    await expect
      .poll(async () => worldRotation(await page.locator("#world").getAttribute("transform")), { timeout: 5_000 })
      .toBeCloseTo(0, 0);
    await expect
      .poll(async () => await page.locator("#labels text:visible").first().getAttribute("transform"), {
        timeout: 5_000
      })
      .toBeNull();
    expect(await page.evaluate(() => window.__navStatus?.().active)).toBe(true);
  });
});

test.describe("手机端：Navigation 新表面", () => {
  test.use({
    viewport: { width: 390, height: 844 },
    isMobile: true,
    hasTouch: true,
    deviceScaleFactor: 2
  });

  test("摘要进入导航、布局、步骤切换、设置 Esc 与退出回摘要及截图基线", async ({ page }) => {
    await page.goto(`/?start=南门&end=D202&${NO_PROMPT}`);
    const summary = page.getByRole("region", { name: "路线预览摘要" });
    await expect(summary).toBeVisible();
    await summary.getByRole("button", { name: "开始导航" }).click();

    const nav = page.getByRole("banner", { name: "当前导航指令" });
    const segment = page.getByRole("contentinfo", { name: "当前路段控制" });
    await expect(nav).toBeVisible();
    await expect(segment).toBeVisible();
    await expect(nav.locator(".nav-step-count")).toHaveText(/^1\/\d+$/);
    await expect(segment.getByRole("img", { name: /当前路段缩略图/ }).locator(".route-thumb-svg svg")).toHaveCount(1);
    await expect(segment).toContainText(/剩余\s+\d+/);
    await expect(segment.getByRole("progressbar", { name: /导航进度/ })).toHaveAttribute("aria-valuenow", "1");
    await expect(segment.getByRole("button", { name: "上一步" })).toBeDisabled();
    await expect(segment.getByRole("button", { name: "下一步" })).toBeEnabled();
    await expect(segment.getByRole("button", { name: "完成导航" })).toBeEnabled();
    await navLayout(page);
    expect(
      await page.evaluate(() => {
        const shell = document.querySelector<HTMLElement>(".app-shell");
        return shell ? shell.scrollWidth <= shell.clientWidth + 1 : false;
      })
    ).toBe(true);
    expect(await page.locator(".nav-overlay").innerText()).not.toMatch(PDR_PATTERN);
    await page.screenshot({ path: resolve(screenshotDir, "mobile-navigation.png"), animations: "disabled" });

    const transformBefore = await page.locator("#world").getAttribute("transform");
    await segment.getByRole("button", { name: "下一步" }).click();
    await expect(nav.locator(".nav-step-count")).toHaveText(/^2\/\d+$/);
    await expect.poll(async () => await page.locator("#world").getAttribute("transform")).not.toBe(transformBefore);

    const trigger = nav.getByRole("button", { name: "打开设置" });
    await trigger.click();
    const dialog = page.getByRole("dialog", { name: "设置" });
    await expect(dialog).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(dialog).toBeHidden();
    await expect(nav).toBeVisible();
    await expect(trigger).toBeFocused();

    await nav.getByRole("button", { name: "退出导航" }).click();
    await expect(nav).toHaveCount(0);
    await expect(segment).toHaveCount(0);
    await expect(summary).toBeVisible();
    await expect(page.getByRole("button", { name: "编辑路线起点和终点" })).toBeVisible();
    await expect(page.locator("#mPreview")).toHaveCount(0);
  });

  test("?nav=1 直接导航、ArrowLeft/ArrowRight/Esc 与公开钩子", async ({ page }) => {
    await page.goto(`/?start=南门&end=D202&nav=1&${NO_PROMPT}`);
    const nav = page.getByRole("banner", { name: "当前导航指令" });
    const segment = page.getByRole("contentinfo", { name: "当前路段控制" });
    await expect(nav).toBeVisible();
    await expect(nav.locator(".nav-step-count")).toHaveText(/^1\/\d+$/);
    const total = await page.evaluate(() => window.__navStatus?.().steps ?? 0);
    for (let i = 1; i < total; i++) await page.keyboard.press("ArrowRight");
    await expect(nav.locator(".nav-step-count")).toHaveText(`${total}/${total}`);
    await expect(segment.getByRole("button", { name: "下一步" })).toBeDisabled();
    await expect(segment).toContainText("已到达");
    await page.keyboard.press("ArrowLeft");
    await expect(nav.locator(".nav-step-count")).toHaveText(`${total - 1}/${total}`);
    await page.keyboard.press("Escape");
    await expect(nav).toHaveCount(0);
    await expect(page.getByRole("region", { name: "路线预览摘要" })).toBeVisible();
    await expect(page.locator("#mPreview")).toHaveCount(0);
  });
});

test.describe("手机端矮屏：Navigation 新表面", () => {
  test.use({
    viewport: { width: 375, height: 667 },
    isMobile: true,
    hasTouch: true,
    deviceScaleFactor: 2
  });

  test("375 × 667 下导航条与路段卡不重叠不溢出且可操作", async ({ page }) => {
    await page.goto(`/?start=南门&end=D202&${NO_PROMPT}`);
    const summary = page.getByRole("region", { name: "路线预览摘要" });
    await summary.getByRole("button", { name: "开始导航" }).click();
    const nav = page.getByRole("banner", { name: "当前导航指令" });
    const segment = page.getByRole("contentinfo", { name: "当前路段控制" });
    await expect(nav).toBeVisible();
    await expect(segment).toBeVisible();
    await navLayout(page);
    expect(
      await page.evaluate(() => {
        const shell = document.querySelector<HTMLElement>(".app-shell");
        return shell ? shell.scrollWidth <= shell.clientWidth + 1 : false;
      })
    ).toBe(true);
    await expect(segment.getByRole("button", { name: "完成导航" })).toBeVisible();
    await page.screenshot({
      path: resolve(screenshotDir, "mobile-short-navigation.png"),
      animations: "disabled"
    });

    await segment.getByRole("button", { name: "完成导航" }).click();
    await expect(nav).toHaveCount(0);
    await expect(summary).toBeVisible();
  });
});
