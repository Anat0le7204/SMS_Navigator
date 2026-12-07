/* ============================== 误差预算与确认策略（M2.5） ==============================
   规划书 3.10：用“上次确认后的沿路 1σ”反推下一次确认的距离 L，把路线步骤合并成
   确认单元；转角/换层/出入口/终点优先，长直道按 L 切。用户点“到了”不是翻页，
   而是一次零成本锚定：位置归位、σ₀ 清零、α 用本段实际步长修正。
   本文件不重写航位推算与地图匹配，只消费 state.inertial（25-inertial.js）的结果。 */
const CP_PREFS_KEY = "szzx.pdr.prefs";
const CP_TAU = 3, CP_TAU_AUTO = 1.5, CP_L_MIN = 12, CP_L_MAX = 50;
const CP_TIMEOUT_MS = 20000, CP_PAUSE_MS = 8000;
const CP_OFF_WARN = 4, CP_OFF_LOST = 8;
const cpGeoCache = new WeakMap();
let cpTimer = 0, cpE2EActive = false, cpGeom = null;

function cpPrefsLoad(){
  const st = state.inertial;
  let p = st.pref || {};
  try{
    const raw = localStorage.getItem(CP_PREFS_KEY);
    if(raw) p = Object.assign({}, p, JSON.parse(raw));
  }catch(_){}
  p.enabled = !!p.enabled;
  p.mode = ["auto", "always", "manual"].includes(p.mode) ? p.mode : "auto";
  p.offset = [0, 90, 180, -90].includes(+p.offset) ? +p.offset : 0;
  p.height = clamp(+p.height || 170, 120, 210);
  st.pref = p;
  return p;
}
function cpPrefsSave(){
  try{ localStorage.setItem(CP_PREFS_KEY, JSON.stringify(state.inertial.pref)); }catch(_){}
}
function cpApplyPrefs(){
  const st = state.inertial, p = cpPrefsLoad();
  st.offset = p.offset; st.height = p.height; st.checkpoint.mode = p.mode;
  return p;
}

/* 3.10.2 误差预算：σ_along(d)=√(σ₀²+(α_eff d)²)，令 σ_along(L)=τ 反解 L */
function cpHeadingSigma(){
  const st = state.inertial;
  if(st.headingReliable === false) return 20;
  let s = 5;
  if(st.headingSrc === "gyro") s = 10;
  else if(st.quality < 0.35) s = 9;
  else if(st.quality < 0.7) s = 7;
  s += Math.min(8, Math.max(0, st.lastMagErr || 0) / 6);
  return clamp(s, 4, 20);
}
function cpParams(){
  const st = state.inertial;
  const sigma0 = clamp(st.sigma0 || 1, 0.5, 8);
  const alpha = clamp(st.alpha || 0.06, 0.03, 0.15);
  const sigmaH = cpHeadingSigma();
  const kappaH = clamp(1 + Math.max(0, (sigmaH - 5) / 10), 1, 2);   // 航向越差，确认越密
  const alphaEff = clamp(alpha * kappaH, 0.02, 0.3);
  const tau = clamp(st.tau || CP_TAU, 2, 5);
  const lMax = Math.sqrt(Math.max(0, tau * tau - sigma0 * sigma0)) / alphaEff;
  return {sigma0, alpha, sigmaH, kappaH, alphaEff, tau, lMax,
    L: clamp(lMax, CP_L_MIN, CP_L_MAX), immediate: sigma0 >= tau};
}
function cpSigmaAlong(P, d){
  return Math.sqrt(P.sigma0 * P.sigma0 + Math.pow(P.alphaEff * Math.max(0, d), 2));
}
function cpCueDistance(sigma, speed){
  return clamp(2 * sigma + (speed > 0 ? speed : 1.2) * 3, 6, 20);
}

