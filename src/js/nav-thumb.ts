/* ============================== 导航路段缩略图 ==============================
   使用真实楼层平面与当前步骤路径生成 SVG 片段；Vue 导航表面只负责展示。 */
import { FLOOR_BY_ID, UNIT } from "./00-data";
import { ORDER_IDX, polyD } from "./10-floorplan";
import type { Point, RouteStep } from "./types";

const THUMB_STYLE: Record<string, [string, string]> = {
  room: ["#DCEAFB", "#A9C4E4"],
  stair: ["#D8DEE6", "#AEB7C4"],
  lift: ["#D8DEE6", "#AEB7C4"],
  wc: ["#CFE7E2", "#A9CCC5"],
  mech: ["#E9ECF0", "#CBD1D9"],
  atrium: ["#F3E9DC", "#DCCBB4"],
  indoor: ["#F1F5FA", "#D8E0E9"],
  outline: ["#E2E6EB", "#C0C8D2"],
  road: ["#F1F3F5", "#DEE3E8"],
  grass: ["#DFEFD6", "#C6E0B8"],
  water: ["#D6ECF2", "#B5D9E4"],
  other: ["#EFEFEF", "#D8DCE1"]
};

export function routeStepThumbSvg(st: RouteStep): string {
  const f = FLOOR_BY_ID.get(st.floor);
  if (!f) return "";
  const pts: Point[] = st.pts && st.pts.length ? st.pts : [[0, 0]];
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
  // 换层步骤只有一个点，补上附近的房间，避免缩略图落在楼栋边缘的空地上
  if (st.type === "vertical" || st.type === "entry") {
    const near = f.labels
      .filter((l) => l.c === "workstationaction")
      .map((l) => ({ l, d: Math.hypot(l.x - pts[0][0], l.y - pts[0][1]) }))
      .filter((o) => o.d < 150 * UNIT)
      .sort((a, b) => a.d - b.d)
      .slice(0, 10);
    for (const o of near) {
      x0 = Math.min(x0, o.l.x);
      x1 = Math.max(x1, o.l.x);
      y0 = Math.min(y0, o.l.y);
      y1 = Math.max(y1, o.l.y);
    }
  }
  const minW = 600,
    minH = 420;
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
  const aspect = 1.62;
  let w = x1 - x0,
    h = y1 - y0;
  if (w / h < aspect) {
    const c = (x0 + x1) / 2;
    w = h * aspect;
    x0 = c - w / 2;
  } else {
    const c = (y0 + y1) / 2;
    h = w / aspect;
    y0 = c - h / 2;
  }
  const pad = Math.max(w, h) * 0.06;
  x0 -= pad;
  y0 -= pad;
  w += pad * 2;
  h += pad * 2;

  let polys = f.polys;
  if (f.id === "L1") {
    const gf = FLOOR_BY_ID.get("ground");
    if (gf) {
      polys = gf.polys
        .filter((p) => p.t === "road" || p.t === "grass" || p.t === "water" || p.t === "outline")
        .concat(polys);
    }
  }
  polys = polys.slice().sort((a, b) => (ORDER_IDX.get(a.t) ?? 9) - (ORDER_IDX.get(b.t) ?? 9));
  let body = "";
  for (const p of polys) {
    if (p.t === "roadlabel" || p.t === "dash") continue;
    const stl = THUMB_STYLE[p.t] || THUMB_STYLE.other;
    body += `<path d="${polyD(p.p)}" fill="${stl[0]}" stroke="${stl[1]}" stroke-width="0.8" stroke-linejoin="round" vector-effect="non-scaling-stroke"/>`;
  }

  let route = "";
  if (pts.length > 1) {
    const d = pts.map((p, i) => (i ? "L" : "M") + p[0] + " " + p[1]).join("");
    route =
      `<path d="${d}" fill="none" stroke="#ffffff" stroke-width="7" stroke-linecap="round" stroke-linejoin="round" vector-effect="non-scaling-stroke"/>` +
      `<path d="${d}" fill="none" stroke="#2563eb" stroke-width="4" stroke-linecap="round" stroke-linejoin="round" vector-effect="non-scaling-stroke"/>`;
  }

  const a = pts[0],
    b = pts[pts.length - 1];
  const rr = Math.max(9, w * 0.013);
  let markers: string;
  if (st.type === "vertical" || st.type === "entry") {
    markers = `<g>
      <circle cx="${b[0]}" cy="${b[1]}" r="${(rr * 1.25).toFixed(1)}" fill="#fff"/>
      <circle cx="${b[0]}" cy="${b[1]}" r="${rr.toFixed(1)}" fill="#f59e0b"/>
      <path d="M${b[0]} ${b[1] + rr * 0.42} V ${b[1] - rr * 0.42} M${b[0] - rr * 0.3} ${b[1] - rr * 0.1} L${b[0]} ${b[1] - rr * 0.42} L${b[0] + rr * 0.3} ${b[1] - rr * 0.1}"
        stroke="#fff" stroke-width="${(rr * 0.2).toFixed(1)}" fill="none" stroke-linecap="round" stroke-linejoin="round"/>
    </g>`;
  } else {
    markers = `<g>
      <circle cx="${a[0]}" cy="${a[1]}" r="${(rr * 0.95).toFixed(1)}" fill="#fff"/>
      <circle cx="${a[0]}" cy="${a[1]}" r="${(rr * 0.68).toFixed(1)}" fill="#10b981"/>
      <circle cx="${b[0]}" cy="${b[1]}" r="${(rr * 0.95).toFixed(1)}" fill="#fff"/>
      <circle cx="${b[0]}" cy="${b[1]}" r="${(rr * 0.68).toFixed(1)}" fill="#ef4444"/>
    </g>`;
  }

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${x0.toFixed(1)} ${y0.toFixed(1)} ${w.toFixed(1)} ${h.toFixed(1)}" preserveAspectRatio="xMidYMid slice">
    <rect x="${x0}" y="${y0}" width="${w}" height="${h}" fill="#F7F9FC"/>
    ${body}${route}${markers}
  </svg>`;
}
