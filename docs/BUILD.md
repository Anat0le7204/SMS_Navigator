# 构建与开发

[← 返回 README](../README.md) · [变更记录](CHANGELOG.md)

## 目录

- [环境](#环境)
- [开发预览](#开发预览)
- [构建单文件](#构建单文件)
- [指南针调试](#指南针调试)
- [校验](#校验)
- [重新生成地图数据](#重新生成地图数据)
- [新增模块](#新增模块)
- [文件命名](#文件命名)

## 环境

- Python 3.10+（仅标准库，无需安装包）
- 任意现代浏览器（Chrome / Edge / Safari / Firefox）

## 开发预览

源码是多文件的，不能直接双击 `src/index.html`（`../data/map-data.js` 与相对路径在 `file://` 下受限）。启动一个静态服务：

```bash
# 项目根目录
python -m http.server 8000
```

然后打开：

```
http://localhost:8000/src/
```

修改 `src/styles/*.css` 或 `src/js/*.js` 后刷新即可。

> `data/map-data.js` 由构建脚本生成。若刚更新了 `data/map-data.json`，先执行一次 `python scripts/build.py`，否则开发页仍读旧数据。

## 构建单文件

```bash
python scripts/build.py
```

输出：

```
index.html
```

同时生成/刷新 `data/map-data.js` 与 `data/room.js`。

### 构建做了什么

1. 读取 `src/index.html`；
2. 把 `<link rel="stylesheet" href="styles/...">` 替换为内联 `<style>`；
3. 把 15 个 `<script src="js/...">` 按顺序拼接，包进一个 `(function(){ ... })()`，防止污染全局；
4. 把 `src/assets/badge.png` 替换为 base64 data URI（品牌区、导航条、favicon 共 3 处）；
5. 把 `data/map-data.json` 替换为 `window.MAP_DATA = {...}`，`data/room.json` 替换为 `window.ROOM_DATA = {...}`；
6. 写入根目录 HTML。

脚本只做“内联”，不压缩、不转译，构建前后逻辑一致，便于排查。

### 指南针调试

在 URL 后追加参数可模拟设备状态（仅开发用）：

```text
?compass=sim&heading=90     # 模拟支持，固定朝向 90°
?compass=check              # 自动检查来源换算/屏幕角/环绕/原地转圈，写 window.__compassCheck
?compass=unsupported        # 模拟不支持
?compass=prompt             # 模拟 iOS 待授权
?compass=denied             # 模拟权限被拒绝
?demo=0                     # 关闭启动时的「南门 → D202」示例路线
?start=南门&end=D202        # 按搜索词预填起终点
?f=L2&z=1.2&cx=4000&cy=4000 # 指定初始楼层、缩放与中心（z 缺省时按楼层取景）
?nav=1                      # 载入后直接进入导航模式
?perf=1                     # 旋转帧间隔写入标题栏（p50 / p90 / max / >33ms）
```

惯性导航调试入口（详见 [INERTIAL.md](INERTIAL.md)）：

| 入口 | 用途 | 写 localStorage |
|---|---|---|
| `?pdr=record&label=A1` | 录制传感器 JSONL；停止后可下载 | `szzx.pdr.rec.A1` |
| `?pdr=replay=A1` | 回放录制；`&speed=4` 倍速；缺省同步 | 否 |
| `?pdr=sim` | 合成直线/L 形/闭环，输出 `window.__pdrEval` | 否 |
| `?pdr=policy` | 实时看 σ₀/α/κ_h/L/nextS；常配合 `&nav=1` | 否 |
| `?pdr=e2e` | 合成直线/L 形/磁干扰/迷路/短单元自动推进 | 否 |
| `?pdr=eval&label=E1` | 地图打真值点并导出对比 JSON/CSV | `szzx.pdr.truth.*`、`szzx.pdr.eval.*` |
| `?pdr=eval&synthetic=1` | 只检查工具与导出结构 | 否 |
| `?pdr=report` | 上一次步行摘要（结束导航也会自动弹出） | 否（读 `szzx.pdr.report.last`） |
| `?pdr=report&synthetic=1` | 只检查摘要卡 UI | 否 |
| `?pdr=calib` | **不单独提供**：20 m 走廊校准在 设置 → 惯性定位（实验）内 | 校准写 `szzx.pdr.calib` |

合成结果只代表工具链可运行；**真机验收（M4）按用户决定未执行，全部精度数字来自合成轨迹**。
真机采集协议见 [M4_TEST.md](M4_TEST.md)。

验收旋转性能：

```text
index.html?compass=sim&heading=90&nav=1&perf=1
```

等待约 2 秒后看标签页标题，例如 `PERF n=38 p50=9.8 p90=21.0 max=41.1 >33ms=2`。
注意：页面在后台标签页时浏览器会暂停 `requestAnimationFrame`，标题会显示「无旋转帧」，需保持前台。
`?perf=1` 单独使用不在导航态；`?compass=sim&nav=1&perf=1` 未带 `heading=90` 时目标朝向已是 0°，
也不会产生旋转帧——这两处是探针的触发条件，不是性能回退。测量请用上面的完整 URL。

模拟模式下可在控制台调用 `__compassSetHeading(45)`。

## 校验

```bash
# 语法检查（可选，逐个检查 src/js/*.js）
for f in src/js/*.js; do node --check "$f" || break; done

# 房间目录校验（字段、分类、编号重复、地图可定位性）
python scripts/check_rooms.py

# 打开构建产物（Windows: start，macOS: open，Linux: xdg-open）
start index.html
```

构建产物应当无网络请求：`grep -o 'src="[^"]*"' index.html` 只应看到 data URI 或空。
体积上限 1.75 MB，可用 `wc -c index.html` 核对；外链资源检查：

```bash
grep -nE '<script[^>]+src="https?://|<link[^>]+href="https?://|url\(https?://' index.html
# 无输出即通过；页面里的 <a href="https://…"> 是用户主动点击的外部链接，不是资源加载
```

## 重新生成地图数据

```bash
python scripts/build_data.py
python scripts/build.py
```

`build_data.py` 会访问 onemap.top 的公开接口；如接口变更，需同步修改其中的 URL、参数与字段映射。

## 新增模块

1. 在 `src/js/` 新建文件，使用现有全局符号（`state`、`$`、`fitBounds`、`renderNav` 等）；
2. 在 `src/index.html` 中按依赖顺序插入 `<script src="js/xx.js"></script>`；
3. 若新增样式，放到 `src/styles/` 并在 `<head>` 中按顺序引用；
4. 运行构建，确认 `scripts/build.py` 输出中脚本数量增加。

注意：开发时各脚本共享全局词法环境，构建时共享 IIFE 作用域，两种模式行为一致；不要重复声明同名顶层 `const`。

## 文件命名

- 构建产物：`index.html`（根目录）
- 源码入口：`src/index.html`
- 数据：`data/map-data.json`（源）+ `data/map-data.js`（开发包装，生成物）
- 校徽：`src/assets/badge.png`（透明底，源图来自深圳中学官网校徽页）
