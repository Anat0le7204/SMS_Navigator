import { expect, test } from "./support/fixtures";

test.use({ viewport: { width: 1440, height: 900 } });

const NO_PROMPT = "compass=unsupported";

test.describe("桌面端：默认路线与路线规划", () => {
  test("默认示例路线（南门 → D202）渲染摘要、地图路线与楼层标记", async ({ page }) => {
    await page.goto(`/?${NO_PROMPT}`);

    await expect(page.locator("#startInput")).toHaveValue("南门");
    await expect(page.locator("#endInput")).toHaveValue(/^D202\s+信息技术教室/);

    const summary = page.locator("#summary");
    await expect(summary).toBeVisible();
    await expect(summary.locator(".sum-num")).toContainText(/\d+\s*(米|公里)/);
    await expect(summary.locator(".sum-time")).toHaveText(/约\s*\d+\s*分钟/);
    await expect(summary.locator(".sum-meta")).toContainText("跨 1 层");
    await expect(summary.locator(".sum-meta")).toContainText(/换层\s*1\s*次/);
    await expect(summary.locator(".sum-meta")).toContainText(/楼梯\s*1\s*次/);
    await expect(summary.locator(".sum-route .fbadge")).toHaveText(["L1", "L2"]);
    await expect(summary.getByRole("button", { name: "开始导航" })).toBeVisible();

    await expect(page.locator("#routeLayer .route-line")).not.toHaveCount(0);
    await expect(page.locator("#markerLayer .mk")).not.toHaveCount(0);
    expect(await page.locator("#markerLayer").textContent()).toContain("起");
    await expect(page.locator("#noRoute")).toBeHidden();

    const l1 = page.locator('#rail button[data-f="L1"]');
    await expect(l1).toHaveClass(/active/);
    await expect(l1).toHaveClass(/on-route/);
    await expect(page.locator('#rail button[data-f="L2"]')).toHaveClass(/on-route/);
  });

  test("同起终点给出提示并清空路线", async ({ page }) => {
    await page.goto(`/?demo=0&start=南门&end=南门&${NO_PROMPT}`);

    const toast = page.locator("#toast");
    await expect(toast).toHaveClass(/show/);
    await expect(toast).toHaveText("起点和终点相同，请更换其中一个");
    await expect(page.locator("#summary")).toBeHidden();
    await expect(page.locator("#routeLayer .route-line")).toHaveCount(0);
    await expect(page.locator("#startInput")).toHaveValue("南门");
    await expect(page.locator("#endInput")).toHaveValue("南门");
  });
});

