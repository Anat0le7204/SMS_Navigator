/* ============================== 指南针 / 朝向旋转 ============================== */
const COMPASS_KEY = "szzx.compass";
let compassProbeTimer = null;
let compassRAF = 0;

/* ---- 旋转性能探针（?perf=1，调试用）：把逐帧间隔写进 document.title ---- */
const perf = { on:false, frames:[], last:0, loaf:[], timer:0 };
function perfStart(){
  if(!perf.on) return;
  perf.frames = []; perf.last = 0; perf.loaf = [];
  clearTimeout(perf.timer);
  document.title = "PERF 测量中…";
  perf.timer = setTimeout(perfReport, 1400);
}
function perfFrame(){
  if(!perf.on) return;
  const t = performance.now();
  if(perf.last) perf.frames.push(t - perf.last);
  perf.last = t;
}
function perfReport(){
  if(!perf.on) return;
  const a = perf.frames.slice().sort((x,y)=>x-y);
  if(!a.length){ document.title = "PERF 无旋转帧"; return; }
  const q = p => a[Math.min(a.length-1, Math.floor(a.length*p))].toFixed(1);
  const over = a.filter(v=>v>33).length;
  const loaf = perf.loaf.length ? Math.max(...perf.loaf).toFixed(1) : "-";
  document.title = `PERF n=${a.length} p50=${q(.5)} p90=${q(.9)} max=${a[a.length-1].toFixed(1)} >33ms=${over} LoAFmax=${loaf}`;
}

function norm360(d){ return ((d % 360) + 360) % 360; }
function norm180(d){ let v = ((d + 180) % 360 + 360) % 360 - 180; return v; }

function compassSupported(){
  return state.compass.state === "supported" || state.compass.sim;
}

/* PDR 融合层需要“未平滑”的磁航向与质量分；这里只提供钩子，平滑仍由 25-inertial 统一负责，
   避免指南针 EMA 与互补滤波各平滑一次造成滞后与双重衰减。 */
const headingSubs = new Set();
function onHeading(cb){
  headingSubs.add(cb);
  return () => headingSubs.delete(cb);
}
function emitHeading(h){
  for(const cb of headingSubs){ try{ cb(h); }catch(_){} }
}
function getFusedHeading(){
  const s = state.inertial;
  return s && s.ownsHeading ? s.heading : state.compass.heading;
}
function compassQuality(){
  const s = state.inertial;
  if(s && s.ownsHeading) return s.quality;
  const c = state.compass;
  if(!c.hasSignal) return 0;
  if(c.rawAccuracy != null && c.rawAccuracy < 0) return 0;
  if(Date.now() - (c.lastEvent || 0) > 1500) return 0.1;
  return c.rawAbsolute ? 0.8 : 0.5;
}

function screenAngleDeg(){
  return (screen.orientation && typeof screen.orientation.angle === "number")
    ? screen.orientation.angle
    : (typeof window.orientation === "number" ? window.orientation : 0);
}
/* iOS 的 webkitCompassHeading 是相对“设备物理顶端”（自然方向）的，不是屏幕顶端：
   横屏必须补 screen.orientation.angle，否则会固定差 90°/270°。 */
function headingFromWebkit(webkit, angle){
  return norm360(webkit + (angle || 0));
}
/* alpha 逆时针增长，设备物理顶端朝向 = 360-alpha；再补屏幕相对设备的转角。 */
function headingFromAlpha(alpha, angle){
  return norm360(360 - alpha + (angle || 0));
}
/* iOS 用 webkitCompassAccuracy 明确告诉页面“这次读数能不能用”：-1 表示未校准/无效。
   桌面与 Android 没有这个字段，返回 null，不能据此降级。 */
function magAccuracy(e){
  if(e && typeof e.webkitCompassAccuracy === "number" && isFinite(e.webkitCompassAccuracy)){
    return e.webkitCompassAccuracy;
  }
  return null;
}
function readHeading(e, absoluteEvent){
  if(!e) return null;
  if(typeof e.webkitCompassHeading === "number" && isFinite(e.webkitCompassHeading) && e.webkitCompassHeading >= 0){
    const acc = magAccuracy(e);
    if(acc == null || acc >= 0) return headingFromWebkit(e.webkitCompassHeading, screenAngleDeg());
  }
  if(typeof e.alpha === "number" && isFinite(e.alpha) && (absoluteEvent || e.absolute === true)){
    return headingFromAlpha(e.alpha, screenAngleDeg());
  }
  return null;
}

