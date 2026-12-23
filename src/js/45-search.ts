/* ============================== 搜索与视图模型 ==============================
 * 复用旧版房间目录 / POI 搜索评分规则，并把真实数据转换为 bridge 使用的纯视图对象。
 * 不直接操作任何 DOM，供 70-app 动态加载后同步给 Vue 搜索表面。 */
import { FLOOR_BY_ID, POIS } from "./00-data";
import { CLASS_GRADE_ORDER, CLASS_ROOMS, matchRoomPois, matchUnmappedRooms, roomInfo } from "./05-rooms";
import type {
  EndpointView,
  QuickGateView,
  QuickGradeView,
  QuickPlaceView,
  SearchHitView,
  UnmappedHit
} from "../ui/bridge";
import type { Poi } from "./types";

export function poiKey(p: Poi): string {
  // 同一地图节点上的目录命中 / 类快捷选择 / 地图点选共享同一个 key
  return `${p.i}:${p.f}`;
}

export function floorNameOf(fid: string): string {
  return FLOOR_BY_ID.get(fid)?.name || fid;
}

export function poiLabel(p: Poi | null): string {
  if (!p) return "";
  if (p.display) return p.display;
  const info = roomInfo(p.n);
  return info ? `${info.num} ${info.name}` : p.n;
}

export function searchPois(q: string, limit = 9): Poi[] {
  q = q.trim().toLowerCase();
  if (!q) return [];
  const scored: Array<[number, Poi]> = [];
  // 房间目录命中：显示房间名与编号，选中后定位到对应房间（数据来自独立配置）
  const roomHits = matchRoomPois(q, limit);
  const roomNums = new Set(roomHits.map((c) => c.poi.n));
  for (const c of roomHits) {
    scored.push([c.score + 10, c.poi]);
  }
  for (const p of POIS) {
    // 同一房间已经由目录命中展示，避免出现两条完全相同的搜索结果
    if (roomNums.has(p.n)) continue;
    const n = p.key;
    let score = -1;
    if (n === q) score = 100;
    else if (n.startsWith(q)) score = 80;
    else if (n.includes(q)) score = 60;
    else if (q.length >= 2 && q.split(/\s+/).every((part) => n.includes(part))) score = 40;
    if (score < 0) continue;
    if (p.t.includes("教室")) score += 32;
    else if (p.t.includes("楼梯") || p.t.includes("电梯")) score -= 26;
    else if (p.t.includes("室外") || p.t.includes("出入口")) score += 4;
    const info = roomInfo(p.n);
    const item: Poi = info
      ? Object.assign({}, p, {
          roomName: info.name,
          roomCategory: info.category,
          display: `${info.num} ${info.name}`
        })
      : p;
    scored.push([score, item]);
  }
  scored.sort((a, b) => b[0] - a[0] || a[1].n.length - b[1].n.length);
  return scored.slice(0, limit).map((x) => x[1]);
}

// 起点推荐：数据中存在的校门（目前为南门 / 东门 / 东北门/北门 / 南二门）
const GATE_NAMES = ["南门", "东门", "东北门/北门", "南二门", "西门", "北门"];

function isGatePoi(p: Poi): boolean {
  return GATE_NAMES.includes(p.n) || p.t.includes("出入口") || p.n.endsWith("门");
}

function isClassPoi(p: Poi): boolean {
  return Boolean(p.roomName && /^(高一|高二)\s*[（(]?\s*\d+\s*[）)]?\s*班/.test(p.roomName));
}

export function endpointView(p: Poi | null): EndpointView | null {
  if (!p) return null;
  return {
    key: poiKey(p),
    label: poiLabel(p),
    floor: p.f,
    floorName: floorNameOf(p.f),
    building: p.b || "",
    category: p.roomCategory || p.t
  };
}

export function hitView(p: Poi): SearchHitView {
  const title = p.roomName || p.n;
  const roomNo = p.roomName && p.n !== p.roomName ? p.n : "";
  const floorName = floorNameOf(p.f);
  const meta = [floorName, p.b, p.roomCategory || p.t].filter(Boolean).join(" · ");
  return {
    key: poiKey(p),
    title,
    roomNo,
    label: poiLabel(p),
    meta,
    floor: p.f,
    floorName,
    building: p.b || "",
    category: p.roomCategory || p.t,
    kind: isGatePoi(p) ? "gate" : isClassPoi(p) ? "class" : p.roomName ? "room" : "place"
  };
}

export function unmappedViews(q: string): UnmappedHit[] {
  return matchUnmappedRooms(q, 3).map((r) => ({ name: r.name, num: r.num }));
}

export function getQuickGates(): QuickGateView[] {
  const views: QuickGateView[] = [];
  for (const name of GATE_NAMES) {
    const p = POIS.find((poi) => poi.n === name);
    if (!p) continue;
    views.push({
      key: poiKey(p),
      name: p.n,
      floor: p.f,
      floorName: floorNameOf(p.f),
      building: p.b || "",
      note: [floorNameOf(p.f), p.b].filter(Boolean).join(" · ") || "校园出入口"
    });
  }
  return views;
}

export function getQuickGrades(): QuickGradeView[] {
  return CLASS_GRADE_ORDER.map((grade) => ({
    grade,
    classes: (CLASS_ROOMS[grade] || []).map((c) => ({
      key: poiKey(c.poi),
      name: c.name,
      roomNo: c.num,
      floor: c.poi.f,
      floorName: floorNameOf(c.poi.f),
      building: c.poi.b || ""
    }))
  }));
}

// 常用地点：全部由真实房间目录 / POI 搜索解析，不引入原型假数据
const COMMON_PLACE_QUERIES = ["B203", "A240", "B102", "A317", "形体室"];

export function getQuickPlaces(): QuickPlaceView[] {
  const views: QuickPlaceView[] = [];
  const seen = new Set<string>();
  for (const query of COMMON_PLACE_QUERIES) {
    const p = searchPois(query, 1)[0];
    if (!p) continue;
    const key = poiKey(p);
    if (seen.has(key)) continue;
    seen.add(key);
    const roomNo = p.roomName && p.n !== p.roomName ? p.n : "";
    views.push({
      key,
      name: p.roomName || p.n,
      roomNo,
      query,
      floor: p.f,
      floorName: floorNameOf(p.f),
      building: p.b || ""
    });
  }
  return views;
}
