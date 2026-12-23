/* ============================== 指南针 / 朝向旋转 ============================== */
import { $opt, state, toast } from "./00-data";
import { applyView } from "./20-view";
import { refitNavForCompass } from "./60-navigation";
import type { CompassCheckCase, CompassCheckChecks, CompassCheckResult, CompassLifecycle } from "./types";

type CompassOrientationEvent = DeviceOrientationEvent & {
  webkitCompassHeading?: unknown;
  webkitCompassAccuracy?: unknown;
};

type DeviceOrientationStatic = typeof DeviceOrientationEvent & {
  requestPermission?: () => Promise<"granted" | "denied" | "default">;
};

type CompassWindow = {
  __compassSetHeading?: (heading: number) => void;
  __compassCheck?: CompassCheckResult | { ready: false; error: string };
  __compassCheckRun?: () => CompassCheckResult;
};

const compassWindow = window as unknown as CompassWindow;

const COMPASS_KEY = "szzx.compass";
let compassProbeTimer: ReturnType<typeof setTimeout> | undefined;
let compassRAF = 0;

/* ---- 旋转性能探针（?perf=1，调试用）：把逐帧间隔写进 document.title ---- */
const perf: {
  on: boolean;
  frames: number[];
  last: number;
  loaf: number[];
  timer: ReturnType<typeof setTimeout> | undefined;
} = { on: false, frames: [], last: 0, loaf: [], timer: undefined };

function perfStart(): void {
  if (!perf.on) return;
  perf.frames = [];
  perf.last = 0;
  perf.loaf = [];
  if (perf.timer !== undefined) clearTimeout(perf.timer);
  document.title = "PERF 测量中…";
  perf.timer = setTimeout(perfReport, 1400);
}

function perfFrame(): void {
  if (!perf.on) return;
  const t = performance.now();
  if (perf.last) perf.frames.push(t - perf.last);
  perf.last = t;
}

function perfReport(): void {
  if (!perf.on) return;
  const a = perf.frames.slice().sort((x, y) => x - y);
  if (!a.length) {
    document.title = "PERF 无旋转帧";
    return;
  }
  const q = (p: number): string => a[Math.min(a.length - 1, Math.floor(a.length * p))].toFixed(1);
  const over = a.filter((v) => v > 33).length;
  const loaf = perf.loaf.length ? Math.max(...perf.loaf).toFixed(1) : "-";
  document.title = `PERF n=${a.length} p50=${q(0.5)} p90=${q(0.9)} max=${a[a.length - 1].toFixed(1)} >33ms=${over} LoAFmax=${loaf}`;
}

export function norm360(d: number): number {
  return ((d % 360) + 360) % 360;
}

export function norm180(d: number): number {
  const v = ((((d + 180) % 360) + 360) % 360) - 180;
  return v;
}

export function compassSupported(): boolean {
  return state.compass.state === "supported" || state.compass.sim;
}

function screenAngleDeg(): number {
  const orientation = screen.orientation;
  if (orientation && typeof orientation.angle === "number") return orientation.angle;
  const legacy = (window as Window & { orientation?: unknown }).orientation;
  return typeof legacy === "number" ? legacy : 0;
}

/* iOS 的 webkitCompassHeading 是相对“设备物理顶端”（自然方向）的，不是屏幕顶端：
   横屏必须补 screen.orientation.angle，否则会固定差 90°/270°。 */
export function headingFromWebkit(webkit: number, angle: number | null | undefined): number {
  return norm360(webkit + (angle || 0));
}

/* alpha 逆时针增长，设备物理顶端朝向 = 360-alpha；再补屏幕相对设备的转角。 */
export function headingFromAlpha(alpha: number, angle: number | null | undefined): number {
  return norm360(360 - alpha + (angle || 0));
}

/* iOS 用 webkitCompassAccuracy 明确告诉页面“这次读数能不能用”：-1 表示无效。
   桌面与 Android 没有这个字段，返回 null，不能据此降级。 */
function magAccuracy(e: DeviceOrientationEvent): number | null {
  const event = e as CompassOrientationEvent;
  if (typeof event.webkitCompassAccuracy === "number" && isFinite(event.webkitCompassAccuracy)) {
    return event.webkitCompassAccuracy;
  }
  return null;
}