function setCompassHeading(h, snap, absolute, accuracy){
  const c = state.compass;
  h = norm360(h);
  const first = !c.hasSignal;
  // 先记录原始值：PDR 互补滤波用原始磁航向作观测，不用 c.heading 的 EMA 输出
  c.rawHeading = h;
  c.rawAt = performance.now();
  c.rawAbsolute = !!absolute;
  c.rawAccuracy = (typeof accuracy === "number" && isFinite(accuracy)) ? accuracy : null;
  c.hasSignal = true;
  c.lastEvent = Date.now();
  // PDR 接管航向时，地图旋转直接使用融合结果；这里不能再套一层 EMA
  if(state.inertial && state.inertial.ownsHeading){
    if(state.nav.active && c.enabled) startCompassTick();
    return;
  }
  if(snap || first){
    c.heading = h;
  } else {
    // 平滑系数按事件间隔归一化：不同设备的采样率（20–60Hz）下跟随速度一致
    const now = performance.now();
    const dt = Math.min(250, now - (c.lastHeadingAt || now - 16.7));
    const k = 1 - Math.pow(1 - 0.22, dt / 16.7);
    let d = norm180(h - c.heading);
    c.heading = norm360(c.heading + d * k);
  }
  c.lastHeadingAt = performance.now();
  if(state.nav.active && c.enabled) startCompassTick();
}

function compassRotationDeg(){
  return state.compass.rot || 0;
}

let lastNeedleRot = NaN;
function updateCompassNeedle(){
  const needle = $("compassNeedle");
  if(!needle) return;
  const c = state.compass;
  const deg = c.rot || 0;
  if(Math.abs(deg - lastNeedleRot) < 0.05) return;
  lastNeedleRot = deg;
  // 与地图旋转角保持一致（北向指针指向屏幕上的真北），随缓动平滑转动
  needle.style.transform = `rotate(${deg.toFixed(2)}deg)`;
}

function renderCompassButton(){
  const btn = $("compassToggle"), label = $("compassLabel");
  if(!btn || !label) return;
  const c = state.compass;
  const hardDisabled = c.state === "checking" || c.state === "unsupported";
  const on = c.enabled && compassSupported();
  btn.classList.toggle("on", on);
  btn.classList.toggle("disabled", hardDisabled);
  btn.classList.toggle("prompt", c.state === "prompt");
  btn.classList.toggle("denied", c.state === "denied");
  btn.setAttribute("aria-disabled", String(hardDisabled));
  btn.setAttribute("aria-checked", String(on));

  if(c.state === "checking") label.textContent = "检测中…";
  else if(c.state === "prompt") label.textContent = "需要授权，点击开关";
  else if(c.state === "unsupported") label.textContent = c.reason || "当前设备不支持";
  else if(c.state === "denied") label.textContent = "权限已拒绝，点击重试";
  else if(on) label.textContent = "已开启，开始导航后地图跟随朝向";
  else label.textContent = "已关闭";

  if(c.state === "checking") btn.title = "正在检测指南针…";
  else if(c.state === "prompt") btn.title = "点击授权使用设备指南针";
  else if(c.state === "unsupported") btn.title = c.reason || "当前设备不支持指南针";
  else if(c.state === "denied") btn.title = "方向权限已被拒绝，点击重新授权";
  else if(on) btn.title = "已开启：开始导航后地图跟随朝向（点击关闭）";
  else btn.title = "开启后，开始导航时地图跟随设备朝向";

  updateCompassNeedle();
}

function saveCompassPref(on){
  try{ localStorage.setItem(COMPASS_KEY, on ? "1" : "0"); }catch(_){}
}
function loadCompassPref(){
  try{ return localStorage.getItem(COMPASS_KEY); }catch(_){ return null; }
}

/* iOS 等系统要求授权必须由用户手势触发：首次进入页面后，监听第一次点击/轻触/按键自动授权。
   注意不能用 pointerdown：触摸设备的 pointerdown 早于 pointerup，此时还没有 transient activation，
   iOS 会直接以 NotAllowedError 拒绝；要等 touchend / click 才满足授权条件。
   用户若明确关闭过陀螺仪（本地偏好为 "0"），则不再自动弹授权。 */
