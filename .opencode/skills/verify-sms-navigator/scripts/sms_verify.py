#!/usr/bin/env python3
"""SMS Navigator verification harness: isolated static server + headless Chrome over CDP.

Requires Python 3.10+, google-chrome/chromium, and the `websocket-client` package.
All state for a run lives under --run-dir; proof artifacts are written wherever --path points.
"""
from __future__ import annotations

import argparse
import base64
import json
import os
import pathlib
import re
import shutil
import signal
import socket
import subprocess
import sys
import time
import urllib.error
import urllib.request

import websocket


# ---------------------------------------------------------------------------
# process / state helpers
# ---------------------------------------------------------------------------

def script_repo_root() -> pathlib.Path:
    return pathlib.Path(__file__).resolve().parents[4]


def free_port() -> int:
    with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as s:
        s.bind(("127.0.0.1", 0))
        return s.getsockname()[1]


def load_state(run_dir: pathlib.Path) -> dict:
    p = run_dir / "state.json"
    if not p.exists():
        raise SystemExit(f"no verification run at {run_dir}; run `start` first")
    return json.loads(p.read_text(encoding="utf-8"))


def save_state(run_dir: pathlib.Path, state: dict) -> None:
    (run_dir / "state.json").write_text(json.dumps(state, ensure_ascii=False, indent=2), encoding="utf-8")


def proc_alive(pid: int | None) -> bool:
    if not pid:
        return False
    try:
        os.kill(pid, 0)
        return True
    except OSError:
        return False


def proc_cmdline(pid: int) -> str:
    try:
        raw = pathlib.Path(f"/proc/{pid}/cmdline").read_bytes()
        return raw.replace(b"\x00", b" ").decode("utf-8", "replace")
    except OSError:
        return ""


def http_get(url: str, timeout: float = 5.0) -> tuple[int, bytes]:
    try:
        with urllib.request.urlopen(url, timeout=timeout) as r:
            return r.status, r.read()
    except urllib.error.HTTPError as e:
        return e.code, e.read()


def chrome_binary() -> str:
    for name in ("google-chrome", "chromium", "chromium-browser", "chrome"):
        path = shutil.which(name)
        if path:
            return path
    raise SystemExit("no google-chrome/chromium binary on PATH")


# ---------------------------------------------------------------------------
# CDP client (one short-lived websocket per command; Chrome stays alive in run-dir)
# ---------------------------------------------------------------------------

class CDP:
    def __init__(self, ws_url: str):
        self.ws = websocket.create_connection(ws_url, timeout=5)
        self.ws.settimeout(5)
        self.msg_id = 0

    def close(self) -> None:
        try:
            self.ws.close()
        except Exception:
            pass

    def send(self, method: str, params: dict | None = None, timeout: float = 10.0) -> dict:
        self.msg_id += 1
        mid = self.msg_id
        self.ws.send(json.dumps({"id": mid, "method": method, "params": params or {}}))
        deadline = time.time() + timeout
        while time.time() < deadline:
            try:
                raw = self.ws.recv()
            except Exception:
                continue
            if not raw:
                continue
            msg = json.loads(raw)
            if msg.get("id") == mid:
                if "error" in msg:
                    raise RuntimeError(f"{method}: {msg['error']}")
                return msg.get("result", {})
        raise TimeoutError(method)

    def eval(self, expr: str, await_promise: bool = False):
        res = self.send("Runtime.evaluate", {
            "expression": expr,
            "returnByValue": True,
            "awaitPromise": await_promise,
            "userGesture": True,
        })
        if "exceptionDetails" in res:
            raise RuntimeError(json.dumps(res["exceptionDetails"], ensure_ascii=False))
        return res.get("result", {}).get("value")


def page_ws_url(chrome_port: int) -> str:
    deadline = time.time() + 8
    last_err = None
    while time.time() < deadline:
        try:
            with urllib.request.urlopen(f"http://127.0.0.1:{chrome_port}/json/list", timeout=1) as r:
                targets = json.loads(r.read().decode())
            pages = [t for t in targets if t.get("type") == "page"]
            if pages:
                return pages[0]["webSocketDebuggerUrl"]
        except Exception as e:  # noqa: BLE001
            last_err = e
        time.sleep(0.15)
    raise SystemExit(f"Chrome DevTools endpoint not ready on port {chrome_port}: {last_err}")


