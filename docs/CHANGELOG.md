# 变更记录

## v3.4 — 2026-12-24

### 起终点切换默认推荐、班级下拉联动与软键盘恢复

- 手机端点击起点 / 终点字段只切换当前端点并更新下方默认推荐（推荐校门、年级班级、常用地点），保持抽屉展开且不聚焦输入框、不唤起键盘；点选校门 / 常用地点 / 班级后直接填入当前端点。
- 年级 / 班级快捷选择改回原版联动下拉：先选择年级，再从对应班级下拉框选择班级；移除逐项铺开的班级卡片与年级标签页及对应样式。
- 点击当前激活输入框同步聚焦，一次点击即可唤起键盘；关闭软键盘或输入框失焦且搜索词为空时恢复抽屉展开并重新显示推荐地点；同步更新 `planner-search.spec.ts`、`desktop.spec.ts`、README、架构文档与验证说明。

## v3.3 — 2026-12-24

### 设置抽屉移除右上角折叠按钮

- 手机设置抽屉右上角仅保留关闭按钮，移除与顶部灰色拖拽条重复的折叠 / 展开按钮；拖拽条点击与拖动继续可折叠、展开，`AdaptiveSheet` 新增 `showSnapButton` 属性供表面按需隐藏该按钮，路线详情抽屉保持不变。
- 更新 `settings.spec.ts` 断言不再出现头部折叠按钮，并改为通过顶部拖拽条验证点击折叠 / 展开；同步 README、架构文档与验证说明。

## v3.2 — 2026-12-24

### 手机软键盘弹出时收起抽屉空白

- 软键盘弹出时搜索抽屉改为按内容自适应高度并紧贴键盘上沿，去掉输入区与键盘之间的白色空白；内容过高时仍可滚动，非键盘状态保持原有折叠 / 展开比例。
- 更新 `planner-search.spec.ts` 断言面板底部紧跟提示内容（仅保留 8px 内边距），同步 README、架构文档与验证说明。

## v3.1 — 2026-12-24

### 手机软键盘上浮与默认空起终点

- 手机软键盘弹出时，共享底部抽屉监听 `visualViewport` 并将底边对齐到键盘上沿，保持当前方向下的抽屉高度基准不随键盘压缩；软键盘期间取消高度过渡，搜索建议浮层按可用空间限高，避免输入框与建议被遮挡。
- 移除首次打开的默认示例路线（「南门 → D202」）与 `?demo=0` 参数；首次进入页面起点和终点为空，仅搜索、地图点选或显式 `?start` / `?end` 参数才设置端点。
- 同步更新 README、架构 / 构建文档、测试与 `verify-sms-navigator` 验证指令。

## v3.0 — 2026-12-23

### 地图优先 Vue 重构与 PDR 移除收口

- **PDR 移除**：在 v2.35 已移除实验性惯性导航 / PDR 的基础上完成收口，确认源码、运行界面、设置项、URL 调试入口、`window` 钩子、localStorage key、地图位置层与样式均无残留；活跃文档仅保留非 PDR 调试参数与存储说明，PDR 移除记录只保留在本变更记录中。
- **构建与语言迁移**：应用迁移到 Vite 8 + strict TypeScript ES modules，Node 24 + npm lockfile；根目录 `index.html` 为 Vite 入口，`src/main.ts` 显式导入样式并挂载 Vue 应用。删除旧单文件产物、旧构建脚本、旧数据包装与 `src/` 下顺序脚本入口；地图 / 房间 JSON 直接 import，由 Zod 4 schema 在构建与测试期校验，Zod 不进入客户端运行时。
- **Vue 地图优先 UI**：新增地图壳 + Planner / Navigation / Settings 表面与 `src/ui/bridge.ts` 响应式 UI 切片；桌面为全屏地图 + 左侧规划卡，手机为全屏地图 + 顶部入口 + 首页 / 路线摘要 / 错误底部卡片 + 共享底部抽屉。共享组件包括 `AdaptiveSheet`（Pointer Events 拖拽、折叠 / 展开、Esc、焦点陷阱）与 `BaseDialog`（Reka UI Dialog）；搜索建议由 `SearchPanel` 的可访问 combobox 模式实现。
- **原型确认调整**：手机首页采用校徽标题与双栏起终点、无顶部搜索栏、真实楼层栏上移与设置同排；搜索抽屉默认展开不聚焦，聚焦输入时折叠并在上方显示建议浮层，选完一端恢复展开；Settings 使用 Reka / Vant 开关与可访问语义；路线摘要 / 详情抽屉保留折叠、展开、拖拽与步骤聚焦；Navigation 为全屏地图上的顶部指令条 + 底部真实路段缩略卡。
- **视觉与无障碍**：品牌青、路线蓝、起终点绿 / 红及画布 / 表面 / 文字 / 警告语义色收敛到 Tailwind CSS 4 `@theme` 令牌，Vant 主色映射品牌青；清理旧界面 DOM / CSS 死规则与空引用（如旧无路线浮层、空指南针指针、隐藏分隔条、未用令牌与样式），保留地图 SVG、图层、路线、真实楼层控件与指南针命令式能力。
- **质量与测试**：新增 ESLint 10 + `eslint-plugin-vue`、Prettier 3.10、`vue-tsc`、Vitest 5（地图 / 房间 Zod schema 与路线步骤标签推导）、Playwright 1.66 行为冒烟；本轮 Playwright 行为与视觉基线用例全部通过。新增统一最终视觉基线 `tests/visual-baseline.spec.ts`，覆盖桌面规划 / 设置 / 导航与手机首页 / 搜索推荐 / 搜索建议 / 路线摘要 / 路线详情折叠展开 / 导航 / 设置，输出到 `artifacts/visual-baseline/`（固定视口、禁用动画、不做像素 diff）。
- **静态部署**：`vite build` 以 `base: "./"` 输出多文件 `dist/`，`scripts/check-dist.mjs` 校验相对路径、无外链脚本 / 样式 / 字体 / 图片、无运行时网络 API 且未打包 Zod；验收另以本地静态服务器验证根路径与 `/dist/` 子路径访问及运行时无外部请求。
- **部署工作流与文档**：新增 `.github/workflows/pages.yml`（Node 24、`npm ci`、完整质量门槛、Playwright Chromium、构建 `dist/`、`upload-pages-artifact` + `deploy-pages`，push `main` + `workflow_dispatch`，`github-pages` environment）；验收阶段仅本地准备，未推送、未激活、未触发。同步重写 README、架构、构建、指南针、数据、贡献与测试文档，更新地图编辑器数据保存说明。

