/* ============================== 路线渲染 ============================== */
function renderRoute(){
  lastMkKey = "";
  routeLayer.innerHTML = "";
  markerLayer.innerHTML = "";
  if(!state.route){ return; }
  const r = state.route;
  const fi = FLOOR_INDEX.get(state.floor);
  const f = FLOORS[fi];

  // 本层的连续段
  const segs = [];
  let cur = [];
  let lastFi = -1;
  for(let i=0;i<r.points.length;i++){
    const n = NODES[r.points[i]];
    if(n[2] === fi){
      cur.push([n[0],n[1]]);
      lastFi = n[2];
    } else {
      if(cur.length > 1) segs.push(cur);
      cur = [];
    }
  }
  if(cur.length > 1) segs.push(cur);

  // 路线气泡
  let svg = "";
  for(const s of segs){
    const d = s.map((p,i)=>(i?"L":"M")+p[0]+" "+p[1]).join("");
    svg += `<path class="route-glow" d="${d}"/>`;
    svg += `<path class="route-casing" d="${d}"/>`;
    svg += `<path class="route-line" d="${d}"/>`;
    svg += `<path class="route-dash" d="${d}"/>`;
  }
  routeLayer.innerHTML = svg;

  // 起终点 / 换层标记
  let marks = "";
  const sIdx = r.points[0], eIdx = r.points[r.points.length-1];
  if(NODES[sIdx][2] === fi) marks += marker(NODES[sIdx][0], NODES[sIdx][1], "start", "起");
  if(NODES[eIdx][2] === fi) marks += marker(NODES[eIdx][0], NODES[eIdx][1], "end", "终");

  for(const st of r.steps){
    if(st.type !== "vertical" || !st.pts.length) continue;
    const up = !st.text.includes("下");
    const drawArrow = (x,y,label)=>{
      const w = label ? (label.replace(/\s/g,"").length * 8.2 + 12) : 0;
      marks += `<g class="mk" transform="translate(${x} ${y}) rotate(${(-compassRotationDeg()).toFixed(2)}) scale(${1/state.view.s})">
        <circle r="10" fill="#fff" opacity=".95"/>
        <circle r="8" fill="#f59e0b"/>
        <path d="M0 ${up?4:-4} V ${up?-4:4} M-3 ${up?-1:1} L0 ${up?-4:4} L3 ${up?-1:1}"
          stroke="#fff" stroke-width="1.8" fill="none" stroke-linecap="round" stroke-linejoin="round"/>
        ${label ? `<g transform="translate(0 -20)">
          <rect x="${-w/2}" y="-8" width="${w}" height="16" rx="5" fill="#fff" opacity=".96"/>
          <text x="0" y="0.5" text-anchor="middle" dominant-baseline="middle" font-size="9" font-weight="600" fill="#b45309">${label}</text>
        </g>` : ""}
      </g>`;
    };
    if(st.floor === state.floor) drawArrow(st.pts[0][0], st.pts[0][1], st.dirLabel || "");
    if(st.prevFloor === state.floor && st.fromPts && st.fromPts.length) drawArrow(st.fromPts[0][0], st.fromPts[0][1], st.dirLabel || "");
  }
  markerLayer.innerHTML = marks;

  renderActiveStep();
  if(typeof renderPdr === "function") renderPdr();
}

function marker(x,y,type,label){
  const color = type === "start" ? "#10b981" : "#ef4444";
  return `<g class="mk" transform="translate(${x} ${y}) rotate(${(-compassRotationDeg()).toFixed(2)}) scale(${1/state.view.s})">
    <circle r="11" fill="#fff" opacity=".95"/>
    <circle r="9" fill="${color}"/>
    <text y="0.5" text-anchor="middle" dominant-baseline="middle" fill="#fff" font-size="10" font-weight="700">${label}</text>
  </g>`;
}

let lastMkKey = "";
function updateMarkersScale(){
  const k = 1/state.view.s;
  const rot = -compassRotationDeg();
  const key = k.toFixed(5) + "|" + rot.toFixed(3);
  if(key === lastMkKey) return;
  lastMkKey = key;
  markerLayer.querySelectorAll(".mk").forEach(g=>{
    const t = g.getAttribute("transform") || "";
    const m = t.match(/translate\(([-\d.]+) ([-\d.]+)\)/);
    if(m) g.setAttribute("transform", `translate(${m[1]} ${m[2]}) rotate(${(-compassRotationDeg()).toFixed(2)}) scale(${k})`);
  });
  if(typeof updatePdrScale === "function") updatePdrScale();
}

function renderActiveStep(){
  const old = routeLayer.querySelector(".step-glow");
  if(old) old.remove();
  if(state.activeStep < 0 || !state.route) return;
  const st = state.route.steps[state.activeStep];
  if(!st || !st.pts || st.pts.length < 2) return;
  if(st.floor !== state.floor) return;
  const d = st.pts.map((p,i)=>(i?"L":"M")+p[0]+" "+p[1]).join("");
  const p = document.createElementNS(SVGNS, "path");
  p.setAttribute("class", "step-glow");
  p.setAttribute("d", d);
  p.setAttribute("fill", "none");
  p.setAttribute("stroke", "#f59e0b");
  p.setAttribute("stroke-width", "9");
  p.setAttribute("stroke-linecap", "round");
  p.setAttribute("opacity", ".45");
  p.setAttribute("vector-effect", "non-scaling-stroke");
  routeLayer.appendChild(p);
}

/* ============================== PDR 位置点（M3） ==============================
   误差圈按真实米数画在地图坐标系里；位置点/箭头/标签反向缩放保持屏幕尺寸不变，
   反向旋转保证文字正立。只读 state.inertial，不改导航步骤。 */
