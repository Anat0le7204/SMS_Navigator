<script setup lang="ts">
import { computed, nextTick, ref } from "vue";
import { Building2, ChevronDown, ChevronUp, List, Navigation, Settings } from "@lucide/vue";
import RouteSteps from "./RouteSteps.vue";
import RouteSummaryContent from "./RouteSummaryContent.vue";
import SearchPanel from "./SearchPanel.vue";
import { openSearchQuickFromUi, openSettings, setTeachingLiftFromUi, startNavigationFromUi, uiState } from "../bridge";

const planner = uiState.planner;
const detailsEl = ref<HTMLElement | null>(null);
const detailsOpen = ref(true);

const isSearching = computed(() => planner.query.trim().length > 0);
const showSummary = computed(
  () => Boolean(planner.route) && !planner.routeError && !isSearching.value && !planner.quickOpen
);
const showDetails = computed(() => showSummary.value && detailsOpen.value);
const showErrorActions = computed(() => planner.routeError?.type === "no-route" && !isSearching.value);

function onViewRoute(): void {
  detailsOpen.value = true;
  nextTick(() => {
    detailsEl.value?.scrollIntoView({ block: "nearest", behavior: "smooth" });
  });
}

function toggleDetails(): void {
  detailsOpen.value = !detailsOpen.value;
}

function onOpenSettings(event: MouseEvent): void {
  openSettings(event.currentTarget instanceof HTMLElement ? event.currentTarget : null);
}
</script>

<template>
  <aside class="desktop-planner" aria-label="路线规划面板">
    <header class="planner-header">
      <div class="brand">
        <span class="brand-mark" aria-hidden="true"><Navigation :size="20" :stroke-width="2.2" /></span>
        <div class="brand-copy">
          <h1 class="brand-title">校园导航</h1>
          <p class="brand-subtitle">SMS Navigator · 深圳中学</p>
        </div>
      </div>
      <div class="planner-header-actions">
        <button type="button" class="planner-icon-btn" aria-label="打开设置" title="设置" @click="onOpenSettings">
          <Settings :size="19" aria-hidden="true" />
        </button>
      </div>
    </header>

    <div class="planner-body">
      <section class="planner-search-block" aria-label="搜索起终点">
        <SearchPanel variant="desktop" />
      </section>

      <section v-if="showSummary" class="planner-summary-card" aria-label="路线摘要">
        <RouteSummaryContent />
        <div class="planner-summary-actions">
          <button type="button" class="btn btn-secondary btn-grow" @click="onViewRoute">
            <List :size="17" aria-hidden="true" />
            查看路线
          </button>
          <button type="button" class="btn btn-primary btn-grow" @click="startNavigationFromUi">
            <Navigation :size="17" aria-hidden="true" />
            开始导航
          </button>
        </div>
      </section>

      <section v-if="showErrorActions" class="planner-error-actions" aria-label="无路线操作">
        <div class="planner-error-action-head">
          <span class="setting-icon" aria-hidden="true"><Building2 :size="18" /></span>
          <div>
            <p class="planner-error-action-title">允许教学楼电梯后即可到达</p>
            <p class="planner-error-action-desc">开启后可使用教学楼电梯到达仅电梯可达的地点，可在设置中随时关闭。</p>
          </div>
        </div>
        <div class="planner-summary-actions">
          <button
            type="button"
            class="btn btn-secondary btn-grow"
            aria-label="打开设置调整电梯"
            @click="onOpenSettings"
          >
            <Settings :size="16" aria-hidden="true" />
            设置
          </button>
          <button type="button" class="btn btn-primary btn-grow" @click="setTeachingLiftFromUi(true)">
            <Building2 :size="16" aria-hidden="true" />
            允许电梯并重新规划
          </button>
        </div>
      </section>

      <section v-if="showSummary" ref="detailsEl" class="planner-details-section" aria-label="路线详情">
        <div class="planner-details-head">
          <h2 class="planner-section-title">路线详情</h2>
          <button type="button" class="planner-text-btn" :aria-expanded="detailsOpen" @click="toggleDetails">
            {{ detailsOpen ? "收起" : "展开" }}
            <component :is="detailsOpen ? ChevronUp : ChevronDown" :size="15" aria-hidden="true" />
          </button>
        </div>
        <RouteSteps v-if="showDetails" />
      </section>

      <div v-if="!planner.route && !planner.routeError && !isSearching && !planner.quickOpen" class="planner-empty">
        <p>选择起点和终点后开始规划路线。</p>
        <button type="button" class="btn btn-secondary btn-block" @click="openSearchQuickFromUi">选择起点和终点</button>
      </div>
    </div>

    <footer class="planner-footer">
      <span>深圳中学 · 室内导航</span>
      <span>数据来源：onemap.top</span>
    </footer>
  </aside>
</template>
