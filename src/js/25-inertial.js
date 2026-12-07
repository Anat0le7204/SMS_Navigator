/* ============================== 惯性 / PDR（M0–M2） ============================== */
// 只做传感器→步态→航向→航位推算→投影吸附；误差预算与导航 UI 在 26-checkpoint.js。
const PDR_CALIB_KEY = "szzx.pdr.calib";
const PDR_REC_PREFIX = "szzx.pdr.rec.";
const PDR_CELL_M = 2;                 // 2 m 网格，对应规划书 3.6
const PDR_CELL = PDR_CELL_M * UNIT;
const PDR_D2R = Math.PI / 180;
const PDR_R2D = 180 / Math.PI;
const pdrIndexCache = new Map();
const pdrStepSubs = new Set();        // 每提交一步通知 26-checkpoint，不轮询
let pdrDidInit = false, pdrSensorOn = false, pdrLastAbsolute = 0, pdrPanelEl = null;
let pdrLiveTimer = 0;
const pdrRec = {active: false, label: "A1", lines: [], firstT: null, latestOri: null, jsonl: "", sampleCount: 0};

function pdrScreenAngle(){
  return screen.orientation && typeof screen.orientation.angle === "number"
    ? screen.orientation.angle
    : (typeof window.orientation === "number" ? window.orientation : 0);
}
function pdrTime(s){
  const st = state.inertial;
  if(st.t0 == null) st.t0 = s.t || 0;
  return Math.max(0, (s.t || 0) - st.t0);
}
function pdrLoadCalib(){
  try{ const raw = localStorage.getItem(PDR_CALIB_KEY); return raw ? JSON.parse(raw) : null; }catch(_){ return null; }
}
function pdrSaveCalib(c){ try{ localStorage.setItem(PDR_CALIB_KEY, JSON.stringify(c)); }catch(_){} }

function pdrCalibStart(){
  const st = state.inertial;
  st.calibRun = {steps: st.steps, distance: st.distance};
  return st.calibRun;
}
function pdrCalibFinish(actualMeters){
  const st = state.inertial, run = st.calibRun;
  if(!run || !(actualMeters > 1)) return null;
  const est = st.distance - run.distance;
  if(!(est > 1)) return null;
  const prev = st.calib || {scale: 1, alpha: 0.06};
  const c = {
    scale: clamp((prev.scale || 1) * clamp(actualMeters / est, 0.55, 1.8), 0.5, 1.9),
    alpha: 0.05, at: Date.now(), source: "20m-corridor", distance: actualMeters, estimated: est
  };
  st.calib = c; st.calibRun = null; pdrSaveCalib(c);
  st.alpha = c.alpha;
  return c;
}
/* 姿态与航向融合 */
const PDR_REST_MAG_GAIN = 4;       // 静止/原地转身时磁航向的收敛增益（1/s）
const PDR_WALK_MAG_GAIN = 0.03;    // 行走时保留原互补滤波增益，避免改变已验收轨迹
const PDR_SPIN_RATE = 55;          // 持续转角的偏航角速度阈值（°/s）
const PDR_SPIN_MS = 650;           // 超过阈值多久判定为原地转身
const PDR_SPIN_EXIT_RATE = 15;     // 退出原地转身判定的角速度
const PDR_SPIN_EXIT_MS = 300;

