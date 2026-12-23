import { describe, expect, it } from "vitest";
import { FEEDBACK_URL, REPO_URL } from "../../src/config/links";
import {
  DESKTOP_MEDIA_QUERY,
  DESKTOP_MIN_WIDTH,
  PHONE_MAX_WIDTH,
  PHONE_MEDIA_QUERY,
  isDesktopWidth,
  isPhoneWidth
} from "../../src/shared/viewport";

describe("桌面 / 手机布局边界", () => {
  it("980px 属于手机布局，981px 起属于桌面布局", () => {
    expect(DESKTOP_MIN_WIDTH).toBe(981);
    expect(PHONE_MAX_WIDTH).toBe(980);
    expect(isPhoneWidth(390)).toBe(true);
    expect(isPhoneWidth(980)).toBe(true);
    expect(isDesktopWidth(980)).toBe(false);
    expect(isPhoneWidth(981)).toBe(false);
    expect(isDesktopWidth(981)).toBe(true);
  });

  it("媒体查询字符串与宽度常量同步", () => {
    expect(DESKTOP_MEDIA_QUERY).toBe("(min-width: 981px)");
    expect(PHONE_MEDIA_QUERY).toBe("(max-width: 980px)");
  });
});

describe("对外链接配置", () => {
  it("反馈问卷与项目仓库地址保持公开契约", () => {
    expect(FEEDBACK_URL).toBe("https://v.wjx.cn/vm/euhnZf9.aspx");
    expect(REPO_URL).toBe("https://github.com/Anat0le7204/SMS_Navigator");
  });
});
