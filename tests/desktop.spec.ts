import { expect, test } from "./support/fixtures";

test.use({ viewport: { width: 1440, height: 900 } });

const NO_PROMPT = "compass=unsupported";

test.describe("桌面端：起终点与路线规划", () => {
  test("默认进入不预填起点和终点", async ({ page }) => {
    await page.goto(`/?${NO_PROMPT}`);

    const planner = page.getByRole("complementary", { name: "路线规划面板" });
    await expect(planner).toBeVisible();
    const startInput = page.getByRole("combobox", { name: "搜索起点" });
    await expect(startInput).toHaveAttribute("placeholder", /^搜索起点/);
    await expect(startInput).toHaveValue("");
    const endButton = page.getByRole("button", { name: "编辑终点" });
    await expect(endButton).toContainText("选择终点");
    await expect(page.getByRole("region", { name: "路线摘要" })).toHaveCount(0);
    await expect(planner).toContainText("选择起点和终点后开始规划路线。");
    await expect(page.locator("#routeLayer .route-line")).toHaveCount(0);
  });

  test("URL 指定起终点（南门 → D202）渲染摘要、地图路线与楼层标记", async ({ page }) => {
    await page.goto(`/?start=南门&end=D202&${NO_PROMPT}`);

    const planner = page.getByRole("complementary", { name: "路线规划面板" });
    await expect(planner).toBeVisible();
    await expect(page.locator(".panel")).toHaveCount(0);
    await expect(page.getByRole("combobox", { name: "搜索起点" })).toHaveAttribute("placeholder", /当前：南门/);
    const endButton = page.getByRole("button", { name: "编辑终点" });
    await expect(endButton).toContainText(/D202\s+信息技术教室/);
    await expect(endButton).toContainText("L2");

    const summary = page.getByRole("region", { name: "路线摘要" });
    await expect(summary).toBeVisible();
    const summaryText = (await summary.innerText()).replace(/\s+/g, " ");
    expect(summaryText).toMatch(/\d+\s*(米|公里)/);
    expect(summaryText).toMatch(/约\s*\d+\s*分钟/);
    expect(summaryText).toContain("跨 1 层");
    expect(summaryText).toContain("换层 1 次");
    expect(summaryText).toContain("楼梯 1 次");
    const stats = summary.getByRole("list", { name: "路线统计" });
    await expect(stats.getByRole("listitem").first()).toContainText("L1");
    await expect(stats.getByRole("listitem").first()).toContainText("L2");
    await expect(summary.getByRole("button", { name: "开始导航" })).toBeVisible();
    await expect(summary.getByRole("button", { name: "查看路线" })).toBeVisible();
    await expect(planner.getByRole("region", { name: "路线详情" })).toBeVisible();
    await expect(planner.getByRole("button", { name: /^第 \d+ 步：/ })).toHaveCount(10);

    await expect(page.locator("#routeLayer .route-line")).not.toHaveCount(0);
    await expect(page.locator("#markerLayer .mk")).not.toHaveCount(0);
    expect(await page.locator("#markerLayer").textContent()).toContain("起");
    await expect(page.locator("#noRoute")).toHaveCount(0);

    const l1 = page.locator('#rail button[data-f="L1"]');
    await expect(l1).toHaveClass(/active/);
    await expect(l1).toHaveClass(/on-route/);
    await expect(page.locator('#rail button[data-f="L2"]')).toHaveClass(/on-route/);
  });

  test("同起终点给出提示与错误态并清空路线", async ({ page }) => {
    await page.goto(`/?start=南门&end=南门&${NO_PROMPT}`);

    const toast = page.locator("#toast");
    await expect(toast).toHaveClass(/show/);
    await expect(toast).toHaveText("起点和终点相同，请更换其中一个");
    await expect(page.getByRole("region", { name: "路线摘要" })).toHaveCount(0);
    await expect(page.getByRole("alert")).toContainText("起点和终点相同");
    await expect(page.locator("#routeLayer .route-line")).toHaveCount(0);
    await expect(page.getByRole("combobox", { name: "搜索起点" })).toHaveAttribute("placeholder", /当前：南门/);
    await expect(page.getByRole("button", { name: "编辑终点" })).toContainText("南门");
  });
});