function pdrResting(st, t){
  return !st.lastStepSampleT || t - st.lastStepSampleT > 700;
}
// W3C：R=Rz(alpha)·Rx(beta)·Ry(gamma)，设备系→世界系；世界竖直轴在设备系为 Rᵀ·[0,0,1]。
function pdrWorldUpInDevice(){
  const a = state.inertial.attitude;
  const b = (a.beta || 0) * PDR_D2R, g = (a.gamma || 0) * PDR_D2R;
  return [-Math.sin(g) * Math.cos(b), Math.sin(b), Math.cos(g) * Math.cos(b)];
}
function pdrRawYawRate(){
  const st = state.inertial, rr = st.rotationRate || {alpha: 0, beta: 0, gamma: 0}, u = pdrWorldUpInDevice();
  const up = (rr.beta || 0) * u[0] + (rr.gamma || 0) * u[1] + (rr.alpha || 0) * u[2];
  return -up;
}
function pdrYawRate(){
  // 手机陀螺仪有零偏：不扣除时，每转一圈都会把“零偏×转圈时长”累积进航向，
  // 表现为转完一圈回到原方向却差几度，多转几圈继续累加。静止时缓慢估计并扣除。
  return pdrRawYawRate() - (state.inertial.gyroBias || 0);
}
function pdrMagHeading(s){
  const o = s && s.deviceorientation;
  if(!o) return null;
  if(typeof o.compassAccuracy === "number" && o.compassAccuracy < 0) return null;
  if(typeof o.compassHeading === "number" && isFinite(o.compassHeading)) return norm360(o.compassHeading);
  if(typeof o.webkitCompassHeading === "number" && isFinite(o.webkitCompassHeading) && o.webkitCompassHeading >= 0) return norm360(o.webkitCompassHeading);
  if(!o.absolute || typeof o.alpha !== "number" || !isFinite(o.alpha)) return null;
  return norm360(360 - o.alpha + pdrScreenAngle());
}
function pdrUpdateAttitude(s){
  const st = state.inertial, o = s.deviceorientation;
  if(o){
    if(typeof o.alpha === "number" && isFinite(o.alpha)) st.attitude.alpha = o.alpha;
    if(typeof o.beta === "number" && isFinite(o.beta)) st.attitude.beta = o.beta;
    if(typeof o.gamma === "number" && isFinite(o.gamma)) st.attitude.gamma = o.gamma;
    st.attitude.absolute = o.absolute === true;
    st.attitude.accuracy = (typeof o.compassAccuracy === "number" && isFinite(o.compassAccuracy)) ? o.compassAccuracy : null;
  }
  st.attitude.screenAngle = s.screen && typeof s.screen.angle === "number" ? s.screen.angle : pdrScreenAngle();
  st.rotationRate = s.rotationRate || {alpha: 0, beta: 0, gamma: 0};
}
function pdrMagQuality(hMag, t, accuracy, yawRate){
  const st = state.inertial;
  if(hMag == null) return 0;
  let q = st.attitude.absolute ? 1 : 0.55;
  if(accuracy != null){
    if(accuracy < 0) return 0;                 // iOS 明确说这次读数无效
    q *= clamp(1 - accuracy / 90, 0.2, 1);     // ±15° 约 0.83
  }
  const hist = st.det.magHist;
  // 磁跳变：单帧磁航向变化与陀螺预期不符（>30°）时，先压低质量并保持 3 s。
  // 电梯/门框/钢结构的持续偏移不会在第一步就把航向拖走，期间确认策略会降级。
  const prev = hist.length ? hist[hist.length - 1] : null;
  if(prev){
    const span = Math.max(0.001, (t - prev[0]) / 1000);
    const jump = Math.abs(norm180(norm180(hMag - prev[1]) - (yawRate || 0) * span));
    if(jump > 30) st.magAnomalyAt = t;
  }
  hist.push([t, hMag]);
  while(hist.length && t - hist[0][0] > 1500) hist.shift();
  if(st.magAnomalyAt && t - st.magAnomalyAt < 3000) q = Math.min(q, 0.01);
  if(hist.length > 4){
    // 先用窗口首尾估计一致转动速度并扣除，再算残差离散度。
    // 否则“原地转一圈”本身会被当成磁噪声，磁修正被降到接近零，转完只能靠陀螺，
    // 零偏就无法在圈末拉回来（每圈累积几度）。
    const first = hist[0], last = hist[hist.length - 1];
    const span = Math.max(0.001, (last[0] - first[0]) / 1000);
    const rate = norm180(last[1] - first[1]) / span;
    let sx = 0, sy = 0;
    for(const [tt, h] of hist){
      const hd = (h - rate * (tt - first[0]) / 1000) * PDR_D2R;
      sx += Math.sin(hd); sy += Math.cos(hd);
    }
    const R = Math.hypot(sx, sy) / hist.length;
    const std = Math.sqrt(Math.max(0, -2 * Math.log(Math.max(R, 1e-6)))) * PDR_R2D;
    q *= clamp(1 - std / 45, 0.12, 1);
  }
  q *= clamp(1 - (st.lastMagErr || 0) / 90, 0.1, 1);
  return clamp(q, 0, 1);
}
function pdrUpdateHeading(s, t){
  const st = state.inertial;
  const dt = st.lastHeadingT ? clamp((t - st.lastHeadingT) / 1000, 0.001, 0.1) : 0;
  st.lastHeadingT = t;
  const hMag = pdrMagHeading(s), rawYaw = pdrRawYawRate(), resting = pdrResting(st, t);
  const acc = s.deviceorientation ? s.deviceorientation.compassAccuracy : null;
  // 只在明显静止且几乎不转时估计零偏；转身期间不更新，避免把真实转动当零偏扣掉。
  if(resting && Math.abs(rawYaw) < 1.5){
    st.gyroBias = clamp((st.gyroBias || 0) * 0.96 + rawYaw * 0.04, -5, 5);
  }
  const yawRate = rawYaw - (st.gyroBias || 0);
  if(!st.initHeading){
    st.heading = hMag != null ? hMag : (state.compass.heading || 0);
    st.headingSrc = hMag != null ? "mag" : "gyro";
    st.quality = hMag != null ? 0.7 : 0;
    st.initHeading = true;
    st.headingReliable = true;
    if(st.ownsHeading) pdrApplyFusedHeading();
    return;
  }
  const hGyro = norm360(st.heading + yawRate * dt), q = pdrMagQuality(hMag, t, acc, yawRate);
  let h = hGyro;
  if(hMag != null && q > 0.01){
    const err = norm180(hMag - hGyro);
    st.lastMagErr = (st.lastMagErr || 0) * 0.9 + Math.abs(err) * 0.1;
    // 静止/原地转身时磁航向是唯一的绝对基准，必须跟得上；行走时保持原 0.03 增益，
    // 不推翻已验收的轨迹。磁质量差时 q 自然把增益压下去。
    let K = (resting ? PDR_REST_MAG_GAIN : PDR_WALK_MAG_GAIN) * q;
    if(resting && Math.abs(err) < 1.2) K *= 0.1;     // 小残差死区：站立时不让传感器噪声抖地图
    if(!resting && Math.abs(err) > 45) K *= 0.12;   // 行走中疑似磁跳变：短时只信陀螺
    const corr = clamp(K * dt * err, -18, 18);      // 单帧修正限幅，防磁跳变瞬移
    h = norm360(hGyro + corr);
    st.headingSrc = q > 0.35 ? "fused" : "gyro";
  } else st.headingSrc = "gyro";
  st.heading = h; st.quality = q;
  st.magAccuracy = (typeof acc === "number" && isFinite(acc)) ? acc : null;
  // 航向不可靠：iOS 明确无效，或磁质量持续过低。此时确认策略必须降级为手动/强制确认。
  const bad = (acc != null && acc < 0) || hMag == null || (hMag != null && q < 0.25);
  if(bad){ if(!st.lowQSince) st.lowQSince = t; }
  else st.lowQSince = 0;
  st.headingReliable = !(st.lowQSince && t - st.lowQSince > 1500);
  if(st.ownsHeading) pdrApplyFusedHeading();
}
function pdrApplyFusedHeading(){
  const st = state.inertial, c = state.compass;
  c.heading = st.heading; c.hasSignal = true; c.lastEvent = Date.now();
  emitHeading(st.heading);
  if(state.nav.active && c.enabled) startCompassTick();
}