def connect_page(run_dir: pathlib.Path):
    state = load_state(run_dir)
    if not proc_alive(state.get("chrome_pid")):
        raise SystemExit("browser is not running for this run-dir; run `open` first")
    cdp = CDP(page_ws_url(state["chrome_port"]))
    # every short-lived session re-applies the persisted viewport / UA
    vp = state.get("viewport") or {"width": 1440, "height": 900, "mobile": False}
    cdp.send("Page.enable")
    cdp.send("Runtime.enable")
    cdp.send("Emulation.setDeviceMetricsOverride", {
        "width": vp["width"], "height": vp["height"], "deviceScaleFactor": 1,
        "mobile": bool(vp.get("mobile")), "screenWidth": vp["width"], "screenHeight": vp["height"],
    })
    cdp.send("Emulation.setTouchEmulationEnabled", {"enabled": bool(vp.get("mobile"))})
    if state.get("user_agent"):
        cdp.send("Emulation.setUserAgentOverride", {"userAgent": state["user_agent"]})
    return cdp, state


def ensure_browser(run_dir: pathlib.Path, state: dict) -> None:
    if proc_alive(state.get("chrome_pid")) and proc_alive(state.get("server_pid")):
        return
    if not proc_alive(state.get("server_pid")):
        raise SystemExit("verification server is not running; restart with `start` (new run-dir) or check `doctor`")
    port = free_port()
    profile = run_dir / "chrome-profile"
    shutil.rmtree(profile, ignore_errors=True)
    log = open(run_dir / "chrome.log", "ab")
    args = [
        chrome_binary(), "--headless=new", "--no-sandbox", "--disable-gpu",
        "--disable-dev-shm-usage", "--hide-scrollbars", "--no-first-run",
        "--no-default-browser-check", "--disable-background-timer-throttling",
        "--disable-renderer-backgrounding", "--disable-backgrounding-occluded-windows",
        f"--remote-debugging-port={port}", "--remote-allow-origins=*",
        f"--user-data-dir={profile}", f"--window-size={state.get('viewport', {}).get('width', 1440)},{state.get('viewport', {}).get('height', 900)}",
        "about:blank",
    ]
    proc = subprocess.Popen(args, stdout=log, stderr=log, start_new_session=True)
    state["chrome_pid"] = proc.pid
    state["chrome_port"] = port
    save_state(run_dir, state)
    page_ws_url(port)  # wait until ready


# ---------------------------------------------------------------------------
# element lookup / human-ish interactions
# ---------------------------------------------------------------------------