## v2.35 — 2026-12-23

### 移除实验性惯性导航（PDR）

- 移除惯性定位 / PDR 全部功能与源码：传感器步态与航向融合、误差预算与确认单元策略、确认卡片、地图位置层、“回到我的位置”，以及录制 / 回放 / 模拟 / 评估 / 报告工具（删除 `src/js/25-inertial.js`、`26-checkpoint.js`、`28-pdr-tools.js`）。
- 移除 PDR 设置项（惯性定位开关、确认模式、行走方向偏移、身高、20 m 走廊校准）、`?pdr=*` URL 参数、`window.__pdr*` / `__cp*` 调试钩子、`szzx.pdr.*` localStorage 存储及 PDR 专用样式。
- 清理指南针中仅服务 PDR 的原始磁航向 / 融合航向 / 质量分钩子与自动检查断言；保留指南针方向检测、授权状态、旋转平滑、非 PDR 调试参数（`?compass=*` 等）、`__compassSetHeading` / `__compassCheck` 与 `szzx.compass` 偏好。
- 删除 `docs/INERTIAL.md`、`docs/M4_TEST.md`，并从 `README.md`、`docs/ARCHITECTURE.md`、`docs/BUILD.md`、`docs/COMPASS.md` 移除 PDR 章节、入口与链接说明。
- 源码脚本数由 15 个减为 12 个；重新构建 `index.html`。非 PDR 行为基线 19 项 Playwright 用例全部通过。
- 涉及文件：`src/index.html`、`src/js/00-data.js`、`15-compass.js`、`40-route-render.js`、`60-navigation.js`、`65-settings.js`、`70-app.js`（删除 `25-inertial.js`、`26-checkpoint.js`、`28-pdr-tools.js`）、`src/styles/navigation.css`、`src/styles/settings.css`、`README.md`、`docs/ARCHITECTURE.md`、`docs/BUILD.md`、`docs/COMPASS.md`、`docs/CHANGELOG.md`（删除 `docs/INERTIAL.md`、`docs/M4_TEST.md`）、`index.html`。

## v2.34 — 2026-12-21

### 同步地图数据：新增「风雨连廊」POI 与 L1 步行路网

- 使用最新地图数据覆盖 `data/map-data.json`：5,888 个节点、6,745 条无向边（同层步行 6,370 / 楼梯 208 / 电梯 151 / `entry` 16）、1,880 个 POI（其中 1,878 个命名可搜索）。
- 补充「风雨连廊」可搜索 POI（节点 `5883`，`L1`）；L1 新增 6 个步行节点与 11 条步行边，将风雨连廊一带接入主路网，主连通分量 5,888 个节点，全部命名 POI 可达。
- 同步带入其余数据修正：`zhong` 节点移位并调整 2 条相关边长，L2 新增 4 条连接边、移除 1 条旧边，补 `851↔419` 步行边，新增 1 个空名 POI。
- 更新 `README.md`、`docs/DATA.md` 中的数据规模与 `docs/INERTIAL.md` 构建体积说明，重新构建 `index.html`（1,728,787 字节，约 1.65 MB）。
- 涉及文件：`data/map-data.json`、`index.html`、`README.md`、`docs/DATA.md`、`docs/CHANGELOG.md`、`docs/INERTIAL.md`。

## v2.33 — 2026-12-07

### 修复原地转一圈的航向累积与 iOS 横屏角度

- 航向融合扣除陀螺零偏；磁质量分改为“先扣除 1.5 s 窗口内一致转动，再算残差离散度”，不再把连贯转身当噪声。静止/无步（>0.7 s）时磁修正增益提高到 `4·q`，转完约 0.3 s 回到磁北；残差 <1.2° 死区、单帧修正限幅 18°。合成样本旧算法每圈累积 8.49° / 18.35° / 27.56°，新算法单圈回位 0.05°、连续三圈 0.03°（均 ≤0.05°；反转 0.81°、仅磁 0.98°）。
- iOS `webkitCompassHeading` 是相对设备物理顶端的角度，横屏补 `screen.orientation.angle`；`webkitCompassAccuracy < 0` 视为无效读数并丢弃。录制 JSONL 增加 `compassAccuracy` 与原始 `webkitCompassHeading`，便于真机复核。
- 行走方向偏移统一到 `pdrTravelHeading()`：步进投影、朝向扇形/箭头、`cpAutoOk()` 使用同一角度，避免 offset=±90/180 时扇形与轨迹不一致、自动确认恒被拒绝；设置修改后立即重画扇形。
- 原地旋转保护：偏航角速度 ≥55°/s 持续 650 ms 时不计步，避免转圈时手臂周期性摆动被误检（旧算法约 9 步/圈、漂移约 2 m/圈）；合成含 ±2.2 m/s² 上下摆动的转圈样本新算法 0 步、0 m。
- 磁干扰不可靠（iOS 精度无效，或质量 <0.25 持续 1.5 s）时：禁止自动推进、缩短确认间距，导航提示与 pill/卡片显示“航向不可靠”；单帧 >30° 磁跳变先保持 3 s 低质量，避免被钢门/电梯拖走。
- 新增 `?compass=check`：224 条断言，覆盖来源换算/屏幕角/359↔0 环绕/DOM 旋转与 PDR 投影一致/正反转与三圈回位/零位移零误检步/磁跳变降级；结果写入 `window.__compassCheck` 与 `#compassCheckJson`。
- 回归：`?pdr=sim` 全绿（直线 F1 1.000、终点 1.47 m；L 形 0.44 m；闭环 0.58 m）；`?pdr=e2e` 全绿（直线 3 次/0.51 m，L 形 4 次/1.21 m，磁干扰 L 37.1→18.6 m，lost 恢复，auto 10/12）；`?compass=check` 224/224 PASS；`?compass=sim&heading=90&nav=1&perf=1` p90 7.0–7.2 ms、>33 ms=0；单文件 1,728,126 字节。
- 涉及文件：`src/js/00-data.js`、`15-compass.js`、`25-inertial.js`、`26-checkpoint.js`、`40-route-render.js`、`60-navigation.js`、`65-settings.js`、`README.md`、`docs/BUILD.md`、`docs/COMPASS.md`、`docs/INERTIAL.md`、`index.html`。**真机验证仍未执行**（M4 待录制），以上均为合成/桌面结果。

