# 测试

本目录包含两类测试：

- Playwright 1.66.1 外部行为与视觉基线测试（`tests/*.spec.ts`）：针对 Vite 构建产物做桌面 / 手机浏览器公共界面层验证，并把新版视觉截图写入 `artifacts/`；
- Vitest 5 单元测试（`tests/unit/*.test.ts`）：校验 `data/map-data.json` 与 `data/room.json` 的 Zod 4 schema，以及不依赖 DOM 的纯工具函数。

## 环境准备

- Node 24 LTS（当前验证环境：v24.24.0 / npm 11.21.3，仓库提供 `.nvmrc`）
- 安装依赖与浏览器：

```bash
source "$HOME/.nvm/nvm.sh" && nvm use 24
npm ci
npx playwright install chromium
```

## 运行 Playwright 行为测试

```bash
source "$HOME/.nvm/nvm.sh" && nvm use 24
npm run test:e2e
```

`playwright.config.ts` 会自动：

1. 执行 `npm run build`（`vue-tsc --noEmit` + Vite 构建 + 数据 schema 校验 + `check-dist`）；
2. 在 `http://127.0.0.1:4180/` 启动 `vite preview --strictPort` 提供 `dist/`；
3. 运行全部 `*.spec.ts`，并生成统一最终视觉基线 `artifacts/visual-baseline/` 与各表面辅助截图。

`4180` 为 Playwright 专用端口，与开发服务 `5173`、本地预览 `4181` 独立。

也可以手动提供站点后指定 `BASE_URL`（此时 Playwright 不再构建或启动 webServer）：

```bash
# 终端 1：构建并提前启动预览
npm run build
vite preview --host 127.0.0.1 --port 4180 --strictPort
# 终端 2
BASE_URL=http://127.0.0.1:4180/ npm run test:e2e
```

可用环境变量：

| 变量 | 默认值 | 作用 |
|---|---|---|
| `BASE_URL` | `http://127.0.0.1:4180/` | 被测应用地址；设置后不再自动构建 / 启动预览（可指向任意静态服务器） |
| `PORT` | `4180` | 自动 `vite preview` 使用的端口 |
| `VISUAL_BASELINE_DIR` | `artifacts/visual-baseline` | 最终统一视觉基线输出目录（固定视口、禁用动画、不做像素 diff） |
| `SETTINGS_SCREENSHOT_DIR` | `artifacts/settings-baseline` | Settings 表面截图输出目录 |
| `PLANNER_SEARCH_SCREENSHOT_DIR` | `artifacts/planner-search` | Planner / Search 表面截图输出目录 |
| `MOBILE_PREVIEW_SCREENSHOT_DIR` | `artifacts/mobile-preview` | 手机路线摘要、路线详情抽屉、步骤聚焦与微信安全区截图目录 |
| `NAVIGATION_SCREENSHOT_DIR` | `artifacts/navigation` | Navigation 表面（桌面 / 手机 / 矮屏 / 指南针旋转）截图目录 |

## 最终视觉基线

`tests/visual-baseline.spec.ts` 在固定视口（桌面 1440×900、手机 390×844）与 `reducedMotion: "reduce"` 下，通过 `animations: "disabled"` 生成一套统一基线到 `artifacts/visual-baseline/`：

- `desktop-planning.png`、`desktop-settings.png`、`desktop-navigation.png`
- `mobile-home.png`、`mobile-search-recommend.png`、`mobile-search-suggestions.png`
- `mobile-route-preview-summary.png`、`mobile-route-details-collapsed.png`、`mobile-route-details-expanded.png`
- `mobile-navigation.png`、`mobile-settings.png`

这套截图只作为人工 / 后续视觉回归基线，不做容易波动的像素 diff；每次重跑 `npm run test:e2e` 都会重新生成 / 更新。`artifacts/` 已在 `.gitignore` 中。

## 测试文件

| 文件 | 覆盖范围 |
|---|---|
| `desktop.spec.ts` | 默认空起终点、URL 指定起终点路线与摘要、同起终点提示、搜索 / 校门 / 班级下拉联动 / 键盘 / 未映射房间、地图点选、楼层切换与取景、导航步骤 / 键盘 / 完成 / 退出、Settings 开关与偏好持久化（桌面规划卡表面） |
| `mobile.spec.ts` | 手机首页底部起终点卡片与搜索抽屉、路线预览摘要、详情展开 / 收起 / 拖拽、步骤点击、交换 / 顶部改点、移动导航与退出回新摘要 |
| `mobile-preview.spec.ts` | 手机端路线摘要真实数据与概览标签、顶部 pill / 搜索抽屉交换与改点、共享路线详情抽屉折叠 / 展开、步骤聚焦与楼层切换、`?nav=1` 返回摘要、微信 UA 安全区与 375×667 矮屏布局，以及 `artifacts/mobile-preview/` 截图 |
| `planner-search.spec.ts` | DesktopPlanner / SearchPanel：桌面内联建议与快捷推荐、手机首页布局（无顶部搜索栏、楼层与设置同排）、起点 / 终点字段切换默认推荐且不唤起键盘、选校门直接填入、年级 / 班级下拉联动、搜索抽屉折叠规则、上方建议浮层、点击输入框一次聚焦、关闭软键盘后恢复推荐地点、软键盘弹出时抽屉与输入框上浮到键盘上方且无多余空白、选完一端恢复展开、Esc 焦点恢复、常用地点 / 交换、地图点选与错误态，以及 `artifacts/planner-search/` 截图 |
| `settings.spec.ts` | Settings 桌面 Reka Dialog / 手机共享底部抽屉：内容、开关状态映射、焦点陷阱与恢复、Esc、遮罩、顶部拖拽条点击折叠 / 展开（无右上角折叠按钮）、Pointer Events 拖拽与视觉截图 |
| `compass.spec.ts` | `?compass=sim/denied/unsupported/prompt/check` 指南针状态、导航旋转与文字正立、`szzx.compass` 偏好读写 |
| `navigation.spec.ts` | Navigation 表面（桌面 / 手机 / 375×667 矮屏）：指令条、真实路段缩略图、剩余距离 / 时间、进度条、上一步 / 下一步 / 完成、方向键与 Esc、`?nav=1`、退出回摘要、设置入口与 Esc、指南针模拟旋转文字正立、界面控件检查，以及 `artifacts/navigation/` 截图 |
| `visual-baseline.spec.ts` | 最终统一视觉基线：桌面规划 / 设置 / 导航，手机首页 / 搜索推荐 / 搜索建议 / 路线摘要 / 路线详情折叠展开 / 导航 / 设置（输出到 `artifacts/visual-baseline/`，无像素 diff） |
| `unit/data-schema.test.ts` | 当前地图 / 房间数据通过 Zod schema、非法示例被拒绝 |
| `unit/route-step-visuals.test.ts` | 路线步骤图标对应的类型标签推导（到达 / 电梯 / 楼梯 / 换层 / 出入 / 转向 / 兜底） |
| `unit/viewport.test.ts` | 桌面 / 手机 981/980px 边界与共享对外链接配置契约 |
| `support/fixtures.ts` | 自动收集并断言页面无 `console.error` / 未捕获异常 |

Playwright 测试只通过页面的公开界面行为（DOM / ARIA / 文本 / URL 参数 / localStorage / 网络请求）验证，不依赖内部实现细节；Vitest 运行 `npm run test:unit`，仅匹配 `tests/unit/**/*.test.ts`。