FIND_JS = r"""
(function(args){
  function norm(s){ return (s || '').replace(/\s+/g, ' ').trim(); }
  function labelText(el){
    const id = el.getAttribute('aria-labelledby');
    if(id){ return norm(id.split(/\s+/).map(x => (document.getElementById(x) || {}).textContent || '').join(' ')); }
    return '';
  }
  function accessibleName(el){
    const al = el.getAttribute('aria-label');
    if(al) return norm(al);
    const lb = labelText(el);
    if(lb) return lb;
    if(el.tagName === 'INPUT' || el.tagName === 'SELECT' || el.tagName === 'TEXTAREA'){
      if(el.id){
        const lab = document.querySelector('label[for="' + CSS.escape(el.id) + '"]');
        if(lab) return norm(lab.textContent);
      }
      if(el.getAttribute('placeholder')) return norm(el.getAttribute('placeholder'));
      const wrap = el.closest('label');
      if(wrap) return norm(wrap.textContent);
    }
    const img = el.querySelector && el.querySelector('img[alt]');
    if(el.tagName === 'IMG' && el.getAttribute('alt')) return norm(el.getAttribute('alt'));
    const txt = norm(el.innerText || el.textContent);
    if(txt && (el.tagName === 'BUTTON' || el.tagName === 'A' || el.tagName === 'H1' || el.tagName === 'H2' || el.tagName === 'B' || el.getAttribute('role'))) return txt;
    if(img && img.getAttribute('alt')) return norm(img.getAttribute('alt'));
    return norm(el.getAttribute('title') || '');
  }
  function roleOf(el){
    const r = el.getAttribute('role');
    if(r) return r;
    const tag = el.tagName;
    if(tag === 'BUTTON') return 'button';
    if(tag === 'A') return 'link';
    if(tag === 'INPUT'){
      const t = (el.getAttribute('type') || 'text').toLowerCase();
      if(t === 'checkbox') return 'checkbox';
      if(t === 'radio') return 'radio';
      if(t === 'range') return 'slider';
      return 'textbox';
    }
    if(tag === 'SELECT') return 'combobox';
    if(tag === 'TEXTAREA') return 'textbox';
    if(tag === 'IMG') return 'img';
    if(tag === 'H1' || tag === 'H2' || tag === 'H3') return 'heading';
    return '';
  }
  function visible(el){
    if(!el || !el.isConnected) return false;
    const st = getComputedStyle(el);
    if(st.display === 'none' || st.visibility === 'hidden' || st.opacity === '0') return false;
    const r = el.getBoundingClientRect();
    return r.width > 0 && r.height > 0;
  }
  function candidates(){
    if(args.selector) return Array.from(document.querySelectorAll(args.selector));
    const wantRole = args.role || '';
    const wantName = args.name || '';
    const wantContains = args.nameContains || '';
    return Array.from(document.querySelectorAll('*')).filter(el => {
      if(wantRole && roleOf(el) !== wantRole) return false;
      const nm = accessibleName(el);
      if(wantName && nm !== wantName) return false;
      if(wantContains && !nm.includes(wantContains)) return false;
      return true;
    });
  }
  const list = candidates();
  const visibleList = list.filter(visible);
  const el = visibleList[0] || list[0] || null;
  if(!el) return {ok:false, found:false, total:list.length, message:'no matching element', role: args.role || '', name: args.name || '', contains: args.nameContains || '', selector: args.selector || ''};
  el.scrollIntoView({block:'center', inline:'center'});
  const r = el.getBoundingClientRect();
  return {ok:true, found:true, visible:visible(el), x:r.left + r.width/2, y:r.top + r.height/2,
          tag:el.tagName, role:roleOf(el), name:accessibleName(el), value: el.value != null ? el.value : null,
          text: norm(el.innerText || el.textContent).slice(0, 240)};
})(__ARGS__)
"""


def args_json(**kw) -> str:
    return json.dumps(kw, ensure_ascii=False)


def resolve_element(cdp: CDP, *, selector=None, role=None, name=None, name_contains=None, require_visible=True) -> dict:
    js = FIND_JS.replace("__ARGS__", args_json(selector=selector, role=role, name=name, nameContains=name_contains))
    res = cdp.eval(js)
    if not res or not res.get("found"):
        raise SystemExit(f"element not found: {res}")
    if require_visible and not res.get("visible"):
        raise SystemExit(f"element is not visible/clickable: {res}")
    return res


def cmd_start(args) -> int:
    run_dir = pathlib.Path(args.run_dir).expanduser().resolve()
    if (run_dir / "state.json").exists() and proc_alive(json.loads((run_dir / "state.json").read_text()).get("server_pid")):
        raise SystemExit(f"run-dir already has an active instance: {run_dir}")
    run_dir.mkdir(parents=True, exist_ok=True)
    repo = pathlib.Path(args.repo_root).resolve() if args.repo_root else script_repo_root()
    serve_dir = repo / "dist"
    index = serve_dir / "index.html"
    if not index.exists():
        raise SystemExit(f"missing built app at {index}; run `npm run build` first")
    port = int(args.port) if args.port else free_port()
    log = open(run_dir / "server.log", "ab")
    proc = subprocess.Popen(
        [sys.executable, "-m", "http.server", str(port), "--bind", "127.0.0.1", "--directory", str(serve_dir)],
        stdout=log, stderr=log, start_new_session=True,
    )
    state = {
        "run_dir": str(run_dir), "repo_root": str(repo), "serve_dir": str(serve_dir), "port": port, "server_pid": proc.pid,
        "url": f"http://127.0.0.1:{port}/", "chrome_pid": None, "chrome_port": None,
        "viewport": {"width": 1440, "height": 900, "mobile": False},
    }
    save_state(run_dir, state)
    deadline = time.time() + 5
    while time.time() < deadline:
        try:
            status, _ = http_get(state["url"], timeout=1)
            if status == 200:
                break
        except Exception:
            pass
        time.sleep(0.1)
    else:
        raise SystemExit("static server did not become ready; see server.log in run-dir")
    print(f"STARTED {state['url']}  run_dir={run_dir}  server_pid={proc.pid}")
    return 0


