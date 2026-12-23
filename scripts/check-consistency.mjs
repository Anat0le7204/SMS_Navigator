// 检查外部链接与桌面/手机断点是否从单一模块导入，避免 UI 组件与地图模块各写一份阈值或 URL 而漂移。
import { existsSync, readFileSync, readdirSync, statSync } from "node:fs";
import { extname, join, relative, resolve } from "node:path";

const root = resolve(process.argv[2] && !process.argv[2].startsWith("--") ? process.argv[2] : ".");
const allowedLinksFile = "src/config/links.ts";
const allowedBreakpointFile = "src/shared/viewport.ts";
const failures = [];

function walk(dir) {
  if (!existsSync(dir)) return [];
  const files = [];
  for (const entry of readdirSync(dir)) {
    const full = join(dir, entry);
    const info = statSync(full);
    if (info.isDirectory()) {
      if (!["node_modules", "dist"].includes(entry)) files.push(...walk(full));
    } else if ([".ts", ".vue", ".js"].includes(extname(full))) {
      files.push(full);
    }
  }
  return files;
}

const rules = [
  {
    name: "外部链接必须从 src/config/links.ts 导入",
    re: /https?:\/\/(?:v\.wjx\.cn\/vm\/euhnZf9\.aspx|github\.com\/Anat0le7204\/SMS_Navigator)\b/,
    allowed: allowedLinksFile,
    hint: 'import { FEEDBACK_URL, REPO_URL } from "../config/links"（或相对路径）'
  },
  {
    name: "桌面/手机断点必须使用 src/shared/viewport.ts 的常量或 helper",
    re: /\b(?:980|981)(?!\d)/,
    allowed: allowedBreakpointFile,
    hint: "使用 DESKTOP_MIN_WIDTH / PHONE_MAX_WIDTH / isPhoneWidth() / useDesktopViewport()"
  }
];

for (const file of walk(join(root, "src"))) {
  const rel = relative(root, file);
  const lines = readFileSync(file, "utf8").split(/\r?\n/);
  lines.forEach((line, index) => {
    for (const rule of rules) {
      if (rel !== rule.allowed && rule.re.test(line)) {
        failures.push(`${rel}:${index + 1}: ${rule.name} —— ${rule.hint}`);
      }
    }
  });
}

if (failures.length) {
  console.error("一致性检查失败：");
  for (const failure of failures) console.error(`  - ${failure}`);
  process.exit(1);
}
const scanned = walk(join(root, "src")).length;
console.log(`一致性检查通过：${scanned} 个源码文件未散落外部链接或布局断点字面量。`);
