/* ============================== 导航模式 ==============================
   导航界面由 Vue 表面渲染；这里保留命令式状态、取景几何与公开调试钩子，
   通过 bridge 把当前步骤 / 剩余距离 / 进度同步给 UI。 */
import { nextTick } from "vue";
import { clamp, FLOOR_BY_ID, fmtM, state } from "./00-data";
import {
  compassSupported,
  startCompassSensor,
  startCompassTick,
  stopCompassSensor,
  updateCompassNeedle
} from "./15-compass";
import { fitBounds, fitFloor, fitRoute, invalidateViewport } from "./20-view";
import { focusStep, updateRailDots } from "./50-ui";
import { closePreview, isPhoneLayout, openPreview } from "./mobile-preview";
import { navInsets, stepBounds } from "./nav-geometry";
import { routeStepThumbSvg } from "./nav-thumb";
import { resetNavigationUi, syncNavigationUi, syncPlannerUi, syncSelectedStepUi, type NavStepView } from "../ui/bridge";
import type { NavStatus, RouteStep } from "./types";

let navFromPreview = false; // 本次导航是否由手机端路线预览进入
let navOpener: HTMLElement | null = null;
let navRefitToken = 0;

function navKindLabel(st: RouteStep): string {
  if (st.type === "end") return "到达";
  if (st.type === "vertical") {
    if (st.icon === "lift") return "电梯";
    if (st.icon === "stair") return "楼梯";
    return "换层";
  }
  if (st.type === "entry") return "出入";
  switch (st.icon) {
    case "left":
      return "左转";
    case "right":
      return "右转";
    case "slightLeft":
      return "稍向左";
    case "slightRight":
      return "稍向右";
    case "straight":
      return "直行";
    default:
      return "步行";
  }
}

function resolveFloorName(id: string): string {
  return FLOOR_BY_ID.get(id)?.name ?? id;
}

function buildNavStep(st: RouteStep, index: number, total: number): NavStepView {
  let distText = "—";
  if (st.dist != null) distText = fmtM(st.dist);
  else if (st.type === "vertical") distText = st.dirLabel || "换层";
  else if (st.type === "entry") distText = "出入";
  else if (st.type === "end") distText = "已到达";

  const stepsText = st.dist != null && st.dist > 0 ? `约 ${Math.max(1, Math.round(st.dist * 1.45))} 步` : "";
  const floorTag =
    st.prevFloor && st.prevFloor !== st.floor ? `${resolveFloorName(st.prevFloor)} → ${st.floorName}` : st.floorName;
  const thumbSvg = routeStepThumbSvg(st);

  return {
    index,
    number: index + 1,
    total,
    type: st.type,
    icon: st.icon,
    kindLabel: navKindLabel(st),
    text: st.text,
    sub: st.sub || "",
    dist: st.dist,
    distText,
    stepsText,
    floor: st.floor,
    floorName: st.floorName,
    floorTag,
    thumbSvg,
    thumbLabel: `当前路段缩略图：${st.floorName} · ${st.text}`
  };
}

function navHintText(): string {
  if (!state.route || !state.nav.active) return "";
  const steps = state.route.steps;
  const i = state.nav.index;
  if (i >= steps.length - 1) return "点击“完成”结束导航";
  const st = steps[i];
  return st && st.type === "vertical" ? "换层后继续跟随蓝色路线" : "沿蓝色路线前进，可点“上一步 / 下一步”切换";
}

function syncNavUi(): void {
  if (!state.nav.active || !state.route) {
    resetNavigationUi();
    return;
  }
  const route = state.route;
  const steps = route.steps;
  if (!steps.length) {
    resetNavigationUi();
    return;
  }
  const i = clamp(state.nav.index, 0, steps.length - 1);
  const st = steps[i];
  if (!st) {
    resetNavigationUi();
    return;
  }
  let before = 0;
  for (let j = 0; j < i; j++) before += steps[j].weight || 0;
  const remain = Math.max(0, route.distance - before);
  const isLast = i >= steps.length - 1;
  const total = steps.length;
  const minutes = Math.max(1, Math.round((remain / 1.25 + (steps.length - i) * 6) / 60));

  syncNavigationUi({
    active: true,
    stepIndex: i,
    total,
    step: buildNavStep(st, i, total),
    remainingDistanceText: fmtM(remain),
    remainingTimeText: isLast ? "" : `约 ${minutes} 分钟`,
    arrived: isLast,
    endLabel: route.endPoi.n,
    progressPercent: Number((((i + 1) / total) * 100).toFixed(1)),
    canPrev: i > 0,
    canNext: i < total - 1,
    isLast
  });
}