def cmd_doctor(args) -> int:
    run_dir = pathlib.Path(args.run_dir).expanduser().resolve()
    state = load_state(run_dir)
    failed = []
    pid = state.get("server_pid")
    alive = proc_alive(pid)
    print(f"server pid={pid} alive={alive}")
    if not alive:
        failed.append("server process is not alive")
    else:
        cmdline = proc_cmdline(pid)
        if "http.server" not in cmdline or str(state.get("port")) not in cmdline:
            failed.append(f"pid {pid} is not our http.server on port {state.get('port')}: {cmdline}")
        print(f"server cmdline ok={'http.server' in cmdline and str(state.get('port')) in cmdline}")
    url = state.get("url")
    try:
        status, body = http_get(url or "")
        html = body.decode("utf-8", "replace")
        script_match = re.search(r'<script[^>]+type="module"[^>]+src="(\./assets/[^"]+\.js)"', html)
        css_match = re.search(r'<link[^>]+href="(\./assets/[^"]+\.css)"', html)
        checks = {
            "http 200": status == 200,
            "title 深圳中学 · 室内导航": "深圳中学 · 室内导航" in html,
            "vue app root": 'id="app"' in html,
            "vite module script": script_match is not None,
            "relative css asset": css_match is not None,
        }
        for k, ok in checks.items():
            print(f"  [{'ok' if ok else 'FAIL'}] {k}")
            if not ok:
                failed.append(k)
        asset_ok = True
        if script_match:
            try:
                asset_status, _ = http_get((url or "").rstrip("/") + "/" + script_match.group(1)[2:], timeout=5)
                asset_ok = asset_status == 200
            except Exception:
                asset_ok = False
        print(f"  [{'ok' if asset_ok else 'FAIL'}] built js asset reachable")
        if not asset_ok:
            failed.append("built js asset reachable")
        print(f"page bytes={len(body)}")
    except Exception as e:  # noqa: BLE001
        failed.append(f"page fetch failed: {e}")
        print(f"  [FAIL] page fetch: {e}")
    try:
        chrome = chrome_binary()
        ver = subprocess.run([chrome, "--version"], capture_output=True, text=True, timeout=5)
        print(f"chrome: {ver.stdout.strip() or ver.stderr.strip()}")
    except Exception as e:  # noqa: BLE001
        failed.append(f"chrome unavailable: {e}")
        print(f"  [FAIL] chrome unavailable: {e}")
    if failed:
        print("DOCTOR FAIL: " + "; ".join(failed))
        return 1
    print("DOCTOR PASS")
    return 0


def cmd_open(args) -> int:
    run_dir = pathlib.Path(args.run_dir).expanduser().resolve()
    state = load_state(run_dir)
    state["viewport"] = {
        "width": int(args.width), "height": int(args.height), "mobile": bool(args.mobile),
    }
    state["user_agent"] = args.user_agent or ""
    save_state(run_dir, state)
    ensure_browser(run_dir, state)
    cdp = CDP(page_ws_url(state["chrome_port"]))
    try:
        cdp.send("Page.enable")
        cdp.send("Runtime.enable")
        cdp.send("Emulation.setDeviceMetricsOverride", {
            "width": state["viewport"]["width"], "height": state["viewport"]["height"], "deviceScaleFactor": 1,
            "mobile": state["viewport"]["mobile"], "screenWidth": state["viewport"]["width"], "screenHeight": state["viewport"]["height"],
        })
        cdp.send("Emulation.setTouchEmulationEnabled", {"enabled": state["viewport"]["mobile"]})
        if state.get("user_agent"):
            cdp.send("Emulation.setUserAgentOverride", {"userAgent": state["user_agent"]})
        path = args.path or "/"
        if path.startswith("http://") or path.startswith("https://"):
            url = path
        else:
            if not path.startswith("/"):
                path = "/" + path
            url = f"http://127.0.0.1:{state['port']}{path}"
        cdp.send("Page.navigate", {"url": url})
        deadline = time.time() + 10
        while time.time() < deadline:
            try:
                if cdp.eval("document.readyState") == "complete":
                    break
            except Exception:
                pass
            time.sleep(0.1)
        # settle one frame / app init
        time.sleep(float(args.settle))
        print(json.dumps({"url": url, "title": cdp.eval("document.title"), "viewport": state["viewport"]}, ensure_ascii=False))
    finally:
        cdp.close()
    return 0


