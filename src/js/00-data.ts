/* ============================== 数据 ============================== */
import mapDataJson from "../../data/map-data.json";
import type { AdjEntry, AppState, MapData, MapEdge, MapFloor, MapNode, SearchPoi } from "./types";

export const DATA: MapData = mapDataJson as MapData;
export const FLOORS: MapFloor[] = DATA.floors;
export const FLOOR_INDEX = new Map<string, number>(FLOORS.map((f, i) => [f.id, i]));
export const FLOOR_BY_ID = new Map<string, MapFloor>(FLOORS.map((f) => [f.id, f]));
export const NODES: MapNode[] = DATA.nodes; // [x,y,floorIdx,code,name,building]
export const N = NODES.length;
// 只有教学楼电梯对学生限制使用；开关关闭时仅屏蔽这类电梯边，其他楼栋电梯照常可用
export const TEACHING_BUILDING = "教学楼";
export const IS_TEACHING_LIFT = new Uint8Array(N);
for (let i = 0; i < N; i++) {
  const n = NODES[i];
  IS_TEACHING_LIFT[i] = n[3] === "lifts" && n[5] === TEACHING_BUILDING ? 1 : 0;
}
export const EDGES: MapEdge[] = DATA.edges; // [a,b,w,kind] kind:0 walk 1 stair 2 lift 3 entry
export const POIS: SearchPoi[] = DATA.pois.map((p) => ({ ...p, key: p.n.toLowerCase() }));
export const LEVEL = new Map<string, number>(FLOORS.map((f) => [f.id, f.level]));
export const UNIT = DATA.meta.unitPerMeter;

export const ADJ: AdjEntry[][] = Array.from({ length: N }, () => []);
for (const [a, b, w, k] of EDGES) {
  ADJ[a].push([b, w, k]);
  ADJ[b].push([a, w, k]);
}

export const NODE_POI = new Map<number, SearchPoi>(); // 每个节点对应的可搜索地点（用于地图点选吸附）
for (const p of POIS) {
  if (!NODE_POI.has(p.i)) NODE_POI.set(p.i, p);
}

/* ============================== 状态 ============================== */
export const state: AppState = {
  floor: "L1",
  view: { x: 0, y: 0, s: 1, ax: null, ay: null },
  start: null,
  end: null,
  route: null,
  activeStep: -1,
  pick: null,
  useTeachingLift: false, // 是否允许使用教学楼电梯（其他楼栋电梯不受限）
  drag: null,
  nav: { active: false, index: 0 },
  // 手机端路线预览：open = 预览层显示中，expanded = 步骤抽屉展开
  preview: { open: false, expanded: false },
  compass: {
    state: "checking", // checking | prompt | supported | unsupported | denied
    reason: "",
    enabled: false,
    heading: 0, // 设备朝向（0=北，顺时针）
    rot: 0, // 地图当前旋转角（度，正=顺时针）
    listening: false,
    hasSignal: false,
    lastEvent: 0,
    sim: false
  }
};

/* ============================== DOM 与工具 ============================== */
export function $<T extends Element = HTMLElement>(id: string): T {
  const el = document.querySelector<T>(`#${id}`);
  if (!el) throw new Error(`缺少页面元素 #${id}`);
  return el;
}

export function $opt<T extends Element = HTMLElement>(id: string): T | null {
  return document.querySelector<T>(`#${id}`);
}

// 微信内置浏览器已经为状态栏/标题栏预留了空间，再叠加 safe-area 会出现顶部大空白
if (/MicroMessenger/i.test(navigator.userAgent)) {
  document.body.classList.add("wechat");
}

export const mapEl = $<SVGSVGElement>("map");
export const world = $<SVGGElement>("world");
export const floorLayer = $<SVGGElement>("floorLayer");
export const routeLayer = $<SVGGElement>("routeLayer");
export const markerLayer = $<SVGGElement>("markerLayer");
export const summaryEl = $<HTMLElement>("summary");
export const railEl = $<HTMLElement>("rail");
export const startInput = $<HTMLInputElement>("startInput");
export const endInput = $<HTMLInputElement>("endInput");
export const suggestEl = $<HTMLElement>("suggest");
export const toastEl = $<HTMLElement>("toast");
export const tipEl = $<HTMLElement>("tip");
export const pickHint = $<HTMLElement>("pickHint");
export const noRouteEl = $<HTMLElement>("noRoute");

export const SVGNS = "http://www.w3.org/2000/svg";
export const clamp = (v: number, a: number, b: number): number => Math.max(a, Math.min(b, v));
export const fmtM = (d: number): string => (d >= 1000 ? (d / 1000).toFixed(1) + " 公里" : Math.round(d) + " 米");

const HTML_ENTITIES: Record<string, string> = {
  "&": "&amp;",
  "<": "&lt;",
  ">": "&gt;",
  '"': "&quot;",
  "'": "&#39;"
};
export const esc = (s: unknown): string => String(s).replace(/[&<>"']/g, (c) => HTML_ENTITIES[c] ?? c);

window.addEventListener("error", (ev) => {
  try {
    const d = document.createElement("div");
    d.style.cssText =
      "position:fixed;z-index:9999;left:12px;bottom:12px;background:#fff1f1;color:#991b1b;border:1px solid #fecaca;border-radius:8px;padding:8px 10px;font:12px/1.5 monospace;max-width:70vw";
    d.textContent = "JS 错误: " + ev.message;
    document.body.appendChild(d);
  } catch {
    // 忽略错误提示自身的异常
  }
});

let toastTimer: ReturnType<typeof setTimeout> | undefined;
export function toast(msg: string): void {
  toastEl.textContent = msg;
  toastEl.classList.add("show");
  if (toastTimer !== undefined) clearTimeout(toastTimer);
  toastTimer = setTimeout(() => toastEl.classList.remove("show"), 2600);
}

/* ============================== 图标 ============================== */
export const ICON: Record<string, string> = {
  straight:
    '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M12 20V5M12 5l-5 5M12 5l5 5"/></svg>',
  left: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M18 19v-6a4 4 0 0 0-4-4H5M9 5 5 9l4 4"/></svg>',
  right:
    '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M6 19v-6a4 4 0 0 1 4-4h9M15 5l4 4-4 4"/></svg>',
  slightLeft:
    '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M17 20l-4-9a4 4 0 0 0-3-2H6M10 5 6 9l4 4"/></svg>',
  slightRight:
    '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M7 20l4-9a4 4 0 0 1 3-2h4M14 5l4 4-4 4"/></svg>',
  stair:
    '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M4 19h4v-4h4v-4h4V7h4"/><path d="M16 4l3 3-3 3"/></svg>',
  lift: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect x="5" y="3" width="14" height="18" rx="2"/><path d="M9 10l2-2 2 2M15 14l-2 2-2-2"/></svg>',
  entry:
    '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M14 3H6v18h8"/><path d="M14 3v18"/><path d="M18 12H11M13 9l-3 3 3 3"/></svg>',
  flag: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M6 21V4"/><path d="M6 4h11l-2 4 2 4H6"/></svg>',
  search:
    '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9"><circle cx="11" cy="11" r="7"/><path d="M16.5 16.5 21 21"/></svg>',
  room: '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7"><path d="M4 20V5a1 1 0 0 1 1-1h11a1 1 0 0 1 1 1v15"/><path d="M3 20h18"/><path d="M14 12h.01"/></svg>'
};
