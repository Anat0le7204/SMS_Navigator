# Navigation mode

Starting navigation turns the screen into a full-screen navigation layer over the map: a top instruction banner with step number, direction icon, instruction text, distance / floor tags and progress, and a bottom card with a route thumbnail, remaining distance / time and previous / next / finish controls. The user can step forward or backward, finish or exit, and the current step drives the map focus and compass rotation.

## Sub-features

- `nav-start` — `开始导航` on the desktop summary card or mobile route summary enters navigation at step 1 and focuses the current step on the map.
- `nav-banner` — the top banner shows step number / total, direction icon, instruction text and distance / floor / step tags.
- `nav-thumb-remain` — the bottom card shows a real-segment route thumbnail, remaining distance / time and a progress bar.
- `nav-step-buttons` — `上一步` / `下一步` move through steps; the finish button `完成导航` completes navigation, and the last step shows `已到达`.
- `nav-keyboard` — ArrowLeft / ArrowRight move steps and Escape exits navigation (unless Settings is open, where Escape only closes Settings).
- `nav-exit` — `退出导航` leaves navigation and returns to the route summary / preview state.
- `nav-direct-entry` — `?nav=1` opens directly in navigation mode when a route is present.
- `nav-compass` — with `?compass=sim&heading=90&nav=1`, the map rotates while labels and markers stay upright.

## How to get to it (user POV)

- Plan a route (or open `/?start=南门&end=D202`), then choose `开始导航` on the desktop summary or mobile route summary card.
- Use `上一步` / `下一步` / `完成导航` in the bottom card, `退出导航` in the top banner, or keyboard ArrowLeft / ArrowRight / Escape.
- Open the app with `?start=...&end=...&nav=1` to enter navigation immediately.

## Driving it with sms-verify

Preconditions:

- `doctor --run-dir "$RUN"` printed `DOCTOR PASS`.
- Desktop or mobile viewport; a planned route from `/?start=南门&end=D202&compass=unsupported` has 10 steps.

- **Open planned route and start navigation.** Run `python3 "$HARNESS" open --run-dir "$RUN" --path "/?start=南门&end=D202&compass=unsupported"`, then click `--role button --name "开始导航"`. Wait for `document.querySelector('.nav-overlay') !== null`. The navigation banner exposes role `banner` with name `当前导航指令`; the bottom card exposes role `contentinfo` with name `当前路段控制`. `window.__navStatus()` returns `{active:true, index:0, steps:10, preview:false, floor:"L1", navNext:"下一步", ...}`; the step counter shows `1/10`; the instruction is `从南门出发，向前直行`; remaining distance starts with `剩余 378 米` and approximate minutes; the thumbnail is an `img` with accessible name starting `当前路段缩略图`.
- **Next step.** Click `--role button --name "下一步"`. The step counter becomes `2/10`, the instruction changes, the map transform / route highlight updates, and `window.__navStatus().index` is `1`.
- **Keyboard step.** Run `press --key ArrowRight`; the step advances to `3`. `press --key ArrowLeft` returns to `2`.
- **Finish / exit.** Step to the last step and confirm the next button is disabled and the segment shows `已到达` / `D202`; click `--role button --name "完成导航"` and verify `.nav-overlay` disappears and the route summary is visible again. `退出导航` / Escape should return to the same summary state.
- **Settings from navigation.** Open `--role button --name "打开设置"` in the banner; a dialog named `设置` appears. Press Escape once: the dialog closes, navigation remains visible, and focus returns to the settings button. Press Escape again to exit navigation.
- **Direct navigation URL.** Run `python3 "$HARNESS" open --run-dir "$RUN" --path "/?start=南门&end=D202&nav=1&compass=unsupported"` and wait for `.nav-overlay`; `window.__navStatus()` is active at index `0`.
- **Compass rotation.** Open `/?start=南门&end=D202&compass=sim&heading=90&nav=1&perf=1`; wait until `#world` transform contains `rotate(-90)` and visible `#labels text` carry an upright rotation; `.nav-overlay` text must not contain inertial/PDR controls; `window.__compassSetHeading(0)` returns the map to 0 rotation.
- **Proof.** In navigation mode capture `aria` and `screenshot` to `artifacts/verify/navigation/` and retain `window.__navStatus()` output.

## Gotchas

- `window.__navStatus()` is the public status helper; the internal navigation state is not global.
- On the last step, the next button is disabled and `完成导航` exits navigation; `window.__navStatus().navNext` still reports `完成`, and ArrowRight on the last step exits.
- On mobile, `开始导航` lives in the bottom `路线预览摘要` card; navigation hides the bottom sheet/dock.
- When `?nav=1` is used, provide `start` and `end` in the URL so a route exists (the default page has empty endpoints).
- Pressing Escape while Settings is open closes Settings only, not navigation.
- Use `compass=unsupported` for deterministic non-compass recipes; omit it only for compass tests.
