/* M4 测试工具：真值对比 / 会话摘要；不改 PDR 算法；truth/eval/record 分开存。 */
const PDR_TRUTH_PREFIX = "szzx.pdr.truth.";
const PDR_EVAL_PREFIX = "szzx.pdr.eval.";
const PDR_REPORT_KEY = "szzx.pdr.report.last";
const pdrEvalState = {label: "E1", picking: false, truth: [], marks: [], result: null,
  actualSteps: null, synthetic: false, panelOpen: false, pointer: null};
const pdrSession = {active: false, startedAt: 0, lastSteps: 0, lost: 0, offRoute: 0,
  sigmaSum: 0, sigmaN: 0, sigmaMax: 0, prevLost: false, prevOff: false};
const E = pdrEvalState, PS = pdrSession, ST = state.inertial;

function pdrIso(){ return new Date().toISOString(); }
function pdrNum(v, d){
  const n = +v;
  return Number.isFinite(n) ? +n.toFixed(d == null ? 1 : d) : null;
}
function pdrDownload(name, text, type){
  const url = URL.createObjectURL(new Blob([text], {type: type || "application/json"})), a = document.createElement("a");
  a.href = url; a.download = name;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(()=>URL.revokeObjectURL(url), 2000);
}
function pdrWriteTag(id, text, json){
  let el = document.getElementById(id);
  if(!el){
    el = document.createElement("script");
    el.type = json ? "application/json" : "text/plain";
    el.id = id;
    document.body.appendChild(el);
  }
  el.textContent = json ? JSON.stringify(text).replace(/</g, "\\u003c") : String(text);
}
function pdrCsvCell(v){
  if(v == null) return "";
  const s = String(v);
  return /[",\n]/.test(s) ? "\"" + s.replace(/"/g, "\"\"") + "\"" : s;
}

function pdrSessionStart(){
  PS.active = true; PS.startedAt = Date.now(); PS.lastSteps = 0;
  PS.lost = 0; PS.offRoute = 0;
  PS.sigmaSum = 0; PS.sigmaN = 0; PS.sigmaMax = 0;
  PS.prevLost = false; PS.prevOff = false;
}
function pdrSessionTrack(st){
  if(!PS.active || st.steps < PS.lastSteps) pdrSessionStart();
  PS.lastSteps = st.steps;
  const sig = +st.sigma || 0;
  PS.sigmaSum += sig; PS.sigmaN++;
  if(sig > PS.sigmaMax) PS.sigmaMax = sig;
  const cp = st.checkpoint || {}, lost = !!(st.lost || cp.state === "lost"), off = (cp.offSteps || 0) >= 3;
  if(lost && !PS.prevLost) PS.lost++;
  if(off && !PS.prevOff) PS.offRoute++;
  PS.prevLost = lost; PS.prevOff = off;
}

function pdrEvalLayer(){
  let g = document.getElementById("pdrEvalLayer");
  if(!g){
    g = document.createElementNS(SVGNS, "g");
    g.id = "pdrEvalLayer";
    const w = $("world");
    if(w) w.appendChild(g);
  }
  return g;
}
function pdrEvalSnap(x, y, floor){
  if(typeof cpFindNode === "function"){
    const idx = cpFindNode(x, y, floor), n = idx >= 0 ? NODES[idx] : null;
    if(n && Math.hypot(n[0] - x, n[1] - y) <= 30 * UNIT) return {x: n[0], y: n[1], node: idx};
  }
  return {x, y, node: -1};
}
function pdrEvalPointName(p, i){
  const poi = p.node >= 0 ? NODE_POI.get(p.node) : null;
  return poi && poi.n ? poi.n : "点 " + (i + 1);
}
function pdrEvalTruthDoc(){
  return {type: "pdr-truth", label: E.label, recordedAt: pdrIso(), floor: state.floor,
    points: E.truth.map(p=>({x: pdrNum(p.x), y: pdrNum(p.y), floor: p.floor, name: p.name, at: p.at}))};
}
function pdrEvalSaveTruth(){
  const doc = pdrEvalTruthDoc();
  try{ localStorage.setItem(PDR_TRUTH_PREFIX + E.label, JSON.stringify(doc)); }catch(_){}
  return doc;
}
function pdrEvalAxis(truth, i){
  const n = truth.length;
  let a = truth[i], b = truth[i];
  if(n > 1){
    if(i === 0){ a = truth[0]; b = truth[1]; }
    else if(i === n - 1){ a = truth[n - 2]; b = truth[n - 1]; }
    else { a = truth[i - 1]; b = truth[i + 1]; }
  }
  const dx = b.x - a.x, dy = b.y - a.y, len = Math.hypot(dx, dy);
  return len > 0.01 ? {ux: dx / len, uy: dy / len} : {ux: 1, uy: 0};
}
function pdrEvalCompute(){
  const st = ST, cp = st.checkpoint || {}, truth = E.truth;
  if(!truth.length) return null;
  const points = truth.map((t, i)=>{
    const m = E.marks[i] || {truth: t, est: {x: 0, y: 0}}, e = m.est, ax = pdrEvalAxis(truth, i);
    const dx = e.x - t.x, dy = e.y - t.y;
    return {i, name: t.name, floor: t.floor,
      truth: {x: pdrNum(t.x), y: pdrNum(t.y)}, estimate: {x: pdrNum(e.x), y: pdrNum(e.y)},
      errorM: pdrNum(Math.hypot(dx, dy) / UNIT, 2),
      alongM: pdrNum((dx * ax.ux + dy * ax.uy) / UNIT, 2),
      lateralM: pdrNum((dx * (-ax.uy) + dy * ax.ux) / UNIT, 2),
      steps: e.steps, sigma: pdrNum(e.sigma, 2), confirmations: e.confirmCount,
      lost: !!e.lost, offRoute: !!e.offRoute};
  });
  const errs = points.map(p=>p.errorM), sorted = errs.slice().sort((a, b)=>a - b);
  const sigmas = points.map(p=>p.sigma).filter(v=>Number.isFinite(v));
  const actual = E.actualSteps;
  return {ready: true, mode: "eval", synthetic: E.synthetic, label: E.label,
    generatedAt: pdrIso(),
    note: E.synthetic
      ? "合成轨迹：只验证工具与导出结构，不代表真机精度。"
      : "真机数据；请按 docs/M4_TEST.md 记录设备、路线与重复次数。",
    floor: state.floor, truthCount: truth.length,
    points, checkpointErrorsM: errs,
    endErrorM: points.length ? points[points.length - 1].errorM : null,
    maxCheckpointErrorM: errs.length ? Math.max(...errs) : null,
    avgCheckpointErrorM: errs.length ? pdrNum(errs.reduce((a, b)=>a + b, 0) / errs.length, 2) : null,
    p90CheckpointErrorM: sorted.length ? sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * 0.9))] : null,
    steps: st.steps, actualSteps: actual || null,
    stepAccuracy: actual > 0 ? pdrNum(1 - Math.abs(st.steps - actual) / actual, 3) : null,
    confirmations: cp.confirmCount || 0, autoConfirmations: cp.autoCount || 0,
    manualConfirmations: Math.max(0, (cp.confirmCount || 0) - (cp.autoCount || 0)),
    sigmaAvg: sigmas.length ? pdrNum(sigmas.reduce((a, b)=>a + b, 0) / sigmas.length, 2) : null,
    sigmaMax: sigmas.length ? Math.max(...sigmas) : null,
    lostCount: PS.lost, offRouteCount: PS.offRoute,
    truthPoints: truth.map(p=>({x: pdrNum(p.x), y: pdrNum(p.y), floor: p.floor, name: p.name})),
    estimatePath: (st.path || []).map(p=>[pdrNum(p[0]), pdrNum(p[1])]),
    storage: {truth: PDR_TRUTH_PREFIX + E.label,
      result: PDR_EVAL_PREFIX + E.label,
      recording: PDR_REC_PREFIX + E.label}};
}
function pdrEvalCsv(out){
  const head = ["index", "name", "floor", "truth_x", "truth_y", "estimate_x", "estimate_y",
    "error_m", "along_m", "lateral_m", "sigma_m", "steps", "confirmations", "lost", "off_route"];
  const rows = out.points.map(p=>[p.i + 1, p.name, p.floor, p.truth.x, p.truth.y, p.estimate.x, p.estimate.y,
    p.errorM, p.alongM, p.lateralM, p.sigma, p.steps, p.confirmations, p.lost, p.offRoute]);
  return [head.join(",")].concat(rows.map(r=>r.map(pdrCsvCell).join(","))).join("\n") + "\n";
}
function pdrEvalRenderOverlay(fit){
  const g = pdrEvalLayer();
  if(!g) return;
  const all = E.truth, truth = all.filter(p=>!p.floor || p.floor === state.floor), st = ST;
  const path = st.floor === state.floor && !all.some(p=>p.floor && p.floor !== all[0].floor) ? (st.path || []) : [];
  let svg = "";
  if(truth.length > 1) svg += `<path d="${pdrPathD(truth.map(p=>[p.x, p.y]))}" fill="none" stroke="#f59e0b" stroke-width="2.4" stroke-dasharray="8 6" vector-effect="non-scaling-stroke" opacity=".95"/>`;
  truth.forEach(p=>{
    svg += `<g transform="translate(${p.x.toFixed(1)} ${p.y.toFixed(1)})"><circle r="9.5" fill="#fff" opacity=".95"/><circle r="7.5" fill="#f59e0b"/><text y="1" text-anchor="middle" dominant-baseline="middle" font-size="8" font-weight="700" fill="#fff">${all.indexOf(p) + 1}</text></g>`;
  });
  if(path.length > 1) svg += `<path d="${pdrPathD(path)}" fill="none" stroke="#2563eb" stroke-width="2.2" stroke-linejoin="round" vector-effect="non-scaling-stroke" opacity=".9"/>`;
  g.innerHTML = svg;
  if(!fit) return;
  let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9;
  for(const p of truth.concat(path)){
    x0 = Math.min(x0, p.x != null ? p.x : p[0]); x1 = Math.max(x1, p.x != null ? p.x : p[0]);
    y0 = Math.min(y0, p.y != null ? p.y : p[1]); y1 = Math.max(y1, p.y != null ? p.y : p[1]);
  }
  if(x0 < x1 && typeof fitBounds === "function"){
    fitBounds([x0 - 80, y0 - 80, x1 + 80, y1 + 80], 90, 8);
  }
}
function pdrEvalStatus(){
  const st = ST, cp = st.checkpoint || {};
  return `真值 ${E.truth.length} · 步 ${st.steps || 0} · σ ${(st.sigma || 0).toFixed(1)} m · 确认 ${cp.confirmCount || 0} · ${st.enabled ? "开" : "关"}`;
}
function pdrEvalStartNav(){
  const p = cpPrefsLoad();
  p.enabled = true; cpPrefsSave();
  ST.pref.enabled = true;
  if(!state.nav.active){
    if(!state.route){ toast("请先选择起终点，或用 ?start=…&end=… 打开一条路线"); return; }
    startNavigation();
  } else if(!pdrNavStart()){
    toast("当前页面无法启动惯性定位");
  }
  setTimeout(()=>pdrEvalPanel("已请求运动权限；若设备弹出授权请选择允许。"), 80);
}
function pdrEvalPanel(msg){
  E.panelOpen = true;
  const st = ST;
  pdrPanel(
    `<b>M4 真值对比</b>` +
    `<div id="pdrEvalStatus" style="color:#475569;margin:4px 0 8px">${esc(pdrEvalStatus())}</div>` +
    `<div style="display:flex;flex-wrap:wrap;gap:6px;margin-bottom:6px">` +
      `<button id="pdrEvalPick">${E.picking ? "暂停" : "开始打点"}</button>` +
      `<button id="pdrEvalNav">${st.enabled ? "重新开启定位" : "开始导航并启用定位"}</button>` +
      `<button id="pdrEvalUndo">撤销</button><button id="pdrEvalClear">清空</button>` +
      `<button id="pdrEvalDone">完成并对比</button></div>` +
    `<div style="display:flex;flex-wrap:wrap;gap:6px;align-items:center;margin-bottom:4px">` +
      `<span>真值步数</span><input id="pdrEvalSteps" type="number" min="1" step="1" value="${E.actualSteps || ""}" >` +
      `<button id="pdrEvalTruthDl">真值</button><button id="pdrEvalResultDl">结果</button><button id="pdrEvalCsvDl">CSV</button></div>` +
    `<div>打点后点地图；真值/结果分开保存。</div>` +
    (msg ? `<div style="color:#b45309;margin-top:4px">${esc(msg)}</div>` : ""), true);
  $("pdrEvalPick").addEventListener("click", ()=>{ E.picking = !E.picking; pdrEvalPanel(); });
  $("pdrEvalNav").addEventListener("click", pdrEvalStartNav);
  $("pdrEvalUndo").addEventListener("click", ()=>{
    E.truth.pop(); E.marks.pop(); E.result = null;
    pdrEvalSaveTruth(); pdrEvalRenderOverlay(false); pdrEvalPanel("已撤销最后一个真值点。");
  });
  $("pdrEvalClear").addEventListener("click", ()=>{
    E.truth = []; E.marks = []; E.result = null;
    pdrEvalSaveTruth(); pdrEvalRenderOverlay(false); pdrEvalPanel("已清空真值点；不会删除录制文件。");
  });
  $("pdrEvalDone").addEventListener("click", pdrEvalFinish);
  $("pdrEvalSteps").addEventListener("change", e=>{
    E.actualSteps = +e.target.value > 0 ? Math.round(+e.target.value) : null;
  });
  $("pdrEvalTruthDl").addEventListener("click", ()=>{
    if(!E.truth.length){ pdrEvalPanel("还没有真值点可下载。"); return; }
    pdrDownload("pdr-truth-" + E.label + ".json", JSON.stringify(pdrEvalTruthDoc(), null, 2));
  });
  $("pdrEvalResultDl").addEventListener("click", ()=>{
    const out = E.result || pdrEvalCompute();
    if(!out){ pdrEvalPanel("还没有可导出的对比结果。"); return; }
    pdrDownload("pdr-eval-" + E.label + ".json", JSON.stringify(out, null, 2));
  });
  $("pdrEvalCsvDl").addEventListener("click", ()=>{
    const out = E.result || pdrEvalCompute();
    if(!out){ pdrEvalPanel("还没有可导出的对比结果。"); return; }
    pdrDownload("pdr-eval-" + E.label + ".csv", pdrEvalCsv(out), "text/csv");
  });
}
function pdrEvalCommit(out, msg, saveTruth){
  E.result = out;
  if(!out.synthetic){ try{ localStorage.setItem(PDR_EVAL_PREFIX + E.label, JSON.stringify(out)); }catch(_){} }
  cpWriteEval(out);
  pdrWriteTag("pdrTruthJson", pdrEvalTruthDoc(), true);
  pdrWriteTag("pdrEvalCsv", pdrEvalCsv(out), false);
  if(saveTruth) pdrEvalSaveTruth();
  pdrEvalRenderOverlay(true);
  pdrEvalPanel(msg);
}
function pdrEvalFinish(){
  if(!E.truth.length){ pdrEvalPanel("还没有真值点：先开始打点，再按顺序点地图。"); return null; }
  const out = pdrEvalCompute();
  pdrEvalCommit(out, out.synthetic ? "合成对比完成（synthetic=true，不代表真机精度）。" : "对比完成：真值与结果已分别保存，可下载。", true);
  return out;
}
function pdrEvalOnClick(e){
  if(!E.picking) return;
  const p = E.pointer;
  if(p && Math.hypot(e.clientX - p.x, e.clientY - p.y) > 12) return;
  const [mx, my] = screenToMap(e.clientX, e.clientY), floor = state.floor;
  const snap = pdrEvalSnap(mx, my, floor), st = ST, cp = st.checkpoint || {};
  const truth = {x: snap.x, y: snap.y, floor, node: snap.node, name: "", at: pdrIso()};
  truth.name = pdrEvalPointName(truth, E.truth.length);
  const est = {x: pdrNum(st.pos.x), y: pdrNum(st.pos.y), steps: st.steps, sigma: pdrNum(st.sigma, 2),
    sigma0: pdrNum(st.sigma0, 2), confirmCount: cp.confirmCount || 0, lost: !!st.lost,
    offRoute: (cp.offSteps || 0) >= 3};
  E.truth.push(truth); E.marks.push({truth, est}); E.result = null;
  pdrEvalSaveTruth(); pdrEvalRenderOverlay(false); pdrEvalPanel();
}
function pdrEvalSynthetic(label){
  const st = ST, floor = "L2";
  const pts = [[3200, 4249.3], [4200, 4249.3]];
  if(state.floor !== floor){ state.floor = floor; renderFloor(); if(state.route) renderRoute(); renderRail(); }
  pdrResetRuntime("e2e", true);
  st.mode = "e2e"; st.enabled = true; st.ownsHeading = true;
  pdrAnchor(pts[0][0], pts[0][1], floor);
  E.label = label || "SYNTH";
  E.synthetic = true; E.truth = []; E.marks = []; E.result = null;
  pdrSessionStart();
  const sim = pdrBuildSimSamples({name: "eval", label: "eval", floor, points: pts}, 101);
  const marks = [0, 25, 50, 75, sim.length];
  const capture = s=>{
    const q = sim.pointAt(s), n = E.truth.length;
    const truth = {x: q[0], y: q[1], floor, node: -1, at: pdrIso(),
      name: n === 0 ? "起点" : (n === marks.length - 1 ? "终点" : "点 " + n)};
    const est = {x: pdrNum(st.pos.x), y: pdrNum(st.pos.y), steps: st.steps, sigma: pdrNum(st.sigma, 2),
      confirmCount: st.checkpoint.confirmCount || 0, lost: !!st.lost, offRoute: (st.checkpoint.offSteps || 0) >= 3};
    E.truth.push(truth); E.marks.push({truth, est});
  };
  let next = 0;
  for(const sample of sim.samples){
    pdrIngestSample(sample);
    const s = clamp(sim.speed * (sample.t / 1000 - sim.lead), 0, sim.length);
    while(next < marks.length && s >= marks[next] - 1e-6){ capture(marks[next]); next++; }
  }
  while(next < marks.length){ capture(marks[next]); next++; }
  pdrEvalCommit(pdrEvalCompute(), "合成对比完成（synthetic=true，不代表真机精度）。", false);
}
function pdrEvalInit(params){
  params = params || new URLSearchParams(location.search);
  E.label = params.get("label") || "E1";
  E.truth = []; E.marks = []; E.result = null;
  if(params.get("synthetic") === "1"){ pdrEvalSynthetic(E.label); return; }
  pdrEvalLayer();
  pdrEvalPanel();
}

