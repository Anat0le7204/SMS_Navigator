# Mobile route preview

On a phone-sized viewport, planning a route keeps the user on a full-screen map with a bottom route summary card. Choosing `查看路线` opens the shared route-details drawer (collapsed first, expandable to grouped steps). Selecting a step focuses that segment on the map and collapses the drawer. Closing the drawer or editing the route via the top pill returns to the summary / search surface.

## Sub-features

- `preview-summary` — the bottom summary card shows distance, estimated minutes, start / end with floors, floor change / transfer / stairs / lift counts, overview tags and `查看路线` / `开始导航`.
- `preview-expand` — the shared route-details drawer opens collapsed with a first-group preview and `展开全部路线` CTA; expanding shows all steps grouped by floor with counts and distances.
- `preview-step-focus` — selecting a step row focuses that segment on the map, switches the active floor if needed, and collapses/closes the drawer back to the summary.
- `preview-edit` — the top route pill opens the shared search drawer to edit / swap endpoints; clearing one endpoint returns to the mobile home card.
- `preview-wechat-safe-area` — WeChat in-app browser does not double-count the top safe area; summary and drawer respect the bottom safe area.

## How to get to it (user POV)

- On a phone-width browser, plan a route (or open `/?start=南门&end=D202`) and use the bottom `路线预览摘要` card.
- Tap `查看路线`, then drag the grabber or tap `展开全部路线` to expand the details drawer; tap `折叠面板` or `关闭路线详情` to collapse / close it.
- Tap a step row to focus that route segment on the map.
- Tap the top route pill (`编辑路线起点和终点`) to edit endpoints or swap start/end in the search drawer.

## Driving it with sms-verify

Preconditions:

- `doctor --run-dir "$RUN"` printed `DOCTOR PASS`.
- Use a phone viewport: `--width 390 --height 844 --mobile`.
- Start from a planned route URL such as `/?start=南门&end=D202&compass=unsupported`.

- **Open mobile route summary.** Run `python3 "$HARNESS" open --run-dir "$RUN" --path "/?start=南门&end=D202&compass=unsupported" --width 390 --height 844 --mobile`. Wait for `document.querySelector('[aria-label="路线预览摘要"]') !== null`. The summary contains `南门`, `D202`, `L1`, `L2`, `378 米`, `约 5 分钟`, `台阶`/`楼梯` counts, `查看路线` and `开始导航`.
- **Enter route details.** Click `--role button --name "查看路线"` and wait for `document.querySelector('[role="dialog"]') !== null` with `路线详情` text. The collapsed drawer shows `展开全部路线` and a preview of the first floor group.
- **Expand details.** Click `--role button --name "展开全部路线"` and wait for `document.querySelector('.route-groups:not(.is-clipped)') !== null`. The drawer lists step buttons with accessible names starting `第 1 步：`; grouping sections have accessible names like `校园地面层，3 步` and `教学楼 · 宿舍区 · 文体楼，7 步`.
- **Select a step.** Check the floor before clicking a step on `L2` (for example a step containing `出楼梯后直行`). Click that `--role button --name-contains "出楼梯后直行"`. The details dialog closes, `#routeLayer .step-glow` has elements, the active floor rail button is `L2`, and the summary remains visible.
- **Reopen details.** Click `查看路线` again; the same step has `aria-current="step"`. Close with `--role button --name "关闭路线详情"` and verify the dialog disappears while the summary remains.
- **Edit via top pill.** Click `--role button --name "编辑路线起点和终点"`, verify the `规划路线` dialog opens without focusing the input; click `--role button --name "交换起点和终点"` then close via `关闭搜索`; the top pill now shows `D202` → `南门`.
- **Proof.** Capture `aria` and `screenshot` to `artifacts/verify/mobile-preview/` for summary, details expanded, and step-focused states.

## Gotchas

- The route-details drawer is a shared bottom sheet on phone widths (desktop maps it to a dialog); use `--width 390 --height 844 --mobile`.
- The `查看路线` button exists only when a route is available (`?demo=0` with no endpoints has no summary card).
- Clicking a step intentionally closes the drawer; wait for the dialog to disappear before asserting map focus.
- WeChat safe area depends on the `MicroMessenger` user agent (`body.wechat`); emulate it with `--user-agent "Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 MicroMessenger/8.0.50"` and verify `document.body.classList.contains('wechat')`.
- The mobile home card has no top search bar; endpoint editing starts from the bottom start/end rows or the route pill.