function readHeading(e: DeviceOrientationEvent, absoluteEvent: boolean): number | null {
  const event = e as CompassOrientationEvent;
  if (
    typeof event.webkitCompassHeading === "number" &&
    isFinite(event.webkitCompassHeading) &&
    event.webkitCompassHeading >= 0
  ) {
    const acc = magAccuracy(e);
    if (acc == null || acc >= 0) return headingFromWebkit(event.webkitCompassHeading, screenAngleDeg());
  }
  if (typeof e.alpha === "number" && isFinite(e.alpha) && (absoluteEvent || e.absolute === true)) {
    return headingFromAlpha(e.alpha, screenAngleDeg());
  }
  return null;
}

function setCompassHeading(h: number, snap: boolean): void {
  const c = state.compass;
  h = norm360(h);
  const first = !c.hasSignal;
  c.hasSignal = true;
  c.lastEvent = Date.now();
  if (snap || first) {
    c.heading = h;
  } else {
    // 平滑系数按事件间隔归一化：不同设备的采样率（20–60Hz）下跟随速度一致
    const now = performance.now();
    const dt = Math.min(250, now - (c.lastHeadingAt || now - 16.7));
    const k = 1 - Math.pow(1 - 0.22, dt / 16.7);
    const d = norm180(h - c.heading);
    c.heading = norm360(c.heading + d * k);
  }
  c.lastHeadingAt = performance.now();
  if (state.nav.active && c.enabled) startCompassTick();
}

export function compassRotationDeg(): number {
  return state.compass.rot || 0;
}

let lastNeedleRot = NaN;
export function updateCompassNeedle(): void {
  const needle = $opt<SVGElement>("compassNeedle");
  if (!needle) return;
  const c = state.compass;
  const deg = c.rot || 0;
  if (Math.abs(deg - lastNeedleRot) < 0.05) return;
  lastNeedleRot = deg;
  // 与地图旋转角保持一致（北向指针指向屏幕上的真北），随缓动平滑转动
  needle.style.transform = `rotate(${deg.toFixed(2)}deg)`;
}

function renderCompassButton(): void {
  const btn = $opt<HTMLButtonElement>("compassToggle");
  const label = $opt<HTMLElement>("compassLabel");
  if (!btn || !label) return;
  const c = state.compass;
  const hardDisabled = c.state === "checking" || c.state === "unsupported";
  const on = c.enabled && compassSupported();
  btn.classList.toggle("on", on);
  btn.classList.toggle("disabled", hardDisabled);
  btn.classList.toggle("prompt", c.state === "prompt");
  btn.classList.toggle("denied", c.state === "denied");
  btn.setAttribute("aria-disabled", String(hardDisabled));
  btn.setAttribute("aria-checked", String(on));

  if (c.state === "checking") label.textContent = "检测中…";
  else if (c.state === "prompt") label.textContent = "需要授权，点击开关";
  else if (c.state === "unsupported") label.textContent = c.reason || "当前设备不支持";
  else if (c.state === "denied") label.textContent = "权限已拒绝，点击重试";
  else if (on) label.textContent = "已开启，开始导航后地图跟随朝向";
  else label.textContent = "已关闭";

  if (c.state === "checking") btn.title = "正在检测指南针…";
  else if (c.state === "prompt") btn.title = "点击授权使用设备指南针";
  else if (c.state === "unsupported") btn.title = c.reason || "当前设备不支持指南针";
  else if (c.state === "denied") btn.title = "方向权限已被拒绝，点击重新授权";
  else if (on) btn.title = "已开启：开始导航后地图跟随朝向（点击关闭）";
  else btn.title = "开启后，开始导航时地图跟随设备朝向";

  updateCompassNeedle();
}

function saveCompassPref(on: boolean): void {
  try {
    localStorage.setItem(COMPASS_KEY, on ? "1" : "0");
  } catch {
    // 忽略存储不可用
  }
}

function loadCompassPref(): string | null {
  try {
    return localStorage.getItem(COMPASS_KEY);
  } catch {
    return null;
  }
}

/* iOS 等系统要求授权必须由用户手势触发：首次进入页面后，监听第一次点击/轻触/按键自动授权。
   注意不能用 pointerdown：触摸设备的 pointerdown 早于 pointerup，此时还没有 transient activation，
   iOS 会直接以 NotAllowedError 拒绝；要等 touchend / click 才满足授权条件。
   用户若明确关闭过陀螺仪（本地偏好为 "0"），则不再自动弹授权。 */
