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
    await expect(page.locator(".panel")).toBeVisible();
    await expect(page.locator("#map")).toBeVisible();

    await page.locator("#startInput").click();
    await page.locator("#suggest .sg-chip", { hasText: "南门" }).click();
    await page.locator("#endInput").fill("D202");
    await page.locator("#suggest .sg-item").first().click();
    await expect(page.locator("#summary")).toBeVisible();
    await expect(page.locator("#summary").getByRole("button", { name: "查看路线" })).toBeVisible();
    await expect(page.locator("#summary").getByRole("button", { name: "开始导航" })).toBeVisible();

    await page.locator("#summary").getByRole("button", { name: "查看路线" }).click();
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
    await page.locator("#summary").getByRole("button", { name: "查看路线" }).click();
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
    await expect(page.locator(".panel")).toBeVisible();
    await expect(page.locator("#startInput")).toHaveValue(/^D202/);
    await expect(page.locator("#endInput")).toHaveValue("南门");

    await page.locator("#summary").getByRole("button", { name: "查看路线" }).click();
    await expect(page.locator("#mPreview")).toBeVisible();
    await page.locator("#mEndRow").click();
    await expect(page.locator("#mPreview")).toBeHidden();
    await expect(page.locator("#endInput")).toBeFocused();
  });

  test("手机预览进入导航、步骤切换、设置入口与退出回预览", async ({ page }) => {
    await page.goto(`/?start=南门&end=D202&${NO_PROMPT}`);
    await page.locator("#summary").getByRole("button", { name: "查看路线" }).click();
    await expect(page.locator("#mPreview")).toBeVisible();

    await page.locator("#mStartNav").click();
    await expect(page.locator("#navLayer")).toBeVisible();
    await expect(page.locator("#navStepNo")).toHaveText("1");
    await expect(page.locator("#navThumbMap svg")).toHaveCount(1);
    await expect(page.locator(".nav-dock")).toBeVisible();
    await expect(page.locator("#navPrev")).toBeVisible();
    await expect(page.locator("#navNext")).toBeVisible();

    await page.locator("#navLayer").getByRole("button", { name: "打开设置" }).click();
    await expect(page.getByRole("dialog", { name: "设置" })).toBeVisible();
    await page.locator("#settingsClose").click();
    await expect(page.locator("#settingsLayer")).toHaveAttribute("aria-hidden", "true");
    await expect(page.locator("#navLayer")).toBeVisible();

    await page.locator("#navNext").click();
    await expect(page.locator("#navStepNo")).toHaveText("2");
    await page.locator("#navExit").click();
    await expect(page.locator("#navLayer")).toBeHidden();
    await expect(page.locator("#mPreview")).toBeVisible();
    await expect(page.locator("#mPreview")).toHaveAttribute("aria-hidden", "false");
  });
});