function pdrTravelHeading(st){
  st = st || state.inertial;
  return norm360(st.heading + (st.offset || 0) + (st.headingBias || 0));
}
/* 去重力与步态检测 */
function pdrStepSample(s, t){
  const st = state.inertial, d = st.det, raw = s.accelerationIncludingGravity;
  if(!raw || typeof raw.x !== "number") return;
  // 原地转圈时手臂的周期性上下摆动会被误当成步态：持续高偏航角速度时先进入
  // “转身保护”，不启动计步；真正边走边转不会连续 0.65 s 超过 55°/s。
  const yawAbs = Math.abs(pdrYawRate());
  const sdt = d.lastT ? clamp((t - d.lastT) / 1000, 0.001, 0.2) : 0.02;
  d.lastT = t;
  if(yawAbs >= PDR_SPIN_RATE) d.spinMs = (d.spinMs || 0) + sdt * 1000;
  else if(yawAbs <= PDR_SPIN_EXIT_RATE) d.spinMs = Math.max(0, (d.spinMs || 0) - sdt * 2000);
  if(!d.spinning && d.spinMs >= PDR_SPIN_MS){
    d.spinning = true; d.pending = []; d.peak = null;
  }
  if(d.spinning && yawAbs <= PDR_SPIN_EXIT_RATE){
    d.spinExitMs = (d.spinExitMs || 0) + sdt * 1000;
    if(d.spinExitMs >= PDR_SPIN_EXIT_MS){ d.spinning = false; d.spinMs = 0; d.spinExitMs = 0; }
  } else d.spinExitMs = 0;
  if(!d.gravity) d.gravity = {x: raw.x, y: raw.y, z: raw.z};
  else {
    d.gravity.x += 0.05 * (raw.x - d.gravity.x);
    d.gravity.y += 0.05 * (raw.y - d.gravity.y);
    d.gravity.z += 0.05 * (raw.z - d.gravity.z);
  }
  const lin = {x: raw.x - d.gravity.x, y: raw.y - d.gravity.y, z: raw.z - d.gravity.z};
  const u = pdrWorldUpInDevice();
  const aV = lin.x * u[0] + lin.y * u[1] + lin.z * u[2];
  const dev = Math.hypot(raw.x, raw.y, raw.z) - 9.81;
  d.motionVar = d.motionVar * 0.98 + dev * dev * 0.02;
  d.buf.push({t, aV});
  while(d.buf.length && t - d.buf[0].t > 1500) d.buf.shift();
  const n = d.buf.length;
  if(n < 5) return;
  let sum = 0, sum2 = 0;
  for(const p of d.buf){ sum += p.aV; sum2 += p.aV * p.aV; }
  const mu = sum / n, sigma = Math.sqrt(Math.max(0, sum2 / n - mu * mu));
  const thr = mu + 0.6 * Math.max(sigma, 0.15);
  if(aV > thr){
    if(!d.peak) d.peak = {t, peak: aV, low: aV, armed: false};
    else if(aV > d.peak.peak){ d.peak.t = t; d.peak.peak = aV; }
  }
  if(d.peak){
    if(aV < d.peak.low) d.peak.low = aV;
    if(aV < mu - 0.2 * Math.max(sigma, 0.15)) d.peak.armed = true;
    if(d.peak.armed && aV > d.peak.low + 0.3 && t - d.peak.t > 140){
      const amp = d.peak.peak - d.peak.low, stepT = d.peak.t;
      d.peak = null;
      if(amp > 1.2 && (!d.lastStepAt || stepT - d.lastStepAt >= 250)) pdrCommitStep(stepT, amp);
    }
  }
  if(d.walking && t - d.lastStepAt > 2000 && d.motionVar < 0.05){
    d.walking = false; d.stationary = true; st.speed = 0;
  }
}
function pdrCommitStep(t, amp){
  const st = state.inertial, d = st.det;
  // 原地转身保护：持续高偏航角速度时，不把转身摆动记为步态。
  // 真机上“先走路、立刻原地转圈”也会命中；正常转弯（<55°/s 或持续时间短）不受影响。
  if(d.spinning) return;
  let freq = d.freq;
  if(d.lastStepAt){
    const gap = (t - d.lastStepAt) / 1000;
    if(gap > 0.25 && gap < 2){
      const f = 1 / gap;
      freq = freq ? freq * 0.7 + f * 0.3 : f;
    }
  }
  d.lastStepAt = t; d.freq = freq; d.stationary = false;
  const step = {t, amp, freq, heading: pdrTravelHeading(st)};
  if(!d.walking){
    d.pending.push(step);
    if(d.pending.length >= 3){
      d.walking = true;
      for(const p of d.pending) pdrApplyStep(p);
      d.pending = [];
    }
  } else pdrApplyStep(step);
}
function pdrApplyStep(step){
  const st = state.inertial, t0 = performance.now(), prev = st.lastStepAt;
  const dt = prev ? clamp((step.t - prev) / 1000, 0.25, 1.5) : (step.freq ? 1 / step.freq : 0.55);
  const v = st.speed > 0 ? st.speed : 1.2;
  const K = clamp(0.68 - 0.37 * v + 0.15 * v * v, 0.3, 0.9);
  let L = K * Math.pow(Math.max(1.2, step.amp), 0.25);
  if(st.calib && st.calib.scale) L *= st.calib.scale;
  else if(st.height) L *= clamp(st.height / 170, 0.85, 1.15);   // 未校准时只做身高微调
  L = clamp(L, 0.35, 1.1);
  const h = pdrTravelHeading(st);
  st.pos.x += L * Math.sin(h * PDR_D2R) * UNIT;
  st.pos.y += -L * Math.cos(h * PDR_D2R) * UNIT;
  st.steps++; st.distance += L; st.lastStepAt = step.t; st.lastStepSampleT = step.t; st.lastStepWallAt = Date.now();
  st.speed = st.speed > 0 ? st.speed * 0.7 + (L / dt) * 0.3 : L / dt;
  st.det.amp = step.amp;
  if(st.detected) st.detected.push(step.t);
  if(st.anchor) pdrMatchStep(h);
  if(st.path) st.path.push([st.pos.x, st.pos.y]);
  st.stepMs.push(performance.now() - t0);
  if(st.stepMs.length > 600) st.stepMs.shift();
  for(const cb of pdrStepSubs){ try{ cb(st, step); }catch(_){ } }
}
function onPdrStep(cb){
  pdrStepSubs.add(cb);
  return () => pdrStepSubs.delete(cb);
}

/* 2 m 网格与投影吸附（3.6 A） */
function pdrEdgeIndex(floorId){
  if(pdrIndexCache.has(floorId)) return pdrIndexCache.get(floorId);
  const fi = FLOOR_INDEX.get(floorId), idx = {cells: new Map(), list: []};
  if(fi == null) return idx;
  for(let ei = 0; ei < EDGES.length; ei++){
    const [a, b, , kind] = EDGES[ei];
    if(kind !== 0) continue;                       // 只索引可步行边
    const na = NODES[a], nb = NODES[b];
    if(na[2] !== fi || nb[2] !== fi) continue;
    const ax = na[0], ay = na[1], bx = nb[0], by = nb[1];
    const dx = bx - ax, dy = by - ay, len = Math.hypot(dx, dy);
    if(len < 1) continue;
    const e = {ei, ax, ay, bx, by, dx, dy, len, heading: norm360(Math.atan2(dx, -dy) * PDR_R2D)};
    idx.list.push(e);
    const pad = 3 * UNIT;                          // 3 m 缓冲，覆盖查询半径
    const x0 = Math.floor((Math.min(ax, bx) - pad) / PDR_CELL), x1 = Math.floor((Math.max(ax, bx) + pad) / PDR_CELL);
    const y0 = Math.floor((Math.min(ay, by) - pad) / PDR_CELL), y1 = Math.floor((Math.max(ay, by) + pad) / PDR_CELL);
    for(let cx = x0; cx <= x1; cx++) for(let cy = y0; cy <= y1; cy++){
      const key = cx + "," + cy;
      let arr = idx.cells.get(key);
      if(!arr){ arr = []; idx.cells.set(key, arr); }
      arr.push(e);
    }
  }
  pdrIndexCache.set(floorId, idx);
  return idx;
}
function pdrNearestEdge(idx, x, y, heading){
  const cx = Math.floor(x / PDR_CELL), cy = Math.floor(y / PDR_CELL), seen = new Set();
  let best = null;
  for(let ring = 0; ring <= 5; ring++){
    for(let ix = -ring; ix <= ring; ix++) for(let iy = -ring; iy <= ring; iy++){
      if(Math.max(Math.abs(ix), Math.abs(iy)) !== ring) continue;
      const arr = idx.cells.get((cx + ix) + "," + (cy + iy));
      if(!arr) continue;
      for(const e of arr){
        if(seen.has(e.ei)) continue;
        seen.add(e.ei);
        const t = clamp(((x - e.ax) * e.dx + (y - e.ay) * e.dy) / (e.len * e.len), 0, 1);
        const qx = e.ax + e.dx * t, qy = e.ay + e.dy * t;
        const dM = Math.hypot(x - qx, y - qy) / UNIT;
        let dh = norm180(heading - e.heading);
        const other = norm180(dh + 180);
        if(Math.abs(other) < Math.abs(dh)) dh = other;
        const score = dM + (Math.abs(dh) / 90) * 1.6;
        if(!best || score < best.score) best = {edge: e, qx, qy, dM, dh, score};
      }
    }
  }
  return best;
}
function pdrMatchStep(heading){
  const st = state.inertial, best = pdrNearestEdge(pdrEdgeIndex(st.floor), st.pos.x, st.pos.y, heading);
  if(!best){
    st.lostSteps++;
    st.lastMatch = {d: Infinity, dh: 180, tier: 3, lostSteps: st.lostSteps};
    if(!st.lost && st.lostSteps >= 3) pdrMarkLost();
    return;
  }
  const d = best.dM, adh = Math.abs(best.dh);
  let tier = 3;
  if(d <= 1.2) tier = 0;
  else if(d <= 3 && adh <= 45) tier = 1;
  else if(d <= 6) tier = 2;
  st.lastMatch = {d: +d.toFixed(2), dh: +best.dh.toFixed(1), tier, edge: best.edge.ei, lostSteps: st.lostSteps};
  if(!st.lost){
    if(tier === 1){
      st.pos.x += (best.qx - st.pos.x) * 0.35;
      st.pos.y += (best.qy - st.pos.y) * 0.35;
    } else if(tier === 2 && adh <= 60){
      let eh = best.edge.heading;
      if(Math.abs(norm180(heading - eh)) > 90) eh = norm360(eh + 180);
      st.headingBias = clamp(st.headingBias + 0.3 * norm180(eh - heading), -25, 25);
    }
  }
  if(tier >= 3 || adh > 60){
    st.lostSteps++;
    if(!st.lost && st.lostSteps >= 3) pdrMarkLost();
  } else st.lostSteps = 0;
  const along = Math.hypot(st.sigma0, st.alpha * st.distance);
  st.sigma = clamp(along + Math.max(0, d - 1.2) * 0.35 + (st.lostSteps || 0) * 0.35, 0.8, 15);
  st.confidence = st.lost ? 0 : clamp(1 - (st.sigma - 1) / 8, 0, 1);
}
function pdrMarkLost(){
  const st = state.inertial;
  st.lost = true; st.state = "lost"; st.confidence = 0; st.lostAtStep = st.steps;
}