/* 路线几何：把 steps 重建成带弧长 s 的折线，供投影、切分确认单元与取确认点 */
function cpRouteGeometry(route){
  if(!route) return null;
  if(cpGeoCache.has(route)) return cpGeoCache.get(route);
  const segs = [], marks = [], steps = [];
  let s = 0;
  const appendSeg = (x0, y0, x1, y1, s0, s1, floor, idx)=>{
    const dx = x1 - x0, dy = y1 - y0, len = Math.hypot(dx, dy);
    if(len < 0.01) return;
    segs.push({x0, y0, x1, y1, dx, dy, len, s0, s1, floor, stepIdx: idx,
      heading: norm360(Math.atan2(dx, -dy) * PDR_R2D)});
  };
  for(let i = 0; i < route.steps.length; i++){
    const step = route.steps[i], pts = step.pts || [], w = Math.max(0, step.weight || 0);
    const s0 = s, s1 = s + w;
    const next = route.steps[i + 1];
    let critical = step.type === "vertical" || step.type === "entry" || step.type === "end";
    if(!critical && next && (next.type === "vertical" || next.type === "entry")) critical = true;
    if(!critical && next && next.icon && next.icon !== "straight" && next.icon !== "flag") critical = true;
    const entry = {idx: i, s0, s1, step, critical, floor: step.floor, turn: cpTurnWordAt(route, i)};
    steps.push(entry);
    if(pts.length > 1){
      let gl = 0;
      for(let j = 1; j < pts.length; j++) gl += Math.hypot(pts[j][0] - pts[j - 1][0], pts[j][1] - pts[j - 1][1]);
      let acc = 0;
      for(let j = 1; j < pts.length; j++){
        const d = Math.hypot(pts[j][0] - pts[j - 1][0], pts[j][1] - pts[j - 1][1]);
        const dS = gl > 0 ? w * d / gl : 0;
        appendSeg(pts[j - 1][0], pts[j - 1][1], pts[j][0], pts[j][1], s0 + acc, s0 + acc + dS, step.floor, i);
        acc += dS;
      }
    } else if(pts.length === 1 && step.fromPts && step.fromPts.length && w > 0){
      appendSeg(step.fromPts[0][0], step.fromPts[0][1], pts[0][0], pts[0][1], s0, s1, step.floor, i);
    }
    if(w > 0 || step.type === "end"){
      const pt = pts.length ? pts[pts.length - 1] : [0, 0];
      marks.push({s: s1, idx: i, critical, point: pt, step});
    }
    s = s1;
  }
  const total = Math.max(s, route.distance || 0);
  if(!marks.length || marks[marks.length - 1].s < total - 0.01){
    const last = route.points && route.points.length ? NODES[route.points[route.points.length - 1]] : null;
    marks.push({s: total, idx: route.steps.length - 1, critical: true,
      point: last ? [last[0], last[1]] : [0, 0], step: route.steps[route.steps.length - 1]});
  }
  // 用真实几何夹角判定转角：步骤 icon 会被 RDP 的小折线误标成“稍向左”，不能单独信
  for(const m of marks){
    const stp = m.step;
    if(stp.type === "vertical" || stp.type === "entry" || stp.type === "end"){ m.critical = true; continue; }
    const next = route.steps[m.idx + 1];
    if(stp.cpCritical || (next && next.cpCritical)){ m.critical = true; continue; }
    let before = null, after = null;
    for(const q of segs){
      if(q.s1 <= m.s + 0.05) before = q;
      if(q.s0 >= m.s - 0.05 && !after) after = q;
    }
    m.critical = !!(before && after && Math.abs(norm180(after.heading - before.heading)) >= 30);
  }
  const g = {segs, marks, steps, total};
  cpGeoCache.set(route, g);
  return g;
}
function cpTurnWordAt(route, i){
  const next = route.steps[i + 1];
  if(!next) return "到达终点";
  if(next.type === "end") return "到达终点";
  if(next.type === "vertical" || next.type === "entry") return "换层";
  if(next.icon === "left") return "左转";
  if(next.icon === "right") return "右转";
  if(next.icon === "slightLeft") return "稍向左";
  if(next.icon === "slightRight") return "稍向右";
  if(next.icon === "back") return "掉头";
  return "继续直行";
}
function cpPointAt(s){
  const g = cpGeom;
  if(!g || !g.segs.length) return null;
  s = clamp(s, 0, g.total);
  for(const q of g.segs){
    if(s >= q.s0 - 0.01 && s <= q.s1 + 0.01){
      const u = q.len > 0.01 ? clamp((s - q.s0) / Math.max(0.01, q.s1 - q.s0), 0, 1) : 0;
      return [q.x0 + q.dx * u, q.y0 + q.dy * u];
    }
  }
  const q = g.segs[g.segs.length - 1];
  return [q.x1, q.y1];
}
function cpHeadingAt(s){
  const g = cpGeom;
  if(!g || !g.segs.length) return 0;
  for(const q of g.segs){
    if(s <= q.s1 + 0.01) return q.heading;
  }
  return g.segs[g.segs.length - 1].heading;
}
function cpProject(x, y, floor){
  const g = cpGeom;
  let best = null;
  if(!g) return {s: 0, d: Infinity, point: null};
  const scan = (all)=>{
    for(const q of g.segs){
      if(!all && floor && q.floor && q.floor !== floor) continue;
      const t = clamp(((x - q.x0) * q.dx + (y - q.y0) * q.dy) / (q.len * q.len), 0, 1);
      const qx = q.x0 + q.dx * t, qy = q.y0 + q.dy * t;
      const d = Math.hypot(x - qx, y - qy) / UNIT;
      if(!best || d < best.d) best = {s: q.s0 + (q.s1 - q.s0) * t, d, point: [qx, qy]};
    }
  };
  scan(false);
  if(!best) scan(true);   // 换层点附近可能没有本层线段，退化为整条路线
  return best || {s: 0, d: Infinity, point: null};
}

/* 3.10.3 确认单元：优先在转角/换层/出入口/终点结束，否则从上次确认点起按 L 切 */
function cpPlan(fromS, L, force){
  const g = cpGeom;
  if(!g || !g.marks.length) return {startS: 0, endS: 0, critical: true, isEnd: true, point: [0, 0], stepIdx: 0, landmark: "", turnWord: "到达终点", length: 0};
  fromS = clamp(fromS, 0, g.total);
  let mark = null;
  for(const m of g.marks){
    if(m.s > fromS + 0.05 && m.critical){ mark = m; break; }
  }
  let endS, critical = false;
  if(mark && mark.s - fromS <= L + 0.05){ endS = mark.s; critical = true; }
  else endS = Math.min(g.total, fromS + L);
  if(endS - fromS < 0.5) endS = Math.min(g.total, fromS + 0.5);
  const point = cpPointAt(endS) || [0, 0];
  const fi = FLOOR_INDEX.get((mark && mark.step.floor) || state.floor);
  let landmark = nearestRoom(point, fi, 12) || "";
  const stepIdx = cpStepIndexAt(endS);
  const step = g.steps[Math.min(stepIdx, g.steps.length - 1)];
  if(!landmark && step && step.step.sub) landmark = step.step.sub.replace(/^经过\s*/, "");
  return {
    startS: fromS, endS, critical, isEnd: endS >= g.total - 0.05,
    stepIdx, point, landmark,
    turnWord: (endS >= g.total - 0.05) ? "到达终点" : (critical ? cpTurnAfter(endS) : "继续直行"),
    length: endS - fromS
  };
}
function cpStepIndexAt(s){
  const g = cpGeom;
  if(!g) return 0;
  for(const st of g.steps){
    if(s <= st.s1 + 0.01) return st.idx;
  }
  return g.steps.length ? g.steps[g.steps.length - 1].idx : 0;
}
function cpTurnAfter(s){
  const g = cpGeom;
  if(!g) return "继续直行";
  const i = cpStepIndexAt(s);
  return cpTurnWordAt(state.route, i);
}