test.describe("桌面端：搜索与起终点选择", () => {
  test("校门推荐、教室号与房间名搜索均可选点并规划路线", async ({ page }) => {
    await page.goto(`/?${NO_PROMPT}`);
    await expect(page.getByRole("region", { name: "路线摘要" })).toHaveCount(0);

    await page.getByRole("combobox", { name: "搜索起点" }).click();
    const quick = page.getByRole("region", { name: "推荐校门" });
    await expect(quick).toBeVisible();
    for (const gate of ["南门", "东门", "东北门/北门", "南二门"]) {
      await expect(page.getByRole("button", { name: `设为起点：${gate}`, exact: true })).toBeVisible();
    }
    await page.getByRole("button", { name: "设为起点：南门", exact: true }).click();
    await expect(page.getByRole("button", { name: "编辑起点" })).toContainText("南门");
    const endInput = page.getByRole("combobox", { name: "搜索终点" });
    await expect(endInput).toBeFocused();
    await expect(quick).toBeVisible();

    await endInput.fill("D202");
    const suggestions = page.getByRole("region", { name: /搜索建议/ });
    await expect(suggestions).toBeVisible();
    const roomItem = page.getByRole("option").first();
    await expect(roomItem).toContainText("D202");
    await expect(roomItem).toContainText("信息技术教室(华为创新实验室)");
    await expect(roomItem).toContainText("L2");
    await expect(roomItem).toContainText("功能室");
    await roomItem.click();
    await expect(page.getByRole("button", { name: "编辑终点" })).toContainText("D202 信息技术教室(华为创新实验室)");
    const summary = page.getByRole("region", { name: "路线摘要" });
    await expect(summary).toBeVisible();
    await expect(summary).toContainText("L2");

    await page.getByRole("button", { name: "编辑终点" }).click();
    await page.getByRole("combobox", { name: "搜索终点" }).fill("形体室");
    const roomNameItem = page.getByRole("option").first();
    await expect(roomNameItem).toContainText("形体室");
    await expect(roomNameItem).toContainText("L4");
    await roomNameItem.click();
    await expect(page.getByRole("button", { name: "编辑终点" })).toContainText("形体室");
    await expect(summary).toBeVisible();
    await expect(summary).toContainText("L4");
  });

  test("班级搜索忽略括号，并与年级班级快速选择器一致", async ({ page }) => {
    await page.goto(`/?${NO_PROMPT}`);
    await page.getByRole("combobox", { name: "搜索起点" }).click();
    await page.getByRole("button", { name: "设为起点：南门", exact: true }).click();

    const endInput = page.getByRole("combobox", { name: "搜索终点" });
    await endInput.fill("高一(1)班");
    const firstClassItem = page.getByRole("option").first();
    await expect(firstClassItem).toContainText("高一(1)班");
    await expect(firstClassItem).toContainText("C520");
    await expect(firstClassItem).toContainText("L5");
    const withParens = await page.getByRole("option").allTextContents();

    await endInput.fill("高一1班");
    await expect(page.getByRole("option")).toHaveCount(withParens.length);
    const withoutParens = await page.getByRole("option").allTextContents();
    expect(withoutParens).toEqual(withParens);

    await endInput.press("Enter");
    await expect(page.getByRole("button", { name: "编辑终点" })).toContainText("C520 高一(1)班");
    const summary = page.getByRole("region", { name: "路线摘要" });
    await expect(summary).toBeVisible();
    const summaryText = (await summary.innerText()).replace(/\s+/g, " ");
    expect(summaryText).toMatch(/\d+\s*(米|公里)/);
    expect(summaryText).toMatch(/约\s*\d+\s*分钟/);
    expect(summaryText).toContain("跨 4 层");
    await expect(page.locator("#rail button.on-route")).toHaveCount(5);

    await page.getByRole("button", { name: "编辑终点" }).click();
    await expect(page.getByRole("region", { name: "年级与班级快捷选择" })).toBeVisible();
    const gradeSelect = page.getByRole("combobox", { name: "年级" });
    const classSelect = page.getByRole("combobox", { name: "班级" });
    await expect(gradeSelect).toHaveValue("高一");
    await expect(classSelect).toHaveValue("C520");
    await expect(classSelect.locator("option", { hasText: "高一(1)班" })).toHaveCount(1);
    await expect(classSelect.locator("option", { hasText: "高二(1)班" })).toHaveCount(0);
    await gradeSelect.selectOption("高二");
    await expect(gradeSelect).toHaveValue("高二");
    await expect(classSelect).toHaveValue("");
    await expect(classSelect.locator("option", { hasText: "高二(1)班" })).toHaveCount(1);
    await classSelect.selectOption("A301");
    await expect(page.getByRole("button", { name: "编辑终点" })).toContainText("A301 高二(1)班");
    await expect(summary).toBeVisible();
    await expect(summary).toContainText(/换层/);
  });

  test("键盘选择建议、无结果提示、未映射房间提示与交换起终点", async ({ page }) => {
    await page.goto(`/?${NO_PROMPT}`);
    await page.getByRole("combobox", { name: "搜索起点" }).click();
    await page.getByRole("button", { name: "设为起点：南门", exact: true }).click();

    const endInput = page.getByRole("combobox", { name: "搜索终点" });
    await endInput.fill("D202");
    const suggestions = page.getByRole("region", { name: /搜索建议/ });
    await expect(page.getByRole("option").first()).toBeVisible();
    await expect(endInput).toHaveAttribute("aria-expanded", "true");
    await endInput.press("ArrowDown");
    await expect(page.getByRole("option").first()).toHaveAttribute("aria-selected", "true");
    await endInput.press("Enter");
    await expect(page.getByRole("button", { name: "编辑终点" })).toContainText(/^D202 /);
    await expect(suggestions).toHaveCount(0);

    await page.getByRole("button", { name: "交换起点和终点" }).click();
    await expect(page.getByRole("combobox", { name: "搜索起点" })).toHaveAttribute("placeholder", /当前：D202/);
    await expect(page.getByRole("button", { name: "编辑终点" })).toContainText("南门");
    const summary = page.getByRole("region", { name: "路线摘要" });
    await expect(summary).toBeVisible();
    const floors = summary.getByRole("list", { name: "路线统计" }).getByRole("listitem").first();
    await expect(floors).toContainText("L2");
    await expect(floors).toContainText("L1");
    const floorText = await floors.innerText();
    expect(floorText.indexOf("L2")).toBeLessThan(floorText.indexOf("L1"));

    await page.getByRole("button", { name: "编辑终点" }).click();
    const editEnd = page.getByRole("combobox", { name: "搜索终点" });
    await editEnd.fill("不存在的房间xyz");
    const emptySuggest = page.getByRole("region", { name: /搜索建议/ });
    await expect(emptySuggest).toContainText("没有找到「不存在的房间xyz」");
    await expect(emptySuggest).toContainText("试试 D202、形体室、南门");
    await editEnd.press("Escape");
    await expect(page.getByRole("region", { name: /搜索建议/ })).toHaveCount(0);

    await editEnd.fill("E1002");
    const unmappedSuggest = page.getByRole("region", { name: /搜索建议/ });
    await expect(unmappedSuggest).toContainText("没有找到「E1002」");
    await expect(unmappedSuggest).toContainText("目录中有：天空电子音乐社教室 E1002");
    await expect(unmappedSuggest).toContainText("该房间暂无地图位置，无法规划路线");

    await editEnd.fill("");
    await expect(page.getByRole("region", { name: "路线摘要" })).toHaveCount(0);
    await expect(page.locator("#routeLayer .route-line")).toHaveCount(0);
  });

  test("地图点选起点可吸附到房间，点到楼层平面外给出提示", async ({ page }) => {
    await page.goto(`/?f=L2&z=1.2&cx=4045&cy=4158.8&${NO_PROMPT}`);
    await page.getByRole("button", { name: "在地图上点选起点" }).click();
    const pickHint = page.locator("#pickHint");
    await expect(pickHint).toBeVisible();
    await expect(pickHint).toHaveText("点击地图选择起点");
    await expect(page.getByRole("button", { name: "在地图上点选起点" })).toHaveAttribute("aria-pressed", "true");

    const mapBox = await page.locator("#map").boundingBox();
    expect(mapBox).not.toBeNull();
    await page.mouse.click(mapBox!.x + mapBox!.width / 2, mapBox!.y + mapBox!.height / 2);
    await expect(page.getByRole("button", { name: "编辑起点" })).toContainText("D202");
    await expect(pickHint).toBeHidden();

    await page.getByRole("combobox", { name: "搜索终点" }).fill("南门");
    await page.getByRole("option").first().click();
    await expect(page.getByRole("button", { name: "编辑终点" })).toContainText("南门");
    await expect(page.getByRole("region", { name: "路线摘要" })).toBeVisible();

    await page.goto(`/?f=L2&z=1.2&cx=0&cy=0&${NO_PROMPT}`);
    await page.getByRole("button", { name: "在地图上点选终点" }).click();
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
    await expect(page.getByRole("region", { name: "路线摘要" })).toBeVisible();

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
    const summary = page.getByRole("region", { name: "路线摘要" });
    await summary.getByRole("button", { name: "开始导航" }).click();

    const nav = page.getByRole("banner", { name: "当前导航指令" });
    const segment = page.getByRole("contentinfo", { name: "当前路段控制" });
    await expect(nav).toBeVisible();
    await expect(segment).toBeVisible();
    const count = nav.locator(".nav-step-count");
    await expect(count).toHaveText(/^1\/\d+$/);
    const total = Number((await count.innerText()).split("/")[1]);
    expect(total).toBeGreaterThan(1);
    await expect(nav.getByRole("heading", { level: 2 })).not.toHaveText(/^\s*$/);
    const headerText = await nav.innerText();
    expect(headerText).toMatch(/米|公里|换层|出入|已到达/);
    expect(headerText).toMatch(/直行|左转|右转|稍向|步行|楼梯|电梯|出入|到达/);
    const prev = segment.getByRole("button", { name: "上一步" });
    const next = segment.getByRole("button", { name: "下一步" });
    const finish = segment.getByRole("button", { name: "完成导航" });
    await expect(prev).toBeDisabled();
    await expect(next).toBeEnabled();
    await expect(finish).toBeEnabled();
    await expect(segment.getByRole("img", { name: /当前路段缩略图/ }).locator(".route-thumb-svg svg")).toHaveCount(1);
    const progress = segment.getByRole("progressbar", { name: /导航进度/ });
    await expect(progress).toHaveAttribute("aria-valuenow", "1");
    await expect(progress).toHaveAttribute("aria-valuemax", String(total));
    await expect(segment).toContainText(/剩余\s+\d+\s*(米|公里)|剩余\s+\d+\.\d+\s*公里/);
    await expect(segment).toContainText(/约\s+\d+\s*分钟/);
    await expect(nav.getByRole("button", { name: "打开设置" })).toBeVisible();

    const firstHeader = await nav.innerText();
    const firstRemain = await segment.innerText();
    await next.click();
    await expect(count).toHaveText(/^2\/\d+$/);
    await expect(prev).toBeEnabled();
    await expect
      .poll(async () => `${await nav.innerText()}|${await segment.innerText()}`)
      .not.toBe(`${firstHeader}|${firstRemain}`);

    await prev.click();
    await expect(count).toHaveText(/^1\/\d+$/);
    await page.keyboard.press("ArrowRight");
    await expect(count).toHaveText(/^2\/\d+$/);
    await page.keyboard.press("ArrowLeft");
    await expect(count).toHaveText(/^1\/\d+$/);

    for (let i = 1; i < total; i++) await next.click();
    await expect(count).toHaveText(`${total}/${total}`);
    await expect(next).toBeDisabled();
    await expect(progress).toHaveAttribute("aria-valuenow", String(total));
    await expect(segment).toContainText("已到达");
    await expect(segment).toContainText("D202");
    await finish.click();
    await expect(nav).toHaveCount(0);
    await expect(segment).toHaveCount(0);
    await expect(summary).toBeVisible();

    await page.goto(`/?start=南门&end=D202&nav=1&${NO_PROMPT}`);
    await expect(nav).toBeVisible();
    await expect(nav.locator(".nav-step-count")).toHaveText(/^1\/\d+$/);
    await nav.getByRole("button", { name: "退出导航" }).click();
    await expect(nav).toHaveCount(0);
    await expect(summary).toBeVisible();

    await page.goto(`/?start=南门&end=D202&nav=1&${NO_PROMPT}`);
    await expect(nav).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(nav).toHaveCount(0);
    await expect(summary).toBeVisible();
  });
});

test.describe("桌面端：设置与偏好", () => {
  test("设置打开/关闭、指南针与教学楼电梯开关及 localStorage 持久化", async ({ page }) => {
    await page.goto(`/?compass=sim`);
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
