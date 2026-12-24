import { mkdirSync } from "node:fs";
import { resolve } from "node:path";
import type { Page } from "@playwright/test";
import { expect, test } from "./support/fixtures";

const screenshotDir = resolve(process.env.PLANNER_SEARCH_SCREENSHOT_DIR || "artifacts/planner-search");
mkdirSync(screenshotDir, { recursive: true });

const NO_PROMPT = "compass=unsupported";

async function installVisualKeyboardMock(page: Page): Promise<void> {
  await page.addInitScript(() => {
    const viewport = new EventTarget();
    let height = window.innerHeight;
    let offsetTop = 0;
    Object.defineProperties(viewport, {
      width: { get: () => window.innerWidth },
      height: { get: () => height },
      offsetTop: { get: () => offsetTop },
      offsetLeft: { get: () => 0 },
      pageTop: { get: () => offsetTop },
      pageLeft: { get: () => 0 },
      scale: { get: () => 1 }
    });
    Object.defineProperty(window, "visualViewport", {
      configurable: true,
      get: () => viewport
    });
    (window as Window & { __setVirtualKeyboard?: (open: boolean) => void }).__setVirtualKeyboard = (open) => {
      height = window.innerHeight - (open ? 336 : 0);
      offsetTop = 0;
      viewport.dispatchEvent(new Event("resize"));
    };
  });
}

async function setVisualKeyboard(page: Page, open: boolean): Promise<void> {
  await page.evaluate((isOpen) => {
    (window as Window & { __setVirtualKeyboard?: (open: boolean) => void }).__setVirtualKeyboard?.(isOpen);
  }, open);
}

test.describe("桌面端：Planner / Search 新表面", () => {
  test.use({ viewport: { width: 1440, height: 900 } });

  test("全屏地图 + 左侧规划卡、快捷推荐、内联建议与视觉基线", async ({ page }) => {
    await page.goto(`/?start=南门&end=D202&${NO_PROMPT}`);
    const planner = page.getByRole("complementary", { name: "路线规划面板" });
    await expect(planner).toBeVisible();
    await expect(page.locator("#map")).toBeVisible();
    await expect(page.locator(".panel")).toHaveCount(0);
    await expect(planner.getByRole("heading", { name: "校园导航" })).toBeVisible();
    await expect(planner.getByRole("button", { name: "打开设置" })).toBeVisible();
    await expect(page.getByRole("region", { name: "路线摘要" })).toBeVisible();
    await page.screenshot({ path: resolve(screenshotDir, "desktop-planner.png"), animations: "disabled" });

    const input = page.getByRole("combobox", { name: "搜索起点" });
    await input.click();
    await expect(page.getByRole("region", { name: "推荐校门" })).toBeVisible();
    await expect(page.getByRole("region", { name: "年级与班级快捷选择" })).toBeVisible();
    await expect(page.getByRole("region", { name: "常用地点" })).toBeVisible();
    await expect(page.getByRole("button", { name: "设为起点：南门", exact: true })).toBeVisible();
    await page.screenshot({
      path: resolve(screenshotDir, "desktop-search-quick.png"),
      animations: "disabled"
    });

    await input.fill("高一1班");
    const suggestions = page.getByRole("region", { name: /搜索建议/ });
    await expect(suggestions).toBeVisible();
    await expect(page.getByRole("option").first()).toContainText("高一(1)班");
    await expect(page.getByRole("option").first()).toContainText("C520");
    await expect(page.getByRole("option").first()).toContainText("L5");
    await input.press("ArrowDown");
    await expect(page.getByRole("option").first()).toHaveAttribute("aria-selected", "true");
    await expect(input).toHaveAttribute("aria-activedescendant", /option-0/);
    await page.screenshot({
      path: resolve(screenshotDir, "desktop-search-suggestions.png"),
      animations: "disabled"
    });
    await input.press("Escape");
    await expect(suggestions).toHaveCount(0);
  });
});

