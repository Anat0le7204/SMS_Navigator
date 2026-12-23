import { validateDataFiles } from "../src/schemas/validate-data.ts";

try {
  const summary = validateDataFiles();
  console.log(
    `数据校验通过：地图 ${summary.floors} 层 / ${summary.nodes} 节点 / ${summary.edges} 边 / ${summary.pois} POI；房间目录 ${summary.rooms} 条（${summary.date}）`
  );
} catch (error) {
  console.error(error instanceof Error ? error.message : String(error));
  process.exitCode = 1;
}
