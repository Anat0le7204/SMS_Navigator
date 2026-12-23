/* ============================== 应用编排 / 路线计算 / 搜索桥接 ============================== */
import {
  $,
  FLOOR_BY_ID,
  FLOOR_INDEX,
  fmtM,
  mapEl,
  N,
  NODE_POI,
  NODES,
  noRouteEl,
  pickHint,
  POIS,
  state,
  toast,
  UNIT
} from "./00-data";
import { CLASS_GRADE_ORDER, CLASS_ROOMS } from "./05-rooms";
import { renderFloor } from "./10-floorplan";
import { compassRotationDeg, initCompass } from "./15-compass";
import { registerUiBridgeActions, syncPlannerUi, syncTeachingLiftUi } from "../ui/bridge";
import { applyView, containerSize, fitFloor, fitRoute, invalidateViewport, zoomAt } from "./20-view";
import { buildRoute, dijkstra } from "./30-router";
import { renderRoute } from "./40-route-render";
import {
  floorBuildings,
  focusStep,
  renderRail,
  routeDistance,
  routeMetaItems,
  routeMinutes,
  routeOverviewTags,
  updateRailDots
} from "./50-ui";
import { closePreview, fitRouteOnFloor, isPhoneLayout, openPreview, previewInsets } from "./mobile-preview";
import {
  completeNavigation,
  exitNavigation,
  fitStepNav,
  nextNavigationStep,
  prevNavigationStep,
  startNavigation
} from "./60-navigation";
import {
  endpointView,
  getQuickGates,
  getQuickGrades,
  getQuickPlaces,
  hitView,
  poiKey,
  poiLabel,
  searchPois,
  unmappedViews
} from "./45-search";
import type {
  PlacePick,
  RouteErrorView,
  RouteFloorGroupView,
  RouteStepView,
  RouteSummaryView,
  SearchTarget,
  SheetSnap
} from "../ui/bridge";
import type { PickField, Poi, Point, Route, SearchPoi } from "./types";

/* ---------------- 搜索 UI 状态（非响应式，显式同步到 bridge） ---------------- */
const plannerUi: {
  activeTarget: SearchTarget;
  query: string;
  quickOpen: boolean;
  desktopSuggestDismissed: boolean;
  searchOpen: boolean;
  searchSnap: SheetSnap;
  grade: string;
} = {
  activeTarget: "start",
  query: "",
  quickOpen: false,
  desktopSuggestDismissed: false,
  searchOpen: false,
  searchSnap: "expanded",
  grade: CLASS_GRADE_ORDER[0] ?? "高一"
};

let searchHits: Poi[] = [];
let searchUnmapped: ReturnType<typeof unmappedViews> = [];
let currentError: RouteErrorView = null;

function syncSearchUi(): void {
  syncPlannerUi({
    query: plannerUi.query,
    hits: searchHits.map(hitView),
    unmapped: searchUnmapped,
    activeTarget: plannerUi.activeTarget,
    quickOpen: plannerUi.quickOpen,
    desktopSuggestDismissed: plannerUi.desktopSuggestDismissed,
    searchOpen: plannerUi.searchOpen,
    searchSnap: plannerUi.searchSnap,
    mapPick: state.pick,
    grade: plannerUi.grade
  });
}

