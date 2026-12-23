<script setup lang="ts">
import { computed } from "vue";
import { Search, Settings } from "@lucide/vue";
import { openSearchSheetFromUi, openSettings, uiState } from "../bridge";

const planner = uiState.planner;

const hasRoute = computed(() => Boolean(planner.route && !planner.routeError));
const isHome = computed(() => !hasRoute.value && !planner.routeError);

const pillText = computed(() => {
  if (hasRoute.value) {
    const start = planner.route?.start ?? planner.start;
    const end = planner.route?.end ?? planner.end;
    if (start && end) return `${start.label} → ${end.label}`;
  }
  return "修改起点或终点";
});

const pillAria = computed(() => (hasRoute.value ? "编辑路线起点和终点" : "修改起点或终点"));

function onOpenSettings(event: MouseEvent): void {
  openSettings(event.currentTarget instanceof HTMLElement ? event.currentTarget : null);
}
</script>

<template>
  <header class="mobile-top-bar" :class="{ 'is-home-only': isHome }">
    <button
      v-if="!isHome"
      type="button"
      class="mobile-search-pill"
      :class="{ 'is-route': hasRoute }"
      :aria-label="pillAria"
      @click="openSearchSheetFromUi()"
    >
      <span class="mobile-search-icon" aria-hidden="true">
        <Search :size="18" :stroke-width="2.2" />
      </span>
      <span class="mobile-search-text">{{ pillText }}</span>
      <span class="mobile-search-tag">{{ hasRoute ? "编辑" : "搜索" }}</span>
    </button>
    <button type="button" class="mobile-top-btn" aria-label="打开设置" title="设置" @click="onOpenSettings">
      <Settings :size="20" :stroke-width="1.9" aria-hidden="true" />
    </button>
  </header>
</template>