def cmd_click(args) -> int:
    run_dir = pathlib.Path(args.run_dir).expanduser().resolve()
    cdp, _ = connect_page(run_dir)
    try:
        el = resolve_element(cdp, selector=args.selector, role=args.role, name=args.name, name_contains=args.name_contains)
        x, y = el["x"], el["y"]
        cdp.send("Input.dispatchMouseEvent", {"type": "mouseMoved", "x": x, "y": y})
        cdp.send("Input.dispatchMouseEvent", {"type": "mousePressed", "x": x, "y": y, "button": "left", "buttons": 1, "clickCount": 1})
        cdp.send("Input.dispatchMouseEvent", {"type": "mouseReleased", "x": x, "y": y, "button": "left", "buttons": 0, "clickCount": 1})
        time.sleep(float(args.settle))
        print(json.dumps({"clicked": {k: el[k] for k in ("tag", "role", "name") if k in el}}, ensure_ascii=False))
    finally:
        cdp.close()
    return 0


def cmd_fill(args) -> int:
    run_dir = pathlib.Path(args.run_dir).expanduser().resolve()
    cdp, _ = connect_page(run_dir)
    try:
        el = resolve_element(cdp, selector=args.selector, role=args.role, name=args.name, name_contains=args.name_contains)
        x, y = el["x"], el["y"]
        cdp.send("Input.dispatchMouseEvent", {"type": "mousePressed", "x": x, "y": y, "button": "left", "buttons": 1, "clickCount": 1})
        cdp.send("Input.dispatchMouseEvent", {"type": "mouseReleased", "x": x, "y": y, "button": "left", "buttons": 0, "clickCount": 1})
        cdp.eval("(() => { const el = document.activeElement; if (el && el.select) el.select(); else if (el && el.setSelectionRange) el.setSelectionRange(0, (el.value||'').length); return !!el; })()")
        cdp.send("Input.insertText", {"text": args.value})
        time.sleep(float(args.settle))
        got = cdp.eval("document.activeElement ? document.activeElement.value : null")
        if got != args.value:
            # Fallback for inputs where synthetic insertText did not replace the full value.
            cdp.eval("(() => { const active = document.activeElement; if (!active) return null; const proto = Object.getPrototypeOf(active); const desc = Object.getOwnPropertyDescriptor(proto, 'value'); if (desc && desc.set) desc.set.call(active, %s); else active.value = %s; active.dispatchEvent(new Event('input', {bubbles:true})); return active.value; })()" % (json.dumps(args.value, ensure_ascii=False), json.dumps(args.value, ensure_ascii=False)))
            time.sleep(float(args.settle))
            got = cdp.eval("document.activeElement ? document.activeElement.value : null")
        print(json.dumps({"filled": el.get("name"), "value": got}, ensure_ascii=False))
    finally:
        cdp.close()
    return 0


KEYMAP = {
    "ArrowDown": ("ArrowDown", 40), "ArrowUp": ("ArrowUp", 38),
    "ArrowLeft": ("ArrowLeft", 37), "ArrowRight": ("ArrowRight", 39),
    "Enter": ("Enter", 13), "Escape": ("Escape", 27), "Tab": ("Tab", 9), " ": ("Space", 32),
}


def cmd_press(args) -> int:
    run_dir = pathlib.Path(args.run_dir).expanduser().resolve()
    cdp, _ = connect_page(run_dir)
    try:
        key = args.key
        code, vk = KEYMAP.get(key, (key, ord(key.upper()) if len(key) == 1 else 0))
        text = "\r" if key == "Enter" else (key if len(key) == 1 else "")
        base = {"key": key, "code": code, "windowsVirtualKeyCode": vk, "nativeVirtualKeyCode": vk}
        if text:
            base["text"] = text
        cdp.send("Input.dispatchKeyEvent", dict(base, type="keyDown"))
        cdp.send("Input.dispatchKeyEvent", {"key": key, "code": code, "windowsVirtualKeyCode": vk, "nativeVirtualKeyCode": vk, "type": "keyUp"})
        time.sleep(float(args.settle))
        print(json.dumps({"pressed": key}, ensure_ascii=False))
    finally:
        cdp.close()
    return 0