let compassAutoPromptArmed = false;
function armCompassAutoPrompt(){
  if(compassAutoPromptArmed) return;
  if(loadCompassPref() === "0") return;
  compassAutoPromptArmed = true;
  const cleanup = ()=>{
    compassAutoPromptArmed = false;
    document.removeEventListener("touchend", onGesture, true);
    document.removeEventListener("click", onGesture, true);
    document.removeEventListener("keydown", onGesture, true);
  };
  const onGesture = e => {
    const c = state.compass;
    if(c.state !== "prompt" || c.enabled){ cleanup(); return; }
    // 让设置里的「使用陀螺仪」开关自己触发授权，避免重复请求；
    // “回到我的位置”只是移动视野，不应顺带触发指南针授权并覆盖本次取景。
    if(e && e.target && e.target.closest &&
       (e.target.closest("#compassToggle") || e.target.closest('label[for="compassToggle"]') ||
        e.target.closest("#pdrRecenter"))) return;
    cleanup();
    requestCompassPermission();
  };
  document.addEventListener("touchend", onGesture, true);
  document.addEventListener("click", onGesture, true);
  document.addEventListener("keydown", onGesture, true);
}

function startCompassTick(){
  if(compassRAF) return;
  perfStart();
  let prev = 0;
  const step = now => {
    compassRAF = 0;
    perfFrame();
    const c = state.compass;
    const t = typeof now === "number" ? now : performance.now();
    const dt = prev ? Math.min(80, t - prev) : 16.7;
    prev = t;

    const active = state.nav.active && c.enabled && compassSupported();
    const target = active ? -c.heading : 0;
    let d = norm180(target - c.rot);

    if(Math.abs(d) < 0.06){
      if(Math.abs(c.rot - target) > 1e-6){
        c.rot = target;
        applyView();
      }
      updateCompassNeedle();
      return;
    }

    // 时间步长相关缓动：60/90/120Hz 屏幕上的收敛速度保持一致；掉帧时快速追上
    const k = 1 - Math.pow(1 - 0.22, dt / 16.67);
    c.rot = norm180(c.rot + d * k);
    applyView();
    updateCompassNeedle();
    compassRAF = requestAnimationFrame(step);
  };
  compassRAF = requestAnimationFrame(step);
}

function startCompassSensor(){
  const c = state.compass;
  if(c.listening || c.sim || !compassSupported()) return;
  const onOrient = e => {
    if(e.type === "deviceorientationabsolute"){
      c.lastAbsolute = Date.now();
    } else if(Date.now() - (c.lastAbsolute || 0) < 1200){
      return;
    }
    const h = readHeading(e, e.type === "deviceorientationabsolute");
    if(h == null) return;
    setCompassHeading(h, false, e.type === "deviceorientationabsolute" || e.absolute === true, magAccuracy(e));
  };
  window.addEventListener("deviceorientationabsolute", onOrient, true);
  window.addEventListener("deviceorientation", onOrient, true);
  c.listening = true;
  c.orientHandler = onOrient;
}

function stopCompassSensor(){
  const c = state.compass;
  if(!c.listening) return;
  window.removeEventListener("deviceorientationabsolute", c.orientHandler, true);
  window.removeEventListener("deviceorientation", c.orientHandler, true);
  c.listening = false;
  c.orientHandler = null;
}

function requestCompassPermission(){
  const c = state.compass;
  if(typeof DeviceOrientationEvent.requestPermission !== "function"){
    c.state = "unsupported";
    c.reason = "当前设备不支持指南针";
    renderCompassButton();
    return;
  }
  c.state = "checking";
  renderCompassButton();
  DeviceOrientationEvent.requestPermission().then(res=>{
    if(res === "granted"){
      c.state = "supported";
      c.enabled = true;
      saveCompassPref(true);
      startCompassSensor();
      if(state.nav.active){ startCompassTick(); refitNavForCompass(); }
      renderCompassButton();
      toast(state.nav.active ? "已授权，地图将跟随朝向" : "已授权，开始导航后地图将跟随朝向");
    } else {
      c.state = "denied";
      c.enabled = false;
      saveCompassPref(false);
      renderCompassButton();
      toast("未获得方向权限，无法使用朝向旋转");
    }
  }).catch(()=>{
    // 系统拒绝可能只是这次手势未满足授权条件（NotAllowedError），
    // 不能当成永久拒绝：回到待授权并重新监听下一次点击，避免用户必须去设置里手动开开关。
    c.state = "prompt";
    c.enabled = false;
    renderCompassButton();
    armCompassAutoPrompt();
    toast("未获得方向权限，请再次点击页面重试");
  });
}

