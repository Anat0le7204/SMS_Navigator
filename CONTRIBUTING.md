# 贡献指南

感谢你愿意改进深圳中学室内导航！本项目是基于 Vite 8 + Vue 3.5 + strict TypeScript 的纯静态校园导航应用，贡献前请先阅读 [README.md](README.md) 与 [docs/BUILD.md](docs/BUILD.md)。

## 如何贡献

1. **反馈问题**：搜索 [已有 Issue](https://github.com/Anat0le7204/SMS_Navigator/issues)，确认是新问题后[新建 Issue](https://github.com/Anat0le7204/SMS_Navigator/issues/new)，写清复现步骤与期望行为。
2. **提交改动**：Fork → 建分支（`git checkout -b fix/xxx`）→ 改动 → 自测 → 提 PR。描述里说明「改了什么、为什么、如何验证」。
3. **补充数据**：房间 / 教室信息更新请改 `data/room.json`；地图几何问题请附截图与房间编号，详见 [docs/DATA.md](docs/DATA.md)。

适合作为第一次贡献的方向：`good first issue` 标签的 Issue、文档错别字、`data/room.json` 缺漏补全、指引文案优化。

## 本地开发

```bash
source "$HOME/.nvm/nvm.sh" && nvm use 24
npm ci
npm run dev                 # http://127.0.0.1:5173/

# 改了房间目录 / 地图数据后
npm run validate:data
npm run build

# 完整自测
npm run typecheck
npm run lint
npm run format:check
npm run test:unit
npm run test:e2e            # 首次需 npx playwright install chromium

# 可选：查看 room.json 中无法在地图定位的条目
python3 scripts/check_rooms.py
```

约定：

- 技术栈是 **Vite 8 + Vue 3.5 + Vant 4 + Reka UI + Tailwind CSS 4 + TypeScript strict**，地图 SVG 与路线 / 楼层 / 指南针仍由 `src/js/` 的命令式模块渲染；不要引入 vue-router、Pinia 或运行时外部 CDN / 字体 / 网络请求。
- 源码使用显式 ES module `import` / `export`，不要依赖脚本加载顺序、共享全局变量或 `typeof fn === "function"` 守卫；根入口是根目录 `index.html`（Vite 入口），改 `src/main.ts` / `src/**/*.vue` / `src/js/*.ts` 后由 Vite 构建，不要手工编辑 `dist/`。
- Vue 界面状态放在 `src/ui/bridge.ts` 的显式切片与同步函数中；地图 / 路线 / 指南针高频状态留在 `src/js/00-data.ts` 的命令式 `state`，不要让 Vue Proxy 深入高频渲染路径。
- 复用 `AdaptiveSheet.vue`、`BaseDialog.vue` 与语义设计令牌；搜索建议沿用 `SearchPanel.vue` 的可访问 combobox 实现；Vant / Reka UI 组件按需导入，图标使用 `@lucide/vue`。新增颜色、字号、圆角、间距优先加到 `src/styles/theme.css` 的 `@theme`。
- 修改数据结构时同步更新 `src/schemas/` 的 Zod schema 与 `tests/unit/`；修改界面行为时同步更新或补充 `tests/*.spec.ts`（通过公共 ARIA / 文本 / URL / localStorage 验证，不依赖内部实现细节）。
- 旋转中的地图 SVG 图层不要添加 `filter` / `drop-shadow`；如调整浮层模糊效果，请用 `?perf=1` 复核旋转帧间隔，详见 [docs/COMPASS.md](docs/COMPASS.md)。
- `dist/`、`artifacts/`、`playwright-report/`、`test-results/` 均为本地生成产物，不提交。

## 文档规范

文档是本项目的重要组成部分，遵循以下原则：

1. **首屏即结论**：README 开头用一句话说清「是什么、给谁用」，配截图与快速开始，细节下沉到 `docs/`。
2. **可复制运行**：所有命令与代码块必须可直接复制执行，不写臆测的参数。
3. **表格优于段落**：兼容性、快捷键、参数、字段取值等并列信息用表格。
4. **文档互链**：新增主题写进 `docs/` 并在 README「文档」表登记；文档头部保留「← 返回 README」。
5. **变更记录**：行为变化记入 `docs/CHANGELOG.md`（语义化版本），历史条目不改写。
6. **诚实记录缺口**：已知问题、数据缺口与人工冒烟项如实写明（如 `docs/DATA.md` 第 7 节），不粉饰。

## 代码风格

- 使用 Prettier 配置：2 空格、双引号、分号结尾、行宽 120（`npm run format`）；
- 注释解释「为什么」而不是复述代码；
- 类型从 Zod schema 推导（`src/schemas/`），业务模块只使用 `import type`，避免把 Zod 带入客户端运行时；
- 样式集中在 `src/styles/`，优先使用 `theme.css` 语义令牌；新增界面交互保留键盘操作、焦点管理与 ARIA 语义。

## 行为准则

保持友善与耐心。Issue 与 PR 讨论对事不对人；学校相关数据（班级、房间）注意不要引入个人隐私信息。