/* 状态机与导航联动 */
function cpResetForRoute(route, opts){
  opts = opts || {};
  const st = state.inertial, cp = st.checkpoint;
  cp.route = route; cp.headless = !!opts.headless; cp.debugTruth = opts.truth || null;
  cp.state = "walking"; cp.lastResult = null; cp.confirmCount = 0; cp.autoCount = 0;
  cp.notYetCount = 0; cp.timeouts = 0; cp.autoPaused = false; cp.forceL = 0;
  cp.offSteps = 0; cp.pausedAt = 0; cp.finished = false; cp.s = 0; cp.dRoute = 0;
  cp.lastConfirmAt = 0; cp.promptAt = 0; cp.timedOut = false; cp.errors = []; cp.autoChecks = []; cp.cueChecks = []; cp.lHistory = [];
  if(opts.mode) cp.mode = opts.mode;
  st.alpha = opts.alpha != null ? opts.alpha : (st.calib ? st.calib.alpha || 0.05 : 0.06);
  st.sigma0 = opts.sigma0 != null ? opts.sigma0 : 1;
  st.sigma = Math.max(st.sigma0, 1);
  cpGeom = cpRouteGeometry(route);
  cp.planFromS = 0;
  cp.unit = cpPlan(0, cpParams().L);
  cp.nextS = cp.unit.endS; cp.unitEndS = cp.unit.endS;
  cp.unitStartDistance = st.distance || 0; cp.startedAt = Date.now();
  cpUpdateUi();
  if(!cp.headless) cpStartTimer();
}
function cpOnNavStart(){
  const st = state.inertial, cp = st.checkpoint;
  if(!st.enabled || !state.route) return;
  cp.mode = st.pref ? st.pref.mode : "auto";
  cpResetForRoute(state.route, {sigma0: 2, headless: false});
  cpStartTimer();
}
function cpOnNavExit(){
  cpStopTimer();
  const cp = state.inertial.checkpoint;
  cp.state = "walking"; cp.unit = null; cp.finished = false;
  cpRenderCard();
}
function cpStartTimer(){
  if(cpTimer || state.inertial.checkpoint.headless) return;
  cpTimer = setInterval(cpTick, 1000);
}
function cpStopTimer(){
  if(cpTimer){ clearInterval(cpTimer); cpTimer = 0; }
}
function cpTick(){
  const st = state.inertial, cp = st.checkpoint;
  if(!state.nav.active || !st.enabled || cp.headless){ cpStopTimer(); return; }
  if(cp.state === "confirm"){
    if(Date.now() - (cp.promptAt || Date.now()) >= CP_TIMEOUT_MS && !cp.timedOut){
      cp.timedOut = true; cp.timeouts++; st.sigma0 = clamp(st.sigma0 + 1, 1, 8);
      st.sigma = Math.max(st.sigma, st.sigma0);
      cp.forceL = CP_L_MIN;
      if(cp.timeouts >= 2) cp.autoPaused = true;
      cpRenderCard();
    }
  } else if((cp.state === "walking" || cp.state === "approaching") && !cp.finished){
    const last = st.lastStepWallAt || cp.startedAt;
    if(last && Date.now() - last > CP_PAUSE_MS && st.samples > 0){
      cp.state = "paused"; cp.pausedAt = Date.now();
    }
  }
  cpUpdateUi();
}
function cpOnStep(st, step){
  const cp = st.checkpoint;
  if(!st.enabled || !state.nav.active || !state.route) return;
  if(!cp.route || cp.route !== state.route) cpResetForRoute(state.route, {sigma0: st.sigma0 || 1, headless: cp.headless});
  if(cp.finished) return;
  if(cp.state === "paused") cp.state = "walking";
  if(st.lost){
    cp.state = "lost"; cp.lastResult = "lost";
    cpRenderCard(); cpUpdateUi();
    return;
  }
  if(cp.state === "lost") return;
  const pr = cpProject(st.pos.x, st.pos.y, st.floor);
  cp.s = pr.s; cp.dRoute = pr.d;
  if(pr.d > CP_OFF_WARN) cp.offSteps++; else cp.offSteps = 0;
  if(cp.state !== "confirm") cpEvaluate();
  cpUpdateUi();
}
function cpEvaluate(){
  const st = state.inertial, cp = st.checkpoint, P = cpParams();
  const g = cpGeom;
  if(!g || !cp.unit || cp.finished) return;
  cp.lHistory.push({s: +cp.s.toFixed(1), L: +P.L.toFixed(1), sigmaH: +P.sigmaH.toFixed(1),
    alphaEff: +P.alphaEff.toFixed(3), sigma0: +P.sigma0.toFixed(2), quality: +(st.quality || 0).toFixed(2)});
  if(cp.lHistory.length > 240) cp.lHistory.shift();
  const unit = cp.unit;
  if(unit.endS <= cp.s + 0.05){ cp.planFromS = unit.endS; cp.unit = cpPlan(unit.endS, P.L); cp.unitStartDistance = st.distance; return; }
  if(!unit.critical && unit.endS - unit.startS > P.L + 0.5){
    const cut = Math.min(unit.endS, unit.startS + P.L);
    if(cut > cp.s + 0.3){
      cp.unit = cpPlan(unit.startS, P.L, true);
      cp.unit.endS = cut; cp.unit.length = cut - unit.startS; cp.unit.point = cpPointAt(cut) || unit.point;
      cp.unit.isEnd = false; cp.unit.critical = false;
    }
  }
  cp.nextS = cp.unit.endS; cp.unitEndS = cp.unit.endS;
  const dToEnd = cp.unit.endS - cp.s;
  const sigma = cpSigmaAlong(P, cp.s - cp.unit.startS);
  const cue = cpCueDistance(sigma, st.speed);
  if(cp.offSteps >= 3 && cp.dRoute > CP_OFF_LOST){
    cpLost(); return;
  }
  if(dToEnd > cue && cp.state === "approaching") cp.state = "walking";
  else if(dToEnd <= cue && cp.state === "walking") cp.state = "approaching";
  if(cp.state === "confirm" || cp.state === "lost" || cp.mode === "manual") return;
  if(dToEnd <= 1.0){
    const auto = cpAutoOk(P, cp, sigma);
    if(cp.mode === "auto" && auto && !cp.unit.isEnd) cpConfirm(true, P);
    else if(cp.mode !== "manual") cpShowConfirm(P, sigma);
  }
}
function cpShowConfirm(P, sigma){
  const cp = state.inertial.checkpoint;
  cp.state = "confirm"; cp.promptAt = Date.now(); cp.timedOut = false;
  cp.promptSigma = sigma;
  cpRenderCard(); cpUpdateUi();
}
function cpAutoOk(P, cp, sigma){
  const st = state.inertial;
  if(st.headingReliable === false) return false;   // 航向不可靠：禁止自动推进，改用强制确认
  if(sigma > CP_TAU_AUTO) return false;
  if(cp.autoPaused) return false;
  if(!st.lastStepWallAt || Date.now() - st.lastStepWallAt > 10000) return false;
  if(cp.unit.endS - cp.s > 1.5) return false;
  if(cp.unit.isEnd) return false;
  const want = cpHeadingAt(cp.unit.endS + 0.2);
  if(Math.abs(norm180(pdrTravelHeading(st) - want)) > 20) return false;
  return true;
}
function cpConfirm(auto, P){
  const st = state.inertial, cp = st.checkpoint, unit = cp.unit;
  if(!unit) return;
  const preSigma = st.sigma;
  let err = null;
  if(cp.debugTruth){
    const truth = cp.debugTruth(st.lastSampleAt);
    if(truth) err = Math.hypot(unit.point[0] - truth[0], unit.point[1] - truth[1]) / UNIT;
  }
  const nominal = Math.max(0, unit.endS - unit.startS);
  const actual = Math.max(0, st.distance - (cp.unitStartDistance || 0));
  if(nominal > 2 && actual > 1){
    const obs = clamp(Math.abs(actual - nominal) / nominal, 0.03, 0.15);
    st.alpha = clamp(0.8 * (st.alpha || 0.06) + 0.2 * obs, 0.03, 0.15);
  }
  // 手动“到了”是用户断言自己在该点，直接归位；自动推进只更新误差，不瞬移位置，
  // 否则每段都会把估计提前一点，连续自动推进后误差会累积。
  if(!auto){ st.pos.x = unit.point[0]; st.pos.y = unit.point[1]; }
  const step = state.route.steps[unit.stepIdx];
  if(step && step.floor && step.floor !== st.floor){
    st.pos.x = unit.point[0]; st.pos.y = unit.point[1];   // 换层必须落到新楼层
    st.floor = step.floor;
    if(!cp.headless && state.floor !== st.floor){
      state.floor = st.floor; renderFloor(); renderRoute(); updateRailDots();
    }
    st.sigma0 = 3; st.sigma = 3;                         // 3.6：换层后重新按 3 m 计
  } else {
    st.sigma0 = 1; st.sigma = 1;
  }
  st.lost = false; st.lostSteps = 0; st.confidence = 1;
  cp.lastResult = auto ? "auto" : "arrived"; cp.lastConfirmAt = Date.now();
  cp.confirmCount++; if(auto) cp.autoCount++;
  if(typeof pdrRecordEvent === "function"){
    const point = (unit.point || [st.pos.x, st.pos.y]);
    pdrRecordEvent("arrived", {auto: !!auto, x: +point[0].toFixed(1), y: +point[1].toFixed(1),
      pointFloor: st.floor, sigma: +preSigma.toFixed(2), s: +unit.endS.toFixed(1)});
  }
  if(err != null) cp.errors.push(+err.toFixed(2));
  if(auto) cp.autoChecks.push({s: +unit.endS.toFixed(1), err: err == null ? null : +err.toFixed(2)});
  cp.planFromS = unit.endS; cp.unitStartDistance = st.distance;
  cp.planFromS = unit.endS;
  const nextL = cp.forceL || cpParams().L; cp.forceL = 0;
  cp.unit = cpPlan(unit.endS, nextL);
  cp.nextS = cp.unit.endS; cp.unitEndS = cp.unit.endS;
  cp.state = "walking"; cp.timedOut = false;
  cp.finished = unit.isEnd;
  if(cp.headless){
    state.nav.index = clamp(unit.stepIdx, 0, Math.max(0, state.route.steps.length - 1));
  } else {
    cpRenderCard();
    toast(unit.isEnd ? "已到达终点" : (auto ? "已到路口，继续前行" : "位置已校正，继续前行"));
    navTo(unit.stepIdx, {cp: true});
  }
  cpUpdateUi();
}
function cpArrived(){ cpConfirm(false, cpParams()); }
function cpNotYet(){
  const st = state.inertial, cp = st.checkpoint;
  st.sigma0 = clamp(st.sigma0 + 1.5, 1, 8); st.sigma = st.sigma0;
  cp.notYetCount++; cp.lastResult = "notYet"; cp.timedOut = false;
  if(typeof pdrRecordEvent === "function") pdrRecordEvent("notYet", {s: +(+cp.s).toFixed(1)});
  cp.forceL = CP_L_MIN; cp.offSteps = 0;
  const s = Math.max(0, cp.s);
  cp.planFromS = s; cp.unitStartDistance = st.distance;
  cp.unit = cpPlan(s, CP_L_MIN);
  cp.nextS = cp.unit.endS; cp.unitEndS = cp.unit.endS;
  cp.state = "walking"; cpRenderCard();
  toast(cp.notYetCount >= 2 ? "可能走错了，看看附近门牌或点“我迷路了”" : "已记录，继续按 12 米确认");
  cpUpdateUi();
}
function cpLost(){
  const cp = state.inertial.checkpoint;
  cp.state = "lost"; cp.lastResult = "lost"; cp.forceL = CP_L_MIN;
  if(typeof pdrRecordEvent === "function") pdrRecordEvent("lost", {s: +(+cp.s).toFixed(1)});
  cpRenderCard(); cpUpdateUi();
}
function cpPoiCandidates(){
  const st = state.inertial;
  const fid = st.floor || state.floor;
  const out = [], seen = new Set();
  const add = (x, y, n, t, f, b)=>{
    if(!n || seen.has(n)) return;
    seen.add(n);
    out.push({n, x, y, f: f || fid, t: t || "地点", b: b || "",
      d: Math.hypot(x - st.pos.x, y - st.pos.y) / UNIT});
  };
  for(const p of POIS) if(p.f === fid) add(p.x, p.y, p.n, p.t, p.f, p.b);
  const f = FLOOR_BY_ID.get(fid);
  if(f){
    for(const l of f.labels){
      if(l.c === "workstationaction") add(l.x, l.y, l.n, "房间", fid, "");
    }
  }
  out.sort((a, b)=>a.d - b.d);
  let near = out.filter(p=>p.d <= 10);
  if(near.length < 4) near = out.filter(p=>p.d <= 20);
  if(near.length < 4) near = out.filter(p=>p.d <= 30);
  return near.slice(0, 8);
}
function cpAnchorPoi(poi){
  if(!poi) return false;
  const st = state.inertial, cp = st.checkpoint;
  const walked = st.distance, steps = st.steps;
  pdrRelocalize(poi.x, poi.y, poi.f || st.floor);
  st.distance = walked; st.steps = steps;   // 重新定位不应该抹掉已经走过的里程
  st.sigma0 = 2; st.sigma = 2; st.lost = false; st.lostSteps = 0; st.confidence = 0.7;
  cp.state = "walking"; cp.lastResult = "anchored"; cp.finished = false; cp.forceL = CP_L_MIN;
  if(typeof pdrRecordEvent === "function") pdrRecordEvent("anchored", {x: +poi.x.toFixed(1), y: +poi.y.toFixed(1), pointFloor: poi.f || st.floor, s: +cpProject(st.pos.x, st.pos.y, st.floor).s.toFixed(1)});
  cp.s = cpProject(st.pos.x, st.pos.y, st.floor).s; cp.dRoute = 0; cp.offSteps = 0;
  cp.planFromS = cp.s; cp.unitStartDistance = st.distance;
  cp.unit = cpPlan(cp.s, CP_L_MIN);
  cp.nextS = cp.unit.endS; cp.unitEndS = cp.unit.endS;
  cpRenderCard(); cpUpdateUi();
  toast("已锚定到 " + poi.n);
  return true;
}
function cpJumpToStep(i){
  const st = state.inertial, cp = st.checkpoint;
  if(!state.route || !st.enabled || cp.mode === "manual" || !cp.route) return;
  const g = cpGeom, step = g && g.steps[i];
  if(!step) return;
  const p = cpPointAt(step.s0);
  if(!p) return;
  st.pos.x = p[0]; st.pos.y = p[1];
  st.sigma0 = 1; st.sigma = 1; st.lost = false; st.lostSteps = 0; st.confidence = 1;
  cp.state = "walking"; cp.finished = false; cp.timedOut = false;
  cp.s = step.s0; cp.dRoute = 0; cp.offSteps = 0;
  cp.planFromS = step.s0; cp.unitStartDistance = st.distance;
  cp.unit = cpPlan(step.s0, cpParams().L);
  cp.nextS = cp.unit.endS; cp.unitEndS = cp.unit.endS;
  cpRenderCard();
}
function cpNextIsConfirm(){
  const cp = state.inertial.checkpoint;
  return state.nav.active && state.inertial.enabled && cp.mode !== "manual" && cp.state === "confirm";
}

