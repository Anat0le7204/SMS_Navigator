/* ============================== 计算路线 ============================== */
import {
  $,
  FLOOR_BY_ID,
  FLOOR_INDEX,
  N,
  NODE_POI,
  NODES,
  endInput,
  mapEl,
  noRouteEl,
  pickHint,
  POIS,
  startInput,
  state,
  suggestEl,
  toast,
  UNIT
} from "./00-data";
import { renderFloor } from "./10-floorplan";
import { compassRotationDeg, initCompass } from "./15-compass";
import { applyView, containerSize, fitFloor, fitRoute, invalidateViewport, zoomAt } from "./20-view";
import { buildRoute, dijkstra } from "./30-router";
import { renderRoute } from "./40-route-render";
import { poiLabel, renderRail, renderSummary, searchPois, setupInput, updateRailDots } from "./50-ui";
import { closePreview, isPhoneLayout, openPreview } from "./55-preview";
import { exitNavigation, fitStepNav, startNavigation } from "./60-navigation";
import type { PickField, Poi, Point, SearchPoi } from "./types";

export function computeRoute(): void {
  noRouteEl.classList.remove("show");
  if (state.nav.active) exitNavigation(true);
  const wasPreview = state.preview.open;
  const start = state.start;
  const end = state.end;
  if (!start || !end) {
    state.route = null;
    state.activeStep = -1;
    closePreview(true);
    renderSummary();
    renderRoute();
    renderRail();
    return;
  }
  if (start.i === end.i) {
    state.route = null;
    state.activeStep = -1;
    closePreview(true);
    renderSummary();
    renderRoute();
    updateRailDots();
    toast("起点和终点相同，请更换其中一个");
    return;
  }
  const res = dijkstra(start.i, end.i, state.useTeachingLift);
  if (!res) {
    state.route = null;
    closePreview(true);
    renderSummary();
    renderRoute();
    updateRailDots();
    noRouteEl.classList.add("show");
    setTimeout(() => noRouteEl.classList.remove("show"), 3200);
    toast(state.useTeachingLift ? "两地之间暂无可达路线" : "楼梯方案不可达，可尝试开启教学楼电梯");
    return;
  }
  state.route = buildRoute(res, start, end);
  state.activeStep = -1;
  state.floor = state.route.floors[0];
  renderSummary();
  renderFloor();
  renderRoute();
  renderRail();
  // 手机端默认停留在首页；只有从路线预览里重新算路时才保持预览（桌面端不启用）
  if (isPhoneLayout() && wasPreview) {
    openPreview({ fit: true });
  } else {
    fitRoute();
  }
}

/* ============================== 地图点选 ============================== */
export function setPick(which: PickField | null): void {
  state.pick = which;
  mapEl.classList.toggle("picking", !!which);
  $("pickStart").classList.toggle("on", which === "start");
  $("pickEnd").classList.toggle("on", which === "end");
  pickHint.textContent = which === "start" ? "点击地图选择起点" : "点击地图选择终点";
  pickHint.classList.toggle("show", !!which);
  if (which) {
    const input = which === "start" ? startInput : endInput;
    input.focus();
    suggestEl.classList.remove("show");
  }
}

export function screenToMap(clientX: number, clientY: number): Point {
  const r = mapEl.getBoundingClientRect();
  const v = state.view;
  const w = r.width,
    h = r.height;
  const ax = v.ax == null ? w / 2 : v.ax;
  const ay = v.ay == null ? h / 2 : v.ay;
  const rad = (compassRotationDeg() * Math.PI) / 180;
  const cos = Math.cos(rad),
    sin = Math.sin(rad);
  const dx = clientX - r.left - ax;
  const dy = clientY - r.top - ay;
  const rx = dx * cos + dy * sin;
  const ry = -dx * sin + dy * cos;
  return [(rx + ax - v.x) / v.s, (ry + ay - v.y) / v.s];
}

export function handlePick(e: MouseEvent): void {
  const [x, y] = screenToMap(e.clientX, e.clientY);
  const fi = FLOOR_INDEX.get(state.floor);
  if (fi === undefined) return;
  let best: number | null = null,
    bd = Infinity,
    bestCost = Infinity;
  for (let i = 0; i < N; i++) {
    const n = NODES[i];
    if (n[2] !== fi) continue;
    const d = Math.hypot(n[0] - x, n[1] - y);
    if (d > 30 * UNIT) continue;
    const code = n[3];
    const penalty = code === "workstationaction" ? 0 : code === "stair" || code === "lifts" ? 12 * UNIT : 4 * UNIT;
    const cost = d + penalty;
    if (cost < bestCost) {
      bestCost = cost;
      bd = d;
      best = i;
    }
  }
  const maxD = state.floor === "ground" ? 60 * UNIT : 30 * UNIT;
  if (best === null || bd > maxD) {
    toast("请点在楼层平面内");
    return;
  }
  const n = NODES[best];
  const poi = NODE_POI.get(best);
  const floor = FLOOR_BY_ID.get(state.floor);
  const fname = floor ? floor.name : state.floor;
  let pname = poi ? poi.n : `${fname} 选点`;
  if (!poi && n[3] === "stair") pname = `${n[4] || "楼梯"} 楼梯`;
  if (!poi && n[3] === "lifts") pname = `${n[4] || "电梯"} 电梯`;
  const p: Poi = {
    i: best,
    n: pname,
    f: state.floor,
    x: n[0],
    y: n[1],
    t: poi ? poi.t : "地图选点",
    b: n[5] || ""
  };
  if (state.pick === "start") {
    state.start = p;
    startInput.value = p.n;
  } else {
    state.end = p;
    endInput.value = p.n;
  }
  setPick(null);
  computeRoute();
}

