/* ============================== 面板渲染 ============================== */
import {
  DATA,
  FLOOR_BY_ID,
  FLOOR_INDEX,
  ICON,
  LEVEL,
  NODES,
  POIS,
  clamp,
  endInput,
  esc,
  railEl,
  startInput,
  state,
  suggestEl,
  summaryEl,
  toast
} from "./00-data";
import { CLASS_GRADE_ORDER, CLASS_ROOMS, matchRoomPois, matchUnmappedRooms, roomInfo } from "./05-rooms";
import { renderFloor } from "./10-floorplan";
import { fitBounds, fitFloor } from "./20-view";
import { renderActiveStep, renderRoute } from "./40-route-render";
import { fitRouteOnFloor, fitStepPreview, previewInsets, updateMobileActiveStep } from "./55-preview";
import { fitStepNav, renderNav } from "./60-navigation";
import { computeRoute } from "./70-app";
import type { Bounds, MapFloor, PickField, Poi, Route } from "./types";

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

/* 距离 / 时长 / 概览标签由桌面摘要与移动端预览共用，避免两处估算不一致 */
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

export function renderSummary(): void {
  if (!state.route) {
    summaryEl.classList.remove("show");
    return;
  }
  const r = state.route;
  const minutes = routeMinutes(r);
  const shownFloors: Array<string | null> =
    r.floors.length > 5 ? [r.floors[0], null, r.floors[r.floors.length - 1]] : r.floors;
  const floorBadges = shownFloors
    .map((fid) => {
      if (!fid) return `<span class="arr">…</span>`;
      const f = FLOOR_BY_ID.get(fid);
      if (!f) return "";
      return `<span class="fbadge">${esc(f.name)}</span>`;
    })
    .join('<span class="arr">›</span>');
  const meta = routeMetaItems(r);
  const d = routeDistance(r);
  summaryEl.innerHTML = `
    <div class="sum-info">
      <div class="sum-top">
        <div class="sum-num">${d.num}<small>${d.unit}</small></div>
        <div class="sum-time">约 ${minutes} 分钟</div>
      </div>
      <div class="sum-meta">${meta.map((x) => `<span>${esc(x)}</span>`).join("")}</div>
      <div class="sum-route">${floorBadges}</div>
    </div>
    <div class="sum-actions">
      <button class="sum-detail" data-open-preview type="button">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 17V7a2 2 0 0 1 2-2h12a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2Z"/><path d="M8 12h8M8 9h5M8 15h4"/></svg>
        查看路线
      </button>
      <button class="start-nav" data-start-nav>
        <svg viewBox="0 0 24 24" fill="currentColor"><path d="M8 5.5v13a1 1 0 0 0 1.54.84l10-6.5a1 1 0 0 0 0-1.68l-10-6.5A1 1 0 0 0 8 5.5z"/></svg>
        开始导航
      </button>
    </div>`;
  summaryEl.classList.add("show");
}

