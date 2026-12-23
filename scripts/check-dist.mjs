// 检查 Vite 静态构建产物：相对 base、无外链资源、无运行时网络 API、无 Zod 运行时。
import { existsSync, readFileSync, readdirSync, statSync } from "node:fs";
import { extname, join, relative, resolve } from "node:path";

const distDir = resolve("dist");
const failures = [];

function fail(message) {
  failures.push(message);
}

function walk(dir) {
  const files = [];
  for (const entry of readdirSync(dir)) {
    const full = join(dir, entry);
    if (statSync(full).isDirectory()) files.push(...walk(full));
    else files.push(full);
  }
  return files;
}

if (!existsSync(distDir)) {
  console.error("dist/ 不存在，请先运行 npm run build");
  process.exit(1);
}

const files = walk(distDir);
const htmlPath = join(distDir, "index.html");
if (!existsSync(htmlPath)) fail("dist/index.html 不存在");
const html = existsSync(htmlPath) ? readFileSync(htmlPath, "utf8") : "";

const assetTags = html.match(/<(?:script|link|img|iframe|source|video|audio|style)\b[^>]*>/gi) ?? [];
for (const tag of assetTags) {
  const attrs = [...tag.matchAll(/\b(?:src|href)\s*=\s*["']([^"']*)["']/gi)].map((m) => m[1]);
  for (const ref of attrs) {
    if (!ref) continue;
    if (/^(?:https?:)?\/\//i.test(ref)) fail(`HTML 存在外链资源：${ref}`);
    else if (ref.startsWith("/")) fail(`HTML 资源未使用相对路径：${ref}`);
    else if (!/^(?:data:|#|mailto:|javascript:)/i.test(ref)) {
      const clean = ref.split(/[?#]/)[0];
      const target = resolve(distDir, clean);
      if (!target.startsWith(distDir) || !existsSync(target)) fail(`HTML 引用的产物不存在：${ref}`);
    }
  }
}

const inlineUrls = html.match(/url\(\s*["']?(?:https?:)?\/\//gi) ?? [];
if (inlineUrls.length) fail(`HTML 内联样式存在外链 url()：${inlineUrls.length} 处`);

const cssFiles = files.filter((file) => extname(file) === ".css");
for (const file of cssFiles) {
  const css = readFileSync(file, "utf8");
  if (/url\(\s*["']?(?:https?:)?\/\//i.test(css) || /@import\s+(?:url\()?["']?(?:https?:)?\/\//i.test(css)) {
    fail(`CSS 存在外链资源：${relative(distDir, file)}`);
  }
}

const jsFiles = files.filter((file) => extname(file) === ".js");
const forbiddenNetworkApis = ["fetch(", "XMLHttpRequest", "WebSocket", "EventSource", "navigator.sendBeacon"];
for (const file of jsFiles) {
  const js = readFileSync(file, "utf8");
  if (/zod/i.test(js)) fail(`JS 中疑似包含 Zod 运行时：${relative(distDir, file)}`);
  for (const api of forbiddenNetworkApis) {
    if (js.includes(api)) fail(`JS 中存在运行时网络 API ${api}：${relative(distDir, file)}`);
  }
}

if (failures.length) {
  console.error("构建产物检查失败：");
  for (const item of failures) console.error(`  - ${item}`);
  process.exit(1);
}

const hasRelativeScript = /<script[^>]+src="\.?\/?assets\/[^"]+\.js"/i.test(html);
const hasRelativeCss = /<link[^>]+href="\.?\/?assets\/[^"]+\.css"/i.test(html);
if (!hasRelativeScript || !hasRelativeCss) {
  console.error("构建产物检查失败：未找到 Vite 相对路径 JS/CSS 入口");
  process.exit(1);
}

console.log(
  `构建产物检查通过：${files.length} 个文件（${jsFiles.length} JS / ${cssFiles.length} CSS），相对 base，无外链资源，无运行时网络请求，未打包 Zod。`
);
