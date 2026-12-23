import { expect, test } from "./support/fixtures";

test.use({
  viewport: { width: 390, height: 844 },
  isMobile: true,
  hasTouch: true,
  deviceScaleFactor: 2
});

const NO_PROMPT = "compass=unsupported";

test.describe("手机端：搜索与路线预览", () => {
  test("手机首页搜索、查看路线、预览摘要与展开/收起路线详情", async ({ page }) => {
    await page.goto(`/?demo=0&${NO_PROMPT}`);
    const home = page.getByRole("region", { name: "开始规划路线" });
    await expect(home).toBeVisible();
    await expect(page.locator("#map")).toBeVisible();
    await expect(page.locator(".panel")).toHaveCount(0);
    await expect(home.locator('img[alt="深圳中学校徽"]')).toBeVisible();
    await expect(home).toContainText("深圳中学导航");
    await expect(home).toContainText("搜索教室、班级或校门，查看分步路线");
    await expect(home.getByRole("button", { name: "起点：选择起点" })).toBeVisible();
    await expect(home.getByRole("button", { name: "终点：选择终点" })).toBeVisible();

    await home.getByRole("button", { name: "起点：选择起点" }).click();
    const sheet = page.getByRole("dialog", { name: "规划路线" });
    await expect(sheet).toBeVisible();
    await expect(page.getByRole("region", { name: "推荐校门" })).toBeVisible();
    await expect(page.getByRole("combobox", { name: "搜索起点" })).not.toBeFocused();

    await page.getByRole("button", { name: "设为起点：南门", exact: true }).click();
    await expect(sheet).toBeVisible();
    await expect(page.getByRole("button", { name: "编辑起点" })).toContainText("南门");
    const endInput = page.getByRole("combobox", { name: "搜索终点" });
    await expect(endInput).toBeVisible();
    await expect(endInput).not.toBeFocused();
    await expect(page.getByRole("region", { name: "推荐校门" })).toBeVisible();

    await endInput.click();
    await expect(page.getByRole("region", { name: "推荐校门" })).toHaveCount(0);
    await endInput.fill("D202");
    const suggestions = page.getByRole("region", { name: /搜索建议/ });
    await expect(suggestions).toBeVisible();
    await expect(page.getByRole("option").first()).toContainText("信息技术教室(华为创新实验室)");
    await page.getByRole("option").first().click();
    await expect(sheet).toHaveCount(0);

    const summary = page.getByRole("region", { name: "路线预览摘要" });
    await expect(summary).toBeVisible();
    await expect(page.locator("#mPreview")).toHaveCount(0);
    await expect(page.getByRole("button", { name: "编辑路线起点和终点" })).toBeVisible();
    const sumText = (await summary.innerText()).replace(/\s+/g, " ");
    expect(sumText).toMatch(/\d+\s*(米|公里)/);
    expect(sumText).toMatch(/约\s*\d+\s*分钟/);
    expect(sumText).toContain("预计时长");
    expect(sumText).toContain("南门");
    expect(sumText).toContain("D202");
    expect(sumText).toContain("L1");
    expect(sumText).toContain("L2");
    expect(sumText).toContain("楼梯为主");
    expect(sumText).toContain("楼层变化");
    expect(sumText).toContain("换层次数");
    await expect(summary.getByRole("button", { name: "查看路线" })).toBeVisible();
    await expect(summary.getByRole("button", { name: "开始导航" })).toBeVisible();

    await summary.getByRole("button", { name: "查看路线" }).click();
    const details = page.getByRole("dialog", { name: "路线详情" });
    await expect(details).toBeVisible();
    await expect(details.getByRole("button", { name: "展开全部路线" })).toBeVisible();
    await expect(details.getByRole("button", { name: "展开面板", exact: true })).toHaveAttribute(
      "aria-expanded",
      "false"
    );

    await details.getByRole("button", { name: "展开全部路线" }).click();
    await expect(details.getByRole("button", { name: "折叠面板", exact: true })).toHaveAttribute(
      "aria-expanded",
      "true"
    );
    const stepButtons = details.getByRole("button", { name: /^第 \d+ 步：/ });
    const stepCount = await stepButtons.count();
    expect(stepCount).toBeGreaterThanOrEqual(2);
    await expect(details.getByText(new RegExp(`共 \\d+ 个楼层分组`))).toHaveCount(0);
    await expect(details.getByRole("region", { name: /^L\d+，\d+ 步$/ })).toHaveCount(2);
    await expect(details.getByRole("region", { name: /^L1，/ })).toContainText("从南门出发");
    await expect(details).toContainText(/\d+ 步/);
    await expect(details).toContainText(/\d+\s*(米|公里)/);

    await details.getByRole("button", { name: "折叠面板", exact: true }).click();
    await expect(details.getByRole("button", { name: "展开面板", exact: true })).toHaveAttribute(
      "aria-expanded",
      "false"
    );
    await expect(details.getByRole("button", { name: "展开全部路线" })).toBeVisible();

    await details.getByRole("button", { name: "展开面板，可向上拖动" }).click();
    await expect(details.getByRole("button", { name: "折叠面板", exact: true })).toHaveAttribute(
      "aria-expanded",
      "true"
    );

    await details
      .getByRole("button", { name: /^第 \d+ 步：/ })
      .first()
      .click();
    await expect(details).toHaveCount(0);
    await expect(summary).toBeVisible();
    await expect(page.locator("#routeLayer .step-glow")).not.toHaveCount(0);
    await expect(page.locator('#rail button[data-f="L1"]')).toHaveClass(/active/);
  });

  test("手机路线详情抽屉拖拽、交换起终点、顶部改点与返回搜索", async ({ page }) => {
    await page.goto(`/?start=南门&end=D202&${NO_PROMPT}`);
    const summary = page.getByRole("region", { name: "路线预览摘要" });
    await expect(summary).toBeVisible();

    await summary.getByRole("button", { name: "查看路线" }).click();
    const details = page.getByRole("dialog", { name: "路线详情" });
    await expect(details).toBeVisible();
    await expect(details.getByRole("button", { name: "展开面板，可向上拖动" })).toHaveAttribute(
      "aria-expanded",
      "false"
    );
    await page.waitForTimeout(350);

    const collapsedGrab = await details.getByRole("button", { name: "展开面板，可向上拖动" }).boundingBox();
    expect(collapsedGrab).not.toBeNull();
    const cx = collapsedGrab!.x + collapsedGrab!.width / 2;
    const cy = collapsedGrab!.y + collapsedGrab!.height / 2;
    await page.mouse.move(cx, cy);
    await page.mouse.down();
    await page.mouse.move(cx, cy - 220, { steps: 8 });
    await page.mouse.up();
    await expect(details.getByRole("button", { name: "折叠面板，可向下拖动" })).toHaveAttribute(
      "aria-expanded",
      "true"
    );
    await page.waitForTimeout(450);

    const expandedGrab = await details.getByRole("button", { name: "折叠面板，可向下拖动" }).boundingBox();
    expect(expandedGrab).not.toBeNull();
    const ex = expandedGrab!.x + expandedGrab!.width / 2;
    const ey = expandedGrab!.y + expandedGrab!.height / 2;
    await page.mouse.move(ex, ey);
    await page.mouse.down();
    await page.mouse.move(ex, ey + 220, { steps: 8 });
    await page.mouse.up();
    await expect(details.getByRole("button", { name: "展开面板，可向上拖动" })).toHaveAttribute(
      "aria-expanded",
      "false"
    );
    await page.waitForTimeout(450);

    await details.getByRole("button", { name: "关闭路线详情" }).click();
    await expect(details).toHaveCount(0);
    await expect(summary).toBeVisible();

    const pill = page.getByRole("button", { name: "编辑路线起点和终点" });
    await pill.click();
    const search = page.getByRole("dialog", { name: "规划路线" });
    await expect(search).toBeVisible();
    await expect(page.getByRole("combobox", { name: "搜索终点" })).toBeVisible();
    await expect(page.getByRole("combobox", { name: "搜索终点" })).not.toBeFocused();

    await page.getByRole("button", { name: "交换起点和终点" }).click();
    await search.getByRole("button", { name: "关闭搜索" }).click();
    await expect(search).toHaveCount(0);
    await expect(summary).toBeVisible();
    const swapped = (await summary.innerText()).replace(/\s+/g, " ");
    expect(swapped).toContain("D202");
    expect(swapped).toContain("南门");
    await expect(pill).toContainText("D202");
    await expect(pill).toContainText("南门");

    await pill.click();
    const search2 = page.getByRole("dialog", { name: "规划路线" });
    await expect(search2).toBeVisible();
    const endInput = page.getByRole("combobox", { name: "搜索终点" });
    await endInput.fill("东门");
    await page.getByRole("option").first().click();
    await expect(search2).toHaveCount(0);
    await expect(summary).toBeVisible();
    await expect(summary).toContainText("东门");
    await expect(pill).toContainText("东门");
  });

  test("手机预览进入导航、步骤切换、设置入口与退出回摘要", async ({ page }) => {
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
    await expect(segment.getByRole("button", { name: "上一步" })).toBeVisible();
    await expect(segment.getByRole("button", { name: "下一步" })).toBeVisible();
    await expect(segment.getByRole("button", { name: "完成导航" })).toBeVisible();

    await nav.getByRole("button", { name: "打开设置" }).click();
    const dialog = page.getByRole("dialog", { name: "设置" });
    await expect(dialog).toBeVisible();
    await dialog.getByRole("button", { name: "关闭设置" }).click();
    await expect(dialog).toBeHidden();
    await expect(nav).toBeVisible();

    await segment.getByRole("button", { name: "下一步" }).click();
    await expect(nav.locator(".nav-step-count")).toHaveText(/^2\/\d+$/);
    await nav.getByRole("button", { name: "退出导航" }).click();
    await expect(nav).toHaveCount(0);
    await expect(summary).toBeVisible();
    await expect(page.locator("#mPreview")).toHaveCount(0);
    await expect(page.getByRole("dialog", { name: "路线详情" })).toHaveCount(0);
  });
});