/* ============================== 教学楼电梯偏好 ============================== */
// 只控制教学楼电梯；宿舍、行政楼、文体楼等其他楼栋电梯不受影响
const TEACHING_LIFT_KEY = "sms.teachingLift";

function loadTeachingLiftPref(): boolean {
  try {
    return localStorage.getItem(TEACHING_LIFT_KEY) === "1";
  } catch {
    return false;
  }
}

function saveTeachingLiftPref(on: boolean): void {
  try {
    localStorage.setItem(TEACHING_LIFT_KEY, on ? "1" : "0");
  } catch {
    // 忽略存储不可用
  }
}

function applyTeachingLiftToggle(): void {
  const t = $<HTMLButtonElement>("teachingLiftToggle");
  t.classList.toggle("on", state.useTeachingLift);
  t.setAttribute("aria-checked", String(state.useTeachingLift));
}

function setTeachingLift(on: boolean): void {
  state.useTeachingLift = !!on;
  applyTeachingLiftToggle();
  saveTeachingLiftPref(state.useTeachingLift);
  // 之前算不出路线时也要重算，否则开关切换后界面不会刷新
  if (state.start && state.end) computeRoute();
}

/* ============================== 事件绑定 ============================== */
$("pickStart").addEventListener("click", () => setPick(state.pick === "start" ? null : "start"));
$("pickEnd").addEventListener("click", () => setPick(state.pick === "end" ? null : "end"));
$("swapBtn").addEventListener("click", () => {
  const s = state.start,
    e = state.end;
  state.start = e;
  state.end = s;
  startInput.value = e ? poiLabel(e) : "";
  endInput.value = s ? poiLabel(s) : "";
  computeRoute();
});
$("zoomIn").addEventListener("click", () => zoomAt(1.35));
$("zoomOut").addEventListener("click", () => zoomAt(1 / 1.35));
$("zoomFit").addEventListener("click", () => fitRoute());
$("fitFloor").addEventListener("click", () => fitFloor());
$("fitRoute").addEventListener("click", () => fitRoute());
$<HTMLButtonElement>("teachingLiftToggle").addEventListener("click", () => setTeachingLift(!state.useTeachingLift));

if (window.ResizeObserver) {
  // 面板显隐、窗口缩放都会改变地图尺寸，统一失效尺寸缓存
  new ResizeObserver(() => invalidateViewport()).observe(mapEl);
}
window.addEventListener("resize", () => {
  invalidateViewport();
  if (state.nav.active && state.route) {
    const st = state.route.steps[state.nav.index];
    if (st) fitStepNav(st);
    else applyView();
  } else {
    applyView();
  }
});

/* ============================== 初始化 ============================== */
function findPoi(name: string, floor?: string): SearchPoi | null {
  return POIS.find((p) => p.n === name && (!floor || p.f === floor)) || null;
}

export function init(): void {
  state.useTeachingLift = loadTeachingLiftPref();
  applyTeachingLiftToggle();
  setupInput(startInput, "start");
  setupInput(endInput, "end");
  initCompass();
  renderRail();
  state.floor = "L1";
  renderFloor();
  fitFloor("L1");
  updateRailDots();

  const params = new URLSearchParams(location.search);
  const qf = params.get("f");
  if (qf && FLOOR_BY_ID.has(qf)) {
    state.floor = qf;
    renderFloor();
    renderRail();
    const z = parseFloat(params.get("z") || "0");
    if (z > 0) {
      const cx = parseFloat(params.get("cx") || "0"),
        cy = parseFloat(params.get("cy") || "0");
      const { w, h } = containerSize();
      state.view = { s: z, x: w / 2 - cx * z, y: h / 2 - cy * z, ax: null, ay: null };
      applyView();
    } else {
      fitFloor(qf);
    }
  }
  const demo = params.get("demo");
  const s = findPoi("南门", "L1");
  const e = findPoi("D202", "L2");
  if (demo !== "0" && s && e) {
    state.start = s;
    state.end = e;
  }
  const ps = params.get("start"),
    pe = params.get("end");
  if (ps) {
    const p = searchPois(ps, 1)[0];
    if (p) {
      state.start = p;
    }
  }
  if (pe) {
    const p = searchPois(pe, 1)[0];
    if (p) {
      state.end = p;
    }
  }
  startInput.value = state.start ? poiLabel(state.start) : "";
  endInput.value = state.end ? poiLabel(state.end) : "";
  if (state.start && state.end) computeRoute();
  // 调试：?nav=1 直接进入导航模式（便于自动化测试与真机截图）
  if (params.get("nav") === "1" && state.route) startNavigation();
}