function buildRouteSummary(r: Route): RouteSummaryView {
  const d = routeDistance(r);
  const shownFloors: Array<string | null> =
    r.floors.length > 5 ? [r.floors[0], null, r.floors[r.floors.length - 1]] : r.floors;
  const floorBadges = shownFloors.map((fid) => {
    if (!fid) return null;
    const f = FLOOR_BY_ID.get(fid);
    return f ? { id: f.id, name: f.name } : null;
  });
  return {
    start: endpointView(r.startPoi) ??
      endpointView(state.start) ?? {
        key: "",
        label: r.startPoi.n,
        floor: r.startPoi.f,
        floorName: FLOOR_BY_ID.get(r.startPoi.f)?.name || r.startPoi.f,
        building: r.startPoi.b || "",
        category: r.startPoi.t || ""
      },
    end: endpointView(r.endPoi) ??
      endpointView(state.end) ?? {
        key: "",
        label: r.endPoi.n,
        floor: r.endPoi.f,
        floorName: FLOOR_BY_ID.get(r.endPoi.f)?.name || r.endPoi.f,
        building: r.endPoi.b || "",
        category: r.endPoi.t || ""
      },
    distanceNum: d.num,
    distanceUnit: d.unit,
    minutes: routeMinutes(r),
    meta: routeMetaItems(r),
    overviewTags: routeOverviewTags(r),
    floorBadges,
    floorsSummary: r.floors.map((fid) => FLOOR_BY_ID.get(fid)?.name || fid).join(" → "),
    stepsCount: r.steps.length,
    stairs: r.stairs,
    lifts: r.lifts,
    verticals: r.steps.filter((st) => st.type === "vertical").length
  };
}

function buildRouteGroups(r: Route): RouteFloorGroupView[] {
  const raw: Array<{ floor: string; items: Array<{ st: Route["steps"][number]; index: number }> }> = [];
  r.steps.forEach((st, index) => {
    let group = raw[raw.length - 1];
    if (!group || group.floor !== st.floor) {
      group = { floor: st.floor, items: [] };
      raw.push(group);
    }
    group.items.push({ st, index });
  });
  const groups: RouteFloorGroupView[] = [];
  for (const g of raw) {
    const f = FLOOR_BY_ID.get(g.floor);
    if (!f) continue;
    const building = f.id === "L1" || f.id === "ground" || f.id === "B1" ? "" : floorBuildings(f);
    const extra = f.id === "L1" ? "校园地面层" : building || f.note || "";
    const distSum = g.items.reduce((sum, it) => sum + (it.st.dist || 0), 0);
    const steps: RouteStepView[] = g.items.map(({ st, index }) => {
      let distText = "";
      if (st.dist != null) distText = `${Math.max(1, Math.round(st.dist))} 米`;
      else if (st.type === "vertical") distText = "换层";
      else if (st.type === "entry") distText = "出入";
      return {
        index,
        type: st.type,
        icon: st.icon,
        text: st.text,
        sub: st.sub || "",
        floor: st.floor,
        floorName: st.floorName,
        dist: st.dist,
        distText,
        isVertical: st.type === "vertical"
      };
    });
    groups.push({
      floor: f.id,
      floorName: f.name,
      extra,
      distanceText: distSum >= 1 ? fmtM(distSum) : "",
      steps
    });
  }
  return groups;
}

function syncRouteUi(): void {
  syncPlannerUi({
    start: endpointView(state.start),
    end: endpointView(state.end),
    route: state.route ? buildRouteSummary(state.route) : null,
    routeGroups: state.route ? buildRouteGroups(state.route) : [],
    routeError: currentError,
    selectedStepIndex: state.activeStep
  });
}

/* ============================== 计算路线 ============================== */
export function computeRoute(): void {
  noRouteEl.classList.remove("show");
  if (state.nav.active) exitNavigation(true);
  const start = state.start;
  const end = state.end;
  if (!start || !end) {
    state.route = null;
    state.activeStep = -1;
    currentError = null;
    closePreview(true);
    syncRouteUi();
    renderRoute();
    renderRail();
    return;
  }
  if (start.i === end.i) {
    state.route = null;
    state.activeStep = -1;
    currentError = {
      type: "same",
      title: "起点和终点相同",
      message: "请更换其中一个地点后重新规划。"
    };
    closePreview(true);
    renderRoute();
    updateRailDots();
    syncRouteUi();
    syncSearchUi();
    toast("起点和终点相同，请更换其中一个");
    return;
  }
  const res = dijkstra(start.i, end.i, state.useTeachingLift);
  if (!res) {
    state.route = null;
    currentError = {
      type: "no-route",
      title: "暂未找到可行路线",
      message: state.useTeachingLift ? "两地之间暂无可达路线。" : "楼梯方案不可达，可尝试开启教学楼电梯。"
    };
    closePreview(true);
    renderRoute();
    updateRailDots();
    syncRouteUi();
    syncSearchUi();
    noRouteEl.classList.add("show");
    setTimeout(() => noRouteEl.classList.remove("show"), 3200);
    toast(state.useTeachingLift ? "两地之间暂无可达路线" : "楼梯方案不可达，可尝试开启教学楼电梯");
    return;
  }
  state.route = buildRoute(res, start, end);
  state.activeStep = -1;
  state.floor = state.route.floors[0];
  currentError = null;
  renderFloor();
  renderRoute();
  renderRail();
  syncRouteUi();
  if (isPhoneLayout()) {
    openPreview({ fit: true });
  } else {
    if (state.preview.open) closePreview(true);
    fitRoute();
  }
}

