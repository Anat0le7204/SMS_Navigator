# Plan a route and search places

Route planning lets a campus user search or pick a start and end place (classroom, class, room, gate), see a route summary and floor sequence, view the route drawn on the floor map, and switch floors to inspect it. The same surface handles identical start/end or unreachable routes with a toast or error card.

## Sub-features

- `search-suggest` — typing in the start / end fields shows matching rooms, classes and places; selecting a result fills the endpoint and triggers planning.
- `class-search` — a class query such as `高一(1)班` or `高一1班` matches class rooms and displays room number, name and floor.
- `quick-pick` — empty fields offer recommended gates, linked grade / class dropdowns (pick grade first, then class) and common places; tapping the other endpoint field switches the options without focusing or opening the keyboard.
- `route-plan` — choosing different start and end places produces a route summary (distance, minutes, floor changes, stairs / lifts) and renders the route on the map.
- `floor-switch` — clicking a floor button changes the active floor and shows that floor's plan; `整层` / `全程` refit the view.
- `same-endpoint` — planning with the same start and end shows a toast / error card and no route summary.
- `desktop-entry` — desktop users start from the floating planner panel; mobile users use the bottom home card and shared search drawer.

## How to get to it (user POV)

- Desktop: type a classroom number, class or place name into the start or end field in the left planner panel and choose a suggestion; or use the gate cards / class quick picker / map-pick buttons.
- Mobile: tap `起点：选择起点` or `终点：选择终点` in the bottom `深圳中学导航` card to open the `规划路线` drawer; tap the other endpoint field to switch the recommended places below (no keyboard), then choose a gate / common place or select grade / class from the dropdowns. Tap the active input once to focus and open the keyboard.
- Use the floor rail (`L1`–`L15`, `室外`, `B1`, etc.) to change floors; use `整层` / `全程` to refit.
- The app opens with empty start / end points by default; use URL parameters such as `?start=南门&end=D202` to prefill them.

## Driving it with sms-verify

Preconditions:

- `doctor --run-dir "$RUN"` printed `DOCTOR PASS`.
- Desktop viewport (default `1440x900`), fresh run dir for clean state.

- **Open empty planner.** Run `python3 "$HARNESS" open --run-dir "$RUN" --path "/?compass=unsupported"`. Wait for `document.querySelector('[aria-label="路线规划面板"]') !== null`; the empty state shows `选择起点和终点`, and no route summary `[aria-label="路线摘要"]` exists.
- **Search start.** Click `--role combobox --name "搜索起点"`, run `fill --role combobox --name "搜索起点" --value "南门"`, and wait for `document.querySelector('[aria-label^="搜索建议"]') !== null`. Choose a suggestion with `click --role option --name-contains "南门"`; the start input is replaced by `编辑起点` showing `南门`.
- **Choose end.** Run `fill --role combobox --name "搜索终点" --value "D202"`, wait for search suggestions, then choose `--role option --name-contains "D202"`. The end field shows the D202 room name and `document.querySelector('[aria-label="路线摘要"]')` appears.
- **Confirm route summary.** Read `text --selector '[aria-label="路线摘要"]'`: it contains `378米`, `约 5 分钟`, `跨 1 层`, `换层 1 次`, `楼梯 1 次`, `L1`, `L2`, and `开始导航`. Verify the map rendered a route: `document.querySelectorAll('#floorLayer path').length > 0`, `document.querySelectorAll('#routeLayer path').length > 0`, and `document.querySelectorAll('#markerLayer .mk').length === 2`.
- **Class quick pick.** Open `/?compass=unsupported`, click the end field if needed and inspect `[aria-label="年级与班级快捷选择"]`; set the `年级` combobox to `高二` (e.g. via eval dispatching `change`), then set the `班级` combobox to value `A301` (option text `高二(1)班`). The end field shows `A301 高二(1)班`. The same class search accepts `高一(1)班` and `高一1班`.
- **Switch floor / fit.** With a route visible, click `--role button --name "L2"` and check `#rail button[data-f="L2"]` has class `active`; click `--role button --name "全程"` and verify the summary remains visible and `#scaleText` is non-empty.
- **Same endpoint.** Open `/?start=南门&end=南门&compass=unsupported` and wait for `document.querySelector('#toast').classList.contains('show')`. `#toast` reads `起点和终点相同，请更换其中一个`, and no route summary is shown.
- **Proof.** Capture `aria` and `screenshot` to `artifacts/verify/plan-route/` while the route summary is visible; retain the summary text output alongside them.

## Gotchas

- Desktop search suggestions appear inline in the planner card; mobile search suggestions appear in a floating overlay above the fields inside the shared drawer.
- On mobile, `规划路线` opens expanded without focusing the input. Tapping the other endpoint field switches the recommended default places without focusing or opening the keyboard; choosing a gate / class / common place fills the endpoint directly. Tapping the active input focuses it in one click and collapses the drawer; the drawer lifts above the virtual keyboard via `visualViewport` with content-fitted height, and the suggestion overlay stays above the fields. Closing the keyboard with an empty query restores the expanded recommended places state. Selecting one endpoint expands the drawer again for the other endpoint.
- `compass=unsupported` avoids auto permission prompts in headless Chrome; omit it only when testing compass authorization.
- `state` is private inside the TypeScript modules; assert through DOM/ARIA text, classes, URL parameters and documented public hooks only.
- Desktop and mobile layouts differ: use the default desktop viewport for this recipe and the mobile recipe for phone layout.