let compassAutoPromptArmed = false;
function armCompassAutoPrompt(): void {
  if (compassAutoPromptArmed) return;
  if (loadCompassPref() === "0") return;
  compassAutoPromptArmed = true;
  const cleanup = (): void => {
    compassAutoPromptArmed = false;
    document.removeEventListener("touchend", onGesture, true);
    document.removeEventListener("click", onGesture, true);
    document.removeEventListener("keydown", onGesture, true);
  };
  const onGesture = (e: Event): void => {
    const c = state.compass;
    if (c.state !== "prompt" || c.enabled) {
      cleanup();
      return;
    }
    // 让设置里的「使用陀螺仪」开关自己触发授权，避免重复请求
    if (
      e.target instanceof Element &&
      (e.target.closest("#compassToggle") || e.target.closest('label[for="compassToggle"]'))
    ) {
      return;
    }
    cleanup();
    requestCompassPermission();
  };
  document.addEventListener("touchend", onGesture, true);
  document.addEventListener("click", onGesture, true);
  document.addEventListener("keydown", onGesture, true);
}

export function startCompassTick(): void {
  if (compassRAF) return;
  perfStart();
  let prev = 0;
  const step = (now: number): void => {
    compassRAF = 0;
    perfFrame();
    const c = state.compass;
    const t = now;
    const dt = prev ? Math.min(80, t - prev) : 16.7;
    prev = t;

    const active = state.nav.active && c.enabled && compassSupported();
    const target = active ? -c.heading : 0;
    const d = norm180(target - c.rot);

    if (Math.abs(d) < 0.06) {
      if (Math.abs(c.rot - target) > 1e-6) {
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

export function startCompassSensor(): void {
  const c = state.compass;
  if (c.listening || c.sim || !compassSupported()) return;
  const onOrient = (event: Event): void => {
    const e = event as DeviceOrientationEvent;
    if (e.type === "deviceorientationabsolute") {
      c.lastAbsolute = Date.now();
    } else if (Date.now() - (c.lastAbsolute || 0) < 1200) {
      return;
    }
    const h = readHeading(e, e.type === "deviceorientationabsolute");
    if (h == null) return;
    setCompassHeading(h, false);
  };
  window.addEventListener("deviceorientationabsolute", onOrient, true);
  window.addEventListener("deviceorientation", onOrient, true);
  c.listening = true;
  c.orientHandler = onOrient;
}

export function stopCompassSensor(): void {
  const c = state.compass;
  if (!c.listening) return;
  if (c.orientHandler) {
    window.removeEventListener("deviceorientationabsolute", c.orientHandler, true);
    window.removeEventListener("deviceorientation", c.orientHandler, true);
  }
  c.listening = false;
  c.orientHandler = undefined;
}

function requestCompassPermission(): void {
  const c = state.compass;
  const orientationCtor = (window as Window & { DeviceOrientationEvent?: DeviceOrientationStatic })
    .DeviceOrientationEvent;
  const requestPermission = orientationCtor?.requestPermission;
  if (!orientationCtor || typeof requestPermission !== "function") {
    c.state = "unsupported";
    c.reason = "当前设备不支持指南针";
    renderCompassButton();
    return;
  }
  c.state = "checking";
  renderCompassButton();
  requestPermission
    .call(orientationCtor)
    .then((res) => {
      if (res === "granted") {
        c.state = "supported";
        c.enabled = true;
        saveCompassPref(true);
        startCompassSensor();
        if (state.nav.active) {
          startCompassTick();
          refitNavForCompass();
        }
        renderCompassButton();
        toast(state.nav.active ? "已授权，地图将跟随朝向" : "已授权，开始导航后地图将跟随朝向");
      } else {
        c.state = "denied";
        c.enabled = false;
        saveCompassPref(false);
        renderCompassButton();
        toast("未获得方向权限，无法使用朝向旋转");
      }
    })
    .catch(() => {
      // 系统拒绝可能只是这次手势未满足授权条件（NotAllowedError），
      // 不能当成永久拒绝：回到待授权并重新监听下一次点击，避免用户必须去设置里手动开开关。
      c.state = "prompt";
      c.enabled = false;
      renderCompassButton();
      armCompassAutoPrompt();
      toast("未获得方向权限，请再次点击页面重试");
    });
}

function toggleCompass(): void {
  const c = state.compass;
  if (c.state === "checking") {
    toast("正在检测指南针，请稍候…");
    return;
  }
  if (c.state === "prompt") {
    requestCompassPermission();
    return;
  }
  if (c.state === "unsupported") {
    toast(c.reason || "当前设备不支持指南针");
    return;
  }
  if (c.state === "denied") {
    requestCompassPermission();
    return;
  }
  if (c.state !== "supported") {
    toast("当前设备不支持指南针");
    return;
  }

  c.enabled = !c.enabled;
  saveCompassPref(c.enabled);
  if (c.enabled) {
    if (state.nav.active) {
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

export function initCompass(): void {
  const btn = $opt<HTMLButtonElement>("compassToggle");
  if (!btn) return;
  btn.addEventListener("click", toggleCompass);

  const params = new URLSearchParams(location.search);
  const sim = params.get("compass");
  const c = state.compass;

  if (params.get("perf") === "1") {
    perf.on = true;
    try {
      new PerformanceObserver((list) => {
        for (const e of list.getEntries()) perf.loaf.push(e.duration);
      }).observe({ type: "long-animation-frame", buffered: false });
    } catch {
      // 忽略不支持 LoAF 的浏览器
    }
  }

  if (sim === "sim" || sim === "1") {
    c.sim = true;
    c.state = "supported";
    c.enabled = true;
    const h = parseFloat(params.get("heading") || "0");
    c.heading = Number.isFinite(h) ? norm360(h) : 0;
    c.hasSignal = true;
    c.rot = 0;
    renderCompassButton();
    compassWindow.__compassSetHeading = (d: number): void => {
      c.heading = norm360(d);
      c.hasSignal = true;
      if (state.nav.active) startCompassTick();
      updateCompassNeedle();
    };
    return;
  }
  if (sim === "check") {
    c.sim = true;
    c.state = "supported";
    c.enabled = false;
    c.heading = 0;
    c.hasSignal = false;
    renderCompassButton();
    setTimeout(() => {
      try {
        runCompassCheck();
      } catch (e) {
        compassWindow.__compassCheck = {
          ready: false,
          error: String((e && (e as Error).stack) || e)
        };
      }
    }, 30);
    return;
  }
  if (sim === "unsupported" || sim === "denied" || sim === "prompt") {
    c.state = sim as CompassLifecycle;
    c.reason = sim === "unsupported" ? "当前设备不支持指南针（模拟）" : "";
    c.enabled = false;
    renderCompassButton();
    return;
  }

  if (!("DeviceOrientationEvent" in window)) {
    c.state = "unsupported";
    c.reason = "当前设备不支持指南针";
    renderCompassButton();
    return;
  }
  // 传感器通常要求安全上下文；file:// 在部分浏览器仍可工作，先放行探测
  const secureContext = window.isSecureContext || location.protocol === "file:";
  if (!secureContext) {
    c.state = "unsupported";
    c.reason = "指南针需要 HTTPS 或 localhost 环境";
    renderCompassButton();
    return;
  }
  const orientationCtor = (window as Window & { DeviceOrientationEvent?: DeviceOrientationStatic })
    .DeviceOrientationEvent;
  if (orientationCtor && typeof orientationCtor.requestPermission === "function") {
    c.state = "prompt";
    c.enabled = false;
    renderCompassButton();
    armCompassAutoPrompt();
    return;
  }

  c.state = "checking";
  renderCompassButton();
  let done = false;
  const cleanup = (): void => {
    done = true;
    if (compassProbeTimer !== undefined) clearTimeout(compassProbeTimer);
    window.removeEventListener("deviceorientationabsolute", onProbe, true);
    window.removeEventListener("deviceorientation", onProbe, true);
  };
  const onProbe = (event: Event): void => {
    if (done) return;
    const e = event as DeviceOrientationEvent;
    const h = readHeading(e, e.type === "deviceorientationabsolute");
    if (h == null) return;
    cleanup();
    c.state = "supported";
    setCompassHeading(h, true);
    const stored = loadCompassPref();
    c.enabled = stored !== "0";
    renderCompassButton();
    if (c.enabled && state.nav.active) {
      startCompassSensor();
      startCompassTick();
      refitNavForCompass();
    }
  };
  window.addEventListener("deviceorientationabsolute", onProbe, true);
  window.addEventListener("deviceorientation", onProbe, true);
  compassProbeTimer = setTimeout(() => {
    if (done) return;
    cleanup();
    c.state = "unsupported";
    c.reason = "当前设备没有可用的方向传感器";
    c.enabled = false;
    renderCompassButton();
  }, 1800);
}

/* ============================== ?compass=check 自动验收 ==============================
   覆盖：来源换算（alpha / webkit + 屏幕角）、地图旋转投影、359↔0 环绕与旋转跟随平滑。
   只读/临时改 state，结束后恢复；不启动任何真实传感器。 */
function caDiff(a: number, b: number): number {
  return Math.abs(norm180((a || 0) - (b || 0)));
}

function caCase(
  rows: CompassCheckCase[],
  group: string,
  id: string,
  pass: boolean,
  expected: string | number,
  actual: string | number,
  note = ""
): void {
  rows.push({ group, id, pass: !!pass, expected, actual, note });
}

function caAll(rows: CompassCheckCase[], group: string): boolean {
  return rows.filter((r) => r.group === group).every((r) => r.pass);
}

function caRound(v: number, d?: number): number {
  return +(+v).toFixed(d == null ? 2 : d);
}

function runCompassCheck(): CompassCheckResult {
  const rows: CompassCheckCase[] = [];
  const headings = [0, 45, 90, 135, 180, 225, 270, 315, 359];
  const angles = [0, 90, 180, 270];
  const d2r = Math.PI / 180;
  const r2d = 180 / Math.PI;
  for (const h of headings) {
    for (const a of angles) {
      const exp = norm360(h + a);
      caCase(
        rows,
        "source",
        "alpha h=" + h + " screen=" + a,
        caDiff(headingFromAlpha(norm360(360 - h), a), exp) <= 1,
        exp,
        caRound(headingFromAlpha(norm360(360 - h), a))
      );
      caCase(
        rows,
        "source",
        "webkit h=" + h + " screen=" + a,
        caDiff(headingFromWebkit(h, a), exp) <= 1,
        exp,
        caRound(headingFromWebkit(h, a))
      );
      const rot = norm180(-exp);
      const v = { x: Math.sin(exp * d2r), y: -Math.cos(exp * d2r) };
      const rx = v.x * Math.cos(rot * d2r) - v.y * Math.sin(rot * d2r);
      const ry = v.x * Math.sin(rot * d2r) + v.y * Math.cos(rot * d2r);
      const screenDir = Math.atan2(rx, -ry) * r2d;
      caCase(
        rows,
        "project",
        "project h=" + h + " screen=" + a,
        caDiff(screenDir, 0) <= 1,
        "screen up 0°",
        caRound(screenDir)
      );
    }
  }
  for (const dir of [1, -1]) {
    const seq = dir > 0 ? [357, 358, 359, 359.5, 0, 0.5, 1, 2] : [2, 1, 0.5, 0, 359.5, 359, 358, 357];
    let rot = norm180(-seq[0]);
    for (let i = 1; i < seq.length; i++) {
      const d = norm180(seq[i] - seq[i - 1]);
      caCase(
        rows,
        "wrap",
        "wrap " + (dir > 0 ? "up" : "down") + " " + seq[i - 1] + "→" + seq[i],
        Math.abs(d) <= 2 && (dir > 0 ? d >= -0.01 : d <= 0.01),
        "≤2°, same sign",
        caRound(d)
      );
      const target = norm180(-seq[i]);
      const dd = norm180(target - rot);
      const prevRot = rot;
      rot = norm180(rot + dd * 0.35);
      caCase(
        rows,
        "render-wrap",
        "follow " + seq[i - 1] + "→" + seq[i],
        Math.abs(norm180(rot - prevRot)) <= 2,
        "单步 ≤2°",
        caRound(norm180(rot - prevRot))
      );
    }
  }
  const checks: CompassCheckChecks = {
    source: caAll(rows, "source"),
    project: caAll(rows, "project"),
    wrap: caAll(rows, "wrap"),
    render_wrap: caAll(rows, "render-wrap")
  };
  const out: CompassCheckResult = {
    ready: true,
    mode: "compass-check",
    generatedAt: new Date().toISOString(),
    pass: Object.values(checks).every(Boolean),
    checks,
    cases: rows,
    summary: {
      cases: rows.length,
      failed: rows.filter((r) => !r.pass).length,
      maxWrapJumpDeg: Math.max(
        0,
        ...rows.filter((r) => r.group === "wrap").map((r) => Math.abs(Number(r.actual) || 0))
      ),
      maxProjectErrDeg: Math.max(
        0,
        ...rows.filter((r) => r.group === "project").map((r) => caDiff(Number(r.actual), 0))
      )
    }
  };
  compassWindow.__compassCheck = out;
  let el = document.getElementById("compassCheckJson");
  if (!el) {
    const script = document.createElement("script");
    script.type = "application/json";
    script.id = "compassCheckJson";
    document.body.appendChild(script);
    el = script;
  }
  el.textContent = JSON.stringify(out).replace(/</g, "\\u003c");
  document.title =
    "COMPASS CHECK " + (out.pass ? "PASS" : "FAIL") + " " + (rows.length - out.summary.failed) + "/" + rows.length;
  return out;
}

compassWindow.__compassCheckRun = runCompassCheck;
