# Agent Rules

本仓库是 Vite 8 + Vue 3.5 + strict TypeScript 的纯静态深圳中学室内导航站点。开始前先读 [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) 与 [docs/BUILD.md](docs/BUILD.md)；Node 24 用 `source "$HOME/.nvm/nvm.sh" && nvm use 24`。完成后至少运行 `npm run check:repo`、`npm run typecheck`、`npm run lint`、`npm run format:check`、`npm run test:unit`、`npm run build` 与 `npm run test:e2e`（CI 同样运行这些命令，见 `.github/workflows/pages.yml`）。

## 错误类别与强制执行

这些规则来自本仓库反复发生的 agent 错误。规则不是建议——每条规则都有对应的自动化检查或测试；新增/修改功能时不要绕过检查去改小测试。

| 规则 | 对应的过去错误 | 强制方式 |
|---|---|---|
| 修改构建命令、入口、URL 参数、DOM/可访问句柄或删除功能后，同步更新 README、`docs/*.md`、`tools/*.md` 与 `.opencode/skills/verify-sms-navigator`；不要在活跃文档或验证指令中引用已移除的脚本、旧入口、旧 DOM 句柄、旧断点或已移除的惯性导航入口 | 重构后文档与 `.opencode` 验证指令仍要求运行旧构建脚本、查找旧静态 ID、使用已移除钩子；历史上多次需要补 `docs:` 修复 | `npm run check:docs`（`scripts/check-docs.mjs`，CI 的 `npm run check:repo`）；`verify-sms-navigator` 的 `start`/`doctor` 也按 `dist/` 与 Vite 产物校验 |
| 删除被替代的组件、样式、测试与旧验证路径；不要留下未接入的“备用”抽象或重复截图套件。新增的 `src/ui/**/*.vue` 必须被实际引用，`src/styles/*.css` 必须被 `import` | 迁移后留下未使用的 `BaseCombobox`、对应死 CSS、与统一视觉基线重复的旧截图测试；此前还清理过旧无路线浮层、空指南针指针、隐藏分隔条 | `npm run check:unused`（`scripts/check-unused.mjs`）；唯一截图回归基线是 `tests/visual-baseline.spec.ts`（输出 `artifacts/visual-baseline/`） |
| 外部链接只从 `src/config/links.ts` 导入；桌面/手机布局边界只从 `src/shared/viewport.ts` 导入（Vue 组件用 `src/ui/viewport.ts` 的 `useDesktopViewport()`），不要在组件、地图模块或 CSS 旁另写一份 980/981、760 或 URL 字面量 | 反馈链接在设置与导航各写一遍；981/980 阈值散落在两个 Vue 组件和五个命令式模块中（历史上多次手机布局修复与原型修正），存在 980px 边界不一致风险 | `npm run check:consistency`（`scripts/check-consistency.mjs`）与 `tests/unit/viewport.test.ts` |
| Vue 表面样式与模板只使用 `src/styles/theme.css` 的语义令牌（可用 `var()` / `color-mix()` 组合）；原始色值只允许出现在 `theme.css` 的令牌定义与 `map.css` 的地图渲染调色板中 | 迁移后的 `planner.css`/`nav.css`/`route-preview.css` 曾带回数十个硬编码色值，违背新表面令牌约束并造成皮肤漂移 | `npm run check:tokens`（`scripts/check-tokens.mjs`） |
| 保持已确认的手机界面与搜索行为：首页无顶部搜索栏、楼层栏与设置按钮同排、底部为校徽 +“深圳中学导航”+ 灰色副标题 + 同框上下双栏起终点；未展开不显示推荐；搜索抽屉无折叠按钮，聚焦输入时折叠并在输入框上方显示建议浮层，选完一端恢复展开；设置/路线详情/导航共用 `AdaptiveSheet` 语义与令牌 | 原型评审时维护者多次纠正顶部重复搜索、推荐过早显示、按钮折叠/内联建议、楼层栏留白与占位图标/标题 | `npm run test:e2e` 中的 `tests/planner-search.spec.ts`、`tests/mobile-preview.spec.ts`、`tests/settings.spec.ts`、`tests/navigation.spec.ts` 与 `tests/visual-baseline.spec.ts` |
| 测试只断言公共界面行为（可访问角色/名称、文本、URL 参数、localStorage、网络请求与文档化公开钩子）；界面结构变化时同步更新断言，不要保留依赖已删除内部 DOM 的测试；行为变化时不能只让旧断言“碰巧通过” | 旧基线使用旧静态 ID；重构各表面后需要按 ARIA 语义更新断言；视觉基线应固定视口并禁用动画 | `npm run test:e2e`、`npm run test:unit`、`tests/README.md`（CI 同上） |
| 未经维护者明确确认，不推送分支、不创建/合并 PR、不触发 GitHub Actions、不切换 GitHub Pages；`.github/workflows/pages.yml` 只作为本地准备好的部署工作流 | 验收门禁要求线上 Pages 保持不变直到维护者确认 | 人工确认门禁（流程约束，无自动检查） |

如果某条规则再次被维护者纠正，而表中已有规则却没有任何强制执行，视为重复错误：在同一个改动中把约束下沉到架构、类型或检查脚本，而不是只补文档。