/* 文案：到点附近只给地标，不再报正距离；中置信给区间，高置信给准确距离 */
function cpCueText(unit, P, sigma){
  const d = Math.max(0, unit.endS - state.inertial.checkpoint.s);
  const land = unit.landmark ? "，经过 " + unit.landmark : "";
  const after = unit.isEnd ? "到达终点" : (unit.turnWord || "继续直行");
  if(d < 1.5){
    const near = unit.landmark ? `看到「${unit.landmark}」后` : "确认当前路口后";
    return `就在附近，${near}点“到了”`;
  }
  if(sigma > 3) return `先找到「${unit.landmark || "下一个路口"}」，确认后点“到了”`;
  if(sigma > 1.5) return `再走约 ${Math.max(1, Math.round(d - sigma))}–${Math.round(d + sigma)} 米${land}，${after}`;
  return `前方 ${Math.round(d)} 米${land}，${after}`;
}
function cpConfidenceLabel(sigma){
  if(sigma <= 3) return "定位良好";
  if(sigma <= 6) return "定位一般";
  return "定位较弱";
}

/* ---------------- UI：导航卡片、状态行、位置层 ---------------- */
function cpUpdateUi(){
  const st = state.inertial, cp = st.checkpoint;
  if(cp.headless) return;
  if(typeof renderPdr === "function") renderPdr();
  if(typeof cpUpdateNavDom === "function") cpUpdateNavDom();
  if(cp.state === "confirm" || cp.state === "lost") cpRenderCard();
  else cpRenderCard();
  if(typeof pdrRefreshSettings === "function") pdrRefreshSettings();
}
function cpNavHint(){
  const st = state.inertial, cp = st.checkpoint;
  if(st.headingReliable === false) return "航向不可靠：请远离金属、电梯或门框，稍候或换位置；到点请手动确认";
  if(cp.state === "lost") return "定位丢失，选择一个附近地点重新锚定";
  if(cp.state === "paused") return "已暂停推算（静止或页面切后台），走一步后继续";
  if(cp.state === "confirm") return st.checkpoint.timedOut ? "20 秒未确认：继续推算，下一段会缩短" : "到确认点了吗？点“到了”校正位置";
  if(cp.dRoute > CP_OFF_LOST) return "已明显偏离路线，可点“我迷路了”重新定位";
  if(cp.offSteps >= 3 && cp.dRoute > CP_OFF_WARN) return `可能偏离路线 ${cp.dRoute.toFixed(1)} 米，请留意门牌`;
  if(cp.state === "approaching" && cp.unit) return cpCueText(cp.unit, cpParams(), st.sigma);
  return "";
}
function cpRenderCard(){
  const el = $("navConfirm");
  if(!el) return;
  const st = state.inertial, cp = st.checkpoint;
  const show = state.nav.active && st.enabled && cp.mode !== "manual" && (cp.state === "confirm" || cp.state === "lost");
  el.classList.toggle("show", !!show);
  el.setAttribute("data-state", cp.state);
  if(!show) return;
  const unit = cp.unit;
  const lost = cp.state === "lost";
  const title = $("ncTitle"), meta = $("ncMeta"), text = $("ncText");
  const actions = $("ncActions"), pois = $("ncPois");
  if(title) title.textContent = lost ? "定位丢失，选一个附近地点" : `到${unit && unit.landmark ? unit.landmark : "下一个路口"}了吗？`;
  if(meta) meta.textContent = (st.headingReliable === false ? "航向不可靠 · " : "") + (lost ? `${cpConfidenceLabel(st.sigma)} · σ ±${st.sigma.toFixed(1)} m` :
    `σ ±${st.sigma.toFixed(1)} m · 距确认点 ${Math.max(0, Math.round((unit ? unit.endS : 0) - cp.s))} m${cp.timedOut ? " · 已超时" : ""}`);
  if(text) text.textContent = lost ? "点击你附近的门牌/楼梯/教室，把位置锚定到那里。" :
    (unit ? cpCueText(unit, cpParams(), st.sigma) : "");
  if(actions) actions.hidden = lost;
  if(pois){
    pois.hidden = !lost;
    if(lost){
      const list = cpPoiCandidates();
      pois.innerHTML = list.length
        ? list.map((p, i)=>`<button type="button" data-cp-poi="${i}"><b>${esc(p.n)}</b><span>${p.d.toFixed(1)} m · ${esc(p.t)}</span></button>`).join("")
        : `<div class="nc-empty">当前楼层 30 米内没有可选地点，请继续走或点“结束”后重新开始。</div>`;
      cp.poiList = list;
    }
  }
}
function cpWriteEval(obj){
  window.__pdrEval = obj;
  let el = document.getElementById("pdrEvalJson");
  if(!el){
    el = document.createElement("script");
    el.type = "application/json"; el.id = "pdrEvalJson";
    document.body.appendChild(el);
  }
  el.textContent = JSON.stringify(obj).replace(/</g, "\\u003c");
}