## v2.32 — 2026-12-06

### M5 文档收口与回归（真机验收按用户决定不执行）

- `docs/INERTIAL.md` 补全为最终形态：参数与默认值表、误差预算公式与 `τ=3 m` 取值表、确认单元/状态机、生命周期与降级、已知限制、六个 `?pdr=` 入口及是否写 localStorage、合成回归数值。
- 规划书 §9 的开放问题固化为已定决策：地图不自动跟随、提供“回到我的位置”（导航且 PDR 有位置时显示，点击居中当前楼层与 40 m 视野，不改路线/导航步骤/确认状态）、确认模式默认自动、正常使用不记录轨迹（轨迹只在 `?pdr=record` / `?pdr=eval` 中产生）、不做语音播报、σ>3 m 强制确认且禁止自动推进。核对 `65-settings.js` / `26-checkpoint.js` 默认值一致，未改算法。
- 新增导航顶部“回到我的位置”按钮：仅 `state.nav.active` 且 PDR 有已知位置时可见；确认卡片打开时把位置点落在卡片上方可视区；点击只移动视野，不触发指南针授权、不改变 `nav.index` 或确认计时。
- `?pdr=calib` **不单独提供**：20 m 走廊校准只在 设置 → 惯性定位（实验）内，理由是没有 URL 参数可提供“已知 20 m”地面真值；规划书 3.2 的轴向/符号检查归入未执行的 M4。README/BUILD/INERTIAL/M4_TEST 已同步说明。
- `docs/M4_TEST.md` 保留为可复用协议，标题与状态改为“待执行，备用”；README、INERTIAL、M4_TEST 顶部统一标注“真机验收（M4）按用户决定未执行；全部精度数字来自合成轨迹”。
- README/ARCHITECTURE/BUILD 与代码对齐：脚本数 15、补充 `28-pdr-tools.js`、`?pdr=` 入口表、单文件约 1.63 MB、惯性定位为实验功能。
- 回归（全部合成/桌面）：`?pdr=sim` 直线终点 1.51 m、L 形 0.43 m、闭环 0.44 m，步数 F1 1.000；`?pdr=e2e` 直线 3 次确认/0.51 m、L 形 4 次/1.21 m、磁干扰 L 37.1→18.6 m、迷路恢复、短单元 auto 10/12；`?perf=1` 旋转 p90 16.8 ms、PDR 导航 p90 17.2 ms，>33 ms 均为 0；正常浏览不监听传感器，隐藏暂停/回前台恢复/结束停止，桌面无传感器降级不崩；单文件 1,704,491 字节，无外链资源。
- 仍存在的缺口：真机未验收、粒子滤波未实现、楼层自动识别未做、68 条房间无坐标、传感器中途失效无独立超时。

## v2.31 — 2026-12-06

### M4 真机测试工具（eval / report / 录制增强）

- 新增 `src/js/28-pdr-tools.js`：`?pdr=eval` 地图按顺序打真值点，逐点输出沿路/横向误差、终点误差、步数、确认次数、σ、lost/偏航次数；真值、对比结果、传感器录制分别存 `szzx.pdr.truth.*` / `szzx.pdr.eval.*` / `szzx.pdr.rec.*`，可下载 JSON / CSV。
- `?pdr=report`：导航结束后显示本次步行摘要卡（距离、步数、确认 auto/manual、平均/最大 σ、lost/偏航），可导出 JSON；正常用户只看到摘要，不显示调试细节。
- 录制 JSONL：`meta` 增加设备信息（UA、平台、语言、屏幕角、视口、DPR、事件数）；确认动作 `arrived / notYet / lost / anchored` 作为 `type:"event"` 行写入，含确认点、σ、步数、楼层；旧 JSONL 回放保持兼容。
- 合成 `?pdr=eval&synthetic=1` / `?pdr=report&synthetic=1` 仅用于验证工具与 UI，结果显式标注 `synthetic:true`，不代表真机精度。
- 新增 `docs/M4_TEST.md`：三条路线、设备矩阵、通过标准、打真值/录制/导出步骤与“没有真机数据前不得下结论”的纪律；README/BUILD/INERTIAL 补充调试入口。
- 涉及文件：`src/js/28-pdr-tools.js`、`25-inertial.js`、`26-checkpoint.js`、`60-navigation.js`、`src/index.html`、`docs/M4_TEST.md`、`docs/INERTIAL.md`、`docs/BUILD.md`、`README.md`，重新构建 `index.html`。

## v2.30 — 2026-12-06

### 误差驱动确认与导航 UI（M2.5 + M3，实验）

