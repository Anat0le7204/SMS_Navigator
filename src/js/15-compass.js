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
  if(Date.now() - (c.lastEvent || 0) > 1500) return 0.1;
  return c.rawAbsolute ? 0.8 : 0.5;
}

function readHeading(e, absoluteEvent){
  if(!e) return null;
  if(typeof e.webkitCompassHeading === "number" && isFinite(e.webkitCompassHeading) && e.webkitCompassHeading >= 0){
    return norm360(e.webkitCompassHeading);
  }
  if(typeof e.alpha === "number" && isFinite(e.alpha) && (absoluteEvent || e.absolute === true)){
    const angle = (screen.orientation && typeof screen.orientation.angle === "number")
      ? screen.orientation.angle
      : (typeof window.orientation === "number" ? window.orientation : 0);
    return norm360(360 - e.alpha + angle);
  }
  return null;
}

function setCompassHeading(h, snap, absolute){
  const c = state.compass;
  h = norm360(h);
  const first = !c.hasSignal;
  // 先记录原始值：PDR 互补滤波用原始磁航向作观测，不用 c.heading 的 EMA 输出
  c.rawHeading = h;
  c.rawAt = performance.now();
  c.rawAbsolute = !!absolute;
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
    setCompassHeading(h, false, e.type === "deviceorientationabsolute" || e.absolute === true);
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
    setCompassHeading(h, true, e.type === "deviceorientationabsolute" || e.absolute === true);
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
