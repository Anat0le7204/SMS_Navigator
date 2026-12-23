<script setup lang="ts">
import { computed } from "vue";
import LegacySurface from "./ui/LegacySurface.vue";
import NavigationSurface from "./ui/NavigationSurface.vue";
import PlannerSurface from "./ui/PlannerSurface.vue";
import SettingsSurface from "./ui/SettingsSurface.vue";
import { uiState } from "./ui/bridge";

const showMobilePill = computed(() => Boolean(uiState.planner.route || uiState.planner.routeError));
</script>

<template>
  <div class="app-shell" :class="{ 'has-mobile-pill': showMobilePill, 'is-navigating': uiState.navigation.active }">
    <LegacySurface />
    <PlannerSurface />
    <NavigationSurface v-if="uiState.navigation.active" />
    <SettingsSurface />
  </div>
</template>