- 新增 `src/js/26-checkpoint.js`：3.10 的 `L = clamp(√(max(0, τ²−σ₀²))/α_eff, 12, 50)`、κ_h 航向惩罚、确认单元规划（转角/换层/出入口/终点优先，长直道按 L 切）、`walking / approaching / confirm / paused / lost` 状态机、auto/always/manual 三档、20 s 超时降级、文案生成。
- 导航 UI：PDR 位置点、朝向扇形、按米数绘制的误差圈、下一个确认点标记；确认卡片“到了 / 还没到 / 我迷路了”；实际剩余/已走距离、偏航提示；迷路时列出当前楼层附近 POI 并可一键锚定。
- 设置：惯性定位开关、确认模式、行走方向偏移、身高、20 m 走廊校准、σ/置信度/L 状态行。
- 生命周期：开始导航才启动运动传感器（iOS 在手势内 `requestPermission`）；结束导航、页面隐藏时停止/暂停；正常浏览页面不监听传感器；桌面无传感器 4 s 后明确降级。
- 新增 `?pdr=policy`（σ₀/α/κ_h/L/nextS 实时面板）与 `?pdr=e2e`（直线/L 形/磁干扰/迷路恢复/短单元自动推进，输出 `window.__pdrEval` 与 `#pdrEvalJson`）；保留 `?pdr=sim`。
- 合成验收：102.4 m 直线确认 3 次、确认点最大误差 0.51 m；107.2 m L 形确认 4 次、最大 1.21 m；磁干扰 L 37.1→18.6 m；偏 8 m 后 lost 并恢复；7 m 短单元自动推进 10/10 正确。
- 新增/修改文件：`src/js/26-checkpoint.js`、`25-inertial.js`、`40-route-render.js`、`60-navigation.js`、`65-settings.js`、`00-data.js`、`src/index.html`、`src/styles/navigation.css`、`src/styles/settings.css`、`docs/INERTIAL.md`、`docs/ARCHITECTURE.md`、`docs/BUILD.md`；重新构建 `index.html`。
- 真实手机数据仍未录制，M4 再做。

## v2.29 — 2026-12-06

### 新增惯性导航 PDR 核心（M0–M2，实验）

- 新增 `src/js/25-inertial.js`：`?pdr=record` 录制 JSONL、`?pdr=replay=` 回放、`?pdr=sim` 合成轨迹驱动完整管线并输出 `window.__pdrEval`。
- M1：姿态投影/互补滤波、磁质量分、静止冻结、去重力、自适应峰值步态、速度自适应 Weinberg 步长、20 m 走廊校准。
- M2：按 3.1 坐标约定做 PDR；每层 2 m 网格索引最近可通行边，按 3.6 A 三档投影吸附；连续偏航/越界进入 `lost`，提供锚点与重定位接口；粒子滤波只留 v1.5 开关。
- `15-compass.js` 增加原始磁航向与 `onHeading` / `getFusedHeading` / `compassQuality` 钩子；PDR 接管时不再二次 EMA。
- 只增加调试面板/覆盖层，不改变导航 UI 交互；M2.5 确认策略与 M3 导航联动未实现。
- 合成数据验收：直线 100 m 终点 1.51 m、L 形 0.43 m、闭环 0.44 m，步数 F1 均为 1.000；单步 ≤ 0.1 ms（p95）。
- 新增 `docs/INERTIAL.md`；真实手机数据仍需用户用 `?pdr=record` 录制。

## v2.28 — 2026-12-05

### 文档同步：对齐当前代码与地图/房间数据

- 更正数据规模：17 个楼层（L1–L15 + 室外 + B1）、5,880 个节点、6,730 条边（同层 6,355 / 楼梯 208 / 电梯 151 / `entry` 16）、1,877 个可搜索地点；L1 共 292 个节点，其中 290 个构成主步行网络。
- 房间目录更新为 2026-12-04 版：372 条（教室 96 / 功能室 192 / 办公室 84），304 条可定位、68 条暂无地图点。
- 补充启动示例（`?demo=0`）与 `?start` / `?end` / `?f` / `?z` / `?cx` / `?cy` 调试参数；构建脚本数量修正为 12。
- `ARCHITECTURE.md` 补充手机预览的楼层栏、设置 / 反馈入口、微信安全区与抽屉实际高度；修正顶层事件绑定与已移除的步骤列表说明。
- `COMPASS.md` 补充 `file://` 探测与 `?compass=denied` 模拟；README 同步校门推荐列表。
- 涉及文件：`README.md`、`docs/ARCHITECTURE.md`、`docs/BUILD.md`、`docs/COMPASS.md`、`docs/DATA.md`、`docs/CHANGELOG.md`。

## v2.27 — 2026-12-05

### 修复 iOS 首次打开页面不弹陀螺仪授权框

- 自动授权手势由 `pointerdown` 改为 `touchend` / `click`：触摸设备的 `pointerdown` 早于 `pointerup`，此时没有 transient activation，iOS 会以 `NotAllowedError` 拒绝 `DeviceOrientationEvent.requestPermission()`，导致首次轻触页面弹不出授权框、只能进设置点开关。
- 请求因缺少用户手势被拒绝时回到“待授权”并重新监听下一次点击，不再直接标为“已拒绝”；只有系统返回 `denied` 才记录为拒绝。
- 设置开关所在行（含 `label`）的手势仍交给开关自身处理，避免重复请求。
- 更新 `README.md`、`docs/COMPASS.md` 中的授权说明，重新构建 `index.html`。
- 涉及文件：`src/js/15-compass.js`、`README.md`、`docs/COMPASS.md`，重新构建 `index.html`。

## v2.26 — 2026-12-04

### 东北门更名为东北门/北门

- 地图节点、楼层标签与 POI 名称统一由「东北门」改为「东北门/北门」。
- 起点「推荐校门」中的名称同步更新，搜索与推荐仍可命中。
- 涉及文件：`data/map-data.json`、`src/js/50-ui.js`，重新构建 `index.html`。

## v2.25 — 2026-12-04

### 修复微信预览页顶部空白并调整按钮顺序

- 微信内置浏览器已预留状态栏空间，新增 `body.wechat` 将预览页顶部安全区归零，避免起终点框上方出现额外空白。
- 手机路线预览页顺序调整为：起终点条 → 楼层选择 → 设置 / 反馈。
- 路线取景留白同步计入设置 / 反馈按钮，避免路线被遮挡。
- 浏览器端保持原有行为。
- 涉及文件：`src/js/00-data.js`、`src/js/55-preview.js`、`src/styles/base.css`、`src/styles/mobile-preview.css`、`src/styles/settings.css`，重新构建 `index.html`。

## v2.24 — 2026-12-04

### 修复手机路线预览顶部按钮重叠

- 起终点条向上移动，顶部间距由 `8px` 调整为 `4px`。
- 设置 / 反馈按钮下移，与起终点条保持约 `10px` 间距，不再贴边重叠。
- 楼层栏同步调整，保持与设置 / 反馈按钮的间隔。
- 横屏预览同步修正间距。
- 涉及文件：`src/styles/mobile-preview.css`、`src/styles/settings.css`，重新构建 `index.html`。

