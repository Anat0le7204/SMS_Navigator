import { mkdirSync } from "node:fs";
import { resolve } from "node:path";
import type { Locator } from "@playwright/test";
import { expect, test } from "./support/fixtures";

const screenshotDir = resolve(process.env.SETTINGS_SCREENSHOT_DIR || "artifacts/settings-baseline");
mkdirSync(screenshotDir, { recursive: true });

function insideDialog(dialog: Locator): Promise<boolean> {
  return dialog.evaluate((el) => el.contains(document.activeElement));
}

test.describe("桌面端：设置表面", () => {
  test.use({ viewport: { width: 1440, height: 900 } });

  test("桌面弹窗聚焦、焦点陷阱、Esc、遮罩、焦点恢复与视觉基线", async ({ page }) => {
    await page.goto("/?compass=sim");
    const trigger = page.getByRole("button", { name: "打开设置" });
    const dialog = page.getByRole("dialog", { name: "设置" });

    await trigger.click();
    await expect(dialog).toBeVisible();
    await expect(dialog.getByRole("button", { name: "关闭设置" })).toBeFocused();
    await expect(dialog.getByText("陀螺仪方向", { exact: true })).toBeVisible();
    await expect(dialog.getByText("教学楼电梯", { exact: true })).toBeVisible();
    await expect(dialog.getByText(/距离与时间说明/)).toBeVisible();
    await expect(dialog.getByText(/帮助与反馈/)).toBeVisible();
    expect(await dialog.innerText()).not.toMatch(/惯性|PDR|确认模式|校准|身高|偏移|回到我的位置/);

    await page.waitForTimeout(300);
    await page.screenshot({
      path: resolve(screenshotDir, "desktop-settings.png"),
      animations: "disabled"
    });

    for (let i = 0; i < 8; i++) {
      await page.keyboard.press(i % 2 === 0 ? "Tab" : "Shift+Tab");
      expect(await insideDialog(dialog)).toBe(true);
    }

    await page.keyboard.press("Escape");
    await expect(dialog).toBeHidden();
    await expect(trigger).toBeFocused();

    await trigger.click();
    await expect(dialog).toBeVisible();
    await page.mouse.click(5, 5);
    await expect(dialog).toBeHidden();
    await expect(trigger).toBeFocused();

    await trigger.click();
    await expect(dialog).toBeVisible();
    await dialog.getByRole("button", { name: "关闭设置" }).click();
    await expect(dialog).toBeHidden();
    await expect(trigger).toBeFocused();
  });
});

test.describe("手机端：设置抽屉表面", () => {
  test.use({
    viewport: { width: 390, height: 844 },
    isMobile: true,
    hasTouch: true,
    deviceScaleFactor: 2
  });

  test("手机抽屉折叠/展开、拖拽、遮罩、焦点管理与视觉基线", async ({ page }) => {
    await page.goto("/?start=南门&end=D202&compass=unsupported");
    const summary = page.getByRole("region", { name: "路线预览摘要" });
    await expect(summary).toBeVisible();
    const trigger = page.getByRole("button", { name: "打开设置" });
    await trigger.click();

    const dialog = page.getByRole("dialog", { name: "设置" });
    await expect(dialog).toBeVisible();
    await expect(dialog).toBeFocused();
    await expect(dialog.getByText("当前设备不支持指南针（模拟）", { exact: true })).toBeVisible();
    expect(await dialog.innerText()).not.toMatch(/惯性|PDR|确认模式|校准|身高|偏移|回到我的位置/);

    await page.keyboard.press("Shift+Tab");
    expect(await insideDialog(dialog)).toBe(true);

    await page.waitForTimeout(350);
    await page.screenshot({
      path: resolve(screenshotDir, "mobile-settings.png"),
      animations: "disabled"
    });

    await expect(dialog.getByRole("button", { name: "关闭设置" })).toBeVisible();
    // 设置抽屉不显示右上角折叠按钮，仅通过顶部拖拽条收起 / 展开
    await expect(dialog.getByRole("button", { name: /^(折叠面板|展开面板)$/ })).toHaveCount(0);

    const expandedGrabber = dialog.getByRole("button", { name: "折叠面板，可向下拖动" });
    await expect(expandedGrabber).toHaveAttribute("aria-expanded", "true");
    await expandedGrabber.click();
    const collapsedToggle = dialog.getByRole("button", { name: "展开面板，可向上拖动" });
    await expect(collapsedToggle).toHaveAttribute("aria-expanded", "false");
    await page.waitForTimeout(380);
    await collapsedToggle.click();
    await expect(dialog.getByRole("button", { name: "折叠面板，可向下拖动" })).toHaveAttribute("aria-expanded", "true");
    await page.waitForTimeout(380);

    const expandedBox = await expandedGrabber.boundingBox();
    expect(expandedBox).not.toBeNull();
    const ex = expandedBox!.x + expandedBox!.width / 2;
    const ey = expandedBox!.y + expandedBox!.height / 2;
    await page.mouse.move(ex, ey);
    await page.mouse.down();
    await page.mouse.move(ex, ey + 180, { steps: 8 });
    await page.mouse.up();
    await expect(dialog.getByRole("button", { name: "展开面板，可向上拖动" })).toHaveAttribute(
      "aria-expanded",
      "false"
    );
    await page.waitForTimeout(380);

    const collapsedGrabber = dialog.getByRole("button", { name: "展开面板，可向上拖动" });
    const collapsedBox = await collapsedGrabber.boundingBox();
    expect(collapsedBox).not.toBeNull();
    const cx = collapsedBox!.x + collapsedBox!.width / 2;
    const cy = collapsedBox!.y + collapsedBox!.height / 2;
    await page.mouse.move(cx, cy);
    await page.mouse.down();
    await page.mouse.move(cx, cy - 180, { steps: 8 });
    await page.mouse.up();
    await expect(dialog.getByRole("button", { name: "折叠面板，可向下拖动" })).toHaveAttribute("aria-expanded", "true");

    await page.mouse.click(5, 5);
    await expect(dialog).toBeHidden();
    await expect(summary).toBeVisible();
    await expect(trigger).toBeFocused();
  });

  test("导航中打开设置后 Esc 只关闭设置，不退出导航，并恢复焦点", async ({ page }) => {
    await page.goto("/?start=南门&end=D202&nav=1&compass=unsupported");
    const nav = page.getByRole("banner", { name: "当前导航指令" });
    await expect(nav).toBeVisible();
    const trigger = nav.getByRole("button", { name: "打开设置" });
    await trigger.click();

    const dialog = page.getByRole("dialog", { name: "设置" });
    await expect(dialog).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(dialog).toBeHidden();
    await expect(nav).toBeVisible();
    await expect(trigger).toBeFocused();

    await trigger.click();
    await expect(dialog).toBeVisible();
    await dialog.getByRole("button", { name: "关闭设置" }).click();
    await expect(dialog).toBeHidden();
    await expect(nav).toBeVisible();
    await expect(trigger).toBeFocused();
  });
});
