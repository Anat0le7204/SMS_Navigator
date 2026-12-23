/* ============================== 导航取景几何 ==============================
   地图取景留在命令式模块中；让出区域按 Vue 导航表面实际 DOM 高度计算。 */
import { mapEl } from "./00-data";
import { isPhoneWidth } from "../shared/viewport";
import type { Bounds, Insets, RouteStep } from "./types";

export function navInsets(): Insets {
  const width = mapEl.getBoundingClientRect().width || window.innerWidth;
  const mobile = isPhoneWidth(width);
  let T = mobile ? 190 : 150;
  let B = mobile ? 255 : 245;
  const top = document.querySelector<HTMLElement>(".nav-top-stack");
  const bottom = document.querySelector<HTMLElement>(".nav-segment-card");
  if (top) {
    const rect = top.getBoundingClientRect();
    if (rect.height > 0) T = Math.round(rect.bottom + 12);
  }
  if (bottom) {
    const rect = bottom.getBoundingClientRect();
    if (rect.height > 0) B = Math.round(window.innerHeight - rect.top + 12);
  }
  return mobile ? { L: 16, R: 16, T, B } : { L: 30, R: 30, T, B };
}

export function stepBounds(st: RouteStep): Bounds | null {
  const pts = st.pts && st.pts.length ? st.pts : null;
  if (!pts) return null;
  let x0 = 1e9,
    y0 = 1e9,
    x1 = -1e9,
    y1 = -1e9;
  for (const p of pts) {
    x0 = Math.min(x0, p[0]);
    x1 = Math.max(x1, p[0]);
    y0 = Math.min(y0, p[1]);
    y1 = Math.max(y1, p[1]);
  }
  const minW = 700,
    minH = 520;
  if (x1 - x0 < minW) {
    const c = (x0 + x1) / 2;
    x0 = c - minW / 2;
    x1 = c + minW / 2;
  }
  if (y1 - y0 < minH) {
    const c = (y0 + y1) / 2;
    y0 = c - minH / 2;
    y1 = c + minH / 2;
  }
  const mx = (x1 - x0) * 0.18,
    my = (y1 - y0) * 0.18;
  return [x0 - mx, y0 - my, x1 + mx, y1 + my];
}
