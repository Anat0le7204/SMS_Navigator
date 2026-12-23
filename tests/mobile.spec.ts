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

    await expect(page.locator("#mPreview")).toBeVisible();
    await expect(page.locator("#mPreview")).toHaveAttribute("aria-hidden", "false");
    await expect(page.locator("#mStartName")).toHaveText("南门");
    await expect(page.locator("#mEndName")).toHaveText("D202");

    const sumText = (await page.locator("#mSum").innerText()).replace(/\s+/g, " ");
    expect(sumText).toMatch(/\d+\s*(米|公里)/);
    expect(sumText).toMatch(/约\s*\d+\s*分钟/);
    expect(sumText).toContain("预计步行");
    expect(sumText).toContain("南门");
    expect(sumText).toContain("D202");
    expect(sumText).toContain("跨 1 层");
    await expect(page.locator("#mStepCount")).toHaveText(/^\d+\s*步$/);

    await expect(page.locator("#mGrab")).toHaveAttribute("aria-expanded", "false");
    await expect(page.locator("#mGrab")).toHaveAttribute("aria-label", "展开路线详情");
    await expect(page.locator("#mDetailBtn")).toHaveAttribute("aria-expanded", "false");
    await expect(page.locator("#mDetail")).toBeHidden();

    const stepCount = Number((await page.locator("#mStepCount").innerText()).replace(/\D/g, ""));
    await page.locator("#mDetailBtn").click();
    await expect(page.locator("#mGrab")).toHaveAttribute("aria-expanded", "true");
    await expect(page.locator("#mDetailBtn")).toHaveAttribute("aria-expanded", "true");
    await expect(page.locator("#mDetail")).toBeVisible();
    await expect(page.locator("#mDetailMeta")).toHaveText(new RegExp(`共 ${stepCount} 步 · [\\d.]+ (米|公里)`));
    await expect(page.locator(".m-step")).toHaveCount(stepCount);
    const groups = await page.locator(".m-group").allInnerTexts();
    expect(groups.length).toBeGreaterThanOrEqual(2);
    expect(groups.join("\n")).toContain("L1");
    expect(groups.join("\n")).toContain("L2");
    await expect(page.locator(".m-step").first()).toContainText("从南门出发");

    await page.locator("#mCollapse").click();
    await expect(page.locator("#mGrab")).toHaveAttribute("aria-expanded", "false");
    await expect(page.locator("#mDetail")).toBeHidden();

    await page.locator("#mGrab").click();
    await expect(page.locator("#mGrab")).toHaveAttribute("aria-expanded", "true");
    await expect(page.locator("#mDetail")).toBeVisible();

    await page.locator(".m-step").first().click();
    await expect(page.locator("#mGrab")).toHaveAttribute("aria-expanded", "false");
    await expect(page.locator(".m-step").first()).toHaveClass(/active/);
    expect(await page.locator("#routeLayer .step-glow").count()).toBeGreaterThan(0);
  });

  test("手机预览抽屉拖拽、交换起终点、返回搜索与顶部改点", async ({ page }) => {
    await page.goto(`/?start=南门&end=D202&${NO_PROMPT}`);
    await expect(page.locator("#mPreview")).toBeVisible();
    await expect(page.locator("#mGrab")).toHaveAttribute("aria-expanded", "false");

    const collapsedGrab = await page.locator("#mGrab").boundingBox();
    expect(collapsedGrab).not.toBeNull();
    const cx = collapsedGrab!.x + collapsedGrab!.width / 2;
    const cy = collapsedGrab!.y + collapsedGrab!.height / 2;
    await page.mouse.move(cx, cy);
    await page.mouse.down();
    await page.mouse.move(cx, cy - 140, { steps: 8 });
    await page.mouse.up();
    await expect(page.locator("#mGrab")).toHaveAttribute("aria-expanded", "true");
    await expect(page.locator("#mDetail")).toBeVisible();
    await page.waitForTimeout(450);

    const expandedGrab = await page.locator("#mGrab").boundingBox();
    expect(expandedGrab).not.toBeNull();
    const ex = expandedGrab!.x + expandedGrab!.width / 2;
    const ey = expandedGrab!.y + expandedGrab!.height / 2;
    await page.mouse.move(ex, ey);
    await page.mouse.down();
    await page.mouse.move(ex, ey + 140, { steps: 8 });
    await page.mouse.up();
    await expect(page.locator("#mGrab")).toHaveAttribute("aria-expanded", "false");
    await expect(page.locator("#mDetail")).toBeHidden();
    await page.waitForTimeout(450);

    await page.locator("#mSwap").click();
    await expect(page.locator("#mStartName")).toHaveText("D202");
    await expect(page.locator("#mEndName")).toHaveText("南门");
    await expect(page.locator("#mSum")).toContainText("D202");
    await expect(page.locator("#mSum")).toContainText("南门");

    await page.locator("#mBack").click();
    await expect(page.locator("#mPreview")).toBeHidden();
    const home = page.getByRole("region", { name: "开始规划路线" });
    await expect(home).toBeVisible();
    await expect(home.getByRole("button", { name: /起点：D202/ })).toContainText("D202");
    await expect(home.getByRole("button", { name: /终点：南门/ })).toContainText("南门");

    await page.goto(`/?start=南门&end=D202&${NO_PROMPT}`);
    await expect(page.locator("#mPreview")).toBeVisible();
    await page.locator("#mEndRow").click();
    await expect(page.locator("#mPreview")).toBeHidden();
    const sheet = page.getByRole("dialog", { name: "规划路线" });
    await expect(sheet).toBeVisible();
    const endInput = page.getByRole("combobox", { name: "搜索终点" });
    await expect(endInput).toBeVisible();
    await expect(endInput).not.toBeFocused();
    await expect(sheet).toBeFocused();
  });

  test("手机预览进入导航、步骤切换、设置入口与退出回预览", async ({ page }) => {
    await page.goto(`/?start=南门&end=D202&${NO_PROMPT}`);
    await expect(page.locator("#mPreview")).toBeVisible();

    await page.locator("#mStartNav").click();
    await expect(page.locator("#navLayer")).toBeVisible();
    await expect(page.locator("#navStepNo")).toHaveText("1");
    await expect(page.locator("#navThumbMap svg")).toHaveCount(1);
    await expect(page.locator(".nav-dock")).toBeVisible();
    await expect(page.locator("#navPrev")).toBeVisible();
    await expect(page.locator("#navNext")).toBeVisible();

    await page.locator("#navLayer").getByRole("button", { name: "打开设置" }).click();
    const dialog = page.getByRole("dialog", { name: "设置" });
    await expect(dialog).toBeVisible();
    await dialog.getByRole("button", { name: "关闭设置" }).click();
    await expect(dialog).toBeHidden();
    await expect(page.locator("#navLayer")).toBeVisible();

    await page.locator("#navNext").click();
    await expect(page.locator("#navStepNo")).toHaveText("2");
    await page.locator("#navExit").click();
    await expect(page.locator("#navLayer")).toBeHidden();
    await expect(page.locator("#mPreview")).toBeVisible();
    await expect(page.locator("#mPreview")).toHaveAttribute("aria-hidden", "false");
  });
});
