# Compass and settings

Settings is rendered by Vue as a shared bottom drawer on phones and a Reka UI Dialog on desktop. It holds the compass (gyroscope) preference, the teaching-building lift switch, distance notes and project links. The compass can be simulated with URL parameters: `?compass=sim&heading=90` enables the simulated sensor, `?compass=check` runs the automated compass self-check, and `?compass=denied` / `?compass=unsupported` / `?compass=prompt` simulate permission or capability states. In navigation with a simulated compass, the map rotates by the compass heading while labels stay upright.

## Sub-features

- `settings-open-close` — `打开设置` opens the shared settings surface; close button, backdrop click and Escape close it and restore focus.
- `settings-sheet-grabber` — on phones the settings drawer collapses / expands via the top grey grabber bar (tap or drag); there is no extra collapse button in the header, which keeps only the close button.
- `compass-settings-state` — the settings row shows `陀螺仪方向` and a status label reflecting checking / prompt / supported / denied / unsupported / on / off.
- `compass-sim` — `?compass=sim&heading=90` shows the enabled state; in navigation the map's `#world` transform contains `rotate(-90)` while labels remain upright.
- `compass-check` — `?compass=check` runs the compass self-check, writes `window.__compassCheck` and sets the document title to `COMPASS CHECK PASS <passed>/<total>`.
- `compass-denied-unsupported` — `?compass=denied` and `?compass=unsupported` show retry / disabled messaging and states in settings.
- `teaching-lift-pref` — toggling the teaching-building lift switch updates its accessible state and persists to `localStorage["sms.teachingLift"]`.

## How to get to it (user POV)

- Tap the gear button (`打开设置`) in the map header, planner card, route preview tools or navigation tools.
- Toggle `陀螺仪方向` / `教学楼电梯` switches in the settings surface; press Escape, tap the close button or click the backdrop to close.
- Open the app with `?compass=sim&heading=90`, `?compass=check`, `?compass=denied`, `?compass=unsupported` or `?compass=prompt` to exercise compass states.

## Driving it with sms-verify

Preconditions:

- `doctor --run-dir "$RUN"` printed `DOCTOR PASS`.
- Desktop viewport (default `1440x900`), fresh run dir for predictable `localStorage`.

- **Open settings.** Run `python3 "$HARNESS" open --run-dir "$RUN" --path "/?compass=sim&heading=90"`, then click `--role button --name "打开设置"`. Wait for `document.querySelector('[role="dialog"]') !== null`; the dialog is named `设置`. The compass switch has role `switch`, name `陀螺仪方向`, and `aria-checked="true"`; the status text contains `已开启，开始导航后地图跟随朝向`.
- **Toggle teaching lift.** Click `--role switch --name "允许使用教学楼电梯"`; it becomes `aria-checked="true"` and `localStorage.getItem('sms.teachingLift')` is `"1"`. Click again to return to `"0"`.
- **Close with Escape.** Run `press --key Escape`; the dialog disappears and focus returns to the settings trigger.
- **Denied compass state.** Open `/?compass=denied`, open settings, and verify the dialog text shows `权限已拒绝，点击重试`; the compass switch is unchecked and not disabled.
- **Unsupported compass state.** Open `/?compass=unsupported`, open settings, and verify the dialog text shows `当前设备不支持指南针（模拟）`; the switch is disabled (`aria-disabled="true"`).
- **Prompt compass state.** Open `/?compass=prompt` and verify `需要授权，点击开关`.
- **Compass self-check.** Open `/?compass=check` and wait with `--js "window.__compassCheck && window.__compassCheck.ready" --timeout 20`. `window.__compassCheck.pass` is `true`, `window.__compassCheck.summary.failed` is `0`, the four groups `source`, `project`, `wrap`, `render_wrap` are true, and `document.title` starts with `COMPASS CHECK PASS`.
- **Compass rotation in navigation.** Open `/?start=南门&end=D202&compass=sim&heading=90&nav=1`, wait ~1.5s, then read `document.querySelector('#world').getAttribute('transform')`: it contains `rotate(-90)`; `.nav-overlay` is visible and labels/markers carry upright rotations. `window.__compassSetHeading(0)` returns the rotation to 0.
- **Proof.** Capture `aria` and `screenshot` to `artifacts/verify/compass-settings/` and save the compass check summary evaluation.

## Gotchas

- Multiple `打开设置` triggers exist in the DOM (planner header, mobile route pill area, navigation banner); role lookup prefers the first visible one.
- The compass check runs asynchronously after load; wait for `window.__compassCheck.ready` rather than a fixed delay. The title updates only at the end.
- Headless desktop Chrome has no real compass sensor; use URL simulation (`?compass=sim`, `?compass=check`, etc.). Real iOS permission prompts require a physical device.
- Escape closes Settings first via the shared modal handling; pressing Escape again exits navigation or closes the route drawer depending on context.
- A fresh run dir is needed for clean localStorage assertions; otherwise a previous `sms.teachingLift` / `szzx.compass` value persists in the Chrome profile.