test.describe("桌面端：搜索与起终点选择", () => {
  test("校门推荐、教室号与房间名搜索均可选点并规划路线", async ({ page }) => {
    await page.goto(`/?demo=0&${NO_PROMPT}`);
    await expect(page.locator("#summary")).toBeHidden();

    await page.locator("#startInput").click();
    const suggest = page.locator("#suggest");
    await expect(suggest).toBeVisible();
    await expect(suggest.getByText("推荐校门")).toBeVisible();
    for (const gate of ["南门", "东门", "东北门/北门", "南二门"]) {
      await expect(suggest.getByRole("button", { name: gate, exact: true })).toBeVisible();
    }
    await suggest.getByRole("button", { name: "南门", exact: true }).click();
    await expect(page.locator("#startInput")).toHaveValue("南门");
    await expect(suggest).toBeHidden();

    await page.locator("#endInput").fill("D202");
    await expect(suggest).toContainText("搜索结果");
    const roomItem = suggest.locator(".sg-item").first();
    await expect(roomItem).toContainText("D202");
    await expect(roomItem).toContainText("信息技术教室(华为创新实验室)");
    await expect(roomItem).toContainText("L2");
    await roomItem.click();
    await expect(page.locator("#endInput")).toHaveValue("D202 信息技术教室(华为创新实验室)");
    await expect(page.locator("#summary")).toBeVisible();
    await expect(page.locator("#summary .sum-route")).toContainText("L2");

    await page.locator("#endInput").fill("形体室");
    const roomNameItem = suggest.locator(".sg-item").first();
    await expect(roomNameItem).toContainText("形体室");
    await expect(roomNameItem).toContainText("L4");
    await roomNameItem.click();
    await expect(page.locator("#endInput")).toHaveValue("形体室");
    await expect(page.locator("#summary")).toBeVisible();
    await expect(page.locator("#summary .sum-route")).toContainText("L4");
  });

  test("班级搜索忽略括号，并与年级班级快速选择器一致", async ({ page }) => {
    await page.goto(`/?demo=0&${NO_PROMPT}`);
    await page.locator("#startInput").click();
    await page.locator("#suggest .sg-chip", { hasText: "南门" }).click();

    const endInput = page.locator("#endInput");
    await endInput.fill("高一(1)班");
    const firstClassItem = page.locator("#suggest .sg-item").first();
    await expect(firstClassItem).toContainText("高一(1)班");
    await expect(firstClassItem).toContainText("C520");
    await expect(firstClassItem).toContainText("L5");
    const withParens = await page.locator("#suggest .sg-item .sg-name").allTextContents();

    await endInput.fill("高一1班");
    await expect(page.locator("#suggest .sg-item .sg-name")).toHaveCount(withParens.length);
    const withoutParens = await page.locator("#suggest .sg-item .sg-name").allTextContents();
    expect(withoutParens).toEqual(withParens);

    await endInput.press("Enter");
    await expect(endInput).toHaveValue("C520 高一(1)班");
    await expect(page.locator("#summary")).toBeVisible();
    await expect(page.locator("#summary .sum-num")).toContainText(/\d+\s*(米|公里)/);
    await expect(page.locator("#summary .sum-time")).toHaveText(/约\s*\d+\s*分钟/);
    await expect(page.locator("#summary .sum-meta")).toContainText("跨 4 层");
    await expect(page.locator("#rail button.on-route")).toHaveCount(5);

    await endInput.fill("");
    await expect(page.locator("#suggest")).toContainText("选择年级与班级");
    await expect(page.locator("#sgGrade option")).toHaveText(["高一", "高二"]);
    await page.locator("#sgGrade").selectOption("高二");
    await page.locator("#sgClass").selectOption("A301");
    await expect(endInput).toHaveValue("A301 高二(1)班");
    await expect(page.locator("#summary")).toBeVisible();
    await expect(page.locator("#summary .sum-meta")).toContainText(/换层/);
  });

  test("键盘选择建议、无结果提示、未映射房间提示与交换起终点", async ({ page }) => {
    await page.goto(`/?demo=0&${NO_PROMPT}`);
    await page.locator("#startInput").click();
    await page.locator("#suggest .sg-chip", { hasText: "南门" }).click();

    const endInput = page.locator("#endInput");
    await endInput.fill("D202");
    await expect(page.locator("#suggest .sg-item").first()).toBeVisible();
    await endInput.press("ArrowDown");
    await expect(page.locator("#suggest .sg-item.sel")).toHaveCount(1);
    await endInput.press("Enter");
    await expect(endInput).toHaveValue(/^D202 /);
    await expect(page.locator("#suggest")).toBeHidden();

    await page.locator("#swapBtn").click();
    await expect(page.locator("#startInput")).toHaveValue(/^D202 /);
    await expect(page.locator("#endInput")).toHaveValue("南门");
    await expect(page.locator("#summary")).toBeVisible();
    await expect(page.locator("#summary .sum-route .fbadge")).toHaveText(["L2", "L1"]);

    await endInput.fill("不存在的房间xyz");
    const suggest = page.locator("#suggest");
    await expect(suggest).toContainText("没有找到「不存在的房间xyz」");
    await expect(suggest).toContainText("试试 D202、形体室、南门");
    await endInput.press("Escape");
    await expect(suggest).toBeHidden();

    await endInput.fill("E1002");
    await expect(suggest).toContainText("没有找到「E1002」");
    await expect(suggest).toContainText("目录中有：天空电子音乐社教室 E1002");
    await expect(suggest).toContainText("该房间暂无地图位置，无法规划路线");

    await endInput.fill("");
    await expect(page.locator("#summary")).toBeHidden();
    await expect(page.locator("#routeLayer .route-line")).toHaveCount(0);
  });

  test("地图点选起点可吸附到房间，点到楼层平面外给出提示", async ({ page }) => {
    await page.goto(`/?demo=0&f=L2&z=1.2&cx=4045&cy=4158.8&${NO_PROMPT}`);
    await page.getByRole("button", { name: "在地图上选择起点" }).click();
    await expect(page.locator("#pickHint")).toBeVisible();
    await expect(page.locator("#pickHint")).toHaveText("点击地图选择起点");

    const mapBox = await page.locator("#map").boundingBox();
    expect(mapBox).not.toBeNull();
    await page.mouse.click(mapBox!.x + mapBox!.width / 2, mapBox!.y + mapBox!.height / 2);
    await expect(page.locator("#startInput")).toHaveValue("D202");
    await expect(page.locator("#pickHint")).toBeHidden();

    await page.locator("#endInput").fill("南门");
    await page.locator("#suggest .sg-item").first().click();
    await expect(page.locator("#endInput")).toHaveValue("南门");
    await expect(page.locator("#summary")).toBeVisible();

    await page.goto(`/?demo=0&f=L2&z=1.2&cx=0&cy=0&${NO_PROMPT}`);
    await page.getByRole("button", { name: "在地图上选择终点" }).click();
    await expect(page.locator("#pickHint")).toHaveText("点击地图选择终点");
    const mapBox2 = await page.locator("#map").boundingBox();
    expect(mapBox2).not.toBeNull();
    await page.mouse.click(mapBox2!.x + mapBox2!.width / 2, mapBox2!.y + mapBox2!.height / 2);
    await expect(page.locator("#toast")).toHaveClass(/show/);
    await expect(page.locator("#toast")).toHaveText("请点在楼层平面内");
  });
});

