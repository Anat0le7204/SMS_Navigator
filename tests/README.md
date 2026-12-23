# Playwright 外部行为测试

本目录是对构建产物做浏览器公共界面层验证的 Playwright 基线，当前在旧版单文件 `index.html` 上运行，后续 ticket（移除 PDR、Vite 构建、UI 迁移）可复用同一组断言对照。

## 环境准备

- Node 24 LTS（当前基线验证环境：v24.24.0 / npm 11.21.3）
- 安装依赖与浏览器：

```bash
source "$HOME/.nvm/nvm.sh" && nvm use 24
npm install
npx playwright install chromium
```

## 运行旧版基线

`npm run test:e2e` 会用零依赖静态服务器 (`tests/support/serve-static.mjs`) 自动在 `http://127.0.0.1:4180/` 提供仓库根目录的 `index.html`，无需提前手动起服务：

```bash
source "$HOME/.nvm/nvm.sh" && nvm use 24
npm run test:e2e
```

也可以手动启动旧构建服务器后指定 `BASE_URL`（此时 Playwright 不会自动启动 webServer）：

```bash
PORT=4180 node tests/support/serve-static.mjs
# 另一个终端
BASE_URL=http://127.0.0.1:4180/ npm run test:e2e
```

或使用任意静态服务器（例如 `python3 -m http.server 4180 --bind 127.0.0.1`）提供仓库根目录。

## 指向未来的 Vite 构建

测试只通过 `BASE_URL` 访问页面，不依赖旧单文件本身。构建出静态目录后，可用内置静态服务器或 `vite preview` 在独立端口提供服务，再通过环境变量指向它：

```bash
# 示例：用内置服务器提供 dist/（端口避开原型预览 4173）
PORT=4181 SERVE_DIR=dist node tests/support/serve-static.mjs
BASE_URL=http://127.0.0.1:4181/ npm run test:e2e

# 或使用 vite preview
npx vite preview --port 4181 --strictPort
BASE_URL=http://127.0.0.1:4181/ npm run test:e2e
```

可用环境变量：

| 变量 | 默认值 | 作用 |
|---|---|---|
| `BASE_URL` | `http://127.0.0.1:4180/` | 被测应用地址；设置后不再自动启动静态服务器 |
| `PORT` | `4180` | 自动静态服务器端口 |
| `SERVE_DIR` | `.` | 自动静态服务器根目录（旧版为仓库根，未来可设为 `dist`） |
| `SCREENSHOT_DIR` | `artifacts/legacy-baseline` | 参考截图输出目录（仅参考，不做像素比较） |

## 测试文件

| 文件 | 覆盖范围 |
|---|---|
| `desktop.spec.ts` | 默认路线与摘要、同起终点提示、搜索/校门/班级/键盘/未映射房间、地图点选、楼层切换与取景、导航步骤/键盘/完成/退出、设置与偏好持久化 |
| `mobile.spec.ts` | 手机首页搜索、路线预览摘要、详情展开/收起/拖拽、步骤点击、交换/返回/改点、移动导航与退出回预览 |
| `compass.spec.ts` | `?compass=sim/denied/unsupported/prompt/check` 非 PDR 状态、导航旋转与文字正立、`szzx.compass` 偏好读写 |
| `reference-screenshots.spec.ts` | 录制桌面/手机参考截图到 `artifacts/`（无像素断言） |
| `support/fixtures.ts` | 自动收集并断言页面无 `console.error` / 未捕获异常 |
| `support/serve-static.mjs` | `webServer` 使用的零依赖静态服务器 |

测试不覆盖、也不依赖任何 PDR 入口（`?pdr=*`、`window.__pdr*`、`szzx.pdr.*`）。
