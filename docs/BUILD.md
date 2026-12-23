# 构建与开发

[← 返回 README](../README.md) · [变更记录](CHANGELOG.md)

## 目录

- [环境](#环境)
- [开发预览](#开发预览)
- [质量命令](#质量命令)
- [数据校验](#数据校验)
- [静态构建与部署](#静态构建与部署)
- [GitHub Actions Pages 工作流](#github-actions-pages-工作流)
- [测试与视觉基线](#测试与视觉基线)
- [调试参数与本地存储](#调试参数与本地存储)
- [新增模块约定](#新增模块约定)
- [文件命名](#文件命名)

## 环境

- Node 24 LTS（见 `.nvmrc`；`package.json` 的 `engines` 要求 `>=24`）与 npm（提交 `package-lock.json`）
- 现代浏览器；目标浏览器下限为 iOS 16.4+ / Safari 16.4+，以及同期 Chrome / Edge / Firefox
- 使用 nvm 时：

```bash
source "$HOME/.nvm/nvm.sh" && nvm use 24
npm ci
```

首次运行端到端测试需要安装 Playwright Chromium：

```bash
npx playwright install chromium
# Linux CI 或缺少系统依赖时：
npx playwright install --with-deps chromium
```

## 开发预览

```bash
npm run dev
```

默认在 `http://127.0.0.1:5173/` 提供开发服务（端口由 `vite.config.ts` 固定）。修改 `src/**/*.ts`、`src/**/*.vue`、`src/styles/*.css`、`src/schemas/*.ts` 或 `data/*.json` 后由 Vite 热更新，不需要生成任何数据包装文件。

根目录 `index.html` 是 Vite 入口页，`src/main.ts` 显式导入全部样式、挂载 `App.vue`，随后加载并启动 `src/js/70-app.ts` 的命令式地图模块。所有源码使用 ES module `import` / `export`，不依赖脚本加载顺序或共享全局词法环境。

> 开发 / 预览 / 构建不会改写 `data/*.json`；地图数据与房间目录直接通过 JSON import 进入源码。若修改了 `data/map-data.json` 或 `data/room.json`，开发服务启动与构建时会自动做 Zod 校验，也可手动执行 `npm run validate:data`。

## 质量命令

```bash
npm run typecheck     # vue-tsc --noEmit（strict TypeScript，含 .vue / 配置 / 测试）
npm run lint          # ESLint 10 + typescript-eslint + eslint-plugin-vue
npm run format:check  # Prettier 3.10 检查
npm run format        # Prettier 自动格式化（src/styles 等有意忽略）
npm run validate:data # Node 24 执行 scripts/validate-data.ts，校验两个 JSON 文件
npm run check:docs    # 检查活跃文档 / agent 指令是否引用已移除入口、旧 DOM 或 PDR
npm run check:unused  # 检查 src/ui 下未使用的 Vue 组件与未引入的样式文件
npm run check:consistency # 检查外部链接与 980/981 断点是否统一从共享模块导入
npm run check:tokens  # 检查 Vue 表面样式 / 模板不再硬编码颜色，统一使用 theme.css 语义令牌
npm run check:repo    # 一次运行 check:docs / check:unused / check:consistency / check:tokens（CI 同命令）
npm run test:unit     # Vitest 5：tests/unit/*.test.ts
npm run build         # vue-tsc + vite build（含数据校验）+ check:dist
npm run check:dist    # 单独检查 dist/ 产物（build 已自动执行）
npm run test:e2e      # Playwright 1.66.1：构建 dist 后运行浏览器行为测试与视觉基线
```

`tsconfig.json` 开启 `strict`、`noUnusedLocals`、`noUnusedParameters`、`verbatimModuleSyntax` 等选项；`eslint.config.js` 忽略构建产物与数据目录，但覆盖所有源码、配置、脚本与测试。提交前应至少运行 `typecheck`、`lint`、`format:check`、`validate:data`、`check:repo`、`test:unit` 与 `test:e2e`。`check:repo` 聚合文档/指令新鲜度、未使用代码、共享常量/断点与语义令牌四项检查（CI 运行同一命令）；`check:tokens` 只检查 Vue 新表面样式与组件，地图渲染调色板（`map.css`）与令牌定义（`theme.css`）是唯一允许出现原始色值的例外。规则与检查的对应表见根目录 [AGENTS.md](../AGENTS.md)。

## 数据校验

数据结构定义在：

- `src/schemas/map-data.ts`：`map-data.json` 的 meta、楼层、多边形、标签、节点 / 边元组、POI，以及楼层顺序、节点索引、边端点、POI 楼层 / 节点引用完整性；
- `src/schemas/room.ts`：`room.json` 的日期格式、房间条目字段、分类枚举、严格字段集合与编号唯一性。

```bash
npm run validate:data
```

校验在 `vite build` / 开发服务启动的 `buildStart` 阶段自动执行；数据非法时构建失败，`npm run test:unit` 中的 Zod schema 测试也会覆盖合法与非法样例。客户端业务代码只以 `import type` 使用 schema 推导出的类型，Zod 仅存在于构建 / 测试侧，不进入 `dist/` 运行时。

`scripts/check_rooms.py` 是可选的 Python 数据报告工具，用于检查 `room.json` 与地图 POI 的对应关系并列出无法定位的房间；质量门槛与构建不依赖它。

## 静态构建与部署

```bash
npm run build
```

执行顺序：

1. `vue-tsc --noEmit`：strict TypeScript / Vue 类型检查；
2. `vite build`：构建开始时执行数据 Zod 校验，以 `base: "./"` 输出纯静态多文件 `dist/`：
   - `dist/index.html`
   - `dist/assets/index-*.js`（单一主包，无动态 chunk）
   - `dist/assets/index-*.css`
   - `dist/assets/badge-*.png`
3. `node scripts/check-dist.mjs`：检查 `dist/` 仅使用相对路径、无外链脚本 / 样式 / 字体 / 图片、无 `fetch` / `XMLHttpRequest` / WebSocket / EventSource / `sendBeacon` 等运行时网络调用，并确认客户端 JS 未打包 Zod。

本地预览：

```bash
npm run preview
```

默认地址为 `http://127.0.0.1:4181/`（`vite preview` 固定端口，避开开发服务与 Playwright 端口）。也可以用任意静态服务器直接托管 `dist/`：

```bash
# 根路径访问
python3 -m http.server 8080 --directory dist
# 打开 http://127.0.0.1:8080/

# 子路径访问示例：把 dist 放到临时静态根目录的 /dist/ 下
mkdir -p /tmp/sms-static/dist
cp -R dist/. /tmp/sms-static/dist/
(cd /tmp/sms-static && python3 -m http.server 8081)
# 打开 http://127.0.0.1:8081/dist/
```

因为构建使用相对 `base: "./"`，根路径与子路径访问都会加载 `assets/` 下的相对路径 CSS / JS / PNG；页面不发起任何外部运行时请求。请通过 HTTP(S) 静态服务访问，不支持双击 `index.html` 以 `file://` 方式运行。

## GitHub Actions Pages 工作流

仓库提供 `.github/workflows/pages.yml`（本地准备阶段不推送、不触发、不修改远端 Pages 设置）：

- 触发：推送到 `main` 分支，或手动 `workflow_dispatch`；
- 权限：`contents: read`、`pages: write`、`id-token: write`；
- 并发：`group: pages`，`cancel-in-progress: false`；
- `build` job：`actions/setup-node@v4` 使用 Node 24 与 npm cache → `npm ci` → `typecheck` / `lint` / `format:check` / `validate:data` / `check:repo` / `test:unit` → `npx playwright install --with-deps chromium` → `npm run test:e2e` → `npm run build` → `actions/configure-pages@v5` → `actions/upload-pages-artifact@v3` 上传 `./dist`；
- `deploy` job：依赖 `build`，`environment.name: github-pages`，使用 `actions/deploy-pages@v4` 发布静态产物。

首次在 GitHub 启用时，需要在仓库 **Settings → Pages** 把 Source 设为 **GitHub Actions**；之后推送 `main` 或手动运行工作流即可更新站点。重构验收阶段只准备该文件，不推送、不激活、不触发运行。

## 测试与视觉基线

- **Vitest**：`tests/unit/*.test.ts`，`vitest.config.ts` 使用 Node 环境，只匹配单元测试文件。当前覆盖地图 / 房间 Zod schema（6 例）与路线步骤标签推导。
- **Playwright**：`tests/*.spec.ts`，`playwright.config.ts` 默认先执行 `npm run build`，再在 `http://127.0.0.1:4180/` 启动 `vite preview --strictPort` 提供真实构建产物；`BASE_URL` 可指向已启动的静态服务器并跳过自动构建 / 启动。测试只依赖公开界面行为（ARIA 角色、文本、URL 参数、localStorage、网络请求）。
- **最终视觉基线**：`tests/visual-baseline.spec.ts` 使用固定视口（桌面 1440×900、手机 390×844）与 `reducedMotion: "reduce"`，以 `animations: "disabled"` 输出到 `artifacts/visual-baseline/`；每次 `npm run test:e2e` 都会重新生成 / 更新这套基线，不做脆弱像素 diff。可用 `VISUAL_BASELINE_DIR` 覆盖目录。
- 各表面测试还会把辅助截图写到 `artifacts/planner-search/`、`artifacts/mobile-preview/`、`artifacts/navigation/`、`artifacts/settings-baseline/` 与参考截图目录；这些文件均在 `.gitignore` 中，不提交。
- 详细用例、环境变量与测试文件列表见 [tests/README.md](../tests/README.md)。

## 调试参数与本地存储

在 URL 后追加参数可模拟状态或指定初始视图（均为公开调试入口）：

```text
?demo=0                         # 关闭启动时的「南门 → D202」示例路线
?start=南门&end=D202            # 按搜索词预填起终点
?f=L2&z=1.2&cx=4000&cy=4000     # 指定初始楼层、缩放与中心（z 缺省时按楼层取景）
?nav=1                          # 有路线时载入后直接进入导航模式
?perf=1                         # 旋转帧间隔写入标题栏（p50 / p90 / max / >33ms）
?compass=sim&heading=90         # 模拟支持指南针，固定朝向 90°
?compass=check                  # 自动检查来源换算 / 投影 / 环绕 / 平滑跟随
?compass=unsupported            # 模拟不支持
?compass=prompt                 # 模拟 iOS 待授权
?compass=denied                 # 模拟权限被拒绝
```

- 模拟模式下可在控制台调用 `window.__compassSetHeading(45)`；
- `?compass=check` 结果写入 `window.__compassCheck` 与 `#compassCheckJson`，也可调用 `window.__compassCheckRun()` 重新运行；
- `window.__navStatus()` 返回当前导航激活状态、步数、预览状态、楼层与提示；
- `localStorage["szzx.compass"]` 保存指南针偏好（`"1"` / `"0"`）；
- `localStorage["sms.teachingLift"]` 保存教学楼电梯偏好（`"1"` / `"0"`）。

验收旋转性能（开发服务或预览服务同样适用）：

```text
http://127.0.0.1:4181/?compass=sim&heading=90&nav=1&perf=1
```

开发服务端口为 `5173`，预览服务端口为 `4181`。等待约 2 秒后看标签页标题，例如 `PERF n=38 p50=9.8 p90=21.0 max=41.1 >33ms=2`。注意：页面在后台标签页时浏览器会暂停 `requestAnimationFrame`，标题会显示「无旋转帧」，需保持前台。`?perf=1` 单独使用不在导航态；`?compass=sim&nav=1&perf=1` 未带 `heading=90` 时目标朝向为 0°，也不会产生旋转帧——测量请使用完整 URL。

## 新增模块约定

1. **显式依赖**：在 `src/js/` 或 `src/ui/` 新建 `.ts` / `.vue` 文件，通过显式 `import` / `export` 引用数据、状态与工具；不要恢复全局脚本、依赖加载顺序或 `typeof fn === "function"` 守卫。
2. **UI 与命令式边界**：新的界面状态优先加入 `src/ui/bridge.ts` 的响应式切片与同步函数；地图高频状态留在 `00-data.ts` 的 `state`，不要让 Vue Proxy 深入高频渲染路径。Vue 组件通过 bridge action 调用命令式模块。
3. **Vue 表面与控件**：复用 `AdaptiveSheet.vue`、`BaseDialog.vue` 及语义令牌；搜索建议使用 `SearchPanel.vue` 的可访问 combobox 模式（含手机上方浮层）；Vant / Reka UI 组件按需导入，图标使用 `@lucide/vue`。
4. **样式**：在 `src/styles/theme.css` 的 `@theme` 中维护语义令牌；新增样式优先复用令牌，避免散落硬编码颜色。
5. **数据约定**：修改 `data/map-data.json` 或 `data/room.json` 结构时，同步更新 `src/schemas/` 的 Zod schema 与 `tests/unit/` 测试。
6. **静态与可访问性**：不引入运行时外部请求、CDN 或远程字体；交互控件保留可访问名称、键盘操作与焦点语义。
7. **质量门槛**：提交前确认 `validate:data`、`typecheck`、`lint`、`format:check`、`test:unit`、`build`（含 `check:dist`）与 `test:e2e` 全部通过。

## 文件命名

- 源码入口：根目录 `index.html`（Vite 入口）+ `src/main.ts` + `src/App.vue`
- Vue 界面：`src/ui/*Surface.vue`、`src/ui/SettingsPanel.vue`、`src/ui/components/*`、`src/ui/bridge.ts`
- 命令式业务模块：`src/js/00-data.ts` … `src/js/70-app.ts`、`src/js/types.ts`、`src/js/mobile-preview.ts`、`src/js/nav-geometry.ts`、`src/js/nav-thumb.ts`
- 视觉令牌与样式：`src/styles/theme.css`、`base.css`、`ui.css`、`planner.css`、`map.css`、`route-preview.css`、`nav.css`
- 数据校验：`src/schemas/map-data.ts`、`src/schemas/room.ts`、`src/schemas/validate-data.ts`、`scripts/validate-data.ts`
- 数据源：`data/map-data.json`、`data/room.json`
- 校徽：`src/assets/badge.png`（透明底，源图来自深圳中学官网校徽页）
- 构建产物：`dist/`（不提交 git；由 `npm run build` 生成）
- 验收截图：`artifacts/visual-baseline/` 等（不提交 git；由 `npm run test:e2e` 生成）
