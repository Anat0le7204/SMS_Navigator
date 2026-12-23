/* ============================== 手机端路线预览地图取景 ==============================
   手机端路线摘要与详情抽屉由 Vue 表面负责渲染、拖拽与测量；
   这里只保留命令式地图需要的预览状态标记与取景计算。 */
import { nextTick } from "vue";
import { FLOORS, NODES, railEl, state } from "./00-data";
import { fitBounds, fitBoxToView, fitFloor, fitRoute, invalidateViewport } from "./20-view";
import { syncPlannerUi, syncPreviewOpenUi } from "../ui/bridge";
import { setPick } from "./70-app";
import type { Bounds, Insets, Point, RouteStep } from "./types";

const PHONE_MQ = "(max-width: 980px)";
const phoneMQ: MediaQueryList | null = typeof window.matchMedia === "function" ? window.matchMedia(PHONE_MQ) : null;

export function isPhoneLayout(): boolean {
  return phoneMQ ? phoneMQ.matches : window.innerWidth <= 980;
}

/* 地图取景时让出新的 Vue 顶部路线条、楼层栏与底部摘要卡片 */
export function previewInsets(): Insets {
  const bar = document.querySelector<HTMLElement>(".mobile-top-bar");
  const card = document.querySelector<HTMLElement>(".route-preview-card");
  const rail = railEl.getBoundingClientRect();
  let L = 14;
  let T = 14;
  if (bar) {
    const rect = bar.getBoundingClientRect();
    if (rect.height > 0) T = Math.round(rect.bottom + 12);
  }
  if (rail.width > 140) {
    // 竖屏：楼层栏横在顶部，取景要避开
    if (rail.bottom + 12 > T) T = Math.round(rail.bottom + 12);
  } else if (rail.width > 0 && rail.right > 0) {
    // 横屏：楼层栏竖排在地图左侧
    L = Math.round(rail.right + 10);
  }
  let B = 232;
  if (card) {
    const rect = card.getBoundingClientRect();
    if (rect.height > 0) B = Math.round(window.innerHeight - rect.top + 14);
  }
  return { L, R: 14, T, B };
}

/* 预览取景只按当前楼层的路线段计算：室内各层共用同一套平面坐标，
   把跨层路径混进一个包围盒会把当前层的路线挤到屏幕一角。 */
function routeBoundsOnFloor(fid: string): Bounds | null {
  if (!state.route) return null;
  let x0 = 1e9,
    y0 = 1e9,
    x1 = -1e9,
    y1 = -1e9,
    n = 0;
  for (const idx of state.route.points) {
    const nd = NODES[idx];
    if (FLOORS[nd[2]].id !== fid) continue;
    n++;
    x0 = Math.min(x0, nd[0]);
    x1 = Math.max(x1, nd[0]);
    y0 = Math.min(y0, nd[1]);
    y1 = Math.max(y1, nd[1]);
  }
  if (!n) return null;
  const minW = 700,
    minH = 560;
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
  const mx = (x1 - x0) * 0.1,
    my = (y1 - y0) * 0.1;
  return [x0 - mx, y0 - my, x1 + mx, y1 + my];
}

export function fitRouteOnFloor(fid: string, insets: Insets): void {
  const b = routeBoundsOnFloor(fid);
  if (!b) {
    fitRoute(insets);
    return;
  }
  fitBoxToView(b, insets);
}

/* 点步骤时把该段路线移到摘要卡片上方的可视区域 */
export function fitStepPreview(st: RouteStep): void {
  const pts: Point[] = [];
  if (st.pts) pts.push(...st.pts);
  if (st.fromPts) pts.push(...st.fromPts);
  if (!pts.length) {
    fitFloor();
    return;
  }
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
  const minW = 420,
    minH = 340;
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
  const mx = (x1 - x0) * 0.16,
    my = (y1 - y0) * 0.16;
  fitBounds([x0 - mx, y0 - my, x1 + mx, y1 + my], 10, 6.5, previewInsets());
}

/* ---------------- 预览状态（地图逻辑标记 + Vue bridge 同步） ---------------- */
export function openPreview(opts: { fit?: boolean } = {}): void {
  if (!state.route || !isPhoneLayout()) return;
  if (state.pick) setPick(null);
  state.preview.open = true;
  syncPreviewOpenUi(true);
  syncPlannerUi({ routeDetailsOpen: false, routeDetailsSnap: "collapsed" });
  invalidateViewport();
  if (opts.fit !== false) {
    const floor = state.floor;
    void nextTick(() => {
      if (!state.preview.open || !state.route) return;
      fitRouteOnFloor(floor, previewInsets());
    });
  }
}

export function closePreview(silent = false): void {
  if (!state.preview.open) return;
  state.preview.open = false;
  syncPreviewOpenUi(false);
  invalidateViewport();
  if (!silent) {
    window.scrollTo(0, 0);
    if (state.route) fitRoute();
    else fitFloor();
  }
}