function pdrReportMetrics(){
  const st = ST, cp = st.checkpoint || {};
  const avg = PS.sigmaN ? PS.sigmaSum / PS.sigmaN : (st.sigma || 0);
  return {distanceM: pdrNum(st.distance, 1), steps: st.steps || 0,
    confirmations: cp.confirmCount || 0, auto: cp.autoCount || 0,
    manual: Math.max(0, (cp.confirmCount || 0) - (cp.autoCount || 0)),
    sigmaAvg: pdrNum(avg, 2), sigmaMax: pdrNum(PS.sigmaMax, 2),
    lostCount: PS.lost, offRouteCount: PS.offRoute,
    durationS: PS.startedAt ? Math.max(0, Math.round((Date.now() - PS.startedAt) / 1000)) : 0,
    floor: st.floor || state.floor};
}
function pdrReportShow(opts){
  opts = opts || {};
  const m = opts.metrics || pdrReportMetrics();
  if(!(m.steps > 0) && !(m.distanceM > 1)) return false;
  let el = $("pdrReport");
  if(!el){
    el = document.createElement("section");
    el.id = "pdrReport"; el.setAttribute("role", "dialog");
    el.setAttribute("aria-label", "本次步行摘要");
    document.body.appendChild(el);
  }
  el.dataset.synthetic = opts.synthetic ? "1" : "0";
  el.style.cssText = "position:fixed;left:50%;bottom:16px;transform:translateX(-50%);z-index:9999;width:min(420px,calc(100vw - 24px));background:#fff;border:1px solid #dbe2ea;border-radius:14px;padding:14px 16px;box-shadow:0 14px 38px rgba(15,23,42,.2);font:13px/1.5 system-ui,sans-serif;color:#0f172a";
  const items = [["距离", (m.distanceM || 0).toFixed(1) + " m"], ["步数", m.steps],
    ["确认", m.confirmations + "（自动 " + m.auto + " / 手动 " + m.manual + "）"],
    ["σ 平均 / 最大", (m.sigmaAvg || 0).toFixed(2) + " / " + (m.sigmaMax || 0).toFixed(2) + " m"],
    ["丢失 / 偏航", m.lostCount + " / " + m.offRouteCount]];
  el.innerHTML = `<div style="display:flex;justify-content:space-between;gap:10px;align-items:flex-start">` +
    `<div><b style="font-size:15px">本次步行摘要</b>` + (opts.synthetic ? `<span style="margin-left:6px;padding:1px 6px;border-radius:9px;background:#fff7ed;color:#b45309;font-size:10px">合成演示</span>` : "") + `</div>` +
    `<button id="pdrReportClose" type="button" style="border:1px solid #cbd5e1;background:#fff;border-radius:8px;padding:4px 9px;cursor:pointer">关闭</button></div>` +
    `<div style="display:grid;grid-template-columns:1fr 1fr;gap:6px 14px;margin-top:10px">` +
    items.map(it=>`<div style="display:flex;justify-content:space-between;gap:8px;border-bottom:1px solid #eef2f6;padding-bottom:4px"><span style="color:#64748b">${it[0]}</span><b style="text-align:right">${esc(String(it[1]))}</b></div>`).join("") + `</div>` +
    `<div style="display:flex;justify-content:flex-end;margin-top:10px"><button id="pdrReportDl" type="button" style="border:1px solid #cbd5e1;background:#fff;border-radius:8px;padding:4px 9px;cursor:pointer">导出 JSON</button></div>`;
  const doc = {type: "pdr-report", generatedAt: pdrIso(), synthetic: !!opts.synthetic, metrics: m};
  if(!opts.synthetic){ try{ localStorage.setItem(PDR_REPORT_KEY, JSON.stringify(doc)); }catch(_){} }
  $("pdrReportClose").addEventListener("click", ()=>el.remove());
  $("pdrReportDl").addEventListener("click", ()=>pdrDownload("pdr-report-" + Date.now() + ".json", JSON.stringify(doc, null, 2)));
  return true;
}
function pdrReportSynthetic(){
  const pts = [[3200, 4249.3], [3880, 4249.3]], floor = "L2";
  if(state.floor !== floor){ state.floor = floor; renderFloor(); if(state.route) renderRoute(); renderRail(); }
  pdrResetRuntime("e2e", true);
  ST.mode = "e2e"; ST.enabled = true; ST.ownsHeading = true;
  pdrAnchor(pts[0][0], pts[0][1], floor); pdrSessionStart();
  for(const s of pdrBuildSimSamples({name: "report", label: "report", floor, points: pts}, 19).samples) pdrIngestSample(s);
  pdrReportShow({synthetic: true});
}
function pdrReportInit(params){
  params = params || new URLSearchParams(location.search);
  if(params.get("synthetic") === "1"){ pdrReportSynthetic(); return; }
  let last = null;
  try{ last = JSON.parse(localStorage.getItem(PDR_REPORT_KEY) || "null"); }catch(_){}
  if(last && last.metrics){ pdrReportShow({metrics: last.metrics, synthetic: last.synthetic}); return; }
  pdrPanel(`<b>会话摘要（?pdr=report）</b><div style="color:#475569;margin-top:6px">开始导航并开启惯性定位，结束后会自动显示摘要卡；当前还没有可导出的会话。</div>`, false);
}

mapEl.addEventListener("pointerdown", e=>{ E.pointer = {x: e.clientX, y: e.clientY}; }, true);
mapEl.addEventListener("click", pdrEvalOnClick, false);
onPdrStep(st=>{
  if(PS.active || (state.nav.active && st.enabled)) pdrSessionTrack(st);
  if(E.panelOpen){
    const el = $("pdrEvalStatus");
    if(el) el.textContent = pdrEvalStatus();
  }
  if(E.truth.length) pdrEvalRenderOverlay(false);
});

window.__pdrEvalState = pdrEvalState;
window.__pdrSession = pdrSession;
window.__pdrEvalInit = pdrEvalInit;
window.__pdrEvalFinish = pdrEvalFinish;
window.__pdrEvalCompute = pdrEvalCompute;
window.__pdrEvalTruthDoc = pdrEvalTruthDoc;
window.__pdrReportShow = pdrReportShow;
window.__pdrReportInit = pdrReportInit;