/* 锚点 / 重定位 / 粒子滤波接口 */
function pdrAnchor(x, y, floor){
  const st = state.inertial, fid = floor || state.floor;
  st.anchor = {x, y, floor: fid}; st.floor = fid; st.pos = {x, y}; st.path = [[x, y]];
  st.distance = 0; st.steps = 0; st.lost = false; st.lostSteps = 0; st.lostAtStep = 0;
  st.sigma = 2; st.sigma0 = 1; st.confidence = 0.7; st.headingBias = 0;
  st.state = "active"; st.enabled = true; st.ownsHeading = true;
  st.headingReliable = true; st.lowQSince = 0; st.magAnomalyAt = 0;
  if(FLOOR_BY_ID.has(fid) && state.floor !== fid){
    state.floor = fid; renderFloor();
    if(state.route) renderRoute();
    renderRail();
  }
  return st.anchor;
}
function pdrRelocalize(x, y, floor){ return pdrAnchor(x, y, floor); }
function pdrSetParticleFilter(on){
  state.inertial.particles = on ? {enabled: true, count: 0, note: "v1.5 interface"} : null;
  return state.inertial.particles;
}

/* 传感器生命周期与录制 / 回放 */
function pdrSampleFromMotion(e){
  const m = e.accelerationIncludingGravity || e.acceleration;
  if(!m) return null;
  const r = e.rotationRate || {}, o = pdrRec.latestOri || {};
  if(pdrRec.firstT == null) pdrRec.firstT = performance.now();
  return {
    t: performance.now() - pdrRec.firstT,
    accelerationIncludingGravity: {x: m.x || 0, y: m.y || 0, z: m.z || 0},
    rotationRate: {alpha: r.alpha || 0, beta: r.beta || 0, gamma: r.gamma || 0},
    deviceorientation: {
      alpha: typeof o.alpha === "number" ? o.alpha : null,
      beta: typeof o.beta === "number" ? o.beta : null,
      gamma: typeof o.gamma === "number" ? o.gamma : null,
      absolute: !!o.absolute,
      compassHeading: typeof o.compassHeading === "number" ? o.compassHeading : null,
      compassAccuracy: typeof o.compassAccuracy === "number" ? o.compassAccuracy : null,
      webkitCompassHeading: typeof o.webkitCompassHeading === "number" ? o.webkitCompassHeading : null
    },
    screen: {angle: pdrScreenAngle()}
  };
}
function pdrOnMotion(e){
  const s = pdrSampleFromMotion(e);
  if(!s) return;
  if(pdrRec.active){ pdrRec.lines.push(s); pdrRec.sampleCount++; }
  const st = state.inertial;
  if(st.mode === "live" && st.state !== "active" && st.state !== "lost") st.state = "active";
  pdrIngestSample(s);
}
function pdrOnOrientation(e){
  if(e.type === "deviceorientationabsolute") pdrLastAbsolute = Date.now();
  else if(e.webkitCompassHeading == null && Date.now() - pdrLastAbsolute < 1200) return;
  const absolute = e.type === "deviceorientationabsolute" || e.absolute === true;
  pdrRec.latestOri = {
    alpha: typeof e.alpha === "number" ? e.alpha : null,
    beta: typeof e.beta === "number" ? e.beta : null,
    gamma: typeof e.gamma === "number" ? e.gamma : null,
    absolute, compassHeading: readHeading(e, absolute), compassAccuracy: magAccuracy(e),
    webkitCompassHeading: typeof e.webkitCompassHeading === "number" ? e.webkitCompassHeading : null
  };
}
function pdrSensorStart(){
  if(pdrSensorOn) return;
  pdrSensorOn = true; pdrLastAbsolute = 0;
  window.addEventListener("devicemotion", pdrOnMotion, true);
  window.addEventListener("deviceorientationabsolute", pdrOnOrientation, true);
  window.addEventListener("deviceorientation", pdrOnOrientation, true);
}
function pdrSensorStop(){
  if(!pdrSensorOn) return;
  pdrSensorOn = false;
  window.removeEventListener("devicemotion", pdrOnMotion, true);
  window.removeEventListener("deviceorientationabsolute", pdrOnOrientation, true);
  window.removeEventListener("deviceorientation", pdrOnOrientation, true);
}
/* ============================== 导航生命周期 ==============================
   正常浏览页面不监听运动传感器；只有开始导航且用户开启惯性定位时才启动。
   iOS 的 requestPermission 必须发生在用户手势内，因此 pdrNavStart 由点击同步调用。 */
