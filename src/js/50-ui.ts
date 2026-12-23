/* ============================== 楼层栏与路线公共辅助 ============================== */
import { DATA, FLOOR_BY_ID, FLOOR_INDEX, LEVEL, NODES, esc, railEl, state } from "./00-data";
import { renderFloor } from "./10-floorplan";
import { fitBounds, fitFloor } from "./20-view";
import { renderActiveStep, renderRoute } from "./40-route-render";
import { fitRouteOnFloor, fitStepPreview, previewInsets } from "./mobile-preview";
import { fitStepNav, renderNav } from "./60-navigation";
import { syncSelectedStepUi } from "../ui/bridge";
import type { Bounds, MapFloor, Route } from "./types";

export function normBuilding(b: string): string {
  if (!b) return "";
  if (b.indexOf("宿舍") >= 0) return "宿舍区";
  if (b === "steam") return "STEAM 中心";
  return b;
}

export function floorBuildings(f: MapFloor): string {
  const set = new Set<string>();
  const fi = FLOOR_INDEX.get(f.id);
  for (const n of NODES) {
    if (n[2] !== fi) continue;
    const b = normBuilding(n[5]);
    if (b && b !== "校园地面" && b !== "室外") set.add(b);
  }
  const arr = [...set];
  arr.sort((a, b) => (a === "教学楼" ? -2 : a === "宿舍区" ? -1 : 0) - (b === "教学楼" ? -2 : b === "宿舍区" ? -1 : 0));
  return arr.slice(0, 3).join(" · ");
}

/* 距离 / 时长 / 概览标签由桌面摘要、桌面详情与移动端预览共用，避免估算不一致 */
export function routeMinutes(r: Route): number {
  const verticals = r.steps.filter((x) => x.type === "vertical");
  return Math.max(1, Math.round((r.distance / 1.25 + r.stairs * 8 + r.lifts * 30 + verticals.length * 10) / 60));
}

export function routeDistance(r: Route): { isKm: boolean; num: string; unit: string } {
  const isKm = r.distance >= 1000;
  return {
    isKm,
    num: isKm ? (r.distance / 1000).toFixed(1) : String(Math.round(r.distance)),
    unit: isKm ? "公里" : "米"
  };
}

export function routeMetaItems(r: Route): string[] {
  const verticals = r.steps.filter((x) => x.type === "vertical");
  const levels = r.floors.map((fid) => LEVEL.get(fid) || 0);
  const depth = Math.max(...levels) - Math.min(...levels);
  const entries = r.steps.filter((x) => x.type === "entry").length;
  const meta: string[] = [];
  if (verticals.length === 0) {
    meta.push(entries ? "室外路段" : "同层步行");
  } else {
    if (depth > 0) meta.push(`跨 ${depth % 1 ? depth.toFixed(1) : depth} 层`);
    meta.push(`换层 ${verticals.length} 次`);
  }
  if (entries) meta.push(`出入 ${entries} 次`);
  if (r.stairs) meta.push(`楼梯 ${r.stairs} 次`);
  if (r.lifts) meta.push(`电梯 ${r.lifts} 次`);
  return meta;
}

/* 手机摘要卡片的概览标签：完全由真实路线数据推导，与原型语义保持一致 */
export function routeOverviewTags(r: Route): string[] {
  const verticals = r.steps.filter((x) => x.type === "vertical");
  const levels = r.floors.map((fid) => LEVEL.get(fid) || 0);
  const depth = levels.length ? Math.max(...levels) - Math.min(...levels) : 0;
  const hasOutdoor = r.steps.some((x) => x.type === "entry");
  const sameBuilding = Boolean(r.startPoi.b && r.endPoi.b && r.startPoi.b === r.endPoi.b);
  const tags: string[] = [];
  if (sameBuilding) {
    tags.push(hasOutdoor ? "校内路线" : "室内路线");
    if (verticals.length === 0) tags.push("同层步行");
  } else {
    tags.push("步行路线");
    if (hasOutdoor) tags.push("跨楼步行");
  }
  if (r.steps.length >= 12 || r.distance >= 300 || verticals.length >= 4) tags.push("长路线");
  if (r.floors.length >= 3 || depth >= 2) tags.push("多楼层");
  if (r.lifts > 0) tags.push("含电梯");
  else if (r.stairs > 0) tags.push("楼梯为主");
  return tags;
}