/* 事件绑定（脚本在 body 末尾加载，DOM 已就绪） */
function cpBindUi(){
  const yes = $("ncArrived"), no = $("ncNotYet"), lost = $("ncLost"), list = $("ncPois");
  if(yes) yes.addEventListener("click", ()=>cpArrived());
  if(no) no.addEventListener("click", ()=>cpNotYet());
  if(lost) lost.addEventListener("click", ()=>cpLost());
  if(list) list.addEventListener("click", e=>{
    const b = e.target.closest("[data-cp-poi]");
    if(!b) return;
    cpAnchorPoi((state.inertial.checkpoint.poiList || [])[+b.dataset.cpPoi]);
  });
  if(typeof onPdrStep === "function") onPdrStep(cpOnStep);
}
cpBindUi();
cpPrefsLoad();
cpApplyPrefs();

/* 页面隐藏暂停运动传感器；正常浏览页面从未启动过它 */
document.addEventListener("visibilitychange", ()=>{
  if(document.hidden) pdrLivePause("hidden");
  else pdrLiveResume();
});

/* ---------------- 导航生命周期编排（供 60-navigation / 70-app 调用） ---------------- */
function pdrNavStart(){
  const st = state.inertial;
  if(cpE2EActive) return false;
  const p = cpPrefsLoad();
  if(!p.enabled || !state.route) return false;
  st.pref = p;
  if(st.mode === "live" && st.enabled) return true;
  // 必须由点击同步进入：iOS 的 requestPermission 只在用户手势里有 transient activation
  pdrLiveStart({anchor: state.route.startPoi ? {x: state.route.startPoi.x, y: state.route.startPoi.y, floor: state.route.startPoi.f} : null});
  return true;
}
function pdrNavStop(){
  cpStopTimer();
  if(state.inertial.mode === "live") pdrLiveStop();
  else { state.inertial.enabled = false; state.inertial.ownsHeading = false; }
  cpRenderCard();
  if(typeof renderPdr === "function") renderPdr();
}
function pdrNavPause(){ pdrLivePause("hidden"); }
function pdrNavResume(){ pdrLiveResume(); }