async function pdrLiveStart(opts){
  const st = state.inertial;
  if(st.mode === "sim" || st.mode === "replay" || st.mode === "e2e") return false;
  if(typeof DeviceMotionEvent === "undefined"){
    st.state = "unsupported"; st.enabled = false; st.reason = "当前设备不支持运动传感器";
    pdrRefreshSettings(); return false;
  }
  const perm = await pdrRequestPermissions();
  if(perm.motion !== "granted"){
    st.state = "denied"; st.enabled = false; st.reason = "运动权限未授予";
    pdrRefreshSettings(); toast("未获得运动权限，惯性定位不可用"); return false;
  }
  pdrResetRuntime("live", true);
  st.offset = st.pref ? st.pref.offset || 0 : 0;
  st.height = st.pref ? st.pref.height || 170 : 170;
  const a = (opts && opts.anchor) || pdrDefaultAnchor();
  pdrAnchor(a.x, a.y, a.floor || state.floor);
  st.sigma = 2; st.sigma0 = 2; st.confidence = 0.7;
  if(typeof cpOnNavStart === "function") cpOnNavStart();
  pdrSensorStart();
  clearTimeout(pdrLiveTimer);
  // 桌面浏览器有 API 但没有传感器：只收到 1 个空事件时也要明确降级。
  // 真机即使站着不动也会持续采样（20–60 Hz），所以用“样本数”而不是“步数”判断。
  pdrLiveTimer = setTimeout(()=>{
    if(st.mode === "live" && st.samples < 5 && !pdrRec.active){
      st.state = "unsupported"; st.reason = "未收到运动传感器数据（桌面或权限受限）";
      st.enabled = false; pdrSensorStop(); pdrRefreshSettings();
      if(typeof cpUpdateUi === "function") cpUpdateUi();
      toast("当前设备没有可用的运动传感器，导航继续但无位置点");
    }
  }, 4000);
  pdrRefreshSettings();
  return true;
}
function pdrLiveStop(){
  clearTimeout(pdrLiveTimer);
  pdrSensorStop();
  const st = state.inertial;
  st.state = "off"; st.enabled = false; st.ownsHeading = false;
  st.pausedBy = ""; st.mode = "off";
  if(typeof cpOnNavExit === "function") cpOnNavExit();
  pdrRefreshSettings();
}
function pdrLivePause(reason){
  const st = state.inertial;
  if(st.mode !== "live" || !st.enabled || !pdrSensorOn) return;
  pdrSensorStop();
  st.state = "paused"; st.pausedBy = reason || "hidden";
  if(typeof cpUpdateUi === "function") cpUpdateUi();
  pdrRefreshSettings();
}
function pdrLiveResume(){
  const st = state.inertial;
  if(st.mode !== "live" || st.state !== "paused" || !state.nav.active) return;
  // 回前台后清空步态窗口，避免把后台期间的时间差当成一步
  st.det.buf = []; st.det.peak = null; st.det.pending = [];
  st.det.lastStepAt = 0; st.lastHeadingT = 0;
  pdrSensorStart();
  st.state = "active"; st.pausedBy = "";
  pdrRefreshSettings();
}
async function pdrRequestPermissions(){
  const out = {motion: "granted", orientation: "granted"};
  try{
    if(typeof DeviceMotionEvent !== "undefined" && typeof DeviceMotionEvent.requestPermission === "function") out.motion = await DeviceMotionEvent.requestPermission();
  }catch(_){ out.motion = "denied"; }
  try{
    if(typeof DeviceOrientationEvent !== "undefined" && typeof DeviceOrientationEvent.requestPermission === "function") out.orientation = await DeviceOrientationEvent.requestPermission();
  }catch(_){ out.orientation = "denied"; }
  return out;
}
function pdrIngestSample(s){
  if(!s || s.type === "meta") return;
  const st = state.inertial, t = pdrTime(s);
  st.samples++; st.lastSampleAt = t;
  pdrUpdateAttitude(s); pdrUpdateHeading(s, t); pdrStepSample(s, t);
}
function pdrPlaySamples(samples, speed, done){
  const clean = samples.filter(s => s && s.type !== "meta");
  if(!(speed > 0)){ for(const s of clean) pdrIngestSample(s); done(); return; }
  const t0 = performance.now(), base = clean.length ? (clean[0].t || 0) : 0;
  let i = 0;
  const tick = () => {
    const elapsed = (performance.now() - t0) * speed;
    while(i < clean.length && (clean[i].t || 0) - base <= elapsed) pdrIngestSample(clean[i++]);
    if(i < clean.length) requestAnimationFrame(tick); else done();
  };
  requestAnimationFrame(tick);
}
function pdrResetRuntime(mode, active){
  const st = state.inertial, calib = st.calib, height = st.height, offset = st.offset;
  st.state = active === false ? "off" : "active"; st.enabled = active !== false; st.mode = mode || "off";
  st.heading = 0; st.headingSrc = "mag"; st.headingBias = 0; st.ownsHeading = false; st.quality = 0;
  st.gyroBias = 0; st.headingReliable = true; st.lowQSince = 0; st.magAccuracy = null; st.magAnomalyAt = 0;
  st.pos = {x: 0, y: 0}; st.anchor = null; st.sigma = 2; st.sigma0 = 1;
  st.alpha = calib ? calib.alpha || 0.05 : 0.06;
  st.steps = 0; st.distance = 0; st.speed = 0; st.lastStepAt = 0; st.lastStepSampleT = 0; st.lastStepWallAt = 0;
  st.lost = false; st.lostSteps = 0; st.lostAtStep = 0; st.confidence = 1; st.lastMatch = null;
  st.samples = 0; st.t0 = null; st.lastSampleAt = 0; st.initHeading = false; st.lastHeadingT = 0;
  st.rotationRate = null; st.lastMagErr = 0; st.stepMs = []; st.detected = []; st.path = []; st.calibRun = null;
  st.calib = calib; st.height = height || 170; st.offset = offset || 0; st.pausedBy = ""; st.reason = "";
  st.attitude = {alpha: 0, beta: 0, gamma: 0, absolute: false, accuracy: null, screenAngle: 0};
  st.det = {walking: false, pending: [], buf: [], peak: null, lastStepAt: 0, lastT: 0, freq: 0, amp: 0, stationary: false, gravity: null, magHist: [], motionVar: 0, spinMs: 0, spinning: false, spinExitMs: 0};
  state.compass.heading = 0;
}