test.describe("桌面端：楼层、取景与导航", () => {
  test("楼层切换、当前层路线显示与整层/全程取景", async ({ page }) => {
    await page.goto(`/?start=南门&end=D202&f=L1&${NO_PROMPT}`);
    await expect(page.locator("#summary")).toBeVisible();

    const rail = page.locator("#rail");
    await expect(rail.locator("button")).toHaveCount(17);
    await expect(rail.locator('button[data-f="L1"]')).toHaveClass(/active/);
    await expect(page.locator("#routeLayer .route-line")).not.toHaveCount(0);
    expect(await page.locator("#markerLayer").textContent()).toContain("起");
    const l1Transform = await page.locator("#world").getAttribute("transform");

    await rail.locator('button[data-f="L2"]').click();
    await expect(rail.locator('button[data-f="L2"]')).toHaveClass(/active/);
    await expect(page.locator("#routeLayer .route-line")).not.toHaveCount(0);
    expect(await page.locator("#markerLayer").textContent()).toContain("终");
    const l2Transform = await page.locator("#world").getAttribute("transform");
    expect(l2Transform).not.toBe(l1Transform);

    await page.getByRole("button", { name: "放大" }).click();
    const zoomed = await page.locator("#world").getAttribute("transform");
    expect(zoomed).not.toBe(l2Transform);

    await page.locator("#fitFloor").click();
    const floorFit = await page.locator("#world").getAttribute("transform");
    expect(floorFit).not.toBe(zoomed);
    expect(floorFit).toBe(l2Transform);

    await page.locator("#fitRoute").click();
    const routeFit = await page.locator("#world").getAttribute("transform");
    expect(routeFit).not.toBe(floorFit);

    await rail.locator('button[data-f="L5"]').click();
    await expect(rail.locator('button[data-f="L5"]')).toHaveClass(/active/);
    await expect(page.locator("#routeLayer .route-line")).toHaveCount(0);

    await rail.locator('button[data-f="L1"]').click();
    await expect(page.locator("#routeLayer .route-line")).not.toHaveCount(0);
    expect(await page.locator("#markerLayer").textContent()).toContain("起");
  });

  test("导航模式步骤切换、键盘操作、完成与退出", async ({ page }) => {
    await page.goto(`/?start=南门&end=D202&${NO_PROMPT}`);
    await page.locator("#summary").getByRole("button", { name: "开始导航" }).click();

    await expect(page.locator("#navLayer")).toBeVisible();
    await expect(page.locator("#navStepNo")).toHaveText("1");
    const total = Number(await page.locator("#navStepTotal").innerText());
    expect(total).toBeGreaterThan(1);
    expect((await page.locator("#navText").innerText()).length).toBeGreaterThan(0);
    expect((await page.locator("#navMeta").innerText()).length).toBeGreaterThan(0);
    await expect(page.locator("#navPrev")).toBeDisabled();
    await expect(page.locator("#navNext")).toHaveText("下一步");
    await expect(page.locator("#navThumbMap svg")).toHaveCount(1);

    const firstMeta = await page.locator("#navMeta").innerText();
    const firstRemain = await page.locator("#navRemain").innerText();
    await page.locator("#navNext").click();
    await expect(page.locator("#navStepNo")).toHaveText("2");
    await expect(page.locator("#navPrev")).toBeEnabled();
    await expect
      .poll(async () => `${await page.locator("#navMeta").innerText()}|${await page.locator("#navRemain").innerText()}`)
      .not.toBe(`${firstMeta}|${firstRemain}`);

    await page.locator("#navPrev").click();
    await expect(page.locator("#navStepNo")).toHaveText("1");
    await page.keyboard.press("ArrowRight");
    await expect(page.locator("#navStepNo")).toHaveText("2");
    await page.keyboard.press("ArrowLeft");
    await expect(page.locator("#navStepNo")).toHaveText("1");

    for (let i = 1; i < total; i++) await page.locator("#navNext").click();
    await expect(page.locator("#navStepNo")).toHaveText(String(total));
    await expect(page.locator("#navNext")).toHaveText("完成");
    await expect(page.locator("#navRemain")).toContainText("已到达");
    await expect(page.locator("#navRemain")).toContainText("D202");
    await expect(page.locator("#navHint")).toHaveText("点击“完成”结束导航");
    await page.locator("#navNext").click();
    await expect(page.locator("#navLayer")).toBeHidden();
    await expect(page.locator("#summary")).toBeVisible();

    await page.goto(`/?start=南门&end=D202&nav=1&${NO_PROMPT}`);
    await expect(page.locator("#navLayer")).toBeVisible();
    await expect(page.locator("#navStepNo")).toHaveText("1");
    await page.locator("#navExit").click();
    await expect(page.locator("#navLayer")).toBeHidden();

    await page.goto(`/?start=南门&end=D202&nav=1&${NO_PROMPT}`);
    await expect(page.locator("#navLayer")).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(page.locator("#navLayer")).toBeHidden();
  });
});

