import { defineConfig, type Plugin } from "vite";
import { validateDataFiles } from "./src/schemas/validate-data.ts";

function dataValidationPlugin(): Plugin {
  return {
    name: "sms-validate-data",
    buildStart() {
      const summary = validateDataFiles();
      this.info(
        `数据校验通过：地图 ${summary.floors} 层 / ${summary.nodes} 节点 / ${summary.edges} 边 / ${summary.pois} POI；房间目录 ${summary.rooms} 条（${summary.date}）`
      );
    }
  };
}

export default defineConfig({
  base: "./",
  plugins: [dataValidationPlugin()],
  build: {
    // 单入口静态页面不需要 modulepreload polyfill；关闭后产物中不包含相关 fetch 逻辑
    modulePreload: { polyfill: false }
  },
  server: {
    host: "127.0.0.1",
    port: 5173,
    strictPort: true
  },
  preview: {
    host: "127.0.0.1",
    port: 4181,
    strictPort: true
  }
});