/* 合成轨迹（?pdr=sim），取自 L2 教学楼真实路网 */
function pdrSimDefs(){
  return {
    straight: {name: "straight", label: "直线 100 m", floor: "L2", points: [[3200, 4249.3], [4200, 4249.3]]},
    l: {name: "l", label: "L 形 66 m", floor: "L2", points: [[4100, 4249.3], [4358.2, 4249.3], [4358.2, 3849.3]]},
    loop: {name: "loop", label: "闭环 117 m", floor: "L2", points: [[4777, 4676], [4622, 4674], [4620, 4366], [4617, 4249], [4672, 4249], [4727, 4249], [4777, 4249], [4777, 4556], [4777, 4676]]},
    lost: {name: "lost", label: "偏航/越界 30 m", floor: "L2", points: [[5040, 4249.3], [5040, 3949.3]]}
  };
}
function pdrRng(seed){
  let s = seed >>> 0;
  return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
}
function pdrBuildSimSamples(def, seed){
  const pts = def.points.map(p => [p[0], p[1]]), segs = [];
  let total = 0;
  for(let i = 1; i < pts.length; i++){
    const x0 = pts[i - 1][0], y0 = pts[i - 1][1], x1 = pts[i][0], y1 = pts[i][1];
    const dx = x1 - x0, dy = y1 - y0, len = Math.hypot(dx, dy) / UNIT;
    if(len < 0.01) continue;
    segs.push({x0, y0, x1, y1, len, s0: total, s1: total + len, heading: norm360(Math.atan2(dx, -dy) * PDR_R2D)});
    total += len;
  }
  const stepLen = 0.68, period = 0.55, speed = stepLen / period;
  const lead = 0.6, tail = 0.7, walkTime = total / speed, duration = lead + walkTime + tail, dt = 0.02;
  const rnd = pdrRng(seed || 1), samples = [], truthSteps = [];
  const pointAt = s => {
    s = clamp(s, 0, total);
    for(const g of segs){
      if(s <= g.s1 || g === segs[segs.length - 1]){
        const u = g.len > 0 ? clamp((s - g.s0) / g.len, 0, 1) : 0;
        return [g.x0 + (g.x1 - g.x0) * u, g.y0 + (g.y1 - g.y0) * u];
      }
    }
    return pts[pts.length - 1];
  };
  const headingAt = s => {
    const half = 0.45;                 // 转角用 0.9 m 平滑，避免航向瞬间跳 90°
    let h = segs.length ? segs[0].heading : 0;
    for(let i = 0; i < segs.length - 1; i++){
      const v = segs[i].s1;
      if(s > v - half && s < v + half){
        const u = (s - (v - half)) / (2 * half), k = u * u * (3 - 2 * u);
        return norm360(h + norm180(segs[i + 1].heading - h) * k);
      }
      if(s >= v) h = segs[i + 1].heading;
    }
    return h;
  };
  let prevHeading = headingAt(0);
  for(let k = 0; k * dt <= duration; k++){
    const t = k * dt, walking = t >= lead && t <= lead + walkTime;
    const s = walking ? clamp(speed * (t - lead), 0, total) : (t > lead + walkTime ? total : 0);
    const hdg = headingAt(s);
    let rate = 0;
    if(t > 0) rate = norm180(hdg - prevHeading) / dt;
    prevHeading = hdg;
    const phase = 2 * Math.PI * (t - lead - 0.25 * period) / period;
    const aV = walking ? 2.55 * Math.cos(phase) + (rnd() - 0.5) * 0.05 : (rnd() - 0.5) * 0.03;
    samples.push({
      t: t * 1000,
      accelerationIncludingGravity: {x: (rnd() - 0.5) * 0.12, y: (rnd() - 0.5) * 0.12, z: 9.81 + aV},
      rotationRate: {alpha: -rate + (rnd() - 0.5) * 0.6, beta: (rnd() - 0.5) * 0.4, gamma: (rnd() - 0.5) * 0.4},
      deviceorientation: {alpha: norm360(360 - hdg), beta: (rnd() - 0.5) * 0.4, gamma: (rnd() - 0.5) * 0.4, absolute: true, compassHeading: norm360(hdg + (rnd() - 0.5) * 0.8)},
      screen: {angle: 0}
    });
  }
  for(let t = lead + 0.25 * period; t <= lead + walkTime + 1e-6; t += period) truthSteps.push(t * 1000);
  return {samples, truthSteps, length: total, end: pts[pts.length - 1], speed, lead, period, pointAt};
}
function pdrMatchSteps(detected, truth, tolMs){
  const a = detected.slice().sort((x, y) => x - y), b = truth.slice().sort((x, y) => x - y);
  let i = 0, j = 0, tp = 0;
  while(i < a.length && j < b.length){
    const d = a[i] - b[j];
    if(Math.abs(d) <= tolMs){ tp++; i++; j++; }
    else if(d < 0) i++; else j++;
  }
  const p = a.length ? tp / a.length : 0, r = b.length ? tp / b.length : 0;
  return {f1: (p + r) ? 2 * p * r / (p + r) : 0};
}
function pdrEvalRun(def, sim){
  const st = state.inertial, f = pdrMatchSteps(st.detected, sim.truthSteps, 300);
  const endErr = Math.hypot(st.pos.x - sim.end[0], st.pos.y - sim.end[1]) / UNIT;
  const ms = st.stepMs.slice().sort((a, b) => a - b);
  const avg = ms.length ? ms.reduce((a, b) => a + b, 0) / ms.length : 0;
  const p95 = ms.length ? ms[Math.min(ms.length - 1, Math.floor(ms.length * 0.95))] : 0;
  return {
    name: def.name, label: def.label, lengthM: +sim.length.toFixed(1), steps: st.detected.length,
    truthSteps: sim.truthSteps.length, f1: +f.f1.toFixed(3),
    endErrorM: +endErr.toFixed(2), avgStepMs: +avg.toFixed(3), p95StepMs: +p95.toFixed(3),
    distanceM: +st.distance.toFixed(1), sigma: +st.sigma.toFixed(2), lost: st.lost,
    lostAtStep: st.lostAtStep, samples: st.samples, speed: +st.speed.toFixed(2)
  };
}
function pdrRunSim(name){
  const def = pdrSimDefs()[name];
  if(!def) return null;
  if(state.floor !== def.floor){
    state.floor = def.floor; renderFloor();
    if(state.route) renderRoute();
    renderRail();
  }
  pdrResetRuntime("sim", true);
  pdrAnchor(def.points[0][0], def.points[0][1], def.floor);
  const sim = pdrBuildSimSamples(def, name === "straight" ? 11 : name === "l" ? 22 : name === "loop" ? 33 : 44);
  for(const s of sim.samples) pdrIngestSample(s);
  const res = pdrEvalRun(def, sim);
  res.truthPath = def.points.map(p => p.slice()); res.estPath = state.inertial.path.slice(); res.floor = def.floor;
  return res;
}
function pdrSimAll(params){
  const trace = params.get("trace"), names = trace ? [trace] : ["straight", "l", "loop"];
  const out = {ready: false, mode: "sim", generatedAt: new Date().toISOString(), runs: {}, checks: {}};
  for(const name of names) if(pdrSimDefs()[name]) out.runs[name] = pdrRunSim(name);
  const R = out.runs;
  if(R.straight){ out.checks.stepF1 = R.straight.f1 >= 0.95; out.checks.straight100m = R.straight.endErrorM <= 5; }
  if(R.l) out.checks.lShape = R.l.endErrorM <= 6;
  if(R.loop) out.checks.loop = !!R.loop;
  if(R.lost) out.checks.lost = R.lost.lost === true;
  const vals = Object.values(R);
  out.stepsF1Min = vals.length ? Math.min(...vals.map(r => r.f1)) : null;
  out.straight100mError = R.straight ? R.straight.endErrorM : null;
  out.lShapeError = R.l ? R.l.endErrorM : null;
  out.loopError = R.loop ? R.loop.endErrorM : null;
  const allMs = vals.map(r => r.avgStepMs);
  out.stepMsAvg = allMs.length ? +(allMs.reduce((a, b) => a + b, 0) / allMs.length).toFixed(3) : null;
  out.ready = true;
  window.__pdrEval = out;
  pdrRenderSim(R, names, trace);
  return out;
}