## v2.23 — 2026-12-04

### 手机首页按钮文字与楼层栏位置

- 手机首页右上角「整层 / 全程 / 设置 / 反馈」统一显示图标 + 文字。
- 手机首页楼层选择栏移到这组按钮上方；路线预览页保持原有位置。
- 导航模式的「设置」按钮补充文字，与「反馈 / 结束」保持一致。
- 涉及文件：`src/index.html`、`src/styles/settings.css`，重新构建 `index.html`。

## v2.22 — 2026-12-04

### 搜索栏显示房间编号与名称

- 选中房间搜索结果后，起终点输入框显示「编号 名称」，例如 `B509 高一(30)班`。
- 通过终点「年级 / 班级」下拉选择时同样显示「编号 班级名」。
- 搜索建议中同一房间只保留一条结果，避免目录命中与 POI 命中重复展示。
- 涉及文件：`src/js/05-rooms.js`、`src/js/50-ui.js`、`src/js/70-app.js`，重新构建 `index.html`。

## v2.21 — 2026-12-04

### 移除地图左上角楼层信息框

- 删除地图左上角显示「L1 / 校园地面层 / 路线第 N 段」的整个悬浮框。
- 清理对应的 `updateFloorHeader()` 逻辑与楼层标题样式；楼层信息仍由底部楼层选择栏和导航指令展示。
- 桌面端与手机端同步生效。
- 涉及文件：`src/index.html`、`src/js/50-ui.js`、`src/js/60-navigation.js`、`src/js/70-app.js`、`src/styles/map.css`、`src/styles/navigation.css`、`src/styles/settings.css`，重新构建 `index.html`。

## v2.20 — 2026-12-04

### 手机端搜索建议与起点推荐调整

- 修复手机首页输入文字后建议列表向下弹出、落到屏幕外导致看不到提示的问题。
- 手机端建议面板改为在起终点输入框上方弹出，宽度与输入框对齐，不再覆盖底部按钮。
- 建议面板最大高度限制为 `42dvh / 320px`，内容超出时可滚动。
- 起点「推荐校门」补充「东北门」「南二门」。
- 桌面端搜索建议保持原样。
- 涉及文件：`src/styles/panel.css`、`src/js/50-ui.js`，重新构建 `index.html`。

## v2.19 — 2026-12-04

### 电脑端悬浮规划面板与楼层选择

- 电脑端左侧规划面板改为左上角悬浮圆角卡片，高度随内容收缩，移除面板下方空白。
- 电脑端地图延伸为全屏铺满，规划面板悬浮在地图左上角；地图取消圆角卡片和边框。
- 楼层选择从地图左侧竖向栏移到地图左下角，横向排列，窄屏桌面可横向滚动。
- 图例移到地图右下角、缩放控件上方，避免与底部楼层栏重叠。
- 仅调整电脑端（`min-width:981px`）；手机、平板、路线预览和导航模式保持原布局。
- 涉及文件：`src/styles/base.css`、`src/styles/panel.css`、`src/styles/map.css`，重新构建 `index.html`。

## v2.18 — 2026-12-04

### 手机首页操作区贴底、地图填满

- 手机首页的起终点输入框与「查看路线 / 开始导航」按钮组整体贴近屏幕底部。
- 地图区域自动延伸到操作栏上方，移除地图与操作栏之间的空白。
- 仅调整手机首页布局，桌面端、路线预览和导航模式保持不变。
- 涉及文件：`src/styles/panel.css`、`src/styles/map.css`，重新构建 `index.html`。

## v2.17 — 2026-12-04

### 设置弹窗、反馈入口与陀螺仪默认授权

- 地图右上角新增「设置」与「反馈」按钮；手机路线预览页放在顶部起终点条下方右侧，导航模式放在「结束」按钮左侧。
- 新增设置弹窗，集中放置校徽与「室内导航 / 深圳中学 · 全校区步行路线」、使用陀螺仪、使用教学楼电梯、距离说明和项目仓库入口。
- 「使用陀螺仪」由地图按钮改为设置弹窗中的开关，显示检测中 / 需要授权 / 已开启 / 已关闭 / 权限被拒绝等状态。
- 陀螺仪默认授权：非 iOS 设备检测到传感器后默认开启；iOS 在用户首次触摸或按键时自动请求方向权限。用户明确关闭过时不再自动请求，可在设置中重新授权。
- 反馈按钮指向 `https://v.wjx.cn/vm/euhnZf9.aspx`，新标签页打开。
- 设置弹窗支持右上角关闭、点击遮罩关闭、`Esc` 关闭；打开时锁定页面滚动。
- 涉及文件：`src/index.html`、`src/styles/settings.css`（新增）、`src/styles/panel.css`、`src/styles/navigation.css`、`src/js/15-compass.js`、`src/js/60-navigation.js`、`src/js/65-settings.js`（新增）、`README.md`、`docs/ARCHITECTURE.md`、`docs/COMPASS.md`，重新构建 `index.html`。

## v2.16 — 2026-12-04

### 手机端首页与路线入口调整

- 手机访问默认停留在首页，算路后不再自动进入全屏路线预览；摘要卡的「查看路线」按需打开预览，已在预览中重新算路时仍保持预览。
- 手机首页改为上半屏地图、下半屏操作；摘要卡仅保留「查看路线 / 开始导航」两个按钮，手机端隐藏距离、时长、楼层与概览标签（桌面端摘要保持原样）。
- 移除规划面板的分步路线列表（手机端与桌面端都不再显示）；路线步骤仍可在手机端路线预览与导航模式中查看。
- 移除输入框下方的独立快捷地点行，改为按输入框提供推荐：起点下拉顶部为数据中的校门（南门 / 东门），终点下拉顶部为年级（高一 / 高二）与班级选择，班级列表只包含房间目录中可导航的教室。
- 涉及文件：`src/index.html`、`src/styles/panel.css`、`src/styles/map.css`、`src/js/00-data.js`、`src/js/05-rooms.js`、`src/js/50-ui.js`、`src/js/60-navigation.js`、`src/js/70-app.js`、`README.md`、`docs/ARCHITECTURE.md`，重新构建 `index.html`。

