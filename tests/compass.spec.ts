import { expect, test } from "./support/fixtures";

test.use({ viewport: { width: 1440, height: 900 } });

type CompassCase = { group: string; id: string; pass: boolean };
type CompassCheck = {
  ready: boolean;
  mode: string;
  checks: Record<string, boolean>;
  cases: CompassCase[];
};

declare global {
  interface Window {
    __compassSetHeading?: (heading: number) => void;
    __compassCheck?: CompassCheck;
  }
}

function worldRotation(transform: string | null): number {
  if (!transform) return 0;
  const match = /rotate\((-?[\d.]+)\)/.exec(transform);
  return match ? Number(match[1]) : 0;
}

test.describe("指南针模拟与调试状态", () => {
  test("?compass=sim 仅在导航模式旋转地图，文字与标记保持正立", async ({ page }) => {
    await page.goto("/?start=南门&end=D202&compass=sim&heading=90");

    const dialog = page.getByRole("dialog", { name: "设置" });
    await page.getByRole("button", { name: "打开设置" }).click();
    await expect(dialog).toBeVisible();
    const compass = dialog.getByRole("switch", { name: "陀螺仪方向" });
    await expect(compass).toHaveAttribute("aria-checked", "true");
    await expect(compass).toHaveAttribute("aria-disabled", "false");
    await expect(dialog.getByText("已开启，开始导航后地图跟随朝向", { exact: true })).toBeVisible();
    await dialog.getByRole("button", { name: "关闭设置" }).click();
    await expect(dialog).toBeHidden();

    expect(await page.locator("#world").getAttribute("transform")).not.toContain("rotate");

    await page.getByRole("region", { name: "路线摘要" }).getByRole("button", { name: "开始导航" }).click();
    await expect(page.getByRole("banner", { name: "当前导航指令" })).toBeVisible();
    await expect
      .poll(async () => worldRotation(await page.locator("#world").getAttribute("transform")), { timeout: 5_000 })
      .toBeCloseTo(-90, 0);
    await expect
      .poll(async () => await page.locator("#labels text:visible").first().getAttribute("transform"), {
        timeout: 5_000
      })
      .toMatch(/^rotate\(90(?:\.00)? /);
    expect(await page.locator("#markerLayer .mk").first().getAttribute("transform")).toContain("rotate(90");

    await page.evaluate(() => window.__compassSetHeading?.(0));
    await expect
      .poll(async () => worldRotation(await page.locator("#world").getAttribute("transform")), { timeout: 5_000 })
      .toBeCloseTo(0, 0);
    await expect
      .poll(async () => await page.locator("#labels text:visible").first().getAttribute("transform"), {
        timeout: 5_000
      })
      .toBeNull();
  });

  test("?compass=denied 显示权限被拒绝且开关可重试", async ({ page }) => {
    await page.goto("/?compass=denied");
    await page.getByRole("button", { name: "打开设置" }).click();

    const dialog = page.getByRole("dialog", { name: "设置" });
    await expect(dialog).toBeVisible();
    await expect(dialog.getByText("权限已拒绝，点击重试", { exact: true })).toBeVisible();
    const toggle = dialog.getByRole("switch", { name: "陀螺仪方向" });
    await expect(toggle).toHaveAttribute("aria-checked", "false");
    await expect(toggle).toHaveAttribute("aria-disabled", "false");
    await expect(toggle).toHaveAttribute("title", "方向权限已被拒绝，点击重新授权");
  });

  test("?compass=unsupported 显示设备不支持并禁用开关", async ({ page }) => {
    await page.goto("/?compass=unsupported");
    await page.getByRole("button", { name: "打开设置" }).click();

    const dialog = page.getByRole("dialog", { name: "设置" });
    await expect(dialog.getByText("当前设备不支持指南针（模拟）", { exact: true })).toBeVisible();
    const toggle = dialog.getByRole("switch", { name: "陀螺仪方向" });
    await expect(toggle).toHaveAttribute("aria-checked", "false");
    await expect(toggle).toHaveAttribute("aria-disabled", "true");
    await expect(toggle).toHaveAttribute("title", "当前设备不支持指南针（模拟）");

    await toggle.click({ force: true });
    await expect(page.locator("#toast")).toHaveClass(/show/);
    await expect(page.locator("#toast")).toHaveText("当前设备不支持指南针（模拟）");
  });

  test("?compass=prompt 显示待授权状态", async ({ page }) => {
    await page.goto("/?compass=prompt");
    await page.getByRole("button", { name: "打开设置" }).click();

    const dialog = page.getByRole("dialog", { name: "设置" });
    await expect(dialog).toBeVisible();
    await expect(dialog.getByText("需要授权，点击开关", { exact: true })).toBeVisible();
    const toggle = dialog.getByRole("switch", { name: "陀螺仪方向" });
    await expect(toggle).toHaveAttribute("aria-checked", "false");
    await expect(toggle).toHaveAttribute("aria-disabled", "false");
    await expect(toggle).toHaveAttribute("title", "点击授权使用设备指南针");
  });

  test("?compass=check 的非 PDR 检查项全部通过", async ({ page }) => {
    await page.goto("/?compass=check");
    await expect
      .poll(async () => await page.evaluate(() => window.__compassCheck?.ready === true), { timeout: 15_000 })
      .toBe(true);

    const result = await page.evaluate(() => window.__compassCheck);
    expect(result?.mode).toBe("compass-check");
    for (const group of ["source", "project", "wrap", "render_wrap"]) {
      expect(result?.checks[group], `非 PDR 检查组 ${group}`).toBe(true);
    }
    const nonPdrGroups = new Set(["source", "project", "wrap", "render-wrap"]);
    const nonPdrCases = (result?.cases || []).filter((item) => nonPdrGroups.has(item.group));
    expect(nonPdrCases.length).toBeGreaterThan(0);
    expect(nonPdrCases.filter((item) => !item.pass)).toEqual([]);

    const jsonText = await page.locator("#compassCheckJson").textContent();
    const parsed = JSON.parse(jsonText || "{}") as CompassCheck;
    expect(parsed.ready).toBe(true);
    expect(parsed.checks.source).toBe(true);
    expect(parsed.checks.project).toBe(true);
    expect(parsed.checks.wrap).toBe(true);
    expect(parsed.checks.render_wrap).toBe(true);
    expect(await page.title()).toMatch(/^COMPASS CHECK /);
  });

  test("真实方向事件探测下读取并持久化 szzx.compass 偏好", async ({ page }) => {
    await page.addInitScript(() => {
      try {
        if (localStorage.getItem("szzx.compass") === null) localStorage.setItem("szzx.compass", "0");
      } catch {
        // 忽略存储不可用
      }
      const doe = window.DeviceOrientationEvent as
        | (typeof DeviceOrientationEvent & {
            requestPermission?: unknown;
          })
        | undefined;
      if (doe) {
        try {
          Object.defineProperty(doe, "requestPermission", { value: undefined, configurable: true });
        } catch {
          // 忽略不可配置的环境
        }
      }
    });

    const sendHeading = async () => {
      await page.evaluate(() => {
        const event = new DeviceOrientationEvent("deviceorientationabsolute", { alpha: 270, absolute: true });
        window.dispatchEvent(event);
      });
    };

    await page.goto("/?demo=0");
    await sendHeading();
    await page.getByRole("button", { name: "打开设置" }).click();
    const dialog = page.getByRole("dialog", { name: "设置" });
    const toggle = dialog.getByRole("switch", { name: "陀螺仪方向" });
    await expect(dialog.getByText("已关闭", { exact: true })).toBeVisible();
    await expect(toggle).toHaveAttribute("aria-checked", "false");
    await expect(toggle).toHaveAttribute("aria-disabled", "false");

    await toggle.click();
    await expect(toggle).toHaveAttribute("aria-checked", "true");
    await expect(dialog.getByText("已开启，开始导航后地图跟随朝向", { exact: true })).toBeVisible();
    expect(await page.evaluate(() => localStorage.getItem("szzx.compass"))).toBe("1");

    await page.reload();
    await sendHeading();
    await page.getByRole("button", { name: "打开设置" }).click();
    await expect(dialog.getByRole("switch", { name: "陀螺仪方向" })).toHaveAttribute("aria-checked", "true");
    await expect(dialog.getByText("已开启，开始导航后地图跟随朝向", { exact: true })).toBeVisible();
  });
});