function renderPdr(){
  const layer = $("pdrLayer");
  if(!layer) return;
  const st = state.inertial;
  if(!state.nav.active || !st.enabled || st.state === "off" || st.state === "unsupported" || st.mode === "record"){
    if(layer.dataset.pdr === "1"){ layer.innerHTML = ""; layer.dataset.pdr = ""; }
    if(typeof pdrRecenterSync === "function") pdrRecenterSync();
    return;
  }
  if(st.floor && st.floor !== state.floor){
    layer.innerHTML = ""; layer.dataset.pdr = "";
    if(typeof pdrRecenterSync === "function") pdrRecenterSync();
    return;
  }
  const s = Math.max(0.012, state.view.s || 1), k = 1 / s, rot = compassRotationDeg();
  const x = st.pos.x, y = st.pos.y, sigma = clamp(st.sigma || 2, 0.5, 15);
  // 扇形/箭头显示“实际行走方向”（设备朝向 + 行走方向偏移 + 路网修正），与 PDR 步进投影同一套角度；
  // 地图旋转仍只跟设备朝向，见 docs/COMPASS.md“屏幕上方 = 设备朝向”。
  const h = pdrTravelHeading(st), hDevice = norm360(st.heading || 0), low = sigma > 6 || st.lost || st.headingReliable === false;
  const ring = Math.max(sigma * UNIT, 12 * k);
  const coneR = Math.max(10 * UNIT, 44 * k);
  const a0 = (h - 32) * PDR_D2R, a1 = (h + 32) * PDR_D2R;
  const c0x = x + coneR * Math.sin(a0), c0y = y - coneR * Math.cos(a0);
  const c1x = x + coneR * Math.sin(a1), c1y = y - coneR * Math.cos(a1);
  let svg = "";
  if(st.path && st.path.length > 2){
    const tail = st.path.length > 80 ? st.path.slice(-80) : st.path;
    svg += `<path class="pdr-trail" d="${pdrPathD(tail)}" fill="none" stroke="#2563eb" stroke-width="2" opacity=".28" vector-effect="non-scaling-stroke"/>`;
  }
  svg += `<circle class="pdr-ring ${low ? "low" : ""}" cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="${ring.toFixed(1)}" fill="${low ? "rgba(239,68,68,.10)" : "rgba(37,99,235,.08)"}" stroke="${low ? "#ef4444" : "#2563eb"}" stroke-width="1.2" stroke-dasharray="5 4" opacity=".9"/>`;
  svg += `<path class="pdr-cone" d="M ${x.toFixed(1)} ${y.toFixed(1)} L ${c0x.toFixed(1)} ${c0y.toFixed(1)} A ${coneR.toFixed(1)} ${coneR.toFixed(1)} 0 0 1 ${c1x.toFixed(1)} ${c1y.toFixed(1)} Z" fill="${low ? "#ef4444" : "#2563eb"}" opacity="${low ? ".10" : ".14"}"/>`;
  svg += `<g class="pdr-const pdr-dot" data-x="${x.toFixed(2)}" data-y="${y.toFixed(2)}" data-upright="0" transform="translate(${x.toFixed(2)} ${y.toFixed(2)}) scale(${k.toFixed(5)})">
    <circle r="11" fill="#fff" opacity=".92"/>
    <circle r="8" fill="${low ? "#ef4444" : "#2563eb"}" opacity="${low ? ".62" : "1"}"/>
    <path transform="rotate(${h.toFixed(1)})" d="M0 -15 L-4.6 -5 L0 -7.5 L4.6 -5 Z" fill="#fff"/>
  </g>`;
  const cp = st.checkpoint;
  if(cp && cp.unit && cp.unit.point && !cp.finished){
    const q = cp.unit.point, left = cp.unit.endS - cp.s;
    svg += `<g class="pdr-const pdr-cp" data-x="${q[0].toFixed(2)}" data-y="${q[1].toFixed(2)}" data-upright="1" transform="translate(${q[0].toFixed(2)} ${q[1].toFixed(2)}) rotate(${(-rot).toFixed(2)}) scale(${k.toFixed(5)})">
      <circle r="9" fill="#fff" opacity=".95"/>
      <circle r="7" fill="#f59e0b"/>
      <text y="1" text-anchor="middle" dominant-baseline="middle" font-size="8" font-weight="700" fill="#fff">下</text>
      <text y="21" text-anchor="middle" font-size="9" font-weight="600" fill="#b45309" stroke="#fff" stroke-width="2.5" paint-order="stroke">${Math.max(0, Math.round(left))} m</text>
    </g>`;
  }
  layer.innerHTML = svg;
  layer.dataset.pdr = "1";
  window.__pdrRendered = {sigma: +sigma.toFixed(2), x: +x.toFixed(1), y: +y.toFixed(1),
    heading: +h.toFixed(1), deviceHeading: +hDevice.toFixed(1), nextS: +(cp ? cp.nextS : 0).toFixed(1), state: st.checkpoint.state,
    low, headingReliable: st.headingReliable !== false};
  if(typeof pdrRecenterSync === "function") pdrRecenterSync();
}
function updatePdrScale(){
  const layer = $("pdrLayer");
  if(!layer || layer.dataset.pdr !== "1") return;
  const k = 1 / Math.max(0.012, state.view.s || 1), rot = compassRotationDeg();
  layer.querySelectorAll(".pdr-const").forEach(g=>{
    const x = g.dataset.x, y = g.dataset.y;
    const r = g.dataset.upright === "1" ? -rot : 0;
    g.setAttribute("transform", `translate(${x} ${y}) rotate(${r.toFixed(2)}) scale(${k.toFixed(5)})`);
  });
}