test.describe("桌面端：设置与偏好", () => {
  test("设置打开/关闭、指南针与教学楼电梯开关及 localStorage 持久化", async ({ page }) => {
    await page.goto(`/?demo=0&compass=sim`);
    const trigger = page.getByRole("button", { name: "打开设置" });
    const dialog = page.getByRole("dialog", { name: "设置" });
    await trigger.click();

    await expect(dialog).toBeVisible();
    const closeButton = dialog.getByRole("button", { name: "关闭设置" });
    await expect(closeButton).toBeFocused();
    await expect(dialog.getByText("陀螺仪方向", { exact: true })).toBeVisible();
    await expect(dialog.getByText("教学楼电梯", { exact: true })).toBeVisible();
    await expect(dialog.getByText(/距离为地图路网估算值/)).toBeVisible();
    await expect(dialog.getByText(/1\.25 m\/s/)).toBeVisible();
    await expect(dialog.getByRole("link", { name: /项目仓库/ })).toHaveAttribute(
      "href",
      "https://github.com/Anat0le7204/SMS_Navigator"
    );
    await expect(dialog.getByRole("link", { name: /反馈问题/ })).toHaveAttribute(
      "href",
      "https://v.wjx.cn/vm/euhnZf9.aspx"
    );
    expect(await dialog.innerText()).not.toMatch(/惯性|PDR|确认模式|校准|身高|偏移|回到我的位置/);

    const compass = dialog.getByRole("switch", { name: "陀螺仪方向" });
    await expect(compass).toHaveAttribute("aria-checked", "true");
    await expect(compass).toHaveAttribute("aria-disabled", "false");
    await expect(dialog.getByText("已开启，开始导航后地图跟随朝向", { exact: true })).toBeVisible();
    await compass.click();
    await expect(compass).toHaveAttribute("aria-checked", "false");
    await expect(dialog.getByText("已关闭", { exact: true })).toBeVisible();
    expect(await page.evaluate(() => localStorage.getItem("szzx.compass"))).toBe("0");
    await compass.click();
    await expect(compass).toHaveAttribute("aria-checked", "true");
    await expect(dialog.getByText("已开启，开始导航后地图跟随朝向", { exact: true })).toBeVisible();
    expect(await page.evaluate(() => localStorage.getItem("szzx.compass"))).toBe("1");

    const lift = dialog.getByRole("switch", { name: "允许使用教学楼电梯" });
    await expect(lift).toHaveAttribute("aria-checked", "false");
    await expect(dialog.getByText("当前：不使用", { exact: true })).toBeVisible();
    await lift.click();
    await expect(lift).toHaveAttribute("aria-checked", "true");
    await expect(dialog.getByText("当前：允许使用", { exact: true })).toBeVisible();
    expect(await page.evaluate(() => localStorage.getItem("sms.teachingLift"))).toBe("1");
    await page.reload();
    await trigger.click();
    await expect(dialog.getByRole("switch", { name: "允许使用教学楼电梯" })).toHaveAttribute("aria-checked", "true");
    await dialog.getByRole("switch", { name: "允许使用教学楼电梯" }).click();
    await expect(dialog.getByRole("switch", { name: "允许使用教学楼电梯" })).toHaveAttribute("aria-checked", "false");
    expect(await page.evaluate(() => localStorage.getItem("sms.teachingLift"))).toBe("0");
    await page.reload();
    await trigger.click();
    await expect(dialog.getByRole("switch", { name: "允许使用教学楼电梯" })).toHaveAttribute("aria-checked", "false");

    await dialog.getByRole("button", { name: "关闭设置" }).click();
    await expect(dialog).toBeHidden();
    await expect(trigger).toBeFocused();

    await trigger.click();
    await expect(dialog).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(dialog).toBeHidden();
    await expect(trigger).toBeFocused();

    await trigger.click();
    await expect(dialog).toBeVisible();
    await page.mouse.click(5, 5);
    await expect(dialog).toBeHidden();
    await expect(trigger).toBeFocused();
  });
});
