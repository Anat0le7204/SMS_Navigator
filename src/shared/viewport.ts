// 仓库唯一的桌面/手机布局边界定义。Vue 组件与命令式地图模块都必须从这里导入，
// 不要在其他文件里重新写 980/981 或 media query 字面量（由 scripts/check-consistency.mjs 检查）。
export const DESKTOP_MIN_WIDTH = 981;
export const PHONE_MAX_WIDTH = 980;
export const DESKTOP_MEDIA_QUERY = `(min-width: ${DESKTOP_MIN_WIDTH}px)`;
export const PHONE_MEDIA_QUERY = `(max-width: ${PHONE_MAX_WIDTH}px)`;

export function isPhoneWidth(width: number): boolean {
  return width < DESKTOP_MIN_WIDTH;
}

export function isDesktopWidth(width: number): boolean {
  return width >= DESKTOP_MIN_WIDTH;
}

export function createPhoneMediaQuery(): MediaQueryList | null {
  return typeof window !== "undefined" && typeof window.matchMedia === "function"
    ? window.matchMedia(PHONE_MEDIA_QUERY)
    : null;
}
