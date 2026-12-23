// 检查已迁移后的 Vue 表面/组件与样式文件是否仍被实际引用，防止旧实现或死抽象留在仓库里被复制。
import { existsSync, readFileSync, readdirSync, statSync } from "node:fs";
import { basename, extname, join, relative, resolve } from "node:path";

const root = resolve(process.argv[2] && !process.argv[2].startsWith("--") ? process.argv[2] : ".");
const failures = [];

function walk(dir, predicate, skipDirs = new Set(["node_modules", "dist", "artifacts", ".git"])) {
  if (!existsSync(dir)) return [];
  const files = [];
  for (const entry of readdirSync(dir)) {
    const full = join(dir, entry);
    const info = statSync(full);
    if (info.isDirectory()) {
      if (!skipDirs.has(entry)) files.push(...walk(full, predicate, skipDirs));
    } else if (predicate(full)) {
      files.push(full);
    }
  }
  return files;
}

const sourceFiles = walk(join(root, "src"), (full) => [".ts", ".vue", ".js"].includes(extname(full)));
const allText = new Map(sourceFiles.map((file) => [file, readFileSync(file, "utf8")]));

// 1) 所有 src/ui 下的 .vue 文件必须在其他源文件中被 import/使用。
for (const file of sourceFiles.filter((f) => f.endsWith(".vue") && relative(root, f).startsWith("src/ui"))) {
  const name = basename(file, ".vue");
  const usedElsewhere = [...allText.entries()].some(
    ([other, text]) => other !== file && new RegExp(`\\b${name}\\b`).test(text)
  );
  if (!usedElsewhere) {
    failures.push(`未使用的 Vue 组件：${relative(root, file)}（删除它，或在界面中实际接入）`);
  }
}

// 2) 所有样式文件必须被 src 下某个文件显式引入。
for (const file of walk(join(root, "src/styles"), (full) => extname(full) === ".css")) {
  const rel = relative(root, file);
  const importName = rel.split("src/")[1];
  const imported = [...allText.values()].some((text) => text.includes(importName));
  if (!imported) {
    failures.push(`未引入的样式文件：${rel}（在 src/main.ts 或组件中 import，或删除）`);
  }
}

if (failures.length) {
  console.error("未使用代码检查失败：");
  for (const failure of failures) console.error(`  - ${failure}`);
  process.exit(1);
}
const vueCount = sourceFiles.filter((f) => f.endsWith(".vue") && relative(root, f).startsWith("src/ui")).length;
console.log(`未使用代码检查通过：${vueCount} 个 Vue 表面/组件与全部样式文件均被引用。`);
