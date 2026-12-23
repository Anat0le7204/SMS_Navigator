<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from "vue";
import AdaptiveSheet from "./components/AdaptiveSheet.vue";
import DesktopPlanner from "./components/DesktopPlanner.vue";
import MobileHomeCard from "./components/MobileHomeCard.vue";
import MobileTopBar from "./components/MobileTopBar.vue";
import RouteDetails from "./components/RouteDetails.vue";
import RouteErrorCard from "./components/RouteErrorCard.vue";
import RoutePreviewCard from "./components/RoutePreviewCard.vue";
import SearchPanel from "./components/SearchPanel.vue";
import {
  closeRouteDetailsFromUi,
  closeSearchSheetFromUi,
  setRouteDetailsSnapFromUi,
  setSearchSnapFromUi,
  uiState,
  type SheetSnap
} from "./bridge";

const desktopMq = window.matchMedia("(min-width: 981px)");
const isDesktop = ref(desktopMq.matches);

function onDesktopChange(event: MediaQueryListEvent): void {
  isDesktop.value = event.matches;
}

onMounted(() => {
  desktopMq.addEventListener("change", onDesktopChange);
});

onBeforeUnmount(() => {
  desktopMq.removeEventListener("change", onDesktopChange);
});

watch(isDesktop, (desktop) => {
  if (!desktop) return;
  if (uiState.planner.searchOpen) closeSearchSheetFromUi();
  if (uiState.planner.routeDetailsOpen) closeRouteDetailsFromUi();
});

const planner = computed(() => uiState.planner);

function onCloseSearch(): void {
  closeSearchSheetFromUi();
}

function onSnap(snap: SheetSnap): void {
  setSearchSnapFromUi(snap);
}

function onRouteDetailsSnap(snap: SheetSnap): void {
  setRouteDetailsSnapFromUi(snap);
}

function onCloseRouteDetails(): void {
  closeRouteDetailsFromUi();
}
</script>

<template>
  <DesktopPlanner v-if="isDesktop" />
  <template v-else>
    <MobileTopBar />
    <div class="bottom-dock">
      <RouteErrorCard v-if="planner.routeError" />
      <RoutePreviewCard v-else-if="planner.route && planner.previewOpen" />
      <MobileHomeCard v-else />
    </div>
    <AdaptiveSheet
      :open="planner.searchOpen"
      title="规划路线"
      description="搜索或点选起点与终点，支持教室号、班级与校门"
      :snap="planner.searchSnap"
      :collapsible="false"
      :collapsed-ratio="0.44"
      :expanded-ratio="0.93"
      close-label="关闭搜索"
      @update:snap="onSnap"
      @close="onCloseSearch"
    >
      <SearchPanel variant="sheet" />
    </AdaptiveSheet>
    <AdaptiveSheet
      :open="planner.routeDetailsOpen && Boolean(planner.route)"
      title="路线详情"
      description="按楼层分组的步骤、步数与距离 · 点击步骤可聚焦地图并收起"
      :snap="planner.routeDetailsSnap"
      :collapsible="true"
      :collapsed-ratio="0.44"
      :expanded-ratio="0.9"
      close-label="关闭路线详情"
      @update:snap="onRouteDetailsSnap"
      @close="onCloseRouteDetails"
    >
      <RouteDetails :snap="planner.routeDetailsSnap" />
    </AdaptiveSheet>
  </template>
</template>
