# 构建与开发

[← 返回 README](../README.md) · [变更记录](CHANGELOG.md)

## 目录

- [环境](#环境)
- [开发预览](#开发预览)
- [构建与部署](#构建与部署)
- [数据校验](#数据校验)
- [质量工具与测试](#质量工具与测试)
- [指南针调试](#指南针调试)
- [新增模块](#新增模块)
- [文件命名](#文件命名)

## 环境

- Node 24 LTS（见 `.nvmrc`；`package.json` 的 `engines` 要求 `>=24`）与 npm（提交 `package-lock.json`）
- 任意现代浏览器（Chrome / Edge / Safari / Firefox；目标浏览器下限为 iOS 16.4+ / Safari 16.4+）
- 使用 nvm 时：

```bash
source "$HOME/.nvm/nvm.sh" && nvm use 24
npm install
```

`npx playwright install chromium` 仅在首次运行端到端测试时需要。

## 开发预览

```bash
npm run dev
```

默认在 `http://127.0.0.1:5173/` 提供开发服务（端口由 `vite.config.ts` 固定）。修改 `src/js/*.ts`、`src/styles/*.css` 或 `src/schemas/*.ts` 后由 Vite 热更新，不需要手动重建数据包装文件。

旧的 `src/index.html` 顺序脚本入口与 `scripts/build.py` 已删除；根目录 `index.html` 是 Vite 入口页，`src/main.ts` 显式导入全部样式并初始化应用，各模块通过 ES module `import` / `export` 连接，不再共享全局脚本作用域。

> 开发/预览/构建不会改写 `data/*.json`；地图数据与房间目录直接通过 JSON import 进入源码。若修改了 `data/map-data.json` 或 `data/room.json`，开发服务重启或构建时会自动做 Zod 校验，也可手动执行 `npm run validate:data`。

## 构建与部署

```bash
npm run build
```

执行顺序：

1. `vue-tsc --noEmit`：strict TypeScript 类型检查（含配置与测试文件）；
2. `vite build`：验证 `data/*.json` 的 Zod schema 后，以 `base: "./"` 输出纯静态多文件 `dist/`：
   - `dist/index.html`
   - `dist/assets/index-*.js`
   - `dist/assets/index-*.css`
   - `dist/assets/badge-*.png`
3. `node scripts/check-dist.mjs`：检查 `dist/` 仅使用相对路径、无外链脚本/样式/字体、无 `fetch` / `XMLHttpRequest` 等运行时网络调用，并确认 Zod 未被打包进客户端 JS。

本地确认构建产物：

```bash
npm run preview
```

默认地址为 `http://127.0.0.1:4181/`（`vite preview` 端口，避开原型/本地开发常用端口）。也可以把整个 `dist/` 目录交给任意静态服务器、GitHub Pages 子路径或 CDN 根目录；因为构建使用相对 `base`，无需额外的路径前缀配置。

注意：不再产出单文件 `index.html`，也不支持 `file://` 双击打开；请通过 HTTP(S) 静态服务访问。运行时不需要任何外部 CDN、字体或网络请求。

## 数据校验

地图与房间数据结构定义在：

- `src/schemas/map-data.ts`：`map-data.json` 的 meta、楼层、多边形、标签、节点/边元组、POI、索引/楼层引用完整性；
- `src/schemas/room.ts`：`room.json` 的日期、房间条目字段、分类枚举与编号唯一性。

```bash
npm run validate:data   # Node 24 直接执行 scripts/validate-data.ts
```

校验也会在 `vite build`（以及开发服务启动）的 `buildStart` 阶段自动执行；数据非法时构建失败，`npm run test:unit` 中的 Zod schema 测试也会失败。`src/js/*.ts` 只以 `import type` 使用 schema 推导出的类型，Zod 仅存在于构建/测试侧，不进入 `dist/` 运行时。`scripts/check_rooms.py` 作为可选的 Python 数据报告工具保留（输出无法定位的房间提示），构建与质量门槛不依赖它。

## 质量工具与测试

```bash
npm run typecheck    # vue-tsc --noEmit
npm run lint         # ESLint 10 + typescript-eslint + eslint-plugin-vue
npm run format:check # Prettier 3.10 检查
npm run test:unit    # Vitest 5：tests/unit/*.test.ts（Zod 数据 schema）
npm run test:e2e     # Playwright 1.66.1：先构建 dist，再 vite preview 启动并跑 tests/*.spec.ts
npm run check:dist   # 单独检查构建产物（build 已自动执行）
```

- Playwright 仅匹配 `tests/**/*.spec.ts`，默认在 `127.0.0.1:4180` 启动 `vite preview` 验证 Vite 构建产物；设置 `BASE_URL` 时可指向已启动的服务，不再自动构建/启动。
- Vitest 仅匹配 `tests/unit/**/*.test.ts`，与 Playwright 测试互不冲突。
- 参考截图测试会输出到 `artifacts/legacy-baseline/`（可用 `SCREENSHOT_DIR` 覆盖），仅作人工对照，不做像素断言。
- `npm run test:e2e` 相关环境变量与用例范围见 `tests/README.md`。

## 指南针调试

在 URL 后追加参数可模拟设备状态（仅开发/调试用）：

```text
?compass=sim&heading=90     # 模拟支持，固定朝向 90°
?compass=check              # 自动检查来源换算/屏幕角/环绕，写 window.__compassCheck
?compass=unsupported        # 模拟不支持
?compass=prompt             # 模拟 iOS 待授权
?compass=denied             # 模拟权限被拒绝
?demo=0                     # 关闭启动时的「南门 → D202」示例路线
?start=南门&end=D202        # 按搜索词预填起终点
?f=L2&z=1.2&cx=4000&cy=4000 # 指定初始楼层、缩放与中心（z 缺省时按楼层取景）
?nav=1                      # 载入后直接进入导航模式
?perf=1                     # 旋转帧间隔写入标题栏（p50 / p90 / max / >33ms）
```

验收旋转性能（开发服务或预览服务同样适用）：

```text
http://127.0.0.1:4181/?compass=sim&heading=90&nav=1&perf=1
```

（开发服务 `npm run dev` 请把端口换为 `5173`，`npm run preview` 默认端口为 `4181`。）

等待约 2 秒后看标签页标题，例如 `PERF n=38 p50=9.8 p90=21.0 max=41.1 >33ms=2`。
注意：页面在后台标签页时浏览器会暂停 `requestAnimationFrame`，标题会显示「无旋转帧」，需保持前台。
`?perf=1` 单独使用不在导航态；`?compass=sim&nav=1&perf=1` 未带 `heading=90` 时目标朝向已是 0°，
也不会产生旋转帧——这两处是探针的触发条件，不是性能回退。测量请用上面的完整 URL。

模拟模式下可在控制台调用 `__compassSetHeading(45)`。

## 新增模块

1. 在 `src/js/` 新建 `.ts` 模块，通过显式 `import` / `export` 引用数据、状态与 DOM 工具（`src/js/00-data.ts` 提供共享数据、状态、DOM 引用与通用工具）；
2. 在需要调用它的模块中显式导入，并由 `src/main.ts` / `src/js/70-app.ts` 的初始化链进入应用；不要依赖脚本加载顺序、共享全局词法环境或 `typeof fn === "function"` 守卫；
3. 若新增样式，放到 `src/styles/` 并在 `src/main.ts` 中按顺序导入，或按 UI 迁移规范使用 Tailwind / 组件样式；
4. 若修改数据结构约定，同步更新 `src/schemas/` 的 Zod schema 与 `tests/unit/` 测试，确认 `npm run validate:data`、`npm run typecheck`、`npm run lint`、`npm run format:check`、`npm run test:unit`、`npm run build`、`npm run test:e2e` 全部通过。

## 文件命名

- 源码入口：根目录 `index.html`（Vite 入口）+ `src/main.ts`
- 业务模块：`src/js/00-data.ts` … `src/js/70-app.ts`、`src/js/types.ts`
- 数据校验：`src/schemas/map-data.ts`、`src/schemas/room.ts`、`src/schemas/validate-data.ts`、`scripts/validate-data.ts`
- 数据源：`data/map-data.json`、`data/room.json`
- 校徽：`src/assets/badge.png`（透明底，源图来自深圳中学官网校徽页）
- 构建产物：`dist/`（不提交 git；由 `npm run build` 生成）