/* ---------------- ?pdr=policy：实时显示 σ₀/α/L/nextS，并允许注入误差 ---------------- */
function cpPolicyInit(params){
  const out = {mode: "policy", ready: true};
  const paint = ()=>{
    const st = state.inertial, cp = st.checkpoint, P = cpParams();
    let nextS = cp.nextS || 0;
    if(!nextS && state.route){
      const old = cpGeom;
      cpGeom = cpRouteGeometry(state.route);
      nextS = cpPlan(0, P.L).endS;
      cpGeom = old;
    }
    out.sigma0 = +(+st.sigma0).toFixed(2); out.alpha = +(+st.alpha).toFixed(3);
    out.sigmaH = +P.sigmaH.toFixed(1); out.kappaH = +P.kappaH.toFixed(2);
    out.alphaEff = +P.alphaEff.toFixed(3); out.L = +P.L.toFixed(1);
    out.nextS = +nextS.toFixed(1); out.s = +(cp.s || 0).toFixed(1);
    out.state = cp.state; out.mode3 = cp.mode; out.confirmCount = cp.confirmCount;
    out.quality = +(+st.quality).toFixed(2); out.sigma = +(+st.sigma).toFixed(2);
    window.__pdrPolicy = out;
    pdrPanel(
      `<b>PDR 策略（?pdr=policy）</b>` +
      `<pre style="margin:6px 0;white-space:pre-wrap">σ₀ ${out.sigma0} m   α ${(out.alpha * 100).toFixed(1)}%   κ_h ${out.kappaH}\n` +
      `α_eff ${(out.alphaEff * 100).toFixed(1)}%   L ${out.L} m   nextS ${out.nextS} m\n` +
      `s ${out.s} m   ${out.state}   模式 ${out.mode3}   确认 ${out.confirmCount}\n` +
      `σ ${out.sigma} m   q ${out.quality}   σ_h ${out.sigmaH}°</pre>` +
      `<div style="color:#475569">window.__pdrPolicy 同步输出；配合 &nav=1 看卡片。磁干扰或 σ₀ 增大时 L 会自动缩短。</div>`, false);
  };
  cpPrefsLoad(); cpApplyPrefs();
  paint();
  setInterval(()=>{ if(state.nav.active || state.inertial.enabled) paint(); }, 500);
  cpWriteEval(out);
}