export function focusStep(i: number, opts?: { nav?: boolean }): void {
  if (!state.route) return;
  const st = state.route.steps[i];
  if (!st) return;
  const navMode = !!opts?.nav || state.nav.active;
  // 手机端路线预览：点步骤也要把该段移到可视区（摘要卡片上方），而不是只在同层时高亮
  const previewMode = state.preview.open && !navMode;
  state.activeStep = i;
  syncSelectedStepUi(i);
  if (navMode || previewMode || state.floor !== st.floor) {
    const floorChanged = state.floor !== st.floor;
    state.floor = st.floor;
    if (floorChanged) {
      renderFloor();
      renderRoute();
    }
    if (navMode) {
      fitStepNav(st);
    } else if (previewMode) {
      fitStepPreview(st);
    } else if (st.pts && st.pts.length) {
      const xs = st.pts.map((p) => p[0]),
        ys = st.pts.map((p) => p[1]);
      let b: Bounds = [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)];
      if (b[2] - b[0] < 160) {
        const c = (b[0] + b[2]) / 2;
        b[0] = c - 80;
        b[2] = c + 80;
      }
      if (b[3] - b[1] < 160) {
        const c = (b[1] + b[3]) / 2;
        b[1] = c - 80;
        b[3] = c + 80;
      }
      b = [b[0] - 40, b[1] - 40, b[2] + 40, b[3] + 40];
      fitBounds(b, 60, 8);
    } else {
      fitFloor();
    }
  } else {
    renderActiveStep();
  }
  if (navMode || previewMode) renderActiveStep();
  if (navMode) renderNav();
  updateRailDots();
}

/* ============================== 楼层栏 ============================== */
export function renderRail(): void {
  railEl.innerHTML = "";
  const routeFloors = new Set(state.route ? state.route.floors : []);
  for (const fid of DATA.meta.floorOrder) {
    const f = FLOOR_BY_ID.get(fid);
    if (!f) continue;
    const b = document.createElement("button");
    b.type = "button";
    b.dataset.f = fid;
    b.className = (fid === state.floor ? "active " : "") + (routeFloors.has(fid) ? "on-route" : "");
    b.innerHTML = esc(f.name);
    b.title = f.name + (f.note ? " · " + f.note : "");
    b.setAttribute("aria-pressed", String(fid === state.floor));
    b.addEventListener("click", () => {
      state.floor = fid;
      state.activeStep = -1;
      syncSelectedStepUi(-1);
      renderFloor();
      renderRoute();
      renderRail();
      // 预览态下切换楼层：优先把该层的路线段放进可视区，而不是整层平面
      if (state.preview.open && state.route && state.route.floors.includes(fid)) {
        fitRouteOnFloor(fid, previewInsets());
      } else {
        fitFloor();
      }
    });
    railEl.appendChild(b);
    if (fid === "L1") {
      const sep = document.createElement("div");
      sep.className = "rail-sep";
      railEl.appendChild(sep);
    }
  }
}

export function updateRailDots(): void {
  const routeFloors = new Set(state.route ? state.route.floors : []);
  const buttons = railEl.querySelectorAll<HTMLButtonElement>("button");
  buttons.forEach((b) => {
    const fid = b.dataset.f;
    if (!fid) return;
    const active = fid === state.floor;
    b.classList.toggle("active", active);
    b.classList.toggle("on-route", routeFloors.has(fid));
    b.setAttribute("aria-pressed", String(active));
    if (active) {
      // 横屏预览时楼层栏竖排，需要按纵向把当前层滚进视野
      if (state.preview.open && railEl.offsetWidth < 140) {
        railEl.scrollTop = b.offsetTop - railEl.clientHeight / 2 + b.offsetHeight / 2;
      } else if (window.innerWidth < 980) {
        railEl.scrollLeft = b.offsetLeft - railEl.clientWidth / 2 + b.offsetWidth / 2;
      }
    }
  });
}
