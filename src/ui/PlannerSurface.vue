<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from "vue";
import AdaptiveSheet from "./components/AdaptiveSheet.vue";
import DesktopPlanner from "./components/DesktopPlanner.vue";
import MobileHomeCard from "./components/MobileHomeCard.vue";
import MobileTopBar from "./components/MobileTopBar.vue";
import RouteErrorCard from "./components/RouteErrorCard.vue";
import SearchPanel from "./components/SearchPanel.vue";
import { closeSearchSheetFromUi, setSearchSnapFromUi, uiState, type SheetSnap } from "./bridge";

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
  if (desktop && uiState.planner.searchOpen) closeSearchSheetFromUi();
});

const planner = computed(() => uiState.planner);

function onCloseSearch(): void {
  closeSearchSheetFromUi();
}

function onSnap(snap: SheetSnap): void {
  setSearchSnapFromUi(snap);
}
</script>

<template>
  <DesktopPlanner v-if="isDesktop" />
  <template v-else>
    <MobileTopBar v-if="!planner.previewOpen && !planner.searchOpen" />
    <div v-if="!planner.previewOpen" class="bottom-dock">
      <RouteErrorCard v-if="planner.routeError" />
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
  </template>
</template>