/* ---------------- ?pdr=e2e：合成轨迹跑完整策略，输出机器可读验收 ---------------- */
function cpFindNode(x, y, floor){
  const fi = FLOOR_INDEX.get(floor);
  let best = -1, bd = Infinity;
  for(let i = 0; i < N; i++){
    const n = NODES[i];
    if(n[2] !== fi) continue;
    const d = Math.hypot(n[0] - x, n[1] - y);
    if(d < bd){ bd = d; best = i; }
  }
  return best;
}
function cpBuildTestRoute(aIdx, bIdx, nameA, nameB){
  const res = dijkstra(aIdx, bIdx, false);
  if(!res) return null;
  const a = NODES[aIdx], b = NODES[bIdx];
  const pa = {i: aIdx, n: nameA, f: FLOORS[a[2]].id, x: a[0], y: a[1], t: "e2e", b: a[5] || ""};
  const pb = {i: bIdx, n: nameB, f: FLOORS[b[2]].id, x: b[0], y: b[1], t: "e2e", b: b[5] || ""};
  return buildRoute(res, pa, pb);
}
function cpRoutePolyline(route){
  if(route.points && route.points.length > 1){
    return route.points.map(i=>[NODES[i][0], NODES[i][1]]);
  }
  const pts = [];
  for(const st of route.steps){
    const list = (st.pts || []).concat(st.fromPts || []);
    for(const p of list){
      if(!pts.length || Math.hypot(p[0] - pts[pts.length - 1][0], p[1] - pts[pts.length - 1][1]) > 0.5) pts.push([p[0], p[1]]);
    }
  }
  return pts;
}
function cpE2ERun(name, route, opts){
  opts = opts || {};
  const st = state.inertial, cp = st.checkpoint;
  const prevRoute = state.route, prevNav = state.nav.active, prevIndex = state.nav.index;
  state.route = null; state.nav.active = true; state.nav.index = 0;
  state.floor = route.floors[0];
  pdrResetRuntime("e2e", true);
  st.mode = "e2e"; st.enabled = true; st.state = "active"; st.ownsHeading = true;
  const a = route.startPoi;
  pdrAnchor(a.x, a.y, a.f);
  state.route = route;
  cpResetForRoute(route, {headless: true, sigma0: opts.sigma0 != null ? opts.sigma0 : 2,
    alpha: opts.alpha != null ? opts.alpha : 0.06, mode: opts.mode || "auto"});
  const pts = opts.points || cpRoutePolyline(route);
  const sim = pdrBuildSimSamples({name, label: name, floor: route.floors[0], points: pts}, opts.seed || 1);
  cp.debugTruth = t=>{
    const s = clamp(sim.speed * (t / 1000 - sim.lead), 0, sim.length);
    return sim.pointAt(s);
  };
  let lostDetected = false, recovered = false, recoFloor = null, recoName = null;
  const errors = [];
  for(const sample of sim.samples){
    if(opts.mutate) opts.mutate(sample, st);
    pdrIngestSample(sample);
    if(cp.state === "confirm" && cp.unit){
      const d = cp.unit.endS - cp.s;
      if(d < 1){
        const text = cpCueText(cp.unit, cpParams(), st.sigma);
        cp.cueChecks.push({d: +d.toFixed(2), text,
          ok: !/再走约|前方\s*\d|\d+\s*米/.test(text)});
      }
    }
    let guard = 0;
    while(st.checkpoint.state === "confirm" && guard++ < 4) cpArrived();
    if(st.checkpoint.state === "lost" && !lostDetected){
      lostDetected = true;
      if(opts.recoverLost){
        const cands = cpPoiCandidates();
        if(cands.length){
          recoName = cands[0].n; recoFloor = cands[0].f;
          cpAnchorPoi(cands[0]);
          recovered = st.checkpoint.state !== "lost" && !st.lost;
        }
        if(opts.stopAfterRecover) break;
      }
    }
  }
  let guard = 0;
  while(st.checkpoint.state === "confirm" && guard++ < 4) cpArrived();
  errors.push(...cp.errors);
  const out = {
    name, lengthM: +sim.length.toFixed(1), confirmations: cp.confirmCount,
    auto: cp.autoCount, manual: cp.confirmCount - cp.autoCount,
    checkpointErrorsM: errors, maxCheckpointErrorM: errors.length ? Math.max(...errors) : null,
    avgCheckpointErrorM: errors.length ? +(errors.reduce((x, y)=>x + y, 0) / errors.length).toFixed(2) : null,
    autoChecks: cp.autoChecks, cueChecks: cp.cueChecks,
    lStart: cp.lHistory.length ? cp.lHistory[0].L : null,
    lMin: cp.lHistory.length ? Math.min(...cp.lHistory.map(x=>x.L)) : null,
    sigmaHStart: cp.lHistory.length ? cp.lHistory[0].sigmaH : null,
    sigmaHEnd: cp.lHistory.length ? cp.lHistory[cp.lHistory.length - 1].sigmaH : null,
    lostDetected, recovered, recoName, recoFloor,
    navIndex: state.nav.index, steps: st.detected.length, distanceM: +st.distance.toFixed(1),
    qualityEnd: +(st.quality || 0).toFixed(2)
  };
  state.route = prevRoute; state.nav.active = prevNav; state.nav.index = prevIndex;
  return out;
}
function cpE2EInit(params){
  cpE2EActive = true;
  const ui = params.get("ui") === "1";
  if(ui){ setTimeout(()=>cpE2EUi(params), 40); return; }
  const out = {ready: false, mode: "e2e", generatedAt: new Date().toISOString(), runs: {}, checks: {}};
  try{
    const sa = cpFindNode(3187.4, 4248.8, "L2"), sb = cpFindNode(4211.2, 4249.3, "L2");
    const la = cpFindNode(3852.4, 4253.3, "L2"), lb = cpFindNode(4358.2, 3683.5, "L2");
    const straight = cpBuildTestRoute(sa, sb, "直线起点", "直线终点");
    const lshape = cpBuildTestRoute(la, lb, "L 形起点", "L 形终点");
    out.runs.straight = cpE2ERun("straight100", straight, {seed: 11});
    out.runs.lshape = cpE2ERun("lshape", lshape, {seed: 22});
    // 磁干扰：30% 之后把磁航向左右各打 85°，让质量分下降，观察 L 是否自动缩短
    const magRoute = cpBuildTestRoute(sa, sb, "干扰起点", "干扰终点");
    out.runs.interference = cpE2ERun("interference", magRoute, {seed: 33, mutate: (sample, st)=>{
      if(sample.t > 12000 && Math.round(sample.t / 120) % 2 === 0){
        const h = norm360((sample.deviceorientation.compassHeading || 0) + 85);
        sample.deviceorientation.compassHeading = h;
        sample.deviceorientation.alpha = norm360(360 - h);
        sample.deviceorientation.absolute = true;
      }
    }});
    // 迷路恢复：走 75 m 后横向偏 12 m，连续 3 步进入 lost，再选最近 POI 锚定
    const lostRoute = cpBuildTestRoute(sa, sb, "迷路起点", "迷路终点");
    let pushed = false;
    out.runs.lost = cpE2ERun("lost", lostRoute, {seed: 44, recoverLost: true, stopAfterRecover: true, mutate: (sample, st)=>{
      if(!pushed && st.distance > 50){ st.pos.y += 8 * UNIT; st.lostSteps = 0; pushed = true; }
    }});
    // 自动推进：把 84 m 直线切成 7 m 单元，边界都是“关键”，看 auto 是否正确推进
    const auto = cpE2ESynthetic(3200, 4249.3, 84, 7);
    out.runs.auto = cpE2ERun("autoUnits", auto.route, {seed: 55, points: auto.points});
    const R = out.runs;
    out.checks.straightConfirmations = R.straight.confirmations >= 2 && R.straight.confirmations <= 3;
    out.checks.straightCheckpointError = R.straight.maxCheckpointErrorM != null && R.straight.maxCheckpointErrorM <= 3;
    out.checks.lshapeConfirmations = R.lshape.confirmations <= 5;
    out.checks.lshapeCheckpointError = R.lshape.maxCheckpointErrorM != null && R.lshape.maxCheckpointErrorM <= 3;
    out.checks.interferenceShortensL = R.interference.lMin != null && R.interference.lStart != null && R.interference.lMin < R.interference.lStart * 0.85;
    out.checks.lostRecovers = R.lost.lostDetected && R.lost.recovered;
    const autoOk = R.auto.autoChecks.length ? R.auto.autoChecks.filter(x=>x.err == null || x.err <= 3).length / R.auto.autoChecks.length : 0;
    out.autoAdvanceAccuracy = +autoOk.toFixed(3);
    out.checks.autoAdvance = R.auto.auto >= 5 && autoOk >= 0.95;
    const cues = Object.values(R).reduce((a, r)=>a.concat(r.cueChecks || []), []);
    out.cueChecks = cues;
    out.checks.cueNearNoDistance = cues.length >= 3 && cues.every(x=>x.ok);
    out.checks.all = Object.values(out.checks).every(v=>v === true);
    out.summary = {
      straightConfirmations: R.straight.confirmations,
      lshapeConfirmations: R.lshape.confirmations,
      maxCheckpointErrorM: Math.max(R.straight.maxCheckpointErrorM || 0, R.lshape.maxCheckpointErrorM || 0),
      interferenceLFrom: R.interference.lStart, interferenceLTo: R.interference.lMin,
      lostRecovered: R.lost.recovered,
      autoAdvance: R.auto.auto + "/" + R.auto.confirmations,
      cueNearChecks: cues.length
    };
  }catch(e){
    out.error = String(e && e.stack || e);
  }
  out.ready = true;
  cpWriteEval(out);
  const lines = Object.values(out.runs).map(r=>`${r.name}: 确认 ${r.confirmations}（auto ${r.auto}） 误差 ${r.maxCheckpointErrorM == null ? "-" : r.maxCheckpointErrorM + " m"} L ${r.lStart}→${r.lMin} ${r.lostDetected ? "lost" : ""} ${r.recovered ? "recovered" : ""}`);
  pdrPanel(`<b>PDR E2E（M2.5/M3 合成轨迹）</b><pre style="margin:6px 0;white-space:pre-wrap">${esc(lines.join("\n"))}</pre>` +
    `<div style="color:${out.checks.all ? "#166534" : "#b91c1c"}">${out.checks.all ? "检查全部通过" : "存在未通过项"}${out.error ? " · " + esc(out.error) : ""}</div>` +
    `<div style="color:#475569">window.__pdrEval / #pdrEvalJson 已写入；合成数据不代表真机。</div>`, false);
}
function cpE2ESynthetic(x, y, lenM, unitM){
  const floor = "L2", steps = [], points = [[x, y], [x + lenM * UNIT, y]];
  let s = 0;
  while(s < lenM - 0.01){
    const d = Math.min(unitM, lenM - s);
    const x0 = x + s * UNIT, x1 = x + (s + d) * UNIT;
    steps.push({type: "walk", floor, icon: "left", cpCritical: true, dist: d, weight: d, text: "测试单元",
      sub: "", pts: [[x0, y], [x1, y]], floorName: "L2"});
    s += d;
  }
  steps.push({type: "end", floor, icon: "flag", dist: null, weight: 0, text: "到达",
    sub: "", pts: [[x + lenM * UNIT, y]], floorName: "L2"});
  return {points, route: {steps, points: [], distance: lenM, floors: [floor],
    startPoi: {i: 0, n: "自动测试起点", f: floor, x, y, t: "e2e", b: "教学楼"},
    endPoi: {i: 0, n: "自动测试终点", f: floor, x: x + lenM * UNIT, y, t: "e2e", b: "教学楼"}, stairs: 0, lifts: 0}};
}

