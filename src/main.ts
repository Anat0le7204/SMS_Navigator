import "./styles/theme.css";
import "vant/es/style/base.css";
import "vant/es/switch/index.css";
import "./styles/ui.css";
import "./styles/base.css";
import "./styles/planner.css";
import "./styles/map.css";
import "./styles/navigation.css";
import "./styles/mobile-preview.css";
import "./styles/controls.css";
import { createApp } from "vue";
import App from "./App.vue";

const app = createApp(App);
app.mount("#app");
// 旧命令式地图 / 楼层 / 路线模块在 import 时即查询并绑定 DOM；先完成 Vue 外壳挂载再加载并启动它们。
// 顶层 await 让页面 load 事件等到旧模块事件绑定完成，避免首次交互在初始化前发生。
const { init } = await import("./js/70-app");
init();
