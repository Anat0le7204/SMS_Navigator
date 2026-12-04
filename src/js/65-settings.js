/* ============================== 设置弹窗 ============================== */
const settingsLayer = $("settingsLayer");
const settingsClose = $("settingsClose");
let settingsReturnFocus = null;

function settingsOpen(){
  return settingsLayer && settingsLayer.classList.contains("show");
}

function openSettings(){
  if(!settingsLayer || settingsOpen()) return;
  settingsReturnFocus = document.activeElement;
  settingsLayer.classList.add("show");
  settingsLayer.setAttribute("aria-hidden", "false");
  document.body.classList.add("settings-open");
  if(settingsClose){
    try{ settingsClose.focus({preventScroll:true}); }catch(_){ settingsClose.focus(); }
  }
}

function closeSettings(){
  if(!settingsOpen()) return;
  settingsLayer.classList.remove("show");
  settingsLayer.setAttribute("aria-hidden", "true");
  document.body.classList.remove("settings-open");
  if(settingsReturnFocus && typeof settingsReturnFocus.focus === "function"){
    try{ settingsReturnFocus.focus({preventScroll:true}); }catch(_){ settingsReturnFocus.focus(); }
  }
  settingsReturnFocus = null;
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