function toggleCompass(){
  const c = state.compass;
  if(c.state === "checking"){ toast("正在检测指南针，请稍候…"); return; }
  if(c.state === "prompt"){ requestCompassPermission(); return; }
  if(c.state === "unsupported"){
    toast(c.reason || "当前设备不支持指南针");
    return;
  }
  if(c.state === "denied"){
    requestCompassPermission();
    return;
  }
  if(c.state !== "supported"){ toast("当前设备不支持指南针"); return; }

  c.enabled = !c.enabled;
  saveCompassPref(c.enabled);
  if(c.enabled){
    if(state.nav.active){
      startCompassSensor();
      startCompassTick();
      refitNavForCompass();
      toast("已开启，地图将跟随设备朝向");
    } else {
      toast("已开启，开始导航后地图将跟随设备朝向");
    }
  } else {
    stopCompassSensor();
    startCompassTick();
  }
  renderCompassButton();
}

function initCompass(){
  const btn = $("compassToggle");
  if(!btn) return;
  btn.addEventListener("click", toggleCompass);

  const params = new URLSearchParams(location.search);
  const sim = params.get("compass");
  const c = state.compass;

  if(params.get("perf") === "1"){
    perf.on = true;
    try{
      new PerformanceObserver(list=>{
        for(const e of list.getEntries()) perf.loaf.push(e.duration);
      }).observe({type:"long-animation-frame", buffered:false});
    }catch(_){}
  }

  if(sim === "sim" || sim === "1" || params.get("pdr") === "sim"){
    c.sim = true;
    c.state = "supported";
    c.enabled = true;
    const h = parseFloat(params.get("heading") || "0");
    c.heading = Number.isFinite(h) ? norm360(h) : 0;
    c.hasSignal = true;
    c.rot = 0;
    renderCompassButton();
    window.__compassSetHeading = d => {
      c.heading = norm360(d);
      c.hasSignal = true;
      if(state.nav.active) startCompassTick();
      updateCompassNeedle();
    };
    return;
  }
  if(sim === "check"){
    c.sim = true;
    c.state = "supported";
    c.enabled = false;
    c.heading = 0;
    c.hasSignal = false;
    renderCompassButton();
    setTimeout(()=>{ try{ runCompassCheck(); }catch(e){ window.__compassCheck = {ready:false, error:String(e && e.stack || e)}; } }, 30);
    return;
  }
  if(sim === "unsupported" || sim === "denied" || sim === "prompt"){
    c.state = sim;
    c.reason = sim === "unsupported" ? "当前设备不支持指南针（模拟）" : "";
    c.enabled = false;
    renderCompassButton();
    return;
  }

  if(!("DeviceOrientationEvent" in window)){
    c.state = "unsupported";
    c.reason = "当前设备不支持指南针";
    renderCompassButton();
    return;
  }
  // 传感器通常要求安全上下文；file:// 在部分浏览器仍可工作，先放行探测
  const secureContext = window.isSecureContext || location.protocol === "file:";
  if(!secureContext){
    c.state = "unsupported";
    c.reason = "指南针需要 HTTPS 或 localhost 环境";
    renderCompassButton();
    return;
  }
  if(typeof DeviceOrientationEvent.requestPermission === "function"){
    c.state = "prompt";
    c.enabled = false;
    renderCompassButton();
    armCompassAutoPrompt();
    return;
  }

  c.state = "checking";
  renderCompassButton();
  let done = false;
  const cleanup = () => {
    done = true;
    clearTimeout(compassProbeTimer);
    window.removeEventListener("deviceorientationabsolute", onProbe, true);
    window.removeEventListener("deviceorientation", onProbe, true);
  };
  const onProbe = e => {
    if(done) return;
    const h = readHeading(e, e.type === "deviceorientationabsolute");
    if(h == null) return;
    cleanup();
    c.state = "supported";
    setCompassHeading(h, true, e.type === "deviceorientationabsolute" || e.absolute === true, magAccuracy(e));
    const stored = loadCompassPref();
    c.enabled = stored !== "0";
    renderCompassButton();
    if(c.enabled && state.nav.active){
      startCompassSensor();
      startCompassTick();
      refitNavForCompass();
    }
  };
  window.addEventListener("deviceorientationabsolute", onProbe, true);
  window.addEventListener("deviceorientation", onProbe, true);
  compassProbeTimer = setTimeout(()=>{
    if(done) return;
    cleanup();
    c.state = "unsupported";
    c.reason = "当前设备没有可用的方向传感器";
    c.enabled = false;
    renderCompassButton();
  }, 1800);
}