## v2.15 — 2026-11-14

### 三号宿舍楼首层迁移至 L2

- 将该楼 `L1` 层的楼层数据整体迁到 `L2`：37 个节点（包间 ×5、就餐区 ×2、DT5、DT6、LT16 及走廊）、21 个多边形、10 个标签、10 个 POI，坐标与名称原样保留。
- 引用同步：节点的楼层下标（`nodes[][2]`）与 POI 的 `f` 一并改为 `L2`；楼层 `polys` / `labels` 从 `L1` 移到 `L2`；`L1` / `L2` 的 `bounds` 重算后不变。
- 连边修正：DT5、DT6 电梯边 12 → 6 m，LT16 楼梯边 18 → 9 m（均按 1 层差）；原 `240→335` 的 30.13 m 步行边因楼层抬升成为跨层边，改为楼梯边并计 30.13 + 9 = 39.13 m。迁移后全图无跨层步行边。
- 保留项：西侧校园步道节点 335 位于该楼轮廓外约 185 单位，连接教学楼与校园地面，仍留在 `L1`，不随该楼迁移。
- 校验：节点 5,874 / 边 6,722 / POI 1,874 均不变，单一连通分量；POI 与所属节点的坐标、楼层逐条一致；房间目录可定位 110 / 124 条不变；抽样算路「包间 → K1401」从 `L2` 起算、「DT5 → K0820」经 `L2` 换层。
- 涉及文件：`data/map-data.json`、`index.html`（重新构建）、`docs/DATA.md`。

## v2.14 — 2026-11-14

### 地图数据更新

- 数据来源：用户提供的官方地图快照 `map-data-new.json`（`meta.source` 为 `https://www.onemap.top/szzxtest/`，与 `scripts/build_data.py` 同一条 onemap 管线、同为 `jsonfmt` 格式；快照未标注导出日期，落盘时间为 2026-11-14）。该文件覆盖 `data/map-data.json`，旧数据备份为 `data/map-data.json.bak`（已被 `.gitignore` 忽略）。
- 数据现状：节点 5,874、边 6,722（其中同层 6,350、楼梯 206、电梯 151、入口 15）、POI 1,874；POI 的名称、楼层、坐标与替换前完全一致。
- 楼层几何变化集中在 `L1`（+2 多边形、-2 标签）、`L2` / `L3`（各 +1 多边形）与 `ground`（多边形数不变，点位有调整）；其余楼层的几何语义未变，仅部分数值由 `3930.0` 归一为 `3930` 这类写法差异。
- 校验：全图单一连通分量，1,874 个命名 POI 全部可达；房间目录可定位 110 / 124 条，与替换前完全一致。
- 涉及文件：`data/map-data.json`、`index.html`（重新构建，1.5 MB）、`README.md`、`docs/DATA.md`。

## v2.13 — 2026-11-07

### 手机端路线预览界面

- 新增手机端路线预览：算路完成后自动进入「全屏地图 + 底部路线卡」，路线以蓝色折线绘制在当前楼层，起终点与换层标记保持可见。
- 概览信息：总距离、预计步行时长、起终点（含所在楼层）、跨层 / 换层 / 楼梯 / 电梯标签；顶部固定返回、起终点（可点击修改）与交换按钮。
- 步骤默认折叠：点「路线详情」或上拉手柄展开，按楼层分组显示转向图标、指引文案、距离与当前步高亮；点「收起」或下拉手柄回到概览；点击步骤会收起抽屉并将该段路线移到抽屉上方。
- 底部抽屉用实测内容高度（`--m-peek`）控制露出高度，展开 / 收起用 `transform` 过渡；适配 320–430px 竖屏与 844×390 横屏，横屏时楼层栏改为左侧竖排、概览只保留核心信息。
- 取景新增预览留白：`previewInsets()` 避开顶部卡片、楼层栏与底部抽屉；`fitRouteOnFloor()` 只按当前楼层路线段计算包围盒，避免跨层路径把当前层路线挤到屏幕边缘；切换楼层、点击步骤都会重新取景。
- 流程：搜索、快捷标签、地图点选、交换后自动打开预览；返回键回到规划面板，摘要卡新增「查看路线预览」入口；开始导航收起预览，结束导航后回到预览；跨断点缩放自动进入 / 退出预览。
- 桌面端行为不变；更新 `docs/images/screenshot-mobile.png` 为新的预览界面。
- 涉及文件：`src/index.html`、`src/styles/mobile-preview.css`（新增）、`src/js/55-preview.js`（新增）、`src/js/00-data.js`、`src/js/20-view.js`、`src/js/50-ui.js`、`src/js/60-navigation.js`、`src/js/70-app.js`、`src/styles/panel.css`、`README.md`、`docs/ARCHITECTURE.md`，重新构建 `index.html`。

## v2.12 — 2026-11-07

### 「使用电梯」改为「使用教学楼电梯」

- 开关收窄为只控制教学楼电梯：此前关闭时会屏蔽全部电梯边，实际只有教学楼电梯禁止学生使用，现在仅屏蔽 `building = 教学楼` 的电梯边，宿舍、行政楼、文体楼等其他楼栋电梯始终可用。
- 命名统一：状态字段 `state.useLift` → `state.useTeachingLift`，`dijkstra()` 形参同步更名；DOM 标识 `liftToggle` → `teachingLiftToggle`。
- 新增持久化：开关状态写入 `localStorage["sms.teachingLift"]`，默认关闭；启动时读取并同步按钮 `on` 类与 `aria-checked`。
- 文案更新：标签「使用教学楼电梯」、副标题「学生请走楼梯；其他楼栋电梯不受此开关影响」、无路线提示「…可尝试开启教学楼电梯」、脚注补充电梯折算。
- 涉及文件：`src/index.html`、`src/js/00-data.js`、`src/js/30-router.js`、`src/js/70-app.js`、`docs/ARCHITECTURE.md`、`README.md`。

## v2.11.1 — 2026-11-07

