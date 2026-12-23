<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted } from "vue";
import LegacySurface from "./ui/LegacySurface.vue";
import PlannerSurface from "./ui/PlannerSurface.vue";
import SettingsSurface from "./ui/SettingsSurface.vue";
import { openSettings, uiState } from "./ui/bridge";

const showMobilePill = computed(() => Boolean(uiState.planner.route || uiState.planner.routeError));

function onDocumentClick(event: MouseEvent): void {
  const target = event.target;
  if (!(target instanceof Element)) return;
  const trigger = target.closest<HTMLElement>(".settings-trigger");
  if (!trigger) return;
  event.preventDefault();
  openSettings(trigger);
}

onMounted(() => {
  document.addEventListener("click", onDocumentClick);
});

onBeforeUnmount(() => {
  document.removeEventListener("click", onDocumentClick);
});
</script>

<template>
  <div class="app-shell" :class="{ 'has-mobile-pill': showMobilePill }">
    <LegacySurface />
    <PlannerSurface />
    <SettingsSurface />
  </div>
</template>