/* ============================== ?compass=check 自动验收 ==============================
   覆盖：来源换算（alpha / webkit + 屏幕角）、地图旋转与 PDR 投影一致、359↔0 环绕、
   原地正转/反转/三圈回位、原地零位移、零误检步、零误触发确认。只读/临时改 state，
   结束后恢复；不启动任何真实传感器。 */
function caDiff(a, b){ return Math.abs(norm180((a || 0) - (b || 0))); }
function caCase(rows, group, id, pass, expected, actual, note){
  rows.push({group, id, pass: !!pass, expected, actual, note: note || ""});
}
function caAll(rows, group){ return rows.filter(r=>r.group === group).every(r=>r.pass); }
function caRound(v, d){ return +(+v).toFixed(d == null ? 2 : d); }

function caSpinSamples(opt){
  opt = opt || {};
  const dir = opt.dir || 1, turns = opt.turns || 1, dt = 20;
  const turnMs = opt.turnMs || 6000, settleMs = opt.settleMs || 1200, preMs = opt.preMs || 800;
  const wobble = opt.wobble || 0, bias = opt.bias || 0, gyro = opt.gyro !== false;
  const stepAt = opt.magStepAt || 0, stepMs = opt.magStepMs || 0, stepDeg = opt.magStepDeg || 0;
  const beta = opt.beta || 0, b = beta * PDR_D2R, u = [0, Math.sin(b), Math.cos(b)];
  const samples = [], ends = [];
  let t = 0;
  const push = (h, yaw)=>{
    const w = wobble ? wobble * Math.sin(2 * Math.PI * 1.2 * t / 1000) : 0;
    const n = ((t / dt) % 7 - 3) * 0.002;
    const m = 9.81 + w + n;
    const rr = {alpha: 0, beta: 0, gamma: 0};
    if(gyro && yaw){
      const measured = yaw + bias;
      if(Math.abs(beta) > 45) rr.gamma = -measured; else rr.alpha = -measured;
    }
    samples.push({t,
      accelerationIncludingGravity: {x: m * u[0], y: m * u[1], z: m * u[2]},
      rotationRate: rr,
      deviceorientation: {alpha: norm360(360 - h), beta, gamma: 0, absolute: true,
        compassHeading: norm360(h + (stepMs && t >= stepAt && t < stepAt + stepMs ? stepDeg : 0) + ((t / dt) % 5 - 2) * 0.02), compassAccuracy: null},
      screen: {angle: 0}});
    t += dt;
  };
  for(let k = 0; k < preMs; k += dt) push(0, 0);
  for(let c = 0; c < turns; c++){
    for(let k = 0; k < turnMs; k += dt) push(norm360(dir * 360 * (k / turnMs)), dir * 60);
    for(let k = 0; k < settleMs; k += dt) push(norm360(dir * 360), 0);
    ends.push(samples.length - 1);
  }
  return {samples, ends};
}
function caRunSpin(opt){
  pdrResetRuntime("e2e", true);
  const st = state.inertial;
  st.mode = "e2e"; st.enabled = true; st.state = "active"; st.ownsHeading = true;
  pdrAnchor(3200, 4249.3, "L2");
  const ax = st.pos.x, ay = st.pos.y, {samples, ends} = caSpinSamples(opt);
  let h0 = null, prev = null, cum = 0, maxJump = 0, maxBack = 0, unreliableSeen = false, maxStepErr = 0, stepH0 = null;
  const at = [];
  for(let i = 0; i < samples.length; i++){
    pdrIngestSample(samples[i]);
    if(h0 == null) h0 = st.heading;
    if(opt.magStepMs && samples[i].t >= (opt.magStepAt || 0) && samples[i].t < (opt.magStepAt || 0) + opt.magStepMs){
      if(stepH0 == null) stepH0 = st.heading;
      if(st.headingReliable === false) unreliableSeen = true;
      maxStepErr = Math.max(maxStepErr, caDiff(st.heading, stepH0));
    }
    if(prev != null){
      const d = norm180(st.heading - prev);
      cum += d; maxJump = Math.max(maxJump, Math.abs(d));
      if((opt.dir || 1) > 0 && d < -1) maxBack = Math.max(maxBack, -d);
      if((opt.dir || 1) < 0 && d > 1) maxBack = Math.max(maxBack, d);
    }
    prev = st.heading;
    if(ends.indexOf(i) >= 0) at.push(caRound(caDiff(st.heading, h0)));
  }
  return {
    dir: opt.dir || 1, turns: opt.turns || 1, gyro: opt.gyro !== false,
    wobble: opt.wobble || 0, biasDegS: opt.bias || 0,
    returnErrDeg: caRound(caDiff(st.heading, h0)), atDeg: at,
    cumDeg: caRound(cum, 1), maxStepDeg: caRound(maxJump), maxBackDeg: caRound(maxBack),
    steps: st.steps, distanceM: caRound(st.distance), driftM: caRound(Math.hypot(st.pos.x - ax, st.pos.y - ay) / UNIT),
    lost: !!st.lost, sigma: caRound(st.sigma), confirmations: st.checkpoint ? st.checkpoint.confirmCount : 0,
    quality: caRound(st.quality), reliable: st.headingReliable !== false,
    unreliableSeen, maxStepErrDeg: caRound(maxStepErr)
  };
}
function caRenderCheck(rows, h, angle){
  const st = state.inertial, c = state.compass;
  const save = {nav: state.nav.active, enabled: c.enabled, sim: c.sim, rot: c.rot, heading: c.heading,
    enabled2: st.enabled, state: st.state, floor: st.floor, px: st.pos.x, py: st.pos.y,
    heading2: st.heading, offset: st.offset, bias: st.headingBias, reliable: st.headingReliable, unit: st.checkpoint.unit};
  const perceived = norm360(h + angle);
  state.nav.active = true; c.enabled = true; c.sim = true; c.heading = perceived; c.rot = norm180(-perceived);
  st.enabled = true; st.state = "active"; st.ownsHeading = true; st.heading = perceived;
  st.offset = 0; st.headingBias = 0; st.headingReliable = true;
  st.floor = state.floor; st.pos = {x: 3200, y: 4249.3}; st.sigma = 2; st.lost = false;
  st.checkpoint.unit = null;
  applyView(); renderPdr();
  const dot = document.querySelector("#pdrLayer .pdr-dot path");
  const am = dot && /rotate\(([-\d.]+)/.exec(dot.getAttribute("transform") || "");
  const wt = document.getElementById("world").getAttribute("transform") || "";
  const wm = /rotate\(([-\d.]+)\)/.exec(wt);
  const worldRot = wm ? parseFloat(wm[1]) : 0;
  const total = norm360((am ? parseFloat(am[1]) : NaN) + worldRot);
  const rendered = window.__pdrRendered || {};
  caCase(rows, "render", "render h=" + h + " screen=" + angle,
    isFinite(total) && caDiff(total, 0) <= 1 && caDiff(rendered.heading, perceived) <= 1,
    "arrow+map=0°; pdr=" + perceived, {total: caRound(total), pdr: rendered.heading, worldRot: caRound(worldRot)});
  state.nav.active = save.nav; c.enabled = save.enabled; c.sim = save.sim; c.rot = save.rot; c.heading = save.heading;
  st.enabled = save.enabled2; st.state = save.state; st.floor = save.floor; st.pos = {x: save.px, y: save.py};
  st.heading = save.heading2; st.offset = save.offset; st.headingBias = save.bias;
  st.headingReliable = save.reliable; st.checkpoint.unit = save.unit;
  applyView();
}
function runCompassCheck(){
  const rows = [], headings = [0, 45, 90, 135, 180, 225, 270, 315, 359], angles = [0, 90, 180, 270];
  for(const h of headings){
    for(const a of angles){
      const exp = norm360(h + a);
      caCase(rows, "source", "alpha h=" + h + " screen=" + a,
        caDiff(headingFromAlpha(norm360(360 - h), a), exp) <= 1,
        exp, caRound(headingFromAlpha(norm360(360 - h), a)));
      caCase(rows, "source", "webkit h=" + h + " screen=" + a,
        caDiff(headingFromWebkit(h, a), exp) <= 1, exp, caRound(headingFromWebkit(h, a)));
      const rot = norm180(-exp), v = {x: Math.sin(exp * PDR_D2R), y: -Math.cos(exp * PDR_D2R)};
      const rx = v.x * Math.cos(rot * PDR_D2R) - v.y * Math.sin(rot * PDR_D2R);
      const ry = v.x * Math.sin(rot * PDR_D2R) + v.y * Math.cos(rot * PDR_D2R);
      const screenDir = Math.atan2(rx, -ry) * PDR_R2D;
      caCase(rows, "project", "project h=" + h + " screen=" + a, caDiff(screenDir, 0) <= 1,
        "screen up 0°", caRound(screenDir));
    }
  }
  for(const dir of [1, -1]){
    const seq = dir > 0 ? [357, 358, 359, 359.5, 0, 0.5, 1, 2] : [2, 1, 0.5, 0, 359.5, 359, 358, 357];
    let rot = norm180(-seq[0]), maxD = 0;
    for(let i = 1; i < seq.length; i++){
      const d = norm180(seq[i] - seq[i - 1]);
      maxD = Math.max(maxD, Math.abs(d));
      caCase(rows, "wrap", "wrap " + (dir > 0 ? "up" : "down") + " " + seq[i - 1] + "→" + seq[i],
        Math.abs(d) <= 2 && (dir > 0 ? d >= -0.01 : d <= 0.01), "≤2°, same sign", caRound(d));
      let target = norm180(-seq[i]), dd = norm180(target - rot), prevRot = rot;
      rot = norm180(rot + dd * 0.35);
      caCase(rows, "render-wrap", "follow " + seq[i - 1] + "→" + seq[i], Math.abs(norm180(rot - prevRot)) <= 2, "单步 ≤2°", caRound(norm180(rot - prevRot)));
    }
  }
  for(const h of [0, 90, 180, 270, 359, 359.9, 0.1]) for(const a of angles) caRenderCheck(rows, h, a);

  const st0 = state.inertial, so = st0.offset, sh = st0.heading, sb = st0.headingBias;
  st0.heading = 0; st0.offset = 90; st0.headingBias = 0;
  caCase(rows, "offset", "offset 90 applied once", caDiff(pdrTravelHeading(st0), 90) <= 0.01, 90, caRound(pdrTravelHeading(st0)));
  st0.heading = 355; st0.offset = 180; st0.headingBias = 5;
  caCase(rows, "offset", "offset+bias wraps", caDiff(pdrTravelHeading(st0), 180) <= 0.01, 180, caRound(pdrTravelHeading(st0)));
  st0.offset = so; st0.heading = sh; st0.headingBias = sb;

  const spins = {
    forward: caRunSpin({dir: 1, turns: 1, bias: 1.5}),
    reverse: caRunSpin({dir: -1, turns: 1, bias: 1.5}),
    three: caRunSpin({dir: 1, turns: 3, bias: 1.5}),
    wobble: caRunSpin({dir: 1, turns: 1, bias: 1.5, wobble: 2.2}),
    noGyro: caRunSpin({dir: 1, turns: 1, bias: 0, gyro: false}),
    upright: caRunSpin({dir: 1, turns: 1, bias: 1.5, beta: 90, wobble: 2.2}),
    magStep: caRunSpin({dir: 1, turns: 1, bias: 1.5, settleMs: 9000,
      magStepAt: 7000, magStepDeg: 85, magStepMs: 2200})
  };
  for(const [name, r] of Object.entries(spins)){
    caCase(rows, "spin-return", name, r.returnErrDeg <= 2, "≤2°", r.returnErrDeg);
    caCase(rows, "spin-accum", name, r.atDeg.every(v=>v <= 2), "每圈 ≤2°", r.atDeg);
    caCase(rows, "spin-move", name, r.steps === 0 && r.distanceM === 0 && r.driftM <= 0.01,
      "steps=0, dist=0, drift<0.01m", {steps: r.steps, distanceM: r.distanceM, driftM: r.driftM});
    caCase(rows, "spin-lost", name, !r.lost, "lost=false", r.lost);
    caCase(rows, "spin-confirm", name, r.confirmations === 0, "confirmations=0", r.confirmations);
    caCase(rows, "spin-sigma", name, r.sigma <= 2.01, "σ≤2.01m", r.sigma);
    caCase(rows, "spin-monotonic", name, r.maxBackDeg <= 2, "≤2° 反向", r.maxBackDeg);
    caCase(rows, "spin-turns", name, Math.abs(r.cumDeg - r.dir * 360 * r.turns) <= (name === "noGyro" ? 12 : 8),
      "≈" + (r.dir * 360 * r.turns) + "°", r.cumDeg);
    if(name === "magStep"){
      caCase(rows, "mag-unreliable", name, r.unreliableSeen, "航向不可靠被标记", r.unreliableSeen);
      caCase(rows, "mag-hold", name, r.maxStepErrDeg <= 30, "磁跳变期间 ≤30°", r.maxStepErrDeg);
    }
  }
  const groups = ["source", "project", "wrap", "render-wrap", "render", "offset", "spin-return", "spin-accum",
    "spin-move", "spin-lost", "spin-confirm", "spin-sigma", "spin-monotonic", "spin-turns", "mag-unreliable", "mag-hold"];
  const checks = {};
  for(const g of groups) checks[g.replace(/-/g, "_")] = caAll(rows, g);
  const out = {ready: true, mode: "compass-check", generatedAt: new Date().toISOString(),
    pass: Object.values(checks).every(Boolean), checks, cases: rows, spins,
    summary: {cases: rows.length, failed: rows.filter(r=>!r.pass).length,
      maxReturnErrDeg: Math.max(...Object.values(spins).map(r=>r.returnErrDeg)),
      maxWrapJumpDeg: Math.max(0, ...rows.filter(r=>r.group === "wrap").map(r=>Math.abs(+r.actual || 0))),
      maxRenderErrDeg: Math.max(0, ...rows.filter(r=>r.group === "render" || r.group === "project")
        .map(r=>caDiff(r.actual && r.actual.total != null ? r.actual.total : r.actual, 0)))}};
  window.__compassCheck = out;
  let el = document.getElementById("compassCheckJson");
  if(!el){ el = document.createElement("script"); el.type = "application/json"; el.id = "compassCheckJson"; document.body.appendChild(el); }
  el.textContent = JSON.stringify(out).replace(/</g, "\\u003c");
  document.title = "COMPASS CHECK " + (out.pass ? "PASS" : "FAIL") + " " + (rows.length - out.summary.failed) + "/" + rows.length;
  if(typeof pdrPanel === "function"){
    const bad = rows.filter(r=>!r.pass);
    const spinText = Object.entries(spins).map(([n, r])=>n + ": 回位 " + r.returnErrDeg + "° 圈末 " + r.atDeg.join("/") +
      "° 步 " + r.steps + " 位移 " + r.driftM + "m").join("\n");
    pdrPanel(`<b>指南针自动检查（?compass=check）</b>` +
      `<div style="color:${out.pass ? "#166534" : "#b91c1c"}">${out.pass ? "全部通过" : "失败 " + out.summary.failed + " 项"} · ${rows.length} 条断言</div>` +
      `<pre style="margin:6px 0;white-space:pre-wrap">${esc(spinText)}</pre>` +
      (bad.length ? `<pre style="margin:6px 0;white-space:pre-wrap;color:#b91c1c">${esc(bad.slice(0, 12).map(r=>r.id + " 期望 " + JSON.stringify(r.expected) + " 实际 " + JSON.stringify(r.actual)).join("\n"))}</pre>` : "") +
      `<div style="color:#475569">window.__compassCheck / #compassCheckJson 已写入。</div>`, false);
  }
  return out;
}
window.__compassCheckRun = runCompassCheck;