def cmd_wait(args) -> int:
    run_dir = pathlib.Path(args.run_dir).expanduser().resolve()
    cdp, _ = connect_page(run_dir)
    try:
        deadline = time.time() + float(args.timeout)
        last = None
        while time.time() < deadline:
            try:
                v = cdp.eval(args.js)
                last = v
                if v:
                    print(json.dumps({"ok": True, "value": v}, ensure_ascii=False))
                    return 0
            except Exception as e:  # noqa: BLE001
                last = str(e)
            time.sleep(0.1)
        print(json.dumps({"ok": False, "last": last, "js": args.js}, ensure_ascii=False), file=sys.stderr)
        return 1
    finally:
        cdp.close()


def cmd_eval(args) -> int:
    run_dir = pathlib.Path(args.run_dir).expanduser().resolve()
    cdp, _ = connect_page(run_dir)
    try:
        val = cdp.eval(args.js)
        if isinstance(val, str):
            print(val)
        else:
            print(json.dumps(val, ensure_ascii=False))
    finally:
        cdp.close()
    return 0


def cmd_text(args) -> int:
    run_dir = pathlib.Path(args.run_dir).expanduser().resolve()
    cdp, _ = connect_page(run_dir)
    try:
        el = resolve_element(cdp, selector=args.selector, role=args.role, name=args.name, name_contains=args.name_contains, require_visible=False)
        val = cdp.eval("(() => { const els = [document.querySelector(%s)]; return els[0] ? (els[0].innerText || els[0].textContent || '').trim() : null; })()" % json.dumps(args.selector)) if args.selector else el.get("text")
        print(val if val is not None else "")
    finally:
        cdp.close()
    return 0


def cmd_screenshot(args) -> int:
    run_dir = pathlib.Path(args.run_dir).expanduser().resolve()
    cdp, _ = connect_page(run_dir)
    try:
        out = pathlib.Path(args.path).expanduser()
        if not out.is_absolute():
            out = pathlib.Path.cwd() / out
        out.parent.mkdir(parents=True, exist_ok=True)
        res = cdp.send("Page.captureScreenshot", {"format": "png", "fromSurface": True})
        out.write_bytes(base64.b64decode(res["data"]))
        print(str(out))
    finally:
        cdp.close()
    return 0


def ax_lines(cdp: CDP) -> list[str]:
    cdp.send("Accessibility.enable")
    tree = cdp.send("Accessibility.getFullAXTree")
    nodes = {n["nodeId"]: n for n in tree.get("nodes", [])}
    roots = [n for n in nodes.values() if not n.get("parentId")]

    def fmt(n: dict) -> tuple[str, str, str]:
        role = (n.get("role") or {}).get("value", "")
        name = (n.get("name") or {}).get("value", "")
        val = (n.get("value") or {}).get("value", "")
        return role, name, val

    lines: list[str] = []

    def walk(node: dict, depth: int) -> None:
        ignored = bool(node.get("ignored"))
        role, name, val = fmt(node)
        if not ignored and not (role in ("generic", "none", "InlineTextBox", "StaticText", "LineBreak") and not name):
            label = f'{role} "{name}"' if name else role
            if val not in (None, ""):
                label += f' value="{val}"'
            lines.append("  " * depth + label)
            depth += 1
        for cid in node.get("childIds", []) or []:
            child = nodes.get(cid)
            if child:
                walk(child, depth)

    for r in roots:
        walk(r, 0)
    return lines


def cmd_aria(args) -> int:
    run_dir = pathlib.Path(args.run_dir).expanduser().resolve()
    cdp, _ = connect_page(run_dir)
    try:
        out = pathlib.Path(args.path).expanduser()
        if not out.is_absolute():
            out = pathlib.Path.cwd() / out
        out.parent.mkdir(parents=True, exist_ok=True)
        lines = ax_lines(cdp)
        out.write_text("\n".join(lines) + "\n", encoding="utf-8")
        print(f"{out}  ({len(lines)} lines)")
    finally:
        cdp.close()
    return 0


