// 检查活跃文档、工具说明与 agent 指令是否仍引用已移除的构建脚本、旧入口、PDR 入口或旧 DOM 句柄。
// CHANGELOG 允许保留历史记录；docs/校园网部署材料 是用户维护的未跟踪材料，不扫描。
import { existsSync, readFileSync, readdirSync, statSync } from "node:fs";
import { dirname, extname, join, relative, resolve } from "node:path";

const root = resolve(process.argv[2] && !process.argv[2].startsWith("--") ? process.argv[2] : ".");
const failures = [];

const activeFiles = [];
function addIfExists(relPath) {
  const full = join(root, relPath);
  if (existsSync(full) && statSync(full).isFile()) activeFiles.push(full);
}

addIfExists("AGENTS.md");
addIfExists("README.md");
addIfExists("CONTRIBUTING.md");
addIfExists("tests/README.md");

function walk(dir, predicate, skipDirs = new Set()) {
  if (!existsSync(dir)) return;
  for (const entry of readdirSync(dir)) {
    const full = join(dir, entry);
    const info = statSync(full);
    if (info.isDirectory()) {
      if (skipDirs.has(entry) || skipDirs.has(relative(root, full))) continue;
      walk(full, predicate, skipDirs);
    } else if (predicate(full)) {
      activeFiles.push(full);
    }
  }
}

// 顶层 docs（含 tools 使用手册）与 agent 指令；CHANGELOG 与用户材料除外。
walk(
  join(root, "docs"),
  (full) => extname(full) === ".md" && full !== join(root, "docs", "CHANGELOG.md"),
  new Set(["校园网部署材料"])
);
walk(join(root, "tools"), (full) => extname(full) === ".md");
walk(join(root, ".opencode"), (full) => [".md", ".py"].includes(extname(full)));

const rules = [
  {
    name: "已移除的构建脚本",
    re: /scripts\/build\.py|build_data\.py/,
    hint: "使用 npm run build / npm run validate:data"
  },
  {
    name: "已移除的顺序脚本入口",
    re: /src\/index\.html/,
    hint: "根 index.html 是 Vite 入口，命令式代码在 src/js/*.ts"
  },
  {
    name: "已删除的 PDR 文档",
    re: /INERTIAL\.md|M4_TEST\.md/,
    hint: "当前指南针/构建文档已合并，不要再引用删除的文档"
  },
  {
    name: "PDR 入口/钩子/存储",
    re: /\?pdr=|window\.__pdr|__pdrStatus|szzx\.pdr\b/,
    hint: "PDR 已移除，只允许在 docs/CHANGELOG.md 记录"
  },
  {
    name: "旧单文件/IIFE 描述",
    re: /single-file page|compiled into an IIFE|inline map data|inline room data/i,
    hint: "当前是 Vite 构建的 Vue 应用，产物在 dist/"
  },
  {
    name: "已移除的旧 DOM 句柄",
    re: /#(?:startInput|endInput|summary|navLayer|settingsLayer|settingsTitle|compassLabel|compassToggle|mPreview|mSheet|mGrab|mDetail|mSteps|mDetailBtn|mStartNav|mEndRow|mStepCount|mSum|navText|navRemain|navStepNo|navStepTotal|navThumbMap|navNext|navPrev)\b/,
    hint: "使用可访问角色/名称或当前 Vue 表面组件中的稳定句柄"
  },
  {
    name: "旧 760px 手机断点",
    re: /\b760\s*px\b|max-width:\s*760px/,
    hint: "桌面/手机布局边界统一为 981/980px（见 src/ui/viewport.ts）"
  }
];

for (const file of activeFiles) {
  const text = readFileSync(file, "utf8");
  const lines = text.split(/\r?\n/);
  lines.forEach((line, index) => {
    for (const rule of rules) {
      if (rule.re.test(line)) {
        failures.push(`${relative(root, file)}:${index + 1}: ${rule.name} —— ${rule.hint}`);
      }
    }
  });

  // 检查相对 Markdown 链接/图片目标存在（忽略外链、锚点与部署材料）。
  if (extname(file) === ".md") {
    const refs = [
      ...text.matchAll(/\[[^\]]*\]\(([^)\s]+)(?:\s+"[^"]*")?\)/g),
      ...text.matchAll(/(?:src|href)=["']([^"'#]+)["']/g)
    ];
    for (const match of refs) {
      const target = match[1];
      if (!target || /^(?:https?:|mailto:|tel:|data:|#|\/\/)/i.test(target)) continue;
      const clean = decodeURIComponent(target.split("#")[0].split("?")[0]);
      if (!clean || clean.startsWith("/")) continue;
      const resolved = resolve(dirname(file), clean);
      if (!resolved.startsWith(root) || !existsSync(resolved)) {
        failures.push(`${relative(root, file)}: 相对引用不存在：${target}`);
      }
    }
  }
}

if (failures.length) {
  console.error("文档/指令检查失败：");
  for (const failure of failures) console.error(`  - ${failure}`);
  process.exit(1);
}
console.log(`文档/指令检查通过：${activeFiles.length} 个文件未发现已移除入口或失效引用。`);