/* 调试渲染与面板（不改导航 UI 交互） */
function pdrPathD(pts){ return pts.map((p, i) => (i ? "L" : "M") + p[0].toFixed(1) + " " + p[1].toFixed(1)).join(""); }
function pdrRenderSim(runs, names, trace){
  const layer = $("pdrLayer"), colors = {straight: "#2563eb", l: "#16a34a", loop: "#f59e0b", lost: "#dc2626"};
  let svg = "", x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9;
  for(const name of names){
    const r = runs[name];
    if(!r) continue;
    const truth = r.truthPath || [], est = r.estPath || [];
    for(const p of truth.concat(est)){
      x0 = Math.min(x0, p[0]); x1 = Math.max(x1, p[0]); y0 = Math.min(y0, p[1]); y1 = Math.max(y1, p[1]);
    }
    if(truth.length > 1) svg += `<path d="${pdrPathD(truth)}" fill="none" stroke="#94a3b8" stroke-width="2" stroke-dasharray="6 5" vector-effect="non-scaling-stroke" opacity=".8"/>`;
    if(est.length > 1) svg += `<path d="${pdrPathD(est)}" fill="none" stroke="${colors[name] || "#2563eb"}" stroke-width="2.2" stroke-linejoin="round" vector-effect="non-scaling-stroke"/>`;
  }
  if(layer) layer.innerHTML = svg;
  if(x0 < x1) fitBounds([x0 - Math.max(80, (x1 - x0) * 0.08), y0 - Math.max(80, (y1 - y0) * 0.08), x1 + Math.max(80, (x1 - x0) * 0.08), y1 + Math.max(80, (y1 - y0) * 0.08)], 90, 8);
  pdrSimPanel(runs, trace);
}
function pdrPanel(html, pointer){
  if(!pdrPanelEl){
    pdrPanelEl = document.createElement("div");
    pdrPanelEl.id = "pdrPanel";
    pdrPanelEl.style.cssText = "position:fixed;right:12px;bottom:12px;z-index:9998;max-width:min(640px,calc(100vw - 24px));max-height:70vh;overflow:auto;background:rgba(255,255,255,.97);border:1px solid #cbd5e1;border-radius:10px;padding:10px 12px;font:12px/1.45 ui-monospace,SFMono-Regular,Menlo,Consolas,monospace;color:#0f172a;box-shadow:0 8px 24px rgba(15,23,42,.18)";
    document.body.appendChild(pdrPanelEl);
  }
  pdrPanelEl.style.pointerEvents = pointer === false ? "none" : "auto";
  pdrPanelEl.innerHTML = html;
}
function pdrSimPanel(runs, trace){
  const order = trace ? [trace] : ["straight", "l", "loop"];
  let text = "";
  for(const name of order){
    const r = runs[name];
    if(r) text += `${r.label}：步数 ${r.steps}/${r.truthSteps}  F1 ${r.f1.toFixed(3)}  终点 ${r.endErrorM.toFixed(2)} m  单步 ${r.avgStepMs.toFixed(2)} ms  ${r.lost ? "lost" : "ok"}\n`;
  }
  const ev = window.__pdrEval || {}, c = ev.checks || {};
  const verdict = (c.stepF1 === false ? "F1 未达标；" : "") + (c.straight100m === false ? "100 m 未达标；" : "") + (c.lShape === false ? "L 形未达标；" : "") + (c.lost === false ? "未触发 lost；" : "");
  const json = JSON.stringify(ev).replace(/</g, "\\u003c");
  pdrPanel(
    `<b>PDR 合成回放（M0–M2 调试）</b><pre style="margin:6px 0;white-space:pre-wrap">${esc(text)}</pre>` +
    `<div style="color:${verdict ? "#b91c1c" : "#166534"}">${verdict || "合成数据验收通过（真机数据仍需 ?pdr=record 录制）"}</div>` +
    `<div style="color:#475569">window.__pdrEval 已写入。</div>` +
    `<script type="application/json" id="pdrEvalJson">${json}</script>`, false);
}

/* 录制 */
function pdrRecordPanel(msg){
  const label = pdrRec.label || "A1";
  pdrPanel(
    `<b>PDR 传感器录制（M0）</b><div>标签 <b>${esc(label)}</b> · <span id="pdrRecStatus">等待开始</span></div>` +
    `<div style="color:#475569">iOS 需点击授权；结束可下载 JSONL 或回放 ?pdr=replay=${esc(label)}。</div>` +
    `<button id="pdrRecStart">开始录制</button> <button id="pdrRecStop">停止</button> <a id="pdrRecDownload" role="button" href="#">下载 JSONL</a> <button id="pdrRecClear">清空</button>` +
    (msg ? `<div style="color:#b45309">${esc(msg)}</div>` : ""), true);
  const start = $("pdrRecStart"), stop = $("pdrRecStop"), dl = $("pdrRecDownload"), clr = $("pdrRecClear");
  if(start) start.addEventListener("click", () => pdrRecordStart());
  if(stop) stop.addEventListener("click", () => pdrRecordStop());
  if(dl) dl.addEventListener("click", e => { e.preventDefault(); pdrRecordDownload(); });
  if(clr) clr.addEventListener("click", () => {
    pdrRec.lines = []; pdrRec.jsonl = "";
    try{ localStorage.removeItem(PDR_REC_PREFIX + label); }catch(_){}
    pdrRecordPanel();
  });
}
async function pdrRecordStart(){
  if(pdrRec.active) return;
  if(typeof DeviceMotionEvent === "undefined" || !window.addEventListener){ pdrRecordPanel("当前设备不支持 DeviceMotionEvent"); return; }
  const perm = await pdrRequestPermissions();
  if(perm.motion !== "granted"){ pdrRecordPanel("运动权限未授予，无法录制"); return; }
  pdrResetRuntime("record", false);
  pdrRec.active = true; pdrRec.lines = []; pdrRec.firstT = null; pdrRec.jsonl = ""; pdrRec.latestOri = null;
  pdrRec.sampleCount = 0;
  pdrSensorStart(); pdrRecordPanel();
}
/* M4：确认动作与设备信息写入 JSONL；旧回放只需跳过 type=event 行 */
function pdrRecordEvent(kind, extra){
  const st = state.inertial, cp = st.checkpoint || {};
  const ev = Object.assign({
    type: "event", kind, at: new Date().toISOString(),
    t: pdrRec.firstT != null ? +(performance.now() - pdrRec.firstT).toFixed(1) : 0,
    x: +(+st.pos.x).toFixed(1), y: +(+st.pos.y).toFixed(1), floor: st.floor,
    sigma: +(+st.sigma || 0).toFixed(2), sigma0: +(+st.sigma0 || 0).toFixed(2),
    steps: st.steps, s: cp.s != null ? +(+cp.s).toFixed(1) : null,
    confirmCount: cp.confirmCount || 0
  }, extra || {});
  if(pdrRec.active) pdrRec.lines.push(ev);
  return ev;
}
function pdrRecordStop(){
  if(!pdrRec.lines.length && !pdrRec.active) return;
  pdrRec.active = false; pdrSensorStop();
  const st = state.inertial;
  const meta = {type: "meta", label: pdrRec.label, recordedAt: new Date().toISOString(),
    samples: pdrRec.sampleCount, events: pdrRec.lines.filter(s=>s.type === "event").length,
    floor: state.floor, anchor: st.anchor,
    device: {
      ua: navigator.userAgent,
      platform: navigator.platform || "",
      language: navigator.language || "",
      screenAngle: pdrScreenAngle(),
      viewport: {w: window.innerWidth, h: window.innerHeight},
      dpr: window.devicePixelRatio || 1
    }};
  const lines = [JSON.stringify(meta)].concat(pdrRec.lines.map(s => JSON.stringify(s)));
  pdrRec.jsonl = lines.join("\n") + "\n";
  try{ localStorage.setItem(PDR_REC_PREFIX + pdrRec.label, pdrRec.jsonl); }catch(_){}
  pdrRecordPanel(pdrRec.lines.length ? "录制完成，可下载或直接用 ?pdr=replay=" + pdrRec.label + " 回放" : "没有采到数据（桌面通常无运动传感器）");
}
function pdrRecordDownload(){
  if(!pdrRec.jsonl){ pdrRecordStop(); if(!pdrRec.jsonl) return; }
  const url = URL.createObjectURL(new Blob([pdrRec.jsonl], {type: "application/x-ndjson"})), a = document.createElement("a");
  a.href = url; a.download = "pdr-" + pdrRec.label + ".jsonl";
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}