function scheduleNavRefit(): void {
  const token = ++navRefitToken;
  void nextTick(() => {
    if (token !== navRefitToken) return;
    if (!state.nav.active || !state.route) return;
    const st = state.route.steps[state.nav.index];
    if (st) fitStepNav(st);
  });
}

export function fitStepNav(st: RouteStep): void {
  const b = stepBounds(st);
  if (!b) {
    fitFloor();
    return;
  }
  fitBounds(b, 40, 2.4, navInsets());
}

export function startNavigation(opener?: HTMLElement | null): void {
  if (!state.route) return;
  // 从手机端路线预览进入导航，结束后回到新的摘要表面而不是搜索面板
  navFromPreview = state.preview.open;
  navOpener = opener ?? null;
  syncPlannerUi({ routeDetailsOpen: false, routeDetailsSnap: "collapsed" });
  if (state.preview.open) closePreview(true);
  state.nav.active = true;
  state.nav.index = 0;
  state.activeStep = 0;
  syncNavUi();
  // 导航模式下规划卡 / 手机顶栏隐藏，地图容器尺寸变化，先失效缓存再取景
  invalidateViewport();
  focusStep(0, { nav: true });
  scheduleNavRefit();
  if (state.compass.enabled && compassSupported()) {
    startCompassSensor();
    startCompassTick();
  }
}

export function exitNavigation(silent = false): void {
  const fromPreview = navFromPreview;
  const hadNav = state.nav.active;
  navFromPreview = false;
  navRefitToken++;
  state.nav.active = false;
  resetNavigationUi();
  invalidateViewport();
  stopCompassSensor();
  state.compass.rot = 0;
  updateCompassNeedle();
  const opener = navOpener;
  navOpener = null;
  if (!silent) {
    state.activeStep = -1;
    syncSelectedStepUi(-1);
    updateRailDots();
    if (fromPreview && isPhoneLayout() && state.route) {
      openPreview({ fit: true });
    } else {
      fitRoute();
    }
    if (hadNav && opener && opener.isConnected) {
      void nextTick(() => {
        if (!opener.isConnected) return;
        try {
          opener.focus({ preventScroll: true });
        } catch {
          // ignore
        }
      });
    }
  }
}

export function refitNavForCompass(): void {
  if (!state.nav.active || !state.route) return;
  const st = state.route.steps[state.nav.index];
  if (st) fitStepNav(st);
}

function navTo(i: number): void {
  if (!state.nav.active || !state.route) return;
  const steps = state.route.steps;
  const n = clamp(i, 0, steps.length - 1);
  state.nav.index = n;
  focusStep(n, { nav: true });
  syncNavUi();
  scheduleNavRefit();
}

function navStep(delta: number): void {
  if (!state.nav.active || !state.route) return;
  const last = state.route.steps.length - 1;
  if (delta > 0 && state.nav.index >= last) {
    exitNavigation();
    return;
  }
  navTo(state.nav.index + delta);
}

export function nextNavigationStep(): void {
  navStep(1);
}

export function prevNavigationStep(): void {
  navStep(-1);
}

export function completeNavigation(): void {
  if (!state.nav.active) return;
  exitNavigation();
}

const navWindow = window as unknown as { __navStatus?: () => NavStatus };
navWindow.__navStatus = () => {
  const steps = state.route ? state.route.steps.length : 0;
  const index = state.nav.index;
  const isLast = steps > 0 && index >= steps - 1;
  return {
    active: state.nav.active,
    index,
    steps,
    preview: state.preview.open,
    floor: state.floor,
    navNext: state.nav.active && steps > 0 ? (isLast ? "完成" : "下一步") : "下一步",
    navHint: navHintText()
  };
};