/* ?pdr=e2e&ui=1：构造一条真实 L2 路线，走到第一个确认点后停住，供截图/人工看卡片 */
function cpE2EUi(){
  try{
    state.inertial.pref.enabled = false;       // 截图用合成步态，不碰真实传感器
    const a = cpFindNode(3852.4, 4253.3, "L2"), b = cpFindNode(4358.2, 3683.5, "L2");
    const pa = {i: a, n: "实验起点", f: "L2", x: NODES[a][0], y: NODES[a][1], t: "调试", b: "教学楼"};
    const pb = {i: b, n: "实验终点", f: "L2", x: NODES[b][0], y: NODES[b][1], t: "调试", b: "教学楼"};
    state.start = pa; state.end = pb;
    startInput.value = pa.n; endInput.value = pb.n;
    computeRoute();
    if(!state.route) return;
    startNavigation();
    const st = state.inertial;
    pdrResetRuntime("e2e", true);
    st.mode = "e2e"; st.enabled = true; st.state = "active"; st.ownsHeading = true;
    pdrAnchor(pa.x, pa.y, pa.f);
    cpResetForRoute(state.route, {headless: false, sigma0: 2, alpha: 0.06, mode: "always"});
    const sim = pdrBuildSimSamples({points: cpRoutePolyline(state.route), floor: "L2", name: "ui", label: "ui"}, 77);
    let stopped = false;
    for(const sample of sim.samples){
      pdrIngestSample(sample);
      if(st.checkpoint.state === "confirm"){ stopped = true; break; }
    }
    cpRenderCard(); cpUpdateUi();
    cpWriteEval({ready: true, mode: "e2e-ui", stoppedAtConfirm: stopped,
      confirmations: st.checkpoint.confirmCount, nextS: +st.checkpoint.nextS.toFixed(1),
      sigma: +st.sigma.toFixed(2), pos: {x: +st.pos.x.toFixed(1), y: +st.pos.y.toFixed(1)},
      routeM: +state.route.distance.toFixed(1), routeSteps: state.route.steps.length});
  }catch(e){
    cpWriteEval({ready: false, mode: "e2e-ui", error: String(e && e.stack || e)});
  }
}
window.__cpParams = cpParams;
window.__cpPrefs = cpPrefsLoad;
window.__cpE2E = cpE2EInit;
window.__cpDebug = ()=>({
  unit: state.inertial.checkpoint.unit,
  s: state.inertial.checkpoint.s,
  nextS: state.inertial.checkpoint.nextS,
  marks: cpGeom ? cpGeom.marks.map(m=>({s: +m.s.toFixed(1), critical: m.critical, type: m.step.type, idx: m.idx})) : [],
  steps: state.route ? state.route.steps.map((x, i)=>({i, type: x.type, icon: x.icon, dist: x.dist, weight: x.weight, text: x.text})) : []
});
window.__pdrStatus = ()=>{
  const st = state.inertial, cp = st.checkpoint;
  return {state: st.state, enabled: st.enabled, mode: st.mode, sigma: st.sigma, sigma0: st.sigma0,
    alpha: st.alpha, quality: st.quality, samples: st.samples, lost: st.lost, sensor: pdrSensorOn,
    gyroBias: st.gyroBias, headingReliable: st.headingReliable !== false, magAccuracy: st.magAccuracy,
    pref: st.pref, checkpoint: {state: cp.state, mode: cp.mode, s: cp.s, nextS: cp.nextS,
      confirmCount: cp.confirmCount, finished: cp.finished, dRoute: cp.dRoute}};
};
window.__pdrSensorOn = ()=>pdrSensorOn;
