/* ============================== 设置弹窗 ============================== */
const settingsLayer = $("settingsLayer");
const settingsClose = $("settingsClose");
let settingsReturnFocus = null;
let pdrStatusTimer = 0, pdrCalibRunning = false;

function settingsOpen(){
  return settingsLayer && settingsLayer.classList.contains("show");
}

function openSettings(){
  if(!settingsLayer || settingsOpen()) return;
  settingsReturnFocus = document.activeElement;
  settingsLayer.classList.add("show");
  settingsLayer.setAttribute("aria-hidden", "false");
  document.body.classList.add("settings-open");
  pdrRefreshSettings();
  if(settingsClose){
    try{ settingsClose.focus({preventScroll:true}); }catch(_){ settingsClose.focus(); }
  }
}

function closeSettings(){
  if(!settingsOpen()) return;
  settingsLayer.classList.remove("show");
  settingsLayer.setAttribute("aria-hidden", "true");
  document.body.classList.remove("settings-open");
  if(pdrStatusTimer){ clearInterval(pdrStatusTimer); pdrStatusTimer = 0; }
  if(settingsReturnFocus && typeof settingsReturnFocus.focus === "function"){
    try{ settingsReturnFocus.focus({preventScroll:true}); }catch(_){ settingsReturnFocus.focus(); }
  }
  settingsReturnFocus = null;
}

/* ---------------- PDR 设置（M2.5/M3） ---------------- */
function pdrRefreshSettings(){
  const st = state.inertial, p = st.pref || {};
  const t = $("inertialToggle"), label = $("inertialLabel");
  if(t){
    t.classList.toggle("on", !!p.enabled);
    t.setAttribute("aria-checked", String(!!p.enabled));
    t.classList.toggle("disabled", st.state === "unsupported" && p.enabled);
  }
  if(label){
    if(st.state === "denied") label.textContent = "权限已拒绝，点击开关重试";
    else if(st.state === "unsupported" && p.enabled) label.textContent = st.reason || "设备不支持运动传感器";
    else if(st.state === "paused") label.textContent = "已暂停，回到页面继续";
    else if(p.enabled && state.nav.active) label.textContent = "导航中：位置点与确认卡片已启用";
    else if(p.enabled) label.textContent = "已开启，开始导航后启用";
    else label.textContent = "仅导航时启用，平时不监听传感器";
  }
  const seg = $("pdrModeSeg");
  if(seg) seg.querySelectorAll("button").forEach(b=>b.setAttribute("aria-pressed", String(b.dataset.mode === p.mode)));
  const off = $("pdrOffset"), ht = $("pdrHeight");
  if(off && off.value !== String(p.offset)) off.value = String(p.offset);
  if(ht && document.activeElement !== ht && +ht.value !== p.height) ht.value = String(p.height);
  const calib = $("pdrCalibState");
  if(calib){
    if(pdrCalibRunning) calib.textContent = "校准中：已走 " + (st.distance || 0).toFixed(1) + " m / 20 m";
    else if(st.calib) calib.textContent = `已校准 ${new Date(st.calib.at).toLocaleDateString()} · 比例 ${st.calib.scale.toFixed(2)}`;
    else calib.textContent = "未校准（α 按 6% 计）";
  }
  const status = $("pdrStatus");
  if(status){
    if(!st.enabled){
      status.textContent = p.enabled ? "σ -- · 置信度 -- · 开始导航后显示" : "未启用";
    } else {
      let P = null;
      try{ P = typeof cpParams === "function" ? cpParams() : null; }catch(_){}
      status.textContent = `σ ${st.sigma.toFixed(1)} m · 置信度 ${(Math.max(0, st.confidence || 0) * 100).toFixed(0)}% · α ${((st.alpha || 0) * 100).toFixed(1)}%` +
        (P ? ` · L ${P.L.toFixed(0)} m · ${st.checkpoint ? st.checkpoint.state : ""}` : "");
    }
  }
  if(settingsOpen() && !pdrStatusTimer){
    pdrStatusTimer = setInterval(pdrRefreshSettings, 1000);
  }
}

function pdrSettingsInit(){
  const p = cpPrefsLoad(); cpApplyPrefs();
  const t = $("inertialToggle");
  if(t){
    t.addEventListener("click", ()=>{
      const prefs = state.inertial.pref;
      prefs.enabled = !prefs.enabled;
      cpPrefsSave();
      if(prefs.enabled && state.nav.active){
        // 同步进入点击回调，iOS 才允许 requestPermission
        if(!pdrNavStart()) toast("当前页面无法启动惯性定位");
      } else if(!prefs.enabled){
        pdrNavStop();
      }
      pdrRefreshSettings();
      toast(prefs.enabled ? "惯性定位已开启" : "惯性定位已关闭");
    });
  }
  const seg = $("pdrModeSeg");
  if(seg){
    seg.addEventListener("click", e=>{
      const b = e.target.closest("[data-mode]");
      if(!b) return;
      state.inertial.pref.mode = b.dataset.mode;
      state.inertial.checkpoint.mode = b.dataset.mode;
      cpPrefsSave(); cpRenderCard(); pdrRefreshSettings();
    });
  }
  const off = $("pdrOffset");
  if(off) off.addEventListener("change", ()=>{
    state.inertial.pref.offset = +off.value || 0;
    state.inertial.offset = state.inertial.pref.offset;
    cpPrefsSave();
    if(typeof renderPdr === "function") renderPdr();   // 扇形/箭头立即按新偏移重画
    pdrRefreshSettings();
  });
  const ht = $("pdrHeight");
  if(ht) ht.addEventListener("change", ()=>{
    state.inertial.pref.height = clamp(+ht.value || 170, 120, 210);
    state.inertial.height = state.inertial.pref.height;
    ht.value = String(state.inertial.pref.height);
    cpPrefsSave(); pdrRefreshSettings();
  });
  const cal = $("pdrCalibBtn");
  if(cal) cal.addEventListener("click", ()=>{
    const st = state.inertial;
    if(!pdrCalibRunning){
      if(!state.nav.active || !st.enabled){ toast("请先开始导航，沿一条已知 20 m 的直走廊行走"); return; }
      pdrCalibStart(); pdrCalibRunning = true; cal.textContent = "完成校准";
      toast("开始校准：走满 20 m 后回到设置点“完成校准”");
    } else {
      const c = pdrCalibFinish(20);
      pdrCalibRunning = false; cal.textContent = "开始校准";
      toast(c ? `校准完成：步长比例 ${c.scale.toFixed(2)}` : "校准失败：行走距离不足");
    }
    pdrRefreshSettings();
  });
  pdrRefreshSettings();
}

document.querySelectorAll(".settings-trigger").forEach(el=>{
  el.addEventListener("click", openSettings);
});
document.querySelectorAll("[data-settings-close]").forEach(el=>{
  el.addEventListener("click", closeSettings);
});
if(settingsClose) settingsClose.addEventListener("click", closeSettings);

document.addEventListener("keydown", e=>{
  if(e.key === "Escape" && settingsOpen()){
    e.preventDefault();
    e.stopPropagation();
    closeSettings();
  }
}, true);

pdrSettingsInit();
