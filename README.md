<div align="center">

# 深圳中学室内导航 · SMS Navigator

**纯静态、可部署到任意静态站点的校园室内导航应用** —— 搜索教室或班级，按楼层给出分步步行指引；桌面与手机均为地图优先界面，手机上提供底部抽屉、路线预览与指南针朝向旋转。

[![License: GPL v3](https://img.shields.io/badge/License-GPLv3-blue.svg)](LICENSE)
[![GitHub Pages](https://img.shields.io/badge/GitHub%20Pages-在线体验-2ea44f?logo=githubpages)](https://anat0le7204.github.io/SMS_Navigator/)
[![Static Build](https://img.shields.io/badge/构建-纯静态%20dist-success.svg)](#开发与构建)
[![Vite + Vue + TypeScript](https://img.shields.io/badge/Vite%208-Vue%203.5-TypeScript%205.9-646CFF.svg)](#开发与构建)
[![PRs Welcome](https://img.shields.io/badge/PRs-welcome-brightgreen.svg)](CONTRIBUTING.md)

[在线体验](https://anat0le7204.github.io/SMS_Navigator/) · [快速开始](#快速开始) · [使用说明](#使用说明) · [开发](#开发与构建) · [文档](#文档) · [反馈问题](https://github.com/Anat0le7204/SMS_Navigator/issues) · [变更记录](docs/CHANGELOG.md)

</div>

![规划界面](docs/images/screenshot-planning.png)

<details>
<summary>更多界面截图（导航模式 / 移动端）</summary>

| 导航模式 | 移动端路线预览 |
|---|---|
| ![导航模式](docs/images/screenshot-navigation.png) | ![移动端路线预览](docs/images/screenshot-mobile.png) |

</details>

## 目录

- [功能特性](#功能特性)
- [快速开始](#快速开始)
- [使用说明](#使用说明)
- [环境与兼容](#环境与兼容)
- [开发与构建](#开发与构建)
- [项目结构](#项目结构)
- [文档](#文档)
- [常见问题](#常见问题)
- [数据来源与限制](#数据来源与限制)
- [贡献](#贡献)
- [许可证与致谢](#许可证与致谢)

## 功能特性

- 🗺️ **官方地图数据** —— 基于深圳中学官方室内地图（onemap.top）的 17 层矢量平面图（L1–L15 + 室外 + B1），5,888 个路网节点、1,878 个命名可搜索地点。
- 🔍 **教室与班级直达** —— 输入教室号（`D202`）、班级（`高一(1)班` / `高一1班`）或功能室名称即可定位；每学年房间变动只需修改 `data/room.json`。支持推荐校门、年级 / 班级下拉联动选择、常用地点与地图点选。
- 🧭 **地图优先 / 移动优先界面** —— 桌面为全屏地图 + 左侧悬浮规划卡片；手机为全屏地图 + 顶部上移楼层栏 / 设置按钮 + 底部校徽首页卡片 / 路线摘要卡片（路线态顶部显示可编辑的起终点 pill）。搜索、起终点、路线详情与设置共用可拖拽的底部抽屉，桌面弹窗映射为可访问的 Dialog。
- 🚶 **分步步行指引** —— Dijkstra 最短路 + 转角识别，每步给出方向、距离、所在楼层，换层单独成步（“走楼梯 A2，上 1 层”）；支持同层 / 整条路线取景与楼层切换。
- 📱 **手机路线预览与导航** —— 算路后先显示底部路线摘要卡片，点「查看路线」打开可折叠 / 展开的路线详情抽屉；点步骤会收起抽屉并将该段移到地图可视区。导航为全屏地图上的顶部指令条 + 底部当前路段缩略图，支持按钮与方向键切换、进度与完成。
- 🧭 **指南针朝向旋转** —— 默认授权陀螺仪；Android / 桌面检测到传感器后自动开启，iOS 在首次轻触 / 点击 / 按键时自动请求权限。导航模式下地图随设备朝向旋转，文字与标记保持正立。
- ⚙️ **设置与反馈** —— 设置抽屉 / 弹窗集中放置陀螺仪方向、教学楼电梯、距离说明与帮助链接；导航指令条同样提供设置与反馈入口。
- 📴 **纯静态多文件构建** —— Vite 8 构建到 `dist/`（`base: "./"` 相对路径资源），无 CDN、无外部字体、无运行时外部网络请求；可部署到任意静态服务器、子路径或 GitHub Pages。
- 🏫 **学生友好的楼层策略** —— 默认不使用教学楼电梯（学生走楼梯），可切换「教学楼电梯」开关（教职工 / 访客）；宿舍、行政楼、文体楼等其他楼栋电梯不受该开关限制。

## 快速开始

### 方式一：在线体验

打开 GitHub Pages 部署站点（无需安装任何东西）：

**https://anat0le7204.github.io/SMS_Navigator/**

### 方式二：本地开发与构建

需要 Node 24 LTS（见 `.nvmrc`）与 npm：

```bash
git clone https://github.com/Anat0le7204/SMS_Navigator.git
cd SMS_Navigator
npm ci
npm run dev       # 本地开发：http://127.0.0.1:5173/
npm run build     # 类型检查、数据校验、构建静态产物到 dist/ 并检查产物
npm run preview   # 预览 dist/：http://127.0.0.1:4181/
```

请通过 `npm run dev` / `npm run preview` 或任意 HTTP(S) 静态服务器访问；不支持双击 `index.html` 以 `file://` 方式运行。完整开发、校验与测试命令见 [docs/BUILD.md](docs/BUILD.md)。

### 方式三：部署到 GitHub Pages / 任意静态站点

运行 `npm run build` 后，把 `dist/` 目录作为静态站点发布；构建使用相对 `base: "./"`，部署在域名根路径或仓库子路径下都可直接工作。仓库已准备 [`.github/workflows/pages.yml`](.github/workflows/pages.yml)：推送到 `main` 或手动触发 `workflow_dispatch` 时执行完整质量门槛，上传 `dist/` 并用 `actions/deploy-pages` 发布。首次启用时需要在仓库 Settings → Pages 中将 Source 设为 **GitHub Actions**；工作流运行前不会修改远端 Pages 配置。

## 使用说明

### 搜索与选点

1. 桌面端在左侧规划卡片、手机端在底部首页卡片点击起点 / 终点打开搜索界面，支持教室号、房间名、班级名、校门（如「南门」「东门」）。
2. 输入班级时忽略空格与括号：`高一(1)班` 与 `高一1班` 等价，结果显示「班级名 · 教室号」。
3. 输入框为空时显示推荐校门、年级 / 班级联动选择（先选择年级，再从下拉框选择对应班级）与常用地点；输入后显示搜索建议。桌面建议内联在规划卡片中，手机建议在输入框上方浮层显示。可按 `↑` / `↓` 选择、`Enter` 确认、`Esc` 关闭建议。
4. 手机端搜索抽屉默认展开且不自动聚焦输入框；点击起点 / 终点字段可切换当前端点并更新下方默认推荐，不唤起键盘，点选校门、常用地点或选择年级与班级后直接填入。点击当前激活输入框一次即聚焦并唤起键盘（抽屉折叠、建议浮层出现在输入框上方）；关闭键盘后若搜索词为空，抽屉恢复展开并重新显示推荐地点。选完一端后自动切到另一端继续选择。
5. 起点 / 终点右侧图钉可进入地图点选模式；点到楼层平面外会提示「请点在楼层平面内」。
6. 起点与终点相同或楼梯方案不可达时会出现明确错误卡片；不可达时可打开设置或直接「允许电梯并重新规划」。

### 路线预览与导航

1. 桌面端路线生成后，左侧卡片显示摘要与按楼层分组的路线详情；点步骤会聚焦对应路段。
2. 手机端算路后先显示底部路线摘要卡片（距离、预计时长、楼层变化、换层次数、楼梯 / 电梯次数与概览标签）；点「查看路线」打开路线详情抽屉。
3. 路线详情抽屉支持折叠 / 展开、拖拽、`Esc` 关闭与焦点管理；点击某一步会收起抽屉并将该段移到地图可视区。
4. 点击 **开始导航** 进入全屏导航模式：顶部当前指令条 + 底部当前路段缩略卡，支持「上一步 / 下一步 / 完成」与 `←` / `→` 键盘切换；`Esc` 或退出按钮结束导航并回到原路线摘要。
5. 地图上的缩放、整层、整条路线按钮以及楼层栏由命令式地图模块驱动；手机横屏时楼层栏改为左侧竖排。

### 设置

设置中提供陀螺仪方向开关与状态说明、教学楼电梯开关、距离与时间说明、反馈问卷和项目仓库链接。手机端为可折叠 / 拖拽的底部抽屉，通过顶部灰色拖拽条折叠或展开，右上角仅保留关闭按钮；桌面端为 Dialog 浮层，都支持 `Esc` 关闭与焦点恢复。

> 首次打开页面不会预填起点或终点；请通过搜索、地图点选或 `?start=南门&end=D202` 指定起终点。

### 键盘快捷键

| 按键 | 作用 |
|---|---|
| `↑` / `↓` | 搜索建议上下选择 |
| `Enter` | 选中建议 |
| `Esc` | 关闭搜索建议 / 设置 / 路线详情，或退出导航 |
| `←` / `→` | 导航模式下切换上一步 / 下一步 |

### 路线策略

- **距离为路网估算值**：坐标按 1 单位 ≈ 0.1 m 折算，跨层按楼梯 9 m/层、电梯 6 m/层当量计算。
- 默认**不使用教学楼电梯**（只走楼梯）；打开「教学楼电梯」开关后才会把教学楼电梯纳入寻路，其他楼栋电梯始终可用。

## 环境与兼容

| 项目 | 说明 |
|---|---|
| 浏览器 | 目标下限 iOS 16.4+ / Safari 16.4+，以及同期 Chrome / Edge / Firefox |
| 运行方式 | 纯静态多文件 `dist/`，通过 HTTP(S) 静态服务器访问（不支持 `file://` 双击） |
| 移动端 | 支持触摸拖拽、双指缩放；软键盘弹出时底部抽屉紧贴键盘上方并按内容收紧高度；全屏地图 + 顶部楼层栏 / 路线 pill + 底部抽屉 / 卡片；微信内置浏览器安全区适配 |
| 指南针 | 需要 HTTPS 或 localhost + 设备方向传感器；iOS 在首次轻触 / 点击 / 按键时自动请求权限，也可在设置中手动开关或重试 |
| 构建环境 | Node 24 LTS + npm（提交 `package-lock.json`）；Vite 8.4 + Vue 3.5 + strict TypeScript 5.9；Vant 4.10 + Reka UI 2.12 + Tailwind CSS 4.3 + Lucide 1.95；数据由 Zod 4 在构建 / 测试期校验，Zod 不进入运行时产物 |

## 开发与构建

源码位于 `src/`，使用 Vite 8 + Vue 3.5 + strict TypeScript ES modules；根目录 `index.html` 是 Vite 入口，`src/main.ts` 显式导入样式、挂载 Vue 应用并启动命令式地图模块。UI 表面通过 `src/ui/bridge.ts` 与命令式地图 / 路线 / 指南针逻辑同步；路由与浮层状态由单一地图壳和显式状态切片管理，不引入 vue-router 或 Pinia。

```bash
source "$HOME/.nvm/nvm.sh" && nvm use 24
npm ci

npm run dev           # 开发服务：http://127.0.0.1:5173/
npm run build         # vue-tsc + Vite 构建（含数据校验）+ check:dist，输出 dist/
npm run preview       # 预览 dist/：http://127.0.0.1:4181/

npm run typecheck     # vue-tsc --noEmit
npm run lint          # ESLint 10 + typescript-eslint + eslint-plugin-vue
npm run format:check  # Prettier 3.10
npm run validate:data # 用 Zod 4 schema 校验 data/map-data.json 与 data/room.json
npm run test:unit     # Vitest 5：数据 schema 与纯工具测试
npm run test:e2e      # Playwright 1.66.1：构建产物端到端行为测试与视觉基线
npm run check:dist    # 检查 dist/ 相对路径、无外链资源、无运行时网络请求、无 Zod
```

数据编辑相关：地图与房间数据保持独立可编辑文件 `data/map-data.json`、`data/room.json`，直接通过 JSON import 进入源码；修改后运行 `npm run validate:data`（`npm run build`、`npm run dev` 启动与 `npm run test:unit` 也会校验）。数据非法时构建与测试会失败。历史 Python 数据报告脚本 `scripts/check_rooms.py` 仍可选用于查看无法定位的房间，构建流程不依赖 Python。

### 调试参数与本地存储

开发调试参数（追加到 URL；均为非敏感、可选行为）：

| 参数 | 作用 |
|---|---|
| `?start=南门&end=D202` | 按搜索词预填起点 / 终点（不带参数时起点 / 终点为空） |
| `?f=L2&z=1.2&cx=4000&cy=4000` | 指定初始楼层、缩放与中心（无 `z` 时按楼层取景） |
| `?nav=1` | 有路线时直接进入导航模式 |
| `?perf=1` | 旋转性能探针，把帧间隔写入页面标题 |
| `?compass=sim&heading=90` | 模拟支持指南针并固定朝向 90° |
| `?compass=check` | 指南针来源换算 / 屏幕角 / 环绕自动检查 |
| `?compass=unsupported` / `prompt` / `denied` | 模拟不支持 / 待授权 / 权限被拒状态 |

调试钩子：模拟模式下可用 `window.__compassSetHeading(angle)`；`?compass=check` 写入 `window.__compassCheck` 与 `#compassCheckJson`；导航状态可由 `window.__navStatus()` 读取。localStorage key：`szzx.compass`（指南针偏好 `"1"` / `"0"`）与 `sms.teachingLift`（教学楼电梯偏好 `"1"` / `"0"`）。详见 [docs/BUILD.md](docs/BUILD.md) 与 [docs/COMPASS.md](docs/COMPASS.md)。

## 项目结构

```
.
├─ .github/workflows/pages.yml  # GitHub Pages 构建与部署工作流（main / workflow_dispatch）
├─ index.html                   # Vite 入口页
├─ src/
│  ├─ main.ts                   # 导入样式、挂载 Vue 应用、启动命令式模块
│  ├─ App.vue                   # 地图壳 + Planner / Navigation / Settings 表面切换
│  ├─ ui/                       # Vue 表面、共享组件（AdaptiveSheet / BaseDialog）与 bridge
│  ├─ js/                       # strict TypeScript ES modules：地图 / 路线 / 指南针 / 导航 / 搜索 / 编排
│  ├─ schemas/                  # Zod 4 数据 schema（map-data.ts / room.ts）与校验入口
│  ├─ styles/                   # theme / base / ui / planner / map / route-preview / nav
│  └─ assets/badge.png          # 深圳中学校徽（透明底）
├─ scripts/
│  ├─ validate-data.ts          # Node 24 数据校验 CLI（npm run validate:data）
│  ├─ check-dist.mjs            # dist/ 静态产物与无外链检查
│  ├─ check_rooms.py            # 可选房间可定位性报告
│  └─ jsonfmt.py                # 数据 JSON 格式化工具
├─ data/
│  ├─ room.json                 # 房间目录：编号 / 名称 / 分类（每学年改动只改这里）
│  └─ map-data.json             # 结构化离线地图数据
├─ tests/                       # Playwright 行为测试 + Vitest schema / 纯工具测试
├─ tools/                       # 地图数据可视化编辑器（map-editor.html + 使用手册）
├─ dist/                        # npm run build 生成的静态构建产物（gitignore）
└─ docs/                        # 文档与截图
```

## 文档

| 文档 | 内容 |
|---|---|
| [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) | 架构说明：Vite 入口、Vue 表面与共享组件、bridge 状态切片、命令式地图 / 路线 / 指南针、搜索与数据 schema |
| [docs/DATA.md](docs/DATA.md) | 数据说明：地图来源、楼层编码、路网与跨层推断、房间目录格式与已知缺口 |
| [docs/COMPASS.md](docs/COMPASS.md) | 指南针与朝向旋转：检测 / 授权、旋转实现、性能、调试参数与存储 |
| [docs/BUILD.md](docs/BUILD.md) | 构建与开发：Node 24 / Vite / Vue / TS、数据校验、质量工具、静态部署与 GitHub Actions |
| [docs/CHANGELOG.md](docs/CHANGELOG.md) | 变更记录（语义化版本） |
| [CONTRIBUTING.md](CONTRIBUTING.md) | 贡献指南与文档规范 |
| [tools/使用手册.md](tools/使用手册.md) | 地图数据编辑器使用手册 |

## 常见问题

**Q：设置里的「陀螺仪方向」不可用？**<br>
设备不支持方向传感器，或页面不在 HTTPS / localhost 下（浏览器安全策略）。iPhone / iPad 需在首次轻触 / 点击 / 按键时允许方向权限（页面加载时无法无交互弹出授权框）；若拒绝过，可在设置中点击陀螺仪开关重试。详见 [docs/COMPASS.md](docs/COMPASS.md)。

**Q：每年班级 / 教室变动了怎么办？**  
只改 `data/room.json`（房间编号 → 名称 → 分类），然后运行 `npm run validate:data` 校验、`npm run build` 重新构建 `dist/`。业务代码无需改动。

**Q：某房间搜得到但无法规划路线？**  
该房间在 `room.json` 有登记、但官方地图数据里没有对应标注点，界面会提示「暂无地图位置」。属于已知数据缺口（详见 [docs/DATA.md](docs/DATA.md) 第 7 节）。

**Q：如何部署到仓库子路径或其他静态服务器？**<br>
`npm run build` 生成的 `dist/` 使用相对路径资源，可直接放到任意静态目录或 GitHub Pages 子路径；也可以把 `dist/` 直接作为站点根。GitHub Actions 工作流见 `.github/workflows/pages.yml`，详见 [docs/BUILD.md](docs/BUILD.md)。

**Q：导航中地图旋转卡顿或闪？**  
已对旋转路径做缓存与写入去重。如仍遇到，可用 `?perf=1` 探针测量并附数据提 [Issue](https://github.com/Anat0le7204/SMS_Navigator/issues)。

## 数据来源与限制

- 地图数据来自 `https://www.onemap.top/szzxtest/` 的公开接口，仅用于校内导航演示。
- 坐标为地图单位（1 单位 ≈ 0.1 m）；楼层高度字段缺失，跨层按楼梯 9 m/层、电梯 6 m/层折算。
- 原始路网没有显式跨层边，垂直连接由同名楼梯/电梯 + 相邻楼层 + 坐标匹配推断；室外校门到 L1 为合成边；J 栋入口为补丁边。详见 [docs/DATA.md](docs/DATA.md)。
- 房间以编号为主；名称与分类由 `data/room.json` 补充，未登记的房间仍可按编号搜索。
- 班级名称、无障碍信息、电梯运行时间不在数据中。

## 贡献

欢迎提交 Issue 与 Pull Request —— 修 bug、补房间数据、改进指引文案都算贡献。动手前请阅读 [CONTRIBUTING.md](CONTRIBUTING.md)（含文档规范与本地开发约定）。

## 许可证与致谢

- 本项目以 [GNU General Public License v3.0](LICENSE) 开源。
- 地图数据：深圳中学室内地图（onemap.top），仅用于校内导航演示。
- 校徽：深圳中学官网“校徽校旗”页面（shenzhong.net），仅作校内识别使用。
- 本项目与学校官方无隶属关系，地图与导航结果仅供参考。