def cmd_stop(args) -> int:
    run_dir = pathlib.Path(args.run_dir).expanduser().resolve()
    state_path = run_dir / "state.json"
    if not state_path.exists():
        print("nothing to stop")
        return 0
    state = json.loads(state_path.read_text(encoding="utf-8"))
    for key, marker in (("chrome_pid", "remote-debugging-port"), ("server_pid", "http.server")):
        pid = state.get(key)
        if not proc_alive(pid):
            continue
        cmdline = proc_cmdline(pid)
        expected_ok = marker in cmdline and (
            (key == "server_pid" and str(state.get("port")) in cmdline) or
            (key == "chrome_pid" and str(state.get("chrome_port")) in cmdline)
        )
        if not expected_ok:
            print(f"skip pid {pid}: not our process ({cmdline[:120]})")
            continue
        try:
            os.kill(pid, signal.SIGTERM)
        except OSError:
            pass
        for _ in range(20):
            if not proc_alive(pid):
                break
            time.sleep(0.1)
        if proc_alive(pid):
            try:
                os.kill(pid, signal.SIGKILL)
            except OSError:
                pass
        print(f"stopped {key}={pid}")
    # Remove scratch state/profile, never files outside this dedicated run dir.
    for name in ("state.json", "server.log", "chrome.log"):
        try:
            (run_dir / name).unlink()
        except OSError:
            pass
    shutil.rmtree(run_dir / "chrome-profile", ignore_errors=True)
    try:
        run_dir.rmdir()
    except OSError:
        pass
    print(f"cleanup done (evidence outside {run_dir} untouched)")
    return 0


def build_parser() -> argparse.ArgumentParser:
    p = argparse.ArgumentParser(description="SMS Navigator verification harness")
    sub = p.add_subparsers(dest="cmd", required=True)

    def add_run(sp):
        sp.add_argument("--run-dir", required=True, help="dedicated scratch dir for this verification instance")

    def add_selector(sp):
        sp.add_argument("--selector")
        sp.add_argument("--role")
        sp.add_argument("--name")
        sp.add_argument("--name-contains")

    sp = sub.add_parser("start"); add_run(sp)
    sp.add_argument("--port", type=int, default=0)
    sp.add_argument("--repo-root", default=None)
    sp.set_defaults(func=cmd_start)

    sp = sub.add_parser("doctor"); add_run(sp); sp.set_defaults(func=cmd_doctor)

    sp = sub.add_parser("open"); add_run(sp)
    sp.add_argument("--path", default="/")
    sp.add_argument("--width", type=int, default=1440)
    sp.add_argument("--height", type=int, default=900)
    sp.add_argument("--mobile", action="store_true")
    sp.add_argument("--user-agent", default="")
    sp.add_argument("--settle", type=float, default=0.5)
    sp.set_defaults(func=cmd_open)

    sp = sub.add_parser("click"); add_run(sp); add_selector(sp)
    sp.add_argument("--settle", type=float, default=0.3)
    sp.set_defaults(func=cmd_click)

    sp = sub.add_parser("fill"); add_run(sp); add_selector(sp)
    sp.add_argument("--value", required=True)
    sp.add_argument("--settle", type=float, default=0.3)
    sp.set_defaults(func=cmd_fill)

    sp = sub.add_parser("press"); add_run(sp)
    sp.add_argument("--key", required=True)
    sp.add_argument("--settle", type=float, default=0.2)
    sp.set_defaults(func=cmd_press)

    sp = sub.add_parser("wait"); add_run(sp)
    sp.add_argument("--js", required=True)
    sp.add_argument("--timeout", type=float, default=5.0)
    sp.set_defaults(func=cmd_wait)

    sp = sub.add_parser("eval"); add_run(sp)
    sp.add_argument("--js", required=True)
    sp.set_defaults(func=cmd_eval)

    sp = sub.add_parser("text"); add_run(sp); add_selector(sp); sp.set_defaults(func=cmd_text)

    sp = sub.add_parser("screenshot"); add_run(sp)
    sp.add_argument("--path", required=True)
    sp.set_defaults(func=cmd_screenshot)

    sp = sub.add_parser("aria"); add_run(sp)
    sp.add_argument("--path", required=True)
    sp.set_defaults(func=cmd_aria)

    sp = sub.add_parser("stop"); add_run(sp); sp.set_defaults(func=cmd_stop)
    return p


def main(argv=None) -> int:
    parser = build_parser()
    args = parser.parse_args(argv)
    return args.func(args)


if __name__ == "__main__":
    sys.exit(main())
