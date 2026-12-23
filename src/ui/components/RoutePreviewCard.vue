<script setup lang="ts">
import { computed } from "vue";
import { List, Navigation } from "@lucide/vue";
import RouteSummaryContent from "./RouteSummaryContent.vue";
import { openRouteDetailsFromUi, startNavigationFromUi, uiState } from "../bridge";

const route = computed(() => uiState.planner.route);
</script>

<template>
  <section v-if="route" class="bottom-card route-preview-card" aria-label="路线预览摘要">
    <RouteSummaryContent :tags="route.overviewTags" />
    <div class="route-card-actions">
      <button type="button" class="btn btn-secondary route-details-btn" @click="openRouteDetailsFromUi('collapsed')">
        <List :size="17" aria-hidden="true" />
        查看路线
      </button>
      <button type="button" class="btn btn-primary btn-grow" @click="startNavigationFromUi">
        <Navigation :size="17" aria-hidden="true" />
        开始导航
      </button>
    </div>
  </section>
</template>