test.describe("手机端：Planner / Search 新表面", () => {
  test.use({
    viewport: { width: 390, height: 844 },
    isMobile: true,
    hasTouch: true,
    deviceScaleFactor: 2
  });

  test("首页布局：无顶部搜索栏、楼层与设置同排、地图控件在下方、校徽与双栏起终点", async ({ page }) => {
    await page.goto(`/?${NO_PROMPT}`);
    const home = page.getByRole("region", { name: "开始规划路线" });
    await expect(home).toBeVisible();
    await expect(page.locator("#map")).toBeVisible();
    await expect(page.getByRole("combobox")).toHaveCount(0);
    await expect(page.getByRole("region", { name: "路线预览摘要" })).toHaveCount(0);
    await expect(page.locator("#routeLayer .route-line")).toHaveCount(0);
    await expect(page.getByRole("button", { name: /修改起点或终点/ })).toHaveCount(0);

    const settingsButton = page.getByRole("button", { name: "打开设置" });
    const rail = page.locator("#rail");
    const mapControls = page.getByRole("group", { name: "地图控制", exact: true });
    await expect(settingsButton).toBeVisible();
    await expect(rail).toBeVisible();
    await expect(rail.locator("button")).toHaveCount(17);
    await expect(mapControls).toBeVisible();

    const railBox = await rail.boundingBox();
    const settingsBox = await settingsButton.boundingBox();
    const controlsBox = await mapControls.boundingBox();
    expect(railBox).not.toBeNull();
    expect(settingsBox).not.toBeNull();
    expect(controlsBox).not.toBeNull();
    expect(Math.abs(railBox!.y - settingsBox!.y)).toBeLessThanOrEqual(2);
    expect(Math.abs(railBox!.y + railBox!.height / 2 - (settingsBox!.y + settingsBox!.height / 2))).toBeLessThanOrEqual(
      2
    );
    expect(railBox!.x + railBox!.width).toBeLessThanOrEqual(settingsBox!.x);
    expect(controlsBox!.y).toBeGreaterThanOrEqual(settingsBox!.y + settingsBox!.height);

    await expect(home.locator('img[alt="深圳中学校徽"]')).toBeVisible();
    await expect(home.getByRole("heading", { name: "深圳中学导航" })).toBeVisible();
    await expect(home).toContainText("搜索教室、班级或校门，查看分步路线");
    const startRow = home.getByRole("button", { name: "起点：选择起点" });
    const endRow = home.getByRole("button", { name: "终点：选择终点" });
    await expect(startRow).toBeVisible();
    await expect(endRow).toBeVisible();
    await expect(home.getByRole("button", { name: /设为/ })).toHaveCount(0);
    await expect(home).not.toContainText("推荐校门");
    await expect(home).not.toContainText("常用地点");
    await page.screenshot({ path: resolve(screenshotDir, "mobile-home.png"), animations: "disabled" });
  });

  test("搜索抽屉：默认展开不聚焦、折叠态仅由输入触发、上方建议浮层与选完一端恢复展开", async ({ page }) => {
    await page.goto(`/?${NO_PROMPT}`);
    const home = page.getByRole("region", { name: "开始规划路线" });
    await home.getByRole("button", { name: "终点：选择终点" }).click();

    const dialog = page.getByRole("dialog", { name: "规划路线" });
    await expect(dialog).toBeVisible();
    await expect(dialog).toBeFocused();
    await expect(page.getByRole("combobox", { name: "搜索终点" })).not.toBeFocused();
    await expect(page.getByRole("button", { name: /^(折叠面板|展开面板)$/ })).toHaveCount(0);

    const grabber = dialog.getByRole("button", { name: "向下拖动可关闭面板" });
    await expect(grabber).toBeVisible();
    await expect(grabber).not.toHaveAttribute("aria-expanded");
    await grabber.click();
    await expect(page.getByRole("region", { name: "推荐校门" })).toBeVisible();
    await expect(page.getByRole("region", { name: "年级与班级快捷选择" })).toBeVisible();
    await expect(page.getByRole("region", { name: "常用地点" })).toBeVisible();
    await expect(page.getByRole("button", { name: "设为终点：南门", exact: true })).toBeVisible();
    const gradeSelect = page.getByRole("combobox", { name: "年级" });
    const classSelect = page.getByRole("combobox", { name: "班级" });
    await expect(gradeSelect).toHaveValue("高一");
    await expect(classSelect).toHaveValue("");
    await expect(classSelect.locator("option", { hasText: "高一(1)班" })).toHaveCount(1);
    await page.screenshot({
      path: resolve(screenshotDir, "mobile-search-recommend.png"),
      animations: "disabled"
    });

    const input = page.getByRole("combobox", { name: "搜索终点" });
    await input.click();
    await expect(page.getByRole("region", { name: "推荐校门" })).toHaveCount(0);
    await expect(input).toBeFocused();
    await input.fill("高一1班");
    const overlay = page.getByRole("region", { name: /搜索建议/ });
    await expect(overlay).toBeVisible();
    await expect(page.getByRole("option").first()).toContainText("高一(1)班");
    await expect(page.getByRole("option").first()).toContainText("C520");
    await expect(page.getByRole("option").first()).toContainText("L5");
    const overlayBox = await overlay.boundingBox();
    const dialogBox = await dialog.boundingBox();
    expect(overlayBox).not.toBeNull();
    expect(dialogBox).not.toBeNull();
    expect(overlayBox!.y).toBeLessThan(dialogBox!.y);
    expect(overlayBox!.y).toBeGreaterThanOrEqual(0);
    expect(overlayBox!.x).toBeGreaterThanOrEqual(0);
    expect(overlayBox!.x + overlayBox!.width).toBeLessThanOrEqual(390);
    await page.screenshot({
      path: resolve(screenshotDir, "mobile-search-suggestions.png"),
      animations: "disabled"
    });

    await page.getByRole("option").first().click();
    await expect(dialog).toBeVisible();
    await expect(overlay).toHaveCount(0);
    await expect(page.getByRole("button", { name: "编辑终点" })).toContainText("C520 高一(1)班");
    const startInput = page.getByRole("combobox", { name: "搜索起点" });
    await expect(startInput).toBeVisible();
    await expect(startInput).not.toBeFocused();
    await expect(page.getByRole("region", { name: "推荐校门" })).toBeVisible();
    await expect(page.getByRole("button", { name: "设为起点：南门", exact: true })).toBeVisible();

    await page.getByRole("button", { name: "设为起点：南门", exact: true }).click();
    await expect(dialog).toHaveCount(0);
    await expect(page.getByRole("region", { name: "路线预览摘要" })).toBeVisible();
  });

  test("起终点切换默认推荐、选择校门直接填入且不唤起键盘", async ({ page }) => {
    await page.goto(`/?${NO_PROMPT}`);
    const home = page.getByRole("region", { name: "开始规划路线" });
    await home.getByRole("button", { name: "起点：选择起点" }).click();
    const dialog = page.getByRole("dialog", { name: "规划路线" });
    await expect(dialog).toBeVisible();
    await expect(page.getByRole("combobox", { name: "搜索起点" })).not.toBeFocused();
    await expect(page.getByRole("button", { name: "设为起点：南门", exact: true })).toBeVisible();

    await page.getByRole("button", { name: "编辑终点" }).click();
    const endInput = page.getByRole("combobox", { name: "搜索终点" });
    await expect(endInput).toBeVisible();
    await expect(endInput).not.toBeFocused();
    await expect(page.getByRole("region", { name: "推荐校门" })).toBeVisible();
    await expect(page.getByRole("button", { name: "设为终点：南门", exact: true })).toBeVisible();
    await expect(page.getByRole("region", { name: "年级与班级快捷选择" })).toBeVisible();

    await page.getByRole("button", { name: "设为终点：南门", exact: true }).click();
    await expect(page.getByRole("button", { name: "编辑终点" })).toContainText("南门");
    await expect(page.getByRole("region", { name: "推荐校门" })).toBeVisible();
    await expect(page.getByRole("button", { name: "设为起点：东门", exact: true })).toBeVisible();
    const startInput = page.getByRole("combobox", { name: "搜索起点" });
    await expect(startInput).toBeVisible();
    await expect(startInput).not.toBeFocused();

    await page.getByRole("button", { name: "设为起点：东门", exact: true }).click();
    await expect(dialog).toHaveCount(0);
    const summary = page.getByRole("region", { name: "路线预览摘要" });
    await expect(summary).toBeVisible();
    await expect(summary).toContainText("东门");
    await expect(summary).toContainText("南门");
  });

  test("点击输入框一次即可聚焦，关闭软键盘后恢复推荐地点", async ({ page }) => {
    await installVisualKeyboardMock(page);
    await page.goto(`/?${NO_PROMPT}`);
    const home = page.getByRole("region", { name: "开始规划路线" });
    await home.getByRole("button", { name: "终点：选择终点" }).click();
    const dialog = page.getByRole("dialog", { name: "规划路线" });
    await expect(dialog).toBeVisible();
    const input = page.getByRole("combobox", { name: "搜索终点" });
    await expect(input).not.toBeFocused();

    await input.click();
    await expect(input).toBeFocused();
    await expect(page.getByRole("region", { name: "推荐校门" })).toHaveCount(0);

    await setVisualKeyboard(page, true);
    await expect(input).toBeFocused();
    await expect(page.getByRole("region", { name: "推荐校门" })).toHaveCount(0);

    await setVisualKeyboard(page, false);
    await expect(page.getByRole("region", { name: "推荐校门" })).toBeVisible();
    await expect(page.getByRole("region", { name: "年级与班级快捷选择" })).toBeVisible();
    await expect(page.getByRole("region", { name: "常用地点" })).toBeVisible();
    await expect(input).not.toBeFocused();
    await expect(dialog).toBeVisible();
  });

  test("搜索建议浮层：无结果空态、示例 chips、清空消失与关闭按钮", async ({ page }) => {
    await page.goto(`/?${NO_PROMPT}`);
    const home = page.getByRole("region", { name: "开始规划路线" });
    await home.getByRole("button", { name: "起点：选择起点" }).click();
    const dialog = page.getByRole("dialog", { name: "规划路线" });
    await expect(dialog).toBeVisible();
    const input = page.getByRole("combobox", { name: "搜索起点" });
    await input.click();
    await input.fill("不存在的房间xyz");
    const overlay = page.getByRole("region", { name: /搜索建议/ });
    await expect(overlay).toBeVisible();
    await expect(overlay).toContainText("没有找到「不存在的房间xyz」");
    await expect(overlay).toContainText("试试 D202、形体室、南门");
    for (const term of ["D202", "形体室", "高一1班", "南门"]) {
      await expect(overlay.getByRole("button", { name: term, exact: true })).toBeVisible();
    }
    await overlay.getByRole("button", { name: "D202", exact: true }).click();
    await expect(input).toHaveValue("D202");
    await expect(page.getByRole("option").first()).toContainText("D202");
    await page.getByRole("button", { name: "清空起点搜索内容" }).click();
    await expect(page.getByRole("region", { name: /搜索建议/ })).toHaveCount(0);
    await expect(input).toHaveValue("");
    await expect(page.getByRole("region", { name: "推荐校门" })).toHaveCount(0);

    await input.fill("高一1班");
    await expect(page.getByRole("region", { name: /搜索建议/ })).toBeVisible();
    await page.getByRole("button", { name: "关闭搜索建议" }).click();
    await expect(dialog).toHaveCount(0);
    await expect(home).toBeVisible();
  });

  test("Esc 关闭恢复焦点、常用地点与抽屉内交换起终点", async ({ page }) => {
    await page.goto(`/?${NO_PROMPT}`);
    const home = page.getByRole("region", { name: "开始规划路线" });
    const startRow = home.getByRole("button", { name: "起点：选择起点" });
    await startRow.click();
    const dialog = page.getByRole("dialog", { name: "规划路线" });
    await expect(dialog).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(dialog).toHaveCount(0);
    await expect(startRow).toBeFocused();

    await startRow.click();
    await expect(dialog).toBeVisible();
    await page.getByRole("button", { name: "设为起点：大报告厅", exact: true }).click();
    await expect(page.getByRole("button", { name: "编辑起点" })).toContainText("B203 大报告厅");
    await expect(page.getByRole("combobox", { name: "搜索终点" })).toBeVisible();
    await page.getByRole("button", { name: "交换起点和终点" }).click();
    await expect(page.getByRole("button", { name: "编辑终点" })).toContainText("B203 大报告厅");
    await expect(page.getByRole("combobox", { name: "搜索起点" })).toBeVisible();
    await page.getByRole("button", { name: "设为起点：东门", exact: true }).click();
    await expect(dialog).toHaveCount(0);
    const summary = page.getByRole("region", { name: "路线预览摘要" });
    await expect(summary).toBeVisible();
    await expect(summary).toContainText("东门");
    await expect(summary).toContainText("B203");
  });

  test("地图点选入口与同起终点错误态及恢复", async ({ page }) => {
    await page.goto(`/?f=L2&z=1.2&cx=4045&cy=4158.8&${NO_PROMPT}`);
    const home = page.getByRole("region", { name: "开始规划路线" });
    await home.getByRole("button", { name: "起点：选择起点" }).click();
    const dialog = page.getByRole("dialog", { name: "规划路线" });
    await expect(dialog).toBeVisible();
    await page.getByRole("button", { name: "在地图上点选起点" }).click();
    await expect(dialog).toHaveCount(0);
    const pickHint = page.locator("#pickHint");
    await expect(pickHint).toBeVisible();
    await expect(pickHint).toHaveText("点击地图选择起点");
    const mapBox = await page.locator("#map").boundingBox();
    expect(mapBox).not.toBeNull();
    await page.mouse.click(mapBox!.x + mapBox!.width / 2, mapBox!.y + mapBox!.height / 2);
    await expect(pickHint).toBeHidden();
    await expect(page.getByRole("button", { name: "编辑起点" })).toContainText("D202");
    await expect(dialog).toBeVisible();
    await expect(page.getByRole("combobox", { name: "搜索终点" })).toBeVisible();
    await expect(page.getByRole("combobox", { name: "搜索终点" })).not.toBeFocused();

    await page.goto(`/?${NO_PROMPT}`);
    const home2 = page.getByRole("region", { name: "开始规划路线" });
    await home2.getByRole("button", { name: "起点：选择起点" }).click();
    await page.getByRole("button", { name: "设为起点：南门", exact: true }).click();
    await page.getByRole("button", { name: "设为终点：南门", exact: true }).click();
    const errorCard = page.getByRole("alert");
    await expect(errorCard).toContainText("起点和终点相同");
    await expect(page.locator("#toast")).toHaveText("起点和终点相同，请更换其中一个");
    await expect(page.getByRole("region", { name: "路线预览摘要" })).toHaveCount(0);
    await expect(page.getByRole("button", { name: "修改起点或终点" })).toBeVisible();
    await expect(page.getByRole("region", { name: "开始规划路线" })).toHaveCount(0);
    await page.screenshot({
      path: resolve(screenshotDir, "mobile-search-error.png"),
      animations: "disabled"
    });

    await errorCard.getByRole("button", { name: "修改终点" }).click();
    const dialog2 = page.getByRole("dialog", { name: "规划路线" });
    await expect(dialog2).toBeVisible();
    await expect(page.getByRole("combobox", { name: "搜索终点" })).toBeVisible();
    await page.getByRole("button", { name: "设为终点：东门", exact: true }).click();
    await expect(dialog2).toHaveCount(0);
    await expect(page.getByRole("alert")).toHaveCount(0);
    await expect(page.getByRole("region", { name: "路线预览摘要" })).toBeVisible();
  });

  test("软键盘弹出（visualViewport 缩小）时搜索抽屉与输入框上浮到键盘上方", async ({ page }) => {
    await installVisualKeyboardMock(page);

    await page.goto(`/?${NO_PROMPT}`);
    const home = page.getByRole("region", { name: "开始规划路线" });
    await home.getByRole("button", { name: "终点：选择终点" }).click();
    const dialog = page.getByRole("dialog", { name: "规划路线" });
    await expect(dialog).toBeVisible();
    const input = page.getByRole("combobox", { name: "搜索终点" });
    await input.click();
    await input.fill("高一1班");
    const overlay = page.getByRole("region", { name: /搜索建议/ });
    await expect(overlay).toBeVisible();

    await setVisualKeyboard(page, true);
    const keyboardTop = await page.evaluate(() => window.visualViewport?.height ?? window.innerHeight);
    expect(keyboardTop).toBe(844 - 336);

    await expect
      .poll(async () => {
        const box = await dialog.boundingBox();
        return box ? box.y >= 0 && box.y + box.height <= keyboardTop + 1 : false;
      })
      .toBe(true);

    const [dialogBox, inputBox, overlayBox, hintBox] = await Promise.all([
      dialog.boundingBox(),
      input.boundingBox(),
      overlay.boundingBox(),
      page.getByText(/点右侧图钉可在地图上点选/).boundingBox()
    ]);
    expect(dialogBox).not.toBeNull();
    expect(inputBox).not.toBeNull();
    expect(overlayBox).not.toBeNull();
    expect(hintBox).not.toBeNull();
    expect(dialogBox!.y).toBeGreaterThanOrEqual(0);
    expect(dialogBox!.y + dialogBox!.height).toBeLessThanOrEqual(keyboardTop + 1);
    expect(inputBox!.y).toBeGreaterThanOrEqual(0);
    expect(inputBox!.y + inputBox!.height).toBeLessThanOrEqual(keyboardTop + 1);
    expect(overlayBox!.y).toBeGreaterThanOrEqual(0);
    expect(overlayBox!.y + overlayBox!.height).toBeLessThanOrEqual(inputBox!.y);
    expect(overlayBox!.y + overlayBox!.height).toBeLessThanOrEqual(keyboardTop);
    // 面板底部紧跟内容（仅保留 8px 内边距），不再留下键盘到输入区的空白
    expect(dialogBox!.y + dialogBox!.height - (hintBox!.y + hintBox!.height)).toBeLessThanOrEqual(16);
  });
});