export function focusStep(i: number, opts?: { nav?: boolean }): void {
  if (!state.route) return;
  const st = state.route.steps[i];
  if (!st) return;
  const navMode = !!opts?.nav || state.nav.active;
  // 手机端路线预览：点步骤也要把该段移到可视区（抽屉上方），而不是只在同层时高亮
  const previewMode = state.preview.open && !navMode;
  state.activeStep = i;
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
  updateMobileActiveStep();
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
    b.addEventListener("click", () => {
      state.floor = fid;
      state.activeStep = -1;
      renderFloor();
      renderRoute();
      renderRail();
      // 预览态下切换楼层：优先把该层的路线段放进可视区，而不是整层平面
      if (state.preview.open && state.route && state.route.floors.includes(fid)) {
        fitRouteOnFloor(fid, previewInsets());
      } else {
        fitFloor();
      }
      updateMobileActiveStep();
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
  railEl.querySelectorAll<HTMLButtonElement>("button").forEach((b) => {
    const fid = b.dataset.f;
    if (!fid) return;
    b.classList.toggle("active", fid === state.floor);
    b.classList.toggle("on-route", routeFloors.has(fid));
    if (b.classList.contains("active")) {
      // 横屏预览时楼层栏竖排，需要按纵向把当前层滚进视野
      if (state.preview.open && railEl.offsetWidth < 140) {
        railEl.scrollTop = b.offsetTop - railEl.clientHeight / 2 + b.offsetHeight / 2;
      } else if (window.innerWidth < 980) {
        railEl.scrollLeft = b.offsetLeft - railEl.clientWidth / 2 + b.offsetWidth / 2;
      }
    }
  });
}

/* ============================== 搜索 ============================== */
let activeField: PickField = "end";
let sugIndex = -1;
let sugList: Poi[] = [];

export function setActiveField(field: PickField): void {
  activeField = field;
}

function poiIcon(t: string): string {
  if (t.includes("楼梯")) return ICON.stair;
  if (t.includes("电梯")) return ICON.lift;
  if (t.includes("卫生间")) return ICON.entry;
  if (t.includes("室外") || t.includes("出入口")) return ICON.entry;
  return ICON.room;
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

// 起点推荐：数据中存在的校门（目前为南门 / 东门）
const GATE_NAMES = ["南门", "东门", "东北门/北门", "南二门", "西门", "北门"];
const GATE_PLACES = GATE_NAMES.flatMap((name) => {
  const p = POIS.find((poi) => poi.n === name);
  return p ? [{ q: p.n, label: p.n }] : [];
});

let pickerGrade: string = CLASS_GRADE_ORDER[0] ?? "高一";

function gateSectionHtml(): string {
  return `<div class="sg-quick"><div class="sg-head">推荐校门</div><div class="sg-chips">${GATE_PLACES.map(
    (p) => `<button class="sg-chip" type="button" data-q="${esc(p.q)}">${esc(p.label)}</button>`
  ).join("")}</div></div>`;
}

function classOptionsHtml(grade: string): string {
  return `<option value="">选择班级</option>${(CLASS_ROOMS[grade] || [])
    .map((c) => `<option value="${esc(c.num)}">${c.no} 班</option>`)
    .join("")}`;
}

function classPickerHtml(): string {
  if (!CLASS_GRADE_ORDER.includes(pickerGrade)) pickerGrade = CLASS_GRADE_ORDER[0] ?? "高一";
  return `<div class="sg-quick sg-picker">
    <div class="sg-head">选择年级与班级</div>
    <div class="sg-selects">
      <label>年级
        <select class="sg-select" id="sgGrade">${CLASS_GRADE_ORDER.map(
          (g) => `<option value="${g}"${g === pickerGrade ? " selected" : ""}>${g}</option>`
        ).join("")}</select>
      </label>
      <label>班级
        <select class="sg-select" id="sgClass">${classOptionsHtml(pickerGrade)}</select>
      </label>
    </div>
  </div>`;
}

function bindQuickPlaces(): void {
  suggestEl.querySelectorAll<HTMLElement>(".sg-chip").forEach((el) => {
    el.addEventListener("mousedown", (e) => {
      e.preventDefault();
      const q = el.dataset.q ?? "";
      const p = searchPois(q, 1)[0];
      if (p) choosePoi(p);
      else toast("未找到 " + q);
    });
  });

  const gradeSel = suggestEl.querySelector<HTMLSelectElement>("#sgGrade");
  const classSel = suggestEl.querySelector<HTMLSelectElement>("#sgClass");
  if (!gradeSel || !classSel) return;
  gradeSel.addEventListener("change", () => {
    pickerGrade = gradeSel.value;
    classSel.innerHTML = classOptionsHtml(pickerGrade);
  });
  classSel.addEventListener("change", () => {
    const item = (CLASS_ROOMS[pickerGrade] || []).find((c) => c.num === classSel.value);
    if (item) choosePoi(item.poi);
  });
}

function renderSuggest(q: string): void {
  q = q || "";
  const hasQuery = !!q.trim();
  const list = hasQuery ? searchPois(q) : [];
  sugList = list;
  sugIndex = -1;

  const quick = activeField === "start" ? gateSectionHtml() : classPickerHtml();
  let html = quick;

  if (hasQuery && !list.length) {
    const near = matchUnmappedRooms(q);
    const note = near.length
      ? `<div class="sg-note">目录中有：${near.map((r) => `${esc(r.name)} ${esc(r.num)}`).join("、")}<br>该房间暂无地图位置，无法规划路线</div>`
      : "";
    html += `<div class="sg-none">没有找到「${esc(q)}」，试试 D202、形体室、南门</div>${note}`;
  } else if (hasQuery) {
    html += `<div class="sg-head">搜索结果</div>`;
    list.forEach((p, i) => {
      const f = FLOOR_BY_ID.get(p.f);
      const floorName = f ? f.name : "";
      const nameHtml = p.roomName
        ? `${highlight(p.roomName, q)} <span class="sg-room">${esc(p.n)}</span>`
        : highlight(p.n, q);
      html += `<button class="sg-item" data-i="${i}">
        <span class="sg-ico">${poiIcon(p.t)}</span>
        <span class="sg-main">
          <span class="sg-name">${nameHtml}</span>
          <span class="sg-meta">${esc(floorName)}${p.b ? " · " + esc(p.b) : ""} · ${esc(p.roomCategory || p.t)}</span>
        </span>
      </button>`;
    });
  }

  suggestEl.innerHTML = html;
  suggestEl.classList.add("show");
  bindQuickPlaces();
  suggestEl.querySelectorAll<HTMLElement>(".sg-item").forEach((el) => {
    el.addEventListener("mousedown", (e) => {
      e.preventDefault();
      choosePoi(sugList[Number(el.dataset.i)]);
    });
  });
}

function highlight(text: string, q: string): string {
  const needle = q.trim();
  const i = text.toLowerCase().indexOf(needle.toLowerCase());
  if (i < 0 || !needle) return esc(text);
  return (
    esc(text.slice(0, i)) +
    "<mark>" +
    esc(text.slice(i, i + needle.length)) +
    "</mark>" +
    esc(text.slice(i + needle.length))
  );
}

export function poiLabel(p: Poi | null): string {
  if (!p) return "";
  if (p.display) return p.display;
  const info = roomInfo(p.n);
  return info ? `${info.num} ${info.name}` : p.n;
}

function choosePoi(p: Poi | undefined): void {
  if (!p) return;
  const val = poiLabel(p);
  if (activeField === "start") {
    state.start = p;
    startInput.value = val;
  } else {
    state.end = p;
    endInput.value = val;
  }
  suggestEl.classList.remove("show");
  computeRoute();
}

function onInput(e: Event, field: PickField): void {
  activeField = field;
  if (!(e.target instanceof HTMLInputElement)) return;
  const v = e.target.value;
  if (field === "start" && state.start && state.start.n !== v && poiLabel(state.start) !== v) {
    state.start = null;
  }
  if (field === "end" && state.end && state.end.n !== v && poiLabel(state.end) !== v) {
    state.end = null;
  }
  renderSuggest(v);
  if (!v) computeRoute();
}

export function setupInput(input: HTMLInputElement, field: PickField): void {
  input.addEventListener("focus", () => {
    activeField = field;
    const p = field === "start" ? state.start : state.end;
    // 输入框显示「编号 名称」时，用编号/名称本身继续检索
    const q = p && (input.value === poiLabel(p) || input.value === p.n) ? p.n : input.value;
    renderSuggest(q);
  });
  input.addEventListener("input", (e) => onInput(e, field));
  input.addEventListener("keydown", (e) => {
    if (!suggestEl.classList.contains("show")) {
      if (e.key === "Enter") {
        activeField = field;
        if (input.value.trim()) renderSuggest(input.value);
      }
      return;
    }
    if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      e.preventDefault();
      sugIndex = clamp(sugIndex + (e.key === "ArrowDown" ? 1 : -1), 0, sugList.length - 1);
      suggestEl
        .querySelectorAll<HTMLElement>(".sg-item")
        .forEach((el, i) => el.classList.toggle("sel", i === sugIndex));
      const el = suggestEl.querySelector<HTMLElement>(".sg-item.sel");
      if (el) el.scrollIntoView({ block: "nearest" });
    } else if (e.key === "Enter") {
      e.preventDefault();
      choosePoi(sugList[sugIndex >= 0 ? sugIndex : 0]);
    } else if (e.key === "Escape") {
      suggestEl.classList.remove("show");
    }
  });
}

document.addEventListener("click", (e) => {
  if (!(e.target instanceof Element) || !e.target.closest(".planner")) suggestEl.classList.remove("show");
});
