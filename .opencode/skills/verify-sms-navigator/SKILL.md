---
name: verify-sms-navigator
description: Drive the real SMS Navigator web UI (campus indoor navigation app) in headless Chrome to verify search, route planning, mobile preview, navigation mode, compass simulation and settings. Use when checking changes to this repo or collecting proof of user-facing behavior.
---

# Verify SMS Navigator

SMS Navigator is a pure static campus indoor navigation web app built with Vite 8 + Vue 3.5 + strict TypeScript. The deployable output is the multi-file `dist/` directory (`base: "./"`, relative assets); there is no backend, login, or remote API. Route planning and preferences live in browser memory / `localStorage`.

The harness is a Python script that runs an isolated static HTTP server for `dist/` and a headless Chrome instance over CDP. It exposes small browser commands (`open`, `click`, `fill`, `press`, `wait`, `eval`, `text`, `screenshot`, `aria`).

## Launch

Run from the repository root, after building the current source with Node 24:

```bash
source "$HOME/.nvm/nvm.sh" && nvm use 24
npm run build

export RUN_ID=$(date +%s)
export RUN=/tmp/sms-verify-$RUN_ID
export HARNESS=.opencode/skills/verify-sms-navigator/scripts/sms_verify.py
export ARTIFACTS=artifacts/verify

python3 "$HARNESS" start --run-dir "$RUN"
python3 "$HARNESS" doctor --run-dir "$RUN"
```

`start` chooses a free loopback port and serves `dist/` with Python's `http.server`; it fails if `dist/index.html` is missing. Rebuild with `npm run build` whenever source or `data/*.json` changes (or run `npm run test:e2e` for the full quality gate). Do not edit source files just to make a check pass.

For the automated browser quality gate and maintained visual baselines, prefer `npm run test:e2e`; this skill is for ad-hoc exploration and proof artifacts.

Teardown (always run when finished, including after failed attempts):

```bash
python3 "$HARNESS" stop --run-dir "$RUN"
```

## Doctor

Run this whenever anything looks off; it is read-only and touches no data:

```bash
python3 "$HARNESS" doctor --run-dir "$RUN"
```

It verifies the recorded server PID is alive and is our `http.server` on the recorded port, fetches `/` and checks HTTP 200, the page identity (`深圳中学 · 室内导航`), the Vue `#app` mount root, Vite relative JS/CSS asset tags and that the built JS asset is reachable, plus a Chrome binary. If it fails, stop and restart with `stop` + a fresh `start`; never drive an instance that failed doctor or was not started by this run.

## Drive

All commands take `--run-dir "$RUN"`; run them from the repository root. `open` starts headless Chrome on first use, or reuses the browser already belonging to that run.

```bash
# Open the built app (default desktop viewport 1440x900)
python3 "$HARNESS" open --run-dir "$RUN" --path "/?start=南门&end=D202&compass=unsupported"

# Mobile viewport
python3 "$HARNESS" open --run-dir "$RUN" --path "/?start=南门&end=D202&compass=unsupported" --width 390 --height 844 --mobile

# Click by ARIA role/name (preferred) or CSS selector
python3 "$HARNESS" click --run-dir "$RUN" --role button --name "打开设置"
python3 "$HARNESS" click --run-dir "$RUN" --selector '[aria-label="路线预览摘要"] button:has-text("查看路线")'

# Fill a focused input, press a key, wait for an observable condition
python3 "$HARNESS" fill --run-dir "$RUN" --role combobox --name "搜索起点" --value "南门"
python3 "$HARNESS" press --run-dir "$RUN" --key Escape
python3 "$HARNESS" wait --run-dir "$RUN" --js "document.querySelector('[aria-label=\"路线摘要\"]')" --timeout 5

# Read state / text, capture proof
python3 "$HARNESS" eval --run-dir "$RUN" --js "document.querySelector('[aria-label=\"路线摘要\"]').innerText"
python3 "$HARNESS" text --run-dir "$RUN" --selector '[aria-label="路线摘要"]'
python3 "$HARNESS" aria --run-dir "$RUN" --path "$ARTIFACTS/<feature>/state.aria.txt"
python3 "$HARNESS" screenshot --run-dir "$RUN" --path "$ARTIFACTS/<feature>/state.png"
```

Conventions:
- Prefer ARIA roles and accessible names, using the app's current labels and visible text. Stable map-shell selectors include `#map`, `#world`, `#floorLayer`, `#routeLayer`, `#markerLayer`, `#rail`, `#toast`; UI surfaces are Vue components (`src/ui/`), so query by role/name or `aria-label` rather than removed static IDs.
- `click` performs a real mouse press/release at the element center, so pointer/hover-based controls work.
- `fill` focuses the control, selects its value, and inserts text via CDP (falling back to an input event). Wait for the resulting UI, not a fixed sleep.
- `open --user-agent "<UA>"` overrides the browser user agent for that run's future commands and page loads (useful for the WeChat in-app browser branch).
- `wait --js` polls until the expression is truthy; use it for route summary, settings, navigation, preview and async checks.
- Observe the public UI or documented hooks (`window.__navStatus()`, `window.__compassCheck`, `window.__compassSetHeading(deg)`); never reach into Vue component internals or private state.
- Existing non-PDR URL parameters are useful preconditions: `?start=南门&end=D202`, `?f=L2&z=1.2&cx=4000&cy=4000`, `?nav=1`, `?compass=sim&heading=90`, `?compass=check`, `?compass=denied`, `?compass=unsupported`, `?compass=prompt`, `?perf=1`. The default page opens with empty endpoints (no route); use `compass=unsupported` for deterministic non-compass recipes.
- Keep the viewport fixed for a recipe; a mobile recipe needs `--width 390 --height 844 --mobile`. Desktop/mobile layout switches at 981/980px (see `src/ui/viewport.ts`).
- A run's Chrome profile persists across `open` calls, so `localStorage` changes carry over within the run. Use a new `run-dir` for a clean baseline.

## Evidence

Proof artifacts go under `artifacts/verify/<feature>/` in the repository root (not inside the run-dir). Directory contents survive `stop`; the harness never deletes paths you pass to `--path`.

Proof standards:
- Exercise the real user path through the browser UI (or supported URL entry), not internal setters or test-only hooks.
- Capture the action and the resulting observable state: run a read-only `eval`/`text` check after the action, and record both `aria` snapshot and `screenshot` of the resulting screen.
- Verify side effects the user cares about alongside the visible state: route layer/markers rendered, summary text, step index, layers and aria attributes, `localStorage` preferences, `window.__compassCheck` result.
- Never claim a path verified through a different entry point or a skipped precondition. Record the feature ID and entry point with artifacts.
- The map is the maintained source: if a recipe fails because the UI changed, update the matching feature file rather than weakening the assertion.

## Cleanup

```bash
python3 "$HARNESS" stop --run-dir "$RUN"
```

`stop` kills only the server and Chrome PIDs recorded in that run's state (after checking their command lines), removes the Chrome profile and run scratch state, and leaves `artifacts/verify/` untouched. Never kill by process name.

## Helpers and feature map

- `scripts/sms_verify.py` — executable harness; invocation shown above. Requires Python 3.10+, `google-chrome` (or `chromium`) on `PATH`, and the `websocket-client` Python package. Run `python3 "$HARNESS" --help` for command options.
- Feature map index: [features/README.md](./features/README.md). Read it before driving; each feature file has the exact recipe and gotchas.
- Keep this map honest when user-facing behavior changes; `npm run check:docs` rejects removed build/PDR/DOM references in this skill and docs, and Playwright specs under `tests/` are the maintained behavior contract for the new Vue surfaces.
