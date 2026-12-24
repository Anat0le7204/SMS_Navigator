# SMS Navigator verification map

This directory is the maintained source for verifying the user-facing behavior of SMS Navigator. Read this index before driving the app, then use the matching feature file as the recipe. Start every recipe from the baseline state unless its preconditions say otherwise.

## Baseline preconditions

- Build the Vite app with `npm run build`, then serve `dist/` with `scripts/sms_verify.py start --run-dir /tmp/sms-verify-$RUN_ID`. The helper picks a free loopback port and records it in the run dir.
- Run `scripts/sms_verify.py doctor --run-dir "$RUN"` and require `DOCTOR PASS` before any drive.
- Use a fresh `RUN_ID` per verification run so the server, Chrome profile and `localStorage` do not leak between runs.
- Default desktop viewport is `1440x900`; mobile recipes use `390x844 --mobile`.
- The app has no auth, backend or seed data. Route and room data are bundled by Vite from `data/*.json` into `dist/`.

## Driving conventions

- Set once from the repository root:
  ```bash
  export HARNESS=.opencode/skills/verify-sms-navigator/scripts/sms_verify.py
  export RUN=/tmp/sms-verify-$RUN_ID
  export ARTIFACTS=artifacts/verify
  ```
- Prefer ARIA roles and accessible names (`--role button --name "打开设置"`), falling back to `aria-label` / stable map-shell selectors only where the UI has no accessible name.
- Every command takes `--run-dir "$RUN"`. Treat every command as literal; keep quoted Chinese labels and URL parameters unchanged.
- Open with an explicit `--path` to set preconditions (`/?` opens with empty endpoints, `/?start=南门&end=D202`, `/?nav=1`, `/?compass=sim&heading=90`). Use `compass=unsupported` for deterministic non-compass recipes.
- Wait for an observable condition with `wait --js` rather than a fixed sleep.
- The app is a Vite-built Vue shell over imperative TypeScript map modules; component state is not global. Use DOM/ARIA text, URL parameters, localStorage and documented public hooks (`window.__navStatus()`, `window.__compassCheck`, `window.__compassSetHeading()`) only.
- Complete each recipe by running `stop --run-dir "$RUN"` unless combining recipes in one instance intentionally.

## Proof and skip reporting

- Capture the user action and the resulting state, not only the final screen. Use `aria --path` and `screenshot --path` plus a read-only `eval` / `text` check.
- Verify visible state and side effects together where relevant (route summary, route layer paths, navigation `window.__navStatus()`, preview drawer state, compass check result, `localStorage` values).
- Name artifacts by feature and state: `artifacts/verify/<feature>/<state>.aria.txt` and `.png`.
- Record the feature ID and entry point with every artifact.
- Report an unreachable path with the attempted command and unmet precondition; do not report a skipped entry point as verified through another path.
- A failed recipe is a signal to inspect the app or update the map deliberately; never weaken a journey just to make it pass.

## Feature entry contract

Each feature file starts with an H1 title and one paragraph describing the user-visible behavior. It then uses exactly four H2 sections in this order:

1. `Sub-features` — short IDs with one line for each behavior.
2. `How to get to it (user POV)` — every user entry point.
3. `Driving it with sms-verify` — starts with `Preconditions:` and uses labeled bullets pairing each user action with an exact command and observable result.
4. `Gotchas` — traps that can waste or invalidate a verification run.

Keep implementation details out of the map. Name only user paths, stable handles, required state, commands, and observable proof.

## Features

- [Plan a route and search places](./plan-route.md) covers class / room / gate search, start and end selection, route summary, map route rendering, floor switching and same-endpoint handling.
- [Mobile route preview](./mobile-preview.md) covers the full-screen mobile map, the bottom route summary card, the shared route-details drawer collapsed and expanded, step focus and returning to the mobile home card.
- [Navigation mode](./navigation.md) covers starting navigation, the instruction banner, route thumbnail, remaining distance / time, progress, next / previous / keyboard steps, completion and exiting navigation, including direct `?nav=1` entry.
- [Compass and settings](./compass-settings.md) covers the settings dialog / drawer and close paths, teaching-building lift preference, simulated compass, denied / unsupported / prompt compass states, the compass self-check and compass-driven map rotation.
