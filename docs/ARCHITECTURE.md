# 架构说明

[← 返回 README](../README.md) · [变更记录](CHANGELOG.md)

## 目录

1. [总体结构](#1-总体结构)
2. [启动链与 Vite 入口](#2-启动链与-vite-入口)
3. [Vue App Shell 与各表面](#3-vue-app-shell-与各表面)
4. [共享组件与视觉令牌](#4-共享组件与视觉令牌)
5. [状态与 bridge](#5-状态与-bridge)
6. [命令式地图模块](#6-命令式地图模块)
7. [搜索与视图模型](#7-搜索与视图模型)
8. [路径与步骤模型](#8-路径与步骤模型)
9. [导航模式与取景](#9-导航模式与取景)
10. [指南针与地图旋转](#10-指南针与地图旋转)
11. [数据与 Zod schema](#11-数据与-zod-schema)
12. [调试入口与本地存储](#12-调试入口与本地存储)
13. [测试、视觉基线与静态部署](#13-测试视觉基线与静态部署)

## 1. 总体结构

应用是一个纯前端、纯静态的 Vite 8 + Vue 3.5 + strict TypeScript 站点，地图 SVG、楼层、路线与取景仍由命令式 TypeScript 模块绘制，Vue 负责界面壳、浮层、可访问控件与响应式 UI 切片。所有依赖与资源随本地构建打包，构建产物为相对路径的多文件 `dist/`，运行时没有外部网络请求。

核心边界：

- **Vue UI 层** (`src/ui/`)：App 壳、Planner / Navigation / Settings 表面、共享抽屉 / Dialog / Combobox、SearchPanel 与路线摘要 / 详情组件。
- **bridge** (`src/ui/bridge.ts`)：只把界面需要的切片放入 Vue 响应式状态；旧算法、地图、指南针与导航状态保持非响应式，由显式 sync / action 函数同步。
- **命令式地图层** (`src/js/`)：数据索引、楼层渲染、视口与手势、Dijkstra 路线、路线绘制、搜索评分、楼层栏、导航取景、指南针与路段缩略图。
- **数据模型层** (`src/schemas/`)：Zod 4 schema 与类型推导、Node 侧数据校验 CLI；Zod 只在构建 / 测试期使用，不进入客户端产物。

不引入 vue-router：应用是单一地图壳 + 显式浮层状态机（搜索 / 路线详情 / 设置 / 导航）。也不引入 Pinia：Vue 只接管低频率 UI 状态，地图变换、指南针平滑、导航索引等高频或算法状态留在命令式模块中。

## 2. 启动链与 Vite 入口

```text
index.html                      根目录 Vite 入口页
 └─ src/main.ts                显式导入全部样式 → createApp(App).mount("#app")
     ├─ Vue 外壳挂载完成
     └─ top-level await import("./js/70-app") → init()
```

- 根目录 `index.html` 只包含 `#app` 与 `src/main.ts` 模块入口；Vite 在构建时把资源路径改写为相对 `base: "./"`。
- `src/main.ts` 按顺序显式导入 `theme.css`、Vant 按需样式、`ui.css`、`base.css`、`planner.css`、`map.css`、`nav.css`、`route-preview.css`，再挂载 Vue 应用。
- Vue 外壳挂载完成后才动态加载并执行 `src/js/70-app.ts` 的 `init()`，因为命令式模块在 import 时会查询并绑定 `#map`、`#rail` 等由 `LegacySurface.vue` 渲染的 DOM。顶层 `await` 确保页面 `load` 事件等待模块事件绑定完成，避免首次交互竞态。
- `vite.config.ts` 的 `dataValidationPlugin` 在 `buildStart` 执行 `validateDataFiles()`；构建配置关闭 `modulePreload` polyfill 与代码拆分，把全部模块合入主包，避免延迟 chunk 造成初始化竞态。

## 3. Vue App Shell 与各表面

`src/App.vue` 始终渲染地图壳，并根据 bridge 状态挂载或切换界面表面：

```text
.app-shell
 ├─ LegacySurface.vue       地图 SVG 图层、真实楼层栏、地图控件、图例、Toast、点选提示、悬停提示
 ├─ PlannerSurface.vue      桌面规划卡 / 手机首页、顶部入口、底部卡片与搜索 / 路线详情抽屉
 ├─ NavigationSurface.vue   导航全屏层（v-if navigation.active）
 └─ SettingsSurface.vue     设置抽屉 / 设置弹窗
```

### LegacySurface：仅剩地图壳

`LegacySurface.vue` 是唯一保留的命令式 DOM 过渡层，只提供地图渲染与地图交互所必需的元素：`#map` / `#world` / `#floorLayer` / `#routeLayer` / `#markerLayer`、`#rail`、缩放 / 整层 / 整条路线控件、图例 / 比例尺、Toast、地图点选提示和悬停提示。业务界面（搜索、路线摘要与详情、设置、导航、错误提示）全部由 Vue 表面负责。

### PlannerSurface

通过 `src/ui/viewport.ts` 的 `useDesktopViewport()` 在桌面与手机布局间切换；桌面/手机边界（981/980px）唯一定义在 `src/shared/viewport.ts`，Vue 表面与命令式地图模块均从该模块导入，禁止在各文件散落 980/981 字面量（由 `npm run check:consistency` 检查）：

- **桌面**：`DesktopPlanner.vue` 渲染左侧悬浮规划卡片，包含 `SearchPanel`（桌面内联建议与快捷推荐）、`RouteSummaryContent`、`RouteSteps` 以及无路线时的电梯操作入口。
- **手机**：`MobileTopBar.vue` 提供路线入口 pill 与设置按钮；`.bottom-dock` 按状态渲染 `MobileHomeCard`、`RoutePreviewCard` 或 `RouteErrorCard`。
- 手机搜索抽屉与路线详情抽屉都由 `AdaptiveSheet.vue` 渲染。搜索抽屉默认展开、不自动聚焦输入框；点击另一端字段只切换当前端点并更新下方默认推荐，保持展开且不唤起键盘，点选校门 / 常用地点后直接填入。点击当前激活输入框会立即同步聚焦（一次点击唤起键盘）并折叠抽屉，`SearchPanel` 通过 Teleport 把建议浮层挂到 `.sheet-layer` 并锚定到输入框上方；软键盘关闭或输入框失焦且搜索词为空时恢复展开并显示推荐地点。年级 / 班级快捷选择使用两个联动的 `<select>`（先选年级，再选对应班级），不再逐项铺开班级卡片。`AdaptiveSheet` 监听 `visualViewport`，软键盘弹出时将抽屉底边贴到键盘上沿并改为按内容自适应高度（去掉键盘与输入区之间的空白）、取消高度过渡，建议浮层按可用空间限高；非键盘状态仍保持原有折叠 / 展开比例。路线详情抽屉支持折叠 / 展开与拖拽，点击步骤后收起并聚焦地图路段。
- 首次进入页面时起点 / 终点为空，不预填默认路线；只有搜索、地图点选或显式 `?start` / `?end` 参数才会设置端点并算路。

### NavigationSurface

`NavigationSurface.vue` 在导航激活时显示 `.nav-overlay`：顶部当前导航指令条（步骤号、方向图标、指令、标签、进度、设置 / 反馈 / 退出）+ 底部当前路段卡（真实楼层缩略图、剩余距离 / 时间、进度条、上一步 / 下一步 / 完成）。全局键盘处理 `ArrowLeft` / `ArrowRight` / `Escape`，并与设置弹窗互斥。

### SettingsSurface 与 SettingsPanel

设置由 `AdaptiveSheet.vue` 统一承载：桌面映射为 Reka UI Dialog，手机为共享底部抽屉。手机设置抽屉隐藏右上角多余的折叠按钮，仅通过顶部灰色拖拽条点击 / 拖动切换折叠与展开，右上角保留关闭按钮。`SettingsPanel.vue` 使用 Reka UI `SwitchRoot`（陀螺仪方向）与 Vant `Switch`（教学楼电梯），并展示距离 / 时间说明、反馈与项目仓库链接。状态文字、禁用态、`aria-*`、焦点陷阱、焦点恢复和 `Esc` 关闭由组件与 bridge 状态共同保证。

## 4. 共享组件与视觉令牌

- `src/ui/components/AdaptiveSheet.vue`：手机底部抽屉（Pointer Events 拖拽、速度 / 距离吸附、折叠 / 展开、遮罩、`Esc`、Tab 焦点陷阱与焦点恢复，背景滚动锁；监听 `visualViewport` 在软键盘弹出时上浮并收紧到键盘上沿；可按表面隐藏右上角折叠按钮，仅保留顶部拖拽条切换）与桌面 `BaseDialog` 的适配层。
- `src/ui/components/BaseDialog.vue`：Reka UI Dialog 的共享桌面弹窗外壳（标题 / 描述 / 关闭按钮 / 焦点入口）。
- 路线相关组件：`RouteSummaryContent`、`RoutePreviewCard`、`RouteDetails`、`RouteSteps`、`RouteErrorCard`、`RouteThumb`，步骤图标与类型标签由 `routeStepVisuals.ts` 统一推导。
- 视觉令牌：`src/styles/theme.css` 使用 Tailwind CSS 4 的 `@theme` 定义品牌青、路线蓝、起终点绿 / 红、画布 / 表面 / 文字 / 线条 / 危险 / 警告 / 遮罩语义色、阴影、字号、圆角与间距；`ui.css` 把 Vant 主色映射为品牌青。Vue 表面样式与组件只能引用语义令牌（或 `color-mix()` 组合），不得硬编码颜色；`npm run check:tokens` 强制检查，地图渲染调色板（`map.css`）与令牌定义（`theme.css`）是唯一例外。
- 共享配置：`src/config/links.ts` 统一维护反馈问卷与项目仓库 URL；`src/shared/viewport.ts` 统一维护 981/980px 布局边界与 `isPhoneWidth()`；Vue 组件通过 `src/ui/viewport.ts` 的 `useDesktopViewport()` 订阅变化。`npm run check:consistency` 禁止在其它源码中重复这些字面量。

## 5. 状态与 bridge

### 非响应式命令式状态

`src/js/00-data.ts` 导出单一 `state`（`AppState`），字段包括楼层、视口变换、起终点、路线、选中步骤、地图点选、教学楼电梯偏好、拖拽状态、导航索引、手机预览标记与指南针状态。高频路径（`view`、指南针 `heading` / `rot`、导航索引、拖拽）不放入 Vue 响应式系统。

### 响应式 UI 切片

`src/ui/bridge.ts` 维护 `uiState`：

- `settingsOpen` / `settingsSnap`
- `compass`（phase / reason / enabled / supported）
- `teachingLift`
- `planner`：起终点视图、路线摘要与楼层分组、错误视图、搜索词 / 命中 / 快捷校门 / 年级 / 常用地点、搜索与详情抽屉状态、选中步骤
- `navigation`：当前步骤视图、剩余距离 / 时间、进度、按钮状态

命令式模块通过 `syncPlannerUi`、`syncCompassUi`、`syncTeachingLiftUi`、`syncNavigationUi`、`syncPreviewOpenUi`、`syncSelectedStepUi` 等函数推送纯视图对象；Vue 组件通过 `openSearchSheetFromUi`、`choosePlaceFromUi`、`startNavigationFromUi` 等薄动作函数反向调用 `70-app` / `15-compass` 注册的 `UiBridgeActions`。这样地图与算法对象不会被 Vue Proxy 代理，界面与命令式逻辑之间保持显式契约。

## 6. 命令式地图模块

| 模块 | 职责 |
|---|---|
| `src/js/00-data.ts` | JSON import、派生索引（楼层 / 节点 / 边 / POI / 邻接表 / 教学楼电梯标记）、非响应式 `state`、DOM 引用、通用工具、微信 `body.wechat` 标记、toast 与全局错误提示 |
| `src/js/05-rooms.ts` | 房间目录索引、编号 / 名称规范化、年级班级快捷列表、目录搜索与未映射房间提示 |
| `src/js/10-floorplan.ts` | 楼层多边形 SVG 渲染、房间两行标签、屏幕空间碰撞避让、标签反向旋转 |
| `src/js/15-compass.ts` | 指南针能力检测 / 授权 / 模拟 / 轮询、朝向平滑、地图旋转驱动、`?compass=check` 与性能探针 |
| `src/js/20-view.ts` | 视口变换（含旋转锚点）、取景（整层 / 路线 / 导航 / 预览留白）、滚轮 / 指针拖拽 / 双指缩放、比例尺、`screenToMap` |
| `src/js/30-router.ts` | Dijkstra 最短路（屏蔽 / 允许教学楼电梯）、RDP 简化、转角识别、跨层与入口步骤生成 |
| `src/js/40-route-render.ts` | 当前楼层路线折线、起终点与换层标记（反向旋转保持正立）、当前步骤高亮 |
| `src/js/45-search.ts` | POI / 房间目录搜索评分、结果视图模型、快捷校门 / 年级班级 / 常用地点 |
| `src/js/50-ui.ts` | 距离 / 时长 / 概览标签推导、真实楼层栏渲染与当前步聚焦 |
| `src/js/60-navigation.ts` | 导航开始 / 退出 / 步进、当前路段视图与缩略图同步、导航取景、`__navStatus` |
| `src/js/70-app.ts` | 初始化、路由计算、地图点选、偏好读写、bridge 动作注册、窗口 / 控件事件绑定、URL 参数 |
| `src/js/mobile-preview.ts` | 手机断点判断、预览留白、当前层路线取景、单步聚焦、`openPreview` / `closePreview` 状态同步 |
| `src/js/nav-geometry.ts` | 导航指令条 / 路段卡占用区域计算与步骤包围盒 |
| `src/js/nav-thumb.ts` | 用真实楼层平面与步骤路径生成导航缩略图 SVG |

地图 SVG 的 `#world` 变换为 `translate(A) rotate(θ) translate(-A) translate(x, y) scale(s)`；缩放、平移、点选都做旋转逆变换，保证旋转后光标与触摸位置不漂移。标签只在碰撞布局后对可见项绕锚点反向旋转，起终点 / 换层标记组同样反向旋转。

## 7. 搜索与视图模型

搜索分为两层：

1. `05-rooms.ts` 把 `data/room.json` 规范化为房间目录条目，忽略空格、括号与常见分隔符，因此 `高一(1)班` 与 `高一1班` 等价；`matchRoomPois` 与 `matchUnmappedRooms` 分别返回可导航命中与仅目录存在的提示。
2. `45-search.ts` 合并房间目录评分与 `map-data.json` 的 POI 评分，对教室类加权、对楼梯 / 电梯降权，并生成 `SearchHitView`、`EndpointView`、快捷校门 / 年级班级 / 常用地点视图。所有视图对象不含 DOM 引用，由 `70-app` 同步到 bridge。

手机搜索交互状态机：

- 点击首页起点 / 终点打开搜索抽屉（`searchOpen=true`，默认 `searchSnap="expanded"`，不自动聚焦输入框）。
- 手机端点击另一端点字段只切换 `activeTarget` 并保持 `searchSnap="expanded"`，不聚焦、不唤起键盘；下方推荐校门 / 年级班级 / 常用地点的标签与选中态随端点切换，点选后直接填入该端点。
- 推荐校门之后是年级 / 班级联动下拉：`年级` 选项来自 `quickGrades`，`班级` 选项来自当前年级的 `quickClasses`，先选年级再选班级；选中班级直接填入当前端点。
- 点击当前激活输入框时同步聚焦并设 `searchSnap="collapsed"`，`SearchPanel` 在输入框上方显示建议浮层；软键盘关闭（`visualViewport` 恢复）或输入框失焦且搜索词为空时恢复展开并重新显示推荐地点；`abort` / 关闭按钮可关闭抽屉。
- 选中地点后，如果另一端为空则切到另一端并恢复展开；两端齐全则关闭抽屉并计算路线。
- 桌面端保持内联建议与快捷推荐，文档 `pointerdown` 会收起桌面建议 / 快捷区。

地图点选由 `70-app.ts` 的 `setPick` / `handlePick` 处理：当前楼层内搜索附近节点，按节点类型施加代价并吸附最近的房间 / 楼梯 / 电梯。

## 8. 路径与步骤模型

`30-router.ts` 的 `dijkstra(startIdx, endIdx, useTeachingLift)` 在邻接表上求最短路：

- 关闭教学楼电梯时只屏蔽 `building === "教学楼"` 的电梯边；其他楼栋电梯仍可使用。
- `buildRoute()` 把节点序列拆成同层腿与跨层 / 入口过渡，RDP 简化（容差 12 地图单位），按转角切分直行 / 左转 / 右转 / 稍向左 / 稍向右 / 掉头步骤，合并小于 15 m 的碎步。
- 跨层边生成 `vertical` 步骤（楼梯 / 电梯），带 `prevFloor`、`fromPts`、`dirLabel`；出入口生成 `entry` 步骤；终点生成 `end` 步骤。
- 每步包含 `type`、`floor`、`icon`、`text`、`dist`、`sub`、`pts`、`weight`、`bld`、`floorName` 等字段；`route.distance` 为含跨层当量的加权距离。

`50-ui.ts` 从真实路线推导距离（米 / 公里）、预计时长（约 1.25 m/s + 楼梯 / 电梯 / 换层折算）、桌面元信息与手机概览标签，避免多套估算不一致。

## 9. 导航模式与取景

```text
planning ──[开始导航]──▶ navigating ──[上一步 / 下一步]──▶ navigating
    ▲                        │
    └────[完成 / 退出 / Esc]──┘
```

- 开始导航：`startNavigation()` 记录来源与 opener，关闭手机预览 / 路线详情，设置 `state.nav.active`，切到第 1 步并 `focusStep(0, { nav: true })`；同步 `NavigationSurface` 视图切片并重新取景。
- 导航中：`fitStepNav()` 使用 `stepBounds()` 扩为至少 700 × 520 地图单位，最大缩放 2.4，按 `navInsets()` 让出顶部指令条与底部路段卡。
- 结束导航：`exitNavigation()` 清理导航状态与指南针传感器，恢复开始导航前焦点；若从手机路线预览进入则回到预览摘要，否则回到整条路线取景。
- 路段缩略图由 `nav-thumb.ts` 用当前楼层多边形（L1 叠加室外背景）、步骤折线与起终点 / 换层标记生成内联 SVG，由 `RouteThumb.vue` 展示。

手机预览的取景由 `mobile-preview.ts` 负责：`previewInsets()` 读取顶部栏 / 楼层栏 / 路线摘要卡实际尺寸，`fitRouteOnFloor()` 只取当前楼层的路线段，`fitStepPreview()` 聚焦单步并收起详情抽屉。

## 10. 指南针与地图旋转

- 仅导航模式旋转地图：`state.nav.active && state.compass.enabled` 时目标角为 `-heading`，规划页保持正北。
- 支持 iOS `webkitCompassHeading`（叠加 `screen.orientation.angle`，忽略负精度）与 `deviceorientationabsolute` / `absolute` alpha 两种来源；最短角 EMA 平滑与 `requestAnimationFrame` 缓动按时间步长归一化。
- 默认授权：非 iOS 探测到有效方向事件后按本地偏好开启（默认开启）；需要 `requestPermission()` 的环境在首次 `touchend` / `click` / `keydown` 用户手势中自动请求，设置中的「陀螺仪方向」开关可随时关闭或重试。
- `?compass=sim`、`check`、`unsupported`、`prompt`、`denied` 与 `__compassSetHeading` / `__compassCheck` 保留用于调试和验收；`?perf=1` 把旋转帧间隔写入页面标题。
- 地图旋转时 `applyView()` 使用旋转锚点，`updateLabelRotation()` 与 `updateMarkersScale()` 让标签和标记保持正立；楼层 / 标签 / 标记 / 比例尺写入都做值变化去重。

详见 [COMPASS.md](COMPASS.md)。

## 11. 数据与 Zod schema

- `data/map-data.json`：17 层平面、5,888 节点、6,745 条无向边、1,880 个 POI（1,878 个命名可搜索）。`src/js/00-data.ts` 直接 JSON import 后构建楼层 / 节点 / 邻接表 / POI 索引。
- `data/room.json`：日期、编号 / 名称 / 分类的 372 条房间目录；`05-rooms.ts` 构建编号、名称与年级班级索引，未映射房间只做搜索提示。
- `src/schemas/map-data.ts`：严格对象与元组 schema，校验 meta、楼层顺序、多边形坐标成对且为有限数、节点 / 边 / POI 引用完整性；类型由 `z.infer` 推导。
- `src/schemas/room.ts`：校验日期格式、分类枚举、非空字段、严格字段集合与编号唯一性。
- `src/schemas/validate-data.ts` 与 `scripts/validate-data.ts`：Node 24 直接运行的数据校验 CLI，同时被 Vite `buildStart` 调用；`tests/unit/data-schema.test.ts` 覆盖合法数据与典型非法输入。

Zod 仅被 schema 校验入口和测试引用，客户端业务模块只使用 `import type`，因此不会打包进 `dist/`。

## 12. 调试入口与本地存储

### URL 参数

| 参数 | 作用 |
|---|---|
| 无参数 | 起点 / 终点为空，不预填示例路线 |
| `?start=南门&end=D202` | 按搜索词预填起点 / 终点 |
| `?f=L2&z=1.2&cx=4000&cy=4000` | 指定初始楼层、缩放与中心（无 `z` 时按楼层取景） |
| `?nav=1` | 有路线时载入后直接进入导航模式 |
| `?perf=1` | 旋转逐帧间隔写入页面标题 |
| `?compass=sim&heading=90` | 模拟指南针支持并固定朝向 90° |
| `?compass=check` | 运行指南针来源 / 投影 / 环绕 / 平滑跟随检查 |
| `?compass=unsupported` / `prompt` / `denied` | 模拟不支持 / 待授权 / 权限被拒绝 |

### 运行时钩子

- `window.__compassSetHeading(angle)`：模拟模式下修改朝向。
- `window.__compassCheck` / `#compassCheckJson`：`?compass=check` 的结果，包含 `source`、`project`、`wrap`、`render_wrap` 检查组。
- `window.__compassCheckRun()`：重新运行上述检查。
- `window.__navStatus()`：读取导航激活状态、当前步数、总步数、预览状态、楼层与提示。

### localStorage

- `szzx.compass`：指南针偏好，`"1"` 开启 / `"0"` 关闭；用户关闭后不再自动请求授权。
- `sms.teachingLift`：教学楼电梯偏好，`"1"` 允许 / `"0"` 不使用。

## 13. 测试、视觉基线与静态部署

- **Vitest**：`tests/unit/*.test.ts` 校验地图 / 房间 Zod schema 与路线步骤标签推导。
- **Playwright**：`tests/*.spec.ts` 在 `vite preview` 提供的真实构建产物上，通过可访问角色、文本、URL 参数与 localStorage 验证桌面 / 手机搜索、路线、抽屉、设置、导航、指南针、微信安全区与矮屏布局。
- **最终视觉基线**：`tests/visual-baseline.spec.ts` 在固定视口下以禁用动画截图到 `artifacts/visual-baseline/`（运行时生成、gitignored），覆盖桌面规划 / 设置 / 导航与手机首页 / 搜索推荐 / 搜索建议 / 路线摘要 / 路线详情折叠展开 / 导航 / 设置；只作视觉回归基线，不做脆弱像素 diff。
- **静态产物**：`vite build` 输出 `dist/index.html`、`dist/assets/index-*.js`、`dist/assets/index-*.css` 与校徽 PNG；`scripts/check-dist.mjs` 检查 HTML / CSS 相对路径、无外链脚本 / 样式 / 字体 / 图片、无 `fetch` / `XHR` 等运行时网络 API，并确认客户端 JS 不含 Zod。`base: "./"` 支持根路径与任意子路径部署。
- **GitHub Actions**：`.github/workflows/pages.yml` 在 `main` push 或手动触发时运行完整质量门槛，上传 `dist/` 作为 Pages artifact 并通过 `actions/deploy-pages` 发布；工作流需在仓库 Pages 设置中启用 GitHub Actions source 后生效。

构建、部署与命令细节见 [BUILD.md](BUILD.md)，测试说明见 [tests/README.md](../tests/README.md)。