### 修复点击/拖拽地图时页面文字被选中

- 现象：桌面浏览器里拖动地图时，浏览器会从 SVG 房间标注开始建立原生文字选区，长距离拖拽可一次选中上百个标注字符，看起来像地图文字被全选；指针移出地图后选区还会蔓延到侧栏标题。
- 原因：`touch-action:none` 只约束触屏，鼠标按下仍会触发浏览器原生选区；拖拽期间 `#world` 的 `transform` 每帧变化，选区范围随之不断扩大。
- 修复：`.map-wrap` 及其子元素统一 `user-select:none`（含 `-webkit-` 前缀，覆盖楼层标题、图例等浮层）；`#map` 上拦截 `selectstart` / `dragstart`；拖拽期间给 `body` 加 `map-dragging` 锁住整页选区，`pointerup` 或窗口失焦后解除；地图按下时清掉页面残留选区。
- 交互行为不变：点选取点、拖拽平移、双指捏合、双击缩放、悬停提示均正常，侧栏文字仍可正常选中。
- 涉及文件：`src/styles/map.css`、`src/js/20-view.js`，重新构建 `index.html`。

## v2.11 — 2026-11-06

### 文档全面重写（对标头部前端项目实践）

- 参考 GitHub Star 前 10 的热门前端项目（freeCodeCamp、React、Vue、Bootstrap、Next.js、three.js、axios、Angular、Ant Design、Material UI）的文档写法重写项目文档：
  - README 重排为首屏（定位 + 徽章 + 快速导航链接 + 截图）→ 功能特性 → 快速开始 → 使用说明 → 环境与兼容 → 开发与构建 → 项目结构 → 文档索引 → 常见问题 → 数据限制 → 贡献 → 许可证；
  - 新增界面截图 `docs/images/`（规划界面、导航模式、移动端），次要截图用 `<details>` 折叠；
  - 新增 `CONTRIBUTING.md`（贡献流程、本地开发约定、文档规范、代码风格）；
  - `docs/` 四篇文档（ARCHITECTURE / DATA / BUILD / COMPASS）统一补充「← 返回 README」导航与章节目录；
  - README 新增 FAQ 章节（指南针权限、房间无法定位、单文件取舍、旋转性能等）。
- 不涉及运行时行为变化，`index.html` 无改动。

## v2.10 — 2026-11-06

### 地图房间标签改为两行（名称 + 编号）

- 房间标记由「仅编号」改为两行：第一行房间名称（取自 `data/room.json`），第二行房间编号；名称加粗深色、编号浅灰，同处一个 `<text>` 标记内居中换行。
- 碰撞避让按两行文本框计算；当前缩放放不下名称时自动退回只显示编号，缩放后自动恢复两行，保证原有标注密度与可读性。
- 未在目录中的房间、以及名称以「未命名」开头的房间仍只显示编号。
- `src/js/05-rooms.js` 新增编号索引 `ROOM_BY_NO`；`src/js/10-floorplan.js` 调整标签构建、样式与布局逻辑。

## v2.9 — 2026-11-06

### 导入最新房间目录（2026-11-04 版，123 条）

- `data/room.json` 全量替换为最新房间目录：123 条，其中功能室 65、教室 47、办公室 11。
- 新增 `scripts/check_rooms.py`：校验字段、分类取值、编号重复，并对照 `data/map-data.json` 报告哪些房间可定位。
- 搜索无结果时增加目录提示：房间在目录中但地图未标注时，显示「暂无地图位置，无法规划路线」。
- 已知数据缺口（不影响构建与运行）：
  - 20 条编号在 `map-data.json` 中不存在（E/F/I 栋部分房间、图书馆 A–D 区、校史馆、小卖部、琴房等），搜索时会给出提示但无法导航；
  - A233（母婴室）、C204（中医科）、C205（全科诊室）在地图中只有卫生间类 POI，定位可能不准，建议核对底图编号。

## v2.8 — 2026-11-06

### 房间目录改为标准化 `room.json`

- `data/classroom-map.json`（班级 ↔ 教室）改为 `data/room.json`：顶层 `date` + `data[]`，条目统一为 `room_number` / `name` / `category`（取值：教室 / 功能室 / 宿舍 / 办公室）。
- `src/js/05-classrooms.js` → `src/js/05-rooms.js`：按房间名称或编号匹配 POI；同一编号有多个 POI（如 `B101` 教室与卫生间）时优先取教室类；搜索结果展示房间名 + 编号 + 分类。
- 名称查询忽略空格与括号，`高一(1)班`、`高一1班` 等价。
- `scripts/build.py` 改读 `data/room.json`，内联为 `window.ROOM_DATA` 并生成 `data/room.js`；文件缺失时以空目录兜底。
- 同步更新 `src/index.html`、`.gitignore` 与 README / ARCHITECTURE / DATA / BUILD 文档。

## v2.7 — 2026-11-01

### 目录重排：脚本集中到 scripts/，配置并入 data/

- `data/build_data.py` → `scripts/build_data.py`，与 `scripts/build.py` 同目录；输出与原始缓存仍写回 `data/map-data.json` 与 `data/raw/`，管线不变。
- `config/` 目录取消，`classroom-map.json` / `classroom-map.js` 并入 `data/`，与 `map-data.*` 同目录。
- 同步更新 `scripts/build.py`、`src/index.html`、`.gitignore` 与 README / BUILD / DATA 文档中的路径引用。

## v2.6 — 2026-11-01

### 项目清理：移除冗余文件

- 将 `data/wenti_floors.py` 的楼层合并逻辑内联进 `data/build_data.py`（`merge_wenti_floors`），删除独立脚本文件；数据重新生成管线不受影响，内联输出与原脚本逐字节一致。
- 核查其余文件：`src/js` 10 个模块均被 `index.html` 引用；`config/classroom-map.js`、`data/map-data.js` 为生成产物、已正确 gitignore；`tools/`（地图数据可视化编辑器 + 文档）为正式工具，保留并在 README 结构中标注。

## v2.5 — 2026-10-31

### 楼层编码统一（文体楼并入 L 编码）