/* ============================== 地图点选 ============================== */
export function setPick(which: PickField | null): void {
  state.pick = which;
  mapEl.classList.toggle("picking", !!which);
  if (which) {
    pickHint.textContent = which === "start" ? "点击地图选择起点" : "点击地图选择终点";
    pickHint.classList.toggle("show", true);
  } else {
    pickHint.classList.remove("show");
  }
  syncPlannerUi({ mapPick: state.pick });
  if (which) {
    plannerUi.query = "";
    searchHits = [];
    searchUnmapped = [];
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
  const pickTarget = state.pick;
  if (!pickTarget) return;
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
  if (pickTarget === "start") {
    state.start = p;
  } else {
    state.end = p;
  }
  setPick(null);
  plannerUi.query = "";
  searchHits = [];
  searchUnmapped = [];
  plannerUi.desktopSuggestDismissed = false;
  const otherFilled = pickTarget === "start" ? Boolean(state.end) : Boolean(state.start);
  if (!otherFilled) {
    plannerUi.activeTarget = pickTarget === "start" ? "end" : "start";
    plannerUi.quickOpen = !isPhoneLayout();
    if (isPhoneLayout()) {
      plannerUi.searchSnap = "expanded";
      plannerUi.searchOpen = true;
    } else {
      plannerUi.searchOpen = false;
    }
    computeRoute();
  } else {
    plannerUi.activeTarget = "start";
    plannerUi.quickOpen = false;
    plannerUi.searchOpen = false;
    computeRoute();
  }
  syncSearchUi();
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

function setTeachingLift(on: boolean): void {
  state.useTeachingLift = !!on;
  syncTeachingLiftUi(state.useTeachingLift);
  saveTeachingLiftPref(state.useTeachingLift);
  // 之前算不出路线时也要重算，否则开关切换后界面不会刷新
  if (state.start && state.end) computeRoute();
}

/* ============================== Planner / Search 动作 ============================== */
function openSearchSheet(target?: SearchTarget): void {
  if (state.pick) setPick(null);
  plannerUi.activeTarget = target ?? (!state.start ? "start" : !state.end ? "end" : "end");
  plannerUi.query = "";
  searchHits = [];
  searchUnmapped = [];
  plannerUi.desktopSuggestDismissed = false;
  plannerUi.quickOpen = false;
  plannerUi.searchSnap = "expanded";
  plannerUi.searchOpen = true;
  syncSearchUi();
}

function closeSearchSheet(): void {
  plannerUi.searchOpen = false;
  plannerUi.query = "";
  searchHits = [];
  searchUnmapped = [];
  plannerUi.desktopSuggestDismissed = false;
  plannerUi.quickOpen = false;
  plannerUi.searchSnap = "expanded";
  syncSearchUi();
}

function setSearchSnap(snap: SheetSnap): void {
  plannerUi.searchSnap = snap;
  syncSearchUi();
}

function setSearchTarget(target: SearchTarget): void {
  plannerUi.activeTarget = target;
  plannerUi.query = "";
  searchHits = [];
  searchUnmapped = [];
  plannerUi.desktopSuggestDismissed = false;
  plannerUi.quickOpen = true;
  syncSearchUi();
}

function setSearchQuery(value: string): void {
  plannerUi.query = value;
  plannerUi.desktopSuggestDismissed = false;
  plannerUi.quickOpen = true;
  const active = plannerUi.activeTarget;
  const current = active === "start" ? state.start : state.end;
  if (current && current.n !== value && poiLabel(current) !== value) {
    if (active === "start") state.start = null;
    else state.end = null;
    computeRoute();
  }
  if (value.trim()) {
    searchHits = searchPois(value);
    searchUnmapped = searchHits.length ? [] : unmappedViews(value);
  } else {
    searchHits = [];
    searchUnmapped = [];
    computeRoute();
  }
  syncSearchUi();
}

function clearSearchQuery(): void {
  plannerUi.query = "";
  searchHits = [];
  searchUnmapped = [];
  plannerUi.desktopSuggestDismissed = false;
  syncSearchUi();
}

function dismissSearchSuggestions(): void {
  plannerUi.desktopSuggestDismissed = true;
  syncSearchUi();
}

function openSearchQuick(): void {
  if (plannerUi.query.trim()) {
    plannerUi.desktopSuggestDismissed = false;
    syncSearchUi();
    return;
  }
  plannerUi.quickOpen = true;
  plannerUi.desktopSuggestDismissed = false;
  syncSearchUi();
}

function closeSearchQuick(): void {
  plannerUi.quickOpen = false;
  syncSearchUi();
}

function setGrade(grade: string): void {
  if (!CLASS_GRADE_ORDER.includes(grade)) return;
  plannerUi.grade = grade;
  syncSearchUi();
}

function choosePoi(p: Poi | undefined): void {
  if (!p) return;
  const target = plannerUi.activeTarget;
  if (target === "start") state.start = p;
  else state.end = p;
  plannerUi.query = "";
  searchHits = [];
  searchUnmapped = [];
  plannerUi.desktopSuggestDismissed = false;
  const otherFilled = target === "start" ? Boolean(state.end) : Boolean(state.start);
  if (!otherFilled) {
    plannerUi.activeTarget = target === "start" ? "end" : "start";
    plannerUi.quickOpen = true;
    if (plannerUi.searchOpen) plannerUi.searchSnap = "expanded";
    computeRoute();
  } else {
    plannerUi.activeTarget = "start";
    plannerUi.quickOpen = false;
    plannerUi.searchOpen = false;
    plannerUi.searchSnap = "expanded";
    computeRoute();
  }
  syncSearchUi();
}

function choosePlace(pick: PlacePick): void {
  let p: Poi | undefined;
  switch (pick.kind) {
    case "hit":
      p = searchHits.find((hit) => poiKey(hit) === pick.key);
      break;
    case "gate":
      p = POIS.find((poi) => poi.n === pick.name);
      break;
    case "class": {
      const cls = (CLASS_ROOMS[pick.grade] || []).find((item) => item.num === pick.roomNo);
      p = cls?.poi;
      break;
    }
    case "common":
      p = searchPois(pick.query, 1)[0];
      break;
  }
  choosePoi(p);
}

function swapEndpoints(): void {
  if (!state.start && !state.end) return;
  const s = state.start;
  state.start = state.end;
  state.end = s;
  plannerUi.query = "";
  searchHits = [];
  searchUnmapped = [];
  plannerUi.desktopSuggestDismissed = false;
  if (state.preview.open) {
    computeRoute();
  } else {
    const both = Boolean(state.start && state.end);
    if (!both) {
      plannerUi.activeTarget = !state.start ? "start" : "end";
      plannerUi.quickOpen = true;
      if (plannerUi.searchOpen) plannerUi.searchSnap = "expanded";
    } else {
      plannerUi.activeTarget = "start";
      plannerUi.quickOpen = false;
      plannerUi.searchOpen = false;
      plannerUi.searchSnap = "expanded";
    }
    computeRoute();
  }
  syncSearchUi();
}

function startMapPick(target: SearchTarget): void {
  if (state.pick === target) {
    setPick(null);
    return;
  }
  setPick(target);
  plannerUi.activeTarget = target;
  plannerUi.query = "";
  searchHits = [];
  searchUnmapped = [];
  plannerUi.desktopSuggestDismissed = false;
  plannerUi.quickOpen = false;
  if (plannerUi.searchOpen) {
    plannerUi.searchOpen = false;
    plannerUi.searchSnap = "expanded";
  }
  syncSearchUi();
}

function openRouteDetails(snap: SheetSnap = "collapsed"): void {
  if (!state.route) return;
  syncPlannerUi({ routeDetailsOpen: true, routeDetailsSnap: snap });
}

function closeRouteDetails(): void {
  syncPlannerUi({ routeDetailsOpen: false, routeDetailsSnap: "collapsed" });
}

function setRouteDetailsSnap(snap: SheetSnap): void {
  syncPlannerUi({ routeDetailsSnap: snap });
}

function registerPlannerBridgeActions(): void {
  registerUiBridgeActions({
    setTeachingLift,
    openSearchSheet,
    closeSearchSheet,
    setSearchSnap,
    setSearchTarget,
    setSearchQuery,
    clearSearchQuery,
    dismissSearchSuggestions,
    closeSearchQuick,
    openSearchQuick,
    setGrade,
    choosePlace,
    swapEndpoints,
    startMapPick,
    openRouteDetails,
    closeRouteDetails,
    setRouteDetailsSnap,
    focusRouteStep: (index: number) => {
      focusStep(index);
      syncPlannerUi({ routeDetailsOpen: false, routeDetailsSnap: "collapsed" });
    },
    startNavigation: () => {
      syncPlannerUi({ routeDetailsOpen: false, routeDetailsSnap: "collapsed" });
      const opener = document.activeElement instanceof HTMLElement ? document.activeElement : null;
      startNavigation(opener);
    },
    prevNavStep: prevNavigationStep,
    nextNavStep: nextNavigationStep,
    completeNav: completeNavigation,
    exitNav: () => exitNavigation()
  });
}

/* ============================== 事件绑定 ============================== */
$("zoomIn").addEventListener("click", () => zoomAt(1.35));
$("zoomOut").addEventListener("click", () => zoomAt(1 / 1.35));
$("zoomFit").addEventListener("click", () => fitRoute());
$("fitFloor").addEventListener("click", () => fitFloor());
$("fitRoute").addEventListener("click", () => fitRoute());

if (window.ResizeObserver) {
  // 面板显隐、窗口缩放都会改变地图尺寸，统一失效尺寸缓存
  new ResizeObserver(() => invalidateViewport()).observe(mapEl);
}
let lastResizeW = window.innerWidth;
let lastResizeH = window.innerHeight;
let lastResizePhone = isPhoneLayout();
window.addEventListener("resize", () => {
  const w = window.innerWidth;
  const h = window.innerHeight;
  const phone = isPhoneLayout();
  invalidateViewport();
  if (!phone) {
    if (state.preview.open) closePreview(false);
  } else if (state.preview.open) {
    if (Math.abs(w - lastResizeW) > 32 || Math.abs(h - lastResizeH) > 140) {
      fitRouteOnFloor(state.floor, previewInsets());
    }
  } else if (!lastResizePhone && state.route) {
    openPreview({ fit: true });
  }
  lastResizeW = w;
  lastResizeH = h;
  lastResizePhone = phone;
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
  syncTeachingLiftUi(state.useTeachingLift);
  registerPlannerBridgeActions();
  initCompass();
  renderRail();
  state.floor = "L1";
  renderFloor();
  fitFloor("L1");
  updateRailDots();
  syncPlannerUi({
    ready: true,
    quickGates: getQuickGates(),
    quickGrades: getQuickGrades(),
    quickPlaces: getQuickPlaces(),
    grade: plannerUi.grade
  });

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
  syncRouteUi();
  syncSearchUi();
  if (state.start && state.end) computeRoute();
  // 调试：?nav=1 直接进入导航模式（便于自动化测试与真机截图）
  if (params.get("nav") === "1" && state.route) startNavigation();
}
