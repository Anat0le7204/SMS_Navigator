import { defineConfig, type Plugin } from "vite";
import vue from "@vitejs/plugin-vue";
import tailwindcss from "@tailwindcss/vite";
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
  plugins: [dataValidationPlugin(), vue(), tailwindcss()],
  build: {
    // 单包应用壳：把延后启动的命令式地图模块合入主包，避免动态 chunk 请求延迟初始化导致首次交互竞态
    modulePreload: { polyfill: false },
    rolldownOptions: {
      output: {
        codeSplitting: false
      }
    }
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
