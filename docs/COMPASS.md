# 指南针与地图朝向

[← 返回 README](../README.md) · [变更记录](CHANGELOG.md)

## 目录

1. [目标行为](#1-目标行为)
2. [方向数据](#2-方向数据)
3. [能力检测与授权](#3-能力检测与授权)
4. [旋转数学](#4-旋转数学)
5. [文字与标记正立](#5-文字与标记正立)
6. [设置开关与提示](#6-设置开关与提示)
7. [调试与存储](#7-调试与存储)
8. [旋转性能](#8-旋转性能)
9. [已知限制](#9-已知限制)

## 1. 目标行为

- 仅**导航模式**旋转地图：规划页始终正北，点击「开始导航」后地图跟随设备朝向。
- 设备支持指南针时，设置中的「陀螺仪方向」开关**默认开启**（除非用户上次手动关闭）；地图旋转使屏幕上方对应设备当前朝向。
- 文字、房间号、起终点和换层标记**保持正立**；路线、房间轮廓随地图旋转。
- 设备不支持时，开关为灰色禁用态；点击会提示原因，不会开启。
- iOS / iPadOS 需要用户手势授权：页面进入待授权状态后，在首次 `touchend` / `click` / `keydown` 手势中自动调用 `DeviceOrientationEvent.requestPermission()`；也可在设置中点击「陀螺仪方向」开关重新授权。不能在页面加载时无交互弹出授权框。
- 旋转逻辑位于 `src/js/15-compass.ts`，设置界面位于 `src/ui/SettingsPanel.vue`，UI 状态通过 `src/ui/bridge.ts` 的 `compass` 切片同步。

## 2. 方向数据

| 平台 | 事件 | 取值 |
|---|---|---|
| Android Chrome | `deviceorientationabsolute` | `heading = 360 - alpha + screen.orientation.angle` |
| iOS Safari | `deviceorientation` | `event.webkitCompassHeading + screen.orientation.angle`（webkit 值相对设备物理顶端；`webkitCompassAccuracy < 0` 时丢弃） |
| 其他浏览器 | `deviceorientation`（`absolute === true`） | 同 alpha 公式 |

- 更新频率约 20–60 Hz；用最短角 EMA（系数 0.22）平滑，并用 `requestAnimationFrame` 缓动地图旋转。
- 同时监听绝对 / 相对事件；绝对事件到达后 1.2 s 内忽略相对事件，避免重复抖动。
- `screen.orientation.angle` 用于横竖屏补偿（不支持 `screen.orientation` 时回退 `window.orientation`）；iOS 的 `webkitCompassHeading` 也必须叠加，因为它相对设备物理顶端而不是屏幕顶端。
- 只保留有效值：`webkitCompassHeading >= 0` 且 `webkitCompassAccuracy >= 0`，alpha 必须是有限数字且事件为 absolute。

## 3. 能力检测与授权

不能只看 `DeviceOrientationEvent` 是否存在（桌面浏览器常有构造函数但没有传感器）。检测流程：

1. 调试参数优先：`sim` / `check` / `unsupported` / `prompt` / `denied` 直接设置对应状态，不启动真实传感器探测。
2. 页面不是安全上下文（`window.isSecureContext === false`），或浏览器没有 `DeviceOrientationEvent` → `unsupported`，提示需要 HTTPS 或 localhost / 当前设备不支持。
3. 存在 `DeviceOrientationEvent.requestPermission`（iOS 等）→ `prompt`，开关显示「需要授权，点击开关」；监听用户首次 `touchend` / `click` / `keydown` 自动请求权限。
   - 必须使用 `touchend` / `click`，不能用 `pointerdown`：触摸时 `pointerdown` 早于 `pointerup`，此时尚未产生 transient activation，iOS 会以 `NotAllowedError` 拒绝请求，表现为弹不出授权框。
   - 如果用户明确关闭过指南针（本地偏好 `"0"`），不再自动弹授权。
   - 点击设置里的开关本身（`[data-compass-toggle]`）时由开关触发授权，自动手势监听不重复请求。
   - 请求被系统以 `NotAllowedError` 拒绝时回到 `prompt` 并重新监听下一次点击，不写入「已关闭」偏好；只有系统真正返回 `denied` 才记为拒绝并保存关闭偏好。
4. 其余情况进入 `checking`，监听 1.8 s：
   - 收到有效 heading → `supported`，按本地偏好决定开关（缺省开启，`"0"` 关闭）；
   - 超时没有任何有效事件 → `unsupported`，提示当前设备没有可用的方向传感器。

生命周期状态：`checking` / `prompt` / `supported` / `unsupported` / `denied`。`compassSupported()` 在 `supported` 或模拟模式（`sim` / `check`）下为真。

## 4. 旋转数学

当前视口变换：

```text
屏幕坐标 P = A + R(θ) · (T + s·M − A)
```

- `M` 地图坐标，`s` 缩放，`T = (view.x, view.y)`，`A = (view.ax, view.ay)` 旋转锚点；
- `θ = state.compass.rot`，导航中目标为 `−heading`（设备朝东 90° → 地图逆时针转 90°，东在屏幕上方）；
- `fitBounds()` 把锚点设为可用区域中心，并按旋转后的外接矩形计算缩放，保证内容居中且尽量铺满。

相关实现：

- `applyView()`（`src/js/20-view.ts`）：写入 `translate(A) rotate(θ) translate(−A) translate(T) scale(s)`；
- `screenToMap()`：`M = (R(−θ)(P−A) + A − T) / s`；
- `zoomAt()`：先求光标下的地图点，再反解新的 `T`，保持光标位置不漂移；
- 拖拽与双指缩放：屏幕位移转成地图位移 `R(−θ)·d` 后更新 `T` / 缩放。

## 5. 文字与标记正立

- 楼层标签：碰撞避让后每个可见 `<text>` 绕自身锚点反向旋转 `−θ`，即 `rotate(−θ x y)`；只更新可见标签。
- 起终点 / 换层标记：组变换为 `translate(x y) rotate(−θ) scale(k)`，圆点与“起 / 终 / 上 N 层”文字保持正立。
- 路线、房间多边形、当前步高亮随地图旋转，符合“屏幕上方 = 朝向”的直觉。
- 导航路段缩略图不旋转，始终正北，作为路段小地图。

## 6. 设置开关与提示

设置中的「陀螺仪方向」开关使用 Reka UI Switch，通过 `bridge.ts` 的 `compass` 切片显示状态：

| 状态 | 开关 | 状态文案 / 点击行为 |
|---|---|---|
| checking | 禁用样式 | 检测中…；点击 Toast：正在检测指南针 |
| prompt | 关闭，需要授权 | 需要授权，点击开关；点击请求方向权限 |
| supported / 开 | 开启 | 已开启，开始导航后地图跟随朝向；点击关闭并回正地图 |
| supported / 关 | 普通关闭 | 已关闭；点击开启，规划页提示“开始导航后生效” |
| unsupported | 灰色禁用 | 显示原因（当前设备不支持指南针 / 需要 HTTPS 或 localhost）；点击 Toast 说明原因 |
| denied | 关闭，警示色 | 权限已拒绝，点击重试；点击重新请求方向权限 |

偏好写入 `localStorage["szzx.compass"]`（`"1"` / `"0"`）。iOS 未授权前不会自动开启；用户明确关闭过（偏好 `"0"`）后不再自动弹授权。进入待授权状态后，第一次用户轻触 / 点击 / 按键才会自动请求，或由设置开关手动请求。

## 7. 调试与存储

仅用于开发 / 验收，不影响正常用户：

| URL 参数 / 钩子 | 作用 |
|---|---|
| `?compass=sim&heading=90` | 模拟支持指南针，固定朝向 90°（`?compass=1` 等价） |
| `?compass=check` | 自动检查来源换算、屏幕角、投影、359↔0 环绕与旋转跟随平滑，结果写入 `window.__compassCheck` 与 `#compassCheckJson` |
| `?compass=unsupported` | 模拟不支持 |
| `?compass=prompt` | 模拟 iOS 待授权 |
| `?compass=denied` | 模拟权限被拒绝 |
| `?nav=1` | 有路线时载入后直接进入导航模式（便于截图与真机验证） |
| `?perf=1` | 旋转性能探针，把帧间隔写入标题栏 |
| `window.__compassSetHeading(angle)` | 模拟模式下改变朝向 |
| `window.__compassCheckRun()` | 重新运行 `?compass=check` 的非传感器检查 |

`?compass=check` 的输出包含四组检查：`source`（alpha / webkit + 屏幕角）、`project`（地图旋转投影）、`wrap`（359↔0 环绕）、`render_wrap`（旋转平滑跟随），共 136 条断言。结果是只读 / 临时修改状态并恢复，不启动真实传感器。

本地存储 key：

- `szzx.compass`：指南针开关偏好（`"1"` 开启 / `"0"` 关闭）。

## 8. 旋转性能

只有在**导航模式 + 朝向开启 + 旋转角尚未收敛**（`|−heading − rot| ≥ 0.06°`）时才会逐帧更新地图：

- 点击「开始导航」时从 0 转到 `−heading`；
- 行走中 heading 变化；
- 在设置中手动开关「陀螺仪方向」时回正 / 跟随。

规划页旋转角恒为 0，不会触发逐帧更新。当前实现保留的优化：

1. **不在地图层使用滤镜**：`#floorLayer` 不使用 `drop-shadow`，轮廓由多边形自身描边表达；避免旋转时整个 SVG 被反复绘制到离屏滤镜表面。
2. **视口尺寸缓存**：`containerSize()` 缓存 `getBoundingClientRect()` 结果，面板显隐 / 窗口缩放 / `ResizeObserver` 时失效，消除每帧强制布局。
3. **DOM 写入去重**：`applyView`、标签反旋、标签样式、标记缩放、比例尺都做「值未变则不写」。
4. **与时间步长相关的缓动**：地图旋转 `k = 1 − 0.78^(dt/16.67)`，60 / 90 / 120 Hz 屏幕收敛速度一致，掉帧时快速追上；指南针朝向 EMA 也按事件间隔归一化。
5. **按需渲染**：朝向收敛后停止逐帧 `requestAnimationFrame`；仅导航模式且开关开启时运行。

### 测量

`?compass=sim&heading=90&nav=1&perf=1`（或先手动进入导航）会把旋转期间的逐帧间隔写入 `document.title`：

```text
PERF n=38 p50=9.8 p90=21.0 max=41.1 >33ms=2 LoAFmax=103.5
```

- 探针同时记录 `>33ms` 帧数与可用时的 Long Animation Frame 最大值；
- 页面在后台标签页时会暂停 `requestAnimationFrame`，标题会显示「无旋转帧」，需保持前台；
- `?perf=1` 单独使用不在导航态，或 `?compass=sim&nav=1&perf=1` 未带 `heading=90` 时目标朝向已是 0°，不会产生旋转帧——这两处是探针的触发条件，不是性能回退。测量请使用上面完整 URL。

Vue 界面中的浮层卡片按设计使用了 `backdrop-filter` 与阴影；如果真机旋转仍有卡顿，可用该探针定位到具体浮层并权衡是否关闭其模糊效果。

## 9. 已知限制

- 传感器需要 HTTPS 或 localhost（安全上下文）；普通 HTTP 局域网地址会显示禁用。
- iOS 必须在用户手势中授权；页面加载后会在用户首次轻触 / 点击 / 按键时自动请求，无法在无交互时弹出权限框。若请求因缺少用户手势被系统拒绝，会保持待授权并在下一次点击时重试，无需进入设置手动开启。
- 桌面设备通常没有指南针，会显示禁用。
- `screen.orientation.angle` 的补偿方向已在 `?compass=check` 中断言；如某浏览器实现相反，需要在 `readHeading()` 中调整符号并在真机复核。
- 地图旋转只在导航模式生效；规划页保持正北，便于对照楼层平面。
- 真实 iOS / 微信设备上的传感器授权与横竖屏切换仍需要人工冒烟验证。
