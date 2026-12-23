// 检查 Vue 新表面（组件与对应样式）不再散落硬编码颜色；颜色必须来自 src/styles/theme.css 的语义令牌
// （或使用 color-mix / var() 组合）。map.css 的地图渲染调色板与 theme.css 的令牌定义不在检查范围。
import { existsSync, readFileSync, readdirSync, statSync } from "node:fs";
import { extname, join, relative, resolve } from "node:path";

const root = resolve(process.argv[2] && !process.argv[2].startsWith("--") ? process.argv[2] : ".");
const failures = [];

function walk(dir, predicate) {
  if (!existsSync(dir)) return [];
  const files = [];
  for (const entry of readdirSync(dir)) {
    const full = join(dir, entry);
    const info = statSync(full);
    if (info.isDirectory()) files.push(...walk(full, predicate));
    else if (predicate(full)) files.push(full);
  }
  return files;
}

const surfaceStyleFiles = ["base.css", "planner.css", "route-preview.css", "nav.css", "ui.css"].map((name) =>
  join(root, "src/styles", name)
);
const files = [
  ...surfaceStyleFiles.filter((file) => existsSync(file)),
  ...walk(join(root, "src/ui"), (full) => extname(full) === ".vue")
];
const rawColor = /#[0-9a-fA-F]{3,8}\b|rgba?\(|hsla?\(/g;

for (const file of files) {
  const rel = relative(root, file);
  readFileSync(file, "utf8")
    .split(/\r?\n/)
    .forEach((line, index) => {
      const matches = line.match(rawColor);
      if (matches) {
        failures.push(
          `${rel}:${index + 1}: 发现硬编码颜色 ${matches.join(", ")} —— 请在 src/styles/theme.css 定义语义令牌并用 var()/color-mix() 引用`
        );
      }
    });
}

if (failures.length) {
  console.error("语义令牌检查失败：");
  for (const failure of failures) console.error(`  - ${failure}`);
  process.exit(1);
}
console.log(`语义令牌检查通过：${files.length} 个 Vue 表面文件未发现硬编码颜色。`);