- 取消 F2/F3/F4 的特殊编码，文体楼楼层并入全校区统一的 L 编码：GF1→L2、文体楼原 L2→L3、GF2→L4，与同层其他楼合并显示。
- 楼层栏现为 L1–L15 + 室外 + B1，不再有 GF1/GF2 或 F2/F3/F4。
- 垂直边权重按新层级差重算（9.0 楼梯 / 6.0 电梯 × 层高差），「上 N 层」与距离一致。
- 几何数据零损失；`data/wenti_floors.py` 改为直接产出合并后的 L 编码，`build_data.py` 末尾自动调用。
- 路由验证：形体室→L4、化妆间→L3、D202 仍在 L2，均正常可达。

## v2.4 — 2026-10-31

### 班级↔教室映射配置化 + 项目仓库入口

- 新增独立配置 `config/classroom-map.json`：班级 ↔ 教室编号映射，每年班级/教室变动只改该文件，无需改业务代码。
- 新增 `src/js/05-classrooms.js` 读取配置（构建时内联为 `window.CLASSROOM_MAP`）。
- 搜索支持班级直达：输入「高一(1)班」或简写「高一1班」，结果显示「班级名 · 教室号」，选中即定位到该教室。
- 面板底部新增「项目仓库」入口，链接到 GitHub 仓库（含图标与外链箭头），不影响现有布局与功能。

## v2.3 — 2026-10-31

### 文体楼楼层重编号

- 文体楼的楼层数据调整为正式楼层：`GF1`→`F2`、`GF2`→`F4`，原 `L2` 中属于文体楼的部分拆到 `F3`。
- `L2` 仅保留教学楼 / 行政楼 / 宿舍等共用部分，其他楼不受影响（D202 等仍在 L2）。
- 新增 `data/wenti_floors.py` 完成重映射；`build_data.py` 末尾自动调用，可对已生成的 `map-data.json` 单独运行完成一次性迁移。
- 拆分判据：多边形 / 标签 / 节点 / POI 统一按「文体楼空间包围盒」归属（`build_data.py` 的就近楼栋推断会把 LT-62 这类楼梯误标成行政楼，故以坐标兜底）。
- 几何数据零损失（82410 点、3217 多边形、1798 标签、6697 节点/边、1874 POI 不变）；`edges` 无需改动。

## v2.2.1 — 2026-10-31

### 修复旋转闪烁 / 卡顿

- 根因：`#floorLayer` 的 `filter:drop-shadow` 在旋转时每帧重建离屏滤镜表面（实测 112–126 ms 长帧）；浮层 `backdrop-filter` 每帧重采样背景。
- 移除上述装饰性滤镜，浮层改为近乎不透明的浅色底，视觉基本不变。
- `containerSize()` 增加尺寸缓存与 `ResizeObserver` 失效，消除旋转期间每帧的强制布局。
- 标签 / 标记 / 比例尺 / 指针均改为「值变化才写 DOM」。
- 旋转缓动改为时间步长归一化，不同刷新率下速度一致；掉帧后自动追赶。
- 新增 `?nav=1`（直接进入导航）与 `?perf=1`（帧间隔写入标题栏）两个调试参数。
- 修复导航模式切换时因缓存导致的取景偏移。

## v2.1 — 2026-10-31

### 指南针 / 朝向旋转

- 新增 `src/js/15-compass.js`：能力检测、iOS 权限申请、绝对方向读取、EMA 平滑、rAF 旋转动画。
- 地图右上角新增“朝向”开关：支持时默认开启并记住选择；不支持时灰色禁用，点击弹出原因。
- 仅导航模式旋转：规划页保持正北；开始导航后地图旋转，使屏幕上方对应设备朝向。
- 旋转以可用区域中心为锚点，改造了 `applyView / fitBounds / screenToMap / zoomAt / 拖拽`，缩放与点选不漂移。
- 房间标签、起终点与换层标记反向旋转，始终保持正立。
- iOS 13+ 点击“授权”后请求方向权限；HTTPS/localhost 限制与状态说明见 `docs/COMPASS.md`。
- 新增调试参数 `?compass=sim&heading=90`、`?compass=unsupported`、`?compass=prompt`。

## v2.0 — 2026-10-31

### 架构

- 从单文件模板拆分为多文件开发：`src/index.html` + 4 个 CSS + 8 个 JS 模块 + 独立校徽资源。
- 新增 `scripts/build.py`：内联 CSS / JS / 校徽 / 地图数据，产出单文件离线网页。
- 新增 `README.md` 与 `docs/`（架构、数据、构建、变更）。
- 数据抽取与打包分离：`data/build_data.py` 只负责地图数据，`scripts/build.py` 只负责打包。

### 界面

- 品牌图标由文字“深中”替换为 **深圳中学校徽**（透明底 PNG，来源：深圳中学官网校徽页）。
- 摘要卡新增 **“开始导航”** 按钮。
- 新增全屏导航模式：
  - 顶部深绿色指令条：大方向图标、当前指令、距离 / 楼层 / 步数；
  - 底部路段卡：**当前路段矢量缩略图（图像）** + 剩余距离 / 时间 + 进度条 + **上一步 / 下一步**；
  - 地图自动切换楼层并按导航留白取景，当前路段高亮；
  - 支持键盘 `←` / `→` / `Esc`；
  - 最后一步按钮变为“完成”，点击结束导航。
- 导航缩略图按楼层裁剪、绘制房间多边形与路线，换层步骤自动纳入附近房间避免空白。
- 站点 favicon 同步替换为校徽。

### 优化

- 导航模式短步骤最小视野 70 m，避免 19 m 的步骤把地图放得过大。
- 剩余距离按步骤权重从总距离递减，末步显示“已到达”。
- 构建产物约 1.48 MB，仍为零外部依赖。

## v1.0 — 2026-10-30

- 首个可用版本：单文件 `index.html`。
- 19 层矢量平面图、1,874 个可搜索地点、Dijkstra 最短路。
- 分步指引（方向 / 距离 / 楼层）、逐层路线、换层气泡。
- 搜索 + 地图点选 + 快捷地点；默认楼梯、可选电梯。
- 跨层边推断、室外入口接入、J 栋入口补丁。