/* 回放 */
function pdrReplaySamples(name){
  let text = null;
  try{ text = localStorage.getItem(PDR_REC_PREFIX + name); }catch(_){}
  let samples = [], meta = null, events = [];
  if(text){
    for(const line of text.split(/\r?\n/)){
      if(!line.trim()) continue;
      try{
        const o = JSON.parse(line);
        if(o.type === "meta") meta = o;
        else if(o.type === "event") events.push(o);
        else samples.push(o);
      }catch(_){}
    }
  }
  let def = null, sim = null;
  if(!samples.length){
    def = pdrSimDefs()[name] || null;
    if(def){ sim = pdrBuildSimSamples(def, 77); samples = sim.samples; }
  }
  return {samples, meta, def, sim, events};
}
function pdrDefaultAnchor(floor){
  const fid = floor || state.floor;
  if(!floor && state.route && state.route.startPoi){ const p = state.route.startPoi; return {x: p.x, y: p.y, floor: p.f}; }
  const fi = FLOOR_INDEX.get(fid);
  let best = null, bd = Infinity;
  for(let i = 0; i < N; i++){
    if(NODES[i][2] !== fi) continue;
    const d = NODES[i][0] * NODES[i][0] + NODES[i][1] * NODES[i][1];
    if(d < bd){ bd = d; best = i; }
  }
  return best == null ? {x: 0, y: 0, floor: fid} : {x: NODES[best][0], y: NODES[best][1], floor: fid};
}
function pdrReplayInit(name, params){
  const rec = pdrReplaySamples(name);
  if(!rec.samples.length){
    pdrPanel(`<b>PDR 回放</b><div style="color:#b91c1c">未找到 ${esc(name)}：先 ?pdr=record&label=${esc(name)} 录制，或用 straight / l / loop。</div>`, false);
    return;
  }
  pdrResetRuntime("replay", true);
  const a = (rec.meta && rec.meta.anchor) || (rec.def && {x: rec.def.points[0][0], y: rec.def.points[0][1], floor: rec.def.floor}) || pdrDefaultAnchor(rec.meta && rec.meta.floor);
  pdrAnchor(a.x, a.y, a.floor || state.floor);
  state.inertial.mode = "replay";
  const speed = parseFloat(params.get("speed") || "0");
  pdrPanel(`<b>PDR 回放：${esc(name)}</b><div style="margin-top:6px" id="pdrReplayStatus">回放中… ${rec.samples.length} 帧</div>`, false);
  pdrPlaySamples(rec.samples, speed, () => {
    const st = state.inertial;
    const out = {ready: true, mode: "replay", name, samples: rec.samples.length, events: rec.events.length, steps: st.detected.length, distanceM: +st.distance.toFixed(1), end: {x: +st.pos.x.toFixed(1), y: +st.pos.y.toFixed(1)}, lost: st.lost, sigma: +st.sigma.toFixed(2), anchor: st.anchor, speed: speed > 0 ? speed : "sync"};
    if(rec.sim) Object.assign(out, pdrEvalRun(rec.def, rec.sim));
    window.__pdrEval = out;
    const layer = $("pdrLayer");
    if(layer && st.path.length > 1) layer.innerHTML = `<path d="${pdrPathD(st.path)}" fill="none" stroke="#2563eb" stroke-width="2.2" vector-effect="non-scaling-stroke"/>`;
    pdrPanel(
      `<b>PDR 回放：${esc(name)}</b><pre style="white-space:pre-wrap">帧 ${out.samples} · 步数 ${out.steps} · 距离 ${out.distanceM} m\n终点 (${out.end.x}, ${out.end.y}) · σ ${out.sigma} m · ${out.lost ? "lost" : "ok"}${out.f1 != null ? "\n步数 F1 " + out.f1.toFixed(3) + " · 终点误差 " + out.endErrorM + " m" : ""}</pre>` +
      `<div style="color:#475569">window.__pdrEval 已写入；真实录制没有真值。</div>`, false);
  });
}

/* 初始化 */
function pdrInit(){
  if(pdrDidInit) return;
  pdrDidInit = true;
  state.inertial.calib = pdrLoadCalib();
  const params = new URLSearchParams(location.search), p = params.get("pdr");
  if(!p) return;
  if(p === "sim"){ pdrSimAll(params); return; }
  if(p === "record"){ pdrRec.label = params.get("label") || "A1"; pdrRecordPanel(); return; }
  if(p === "policy" && typeof cpPolicyInit === "function"){ cpPolicyInit(params); return; }
  if(p === "e2e" && typeof cpE2EInit === "function"){ cpE2EInit(params); return; }
  if(p === "eval" && typeof pdrEvalInit === "function"){ pdrEvalInit(params); return; }
  if(p === "report" && typeof pdrReportInit === "function"){ pdrReportInit(params); return; }
  if(p.indexOf("replay=") === 0 || p === "replay"){
    const name = p.indexOf("replay=") === 0 ? p.slice(7) : (params.get("name") || "");
    if(name) pdrReplayInit(name, params);
    else pdrPanel(`<b>PDR 回放</b><div>用法：?pdr=replay=&lt;name&gt;</div>`, false);
  }
}

window.__pdrEval = null;
window.__pdrAnchor = pdrAnchor;
window.__pdrRelocalize = pdrRelocalize;
window.__pdrCalibStart = pdrCalibStart;
window.__pdrCalibFinish = pdrCalibFinish;
window.__pdrSetParticleFilter = pdrSetParticleFilter;
window.__pdrRecordStart = pdrRecordStart;
window.__pdrRecordStop = pdrRecordStop;
window.__pdrRecordDownload = pdrRecordDownload;
window.__pdrSim = pdrSimAll;
window.__pdrLiveStart = pdrLiveStart;
window.__pdrLiveStop = pdrLiveStop;
window.__pdrLivePause = pdrLivePause;
window.__pdrLiveResume = pdrLiveResume;
window.__pdrStepHook = onPdrStep;
