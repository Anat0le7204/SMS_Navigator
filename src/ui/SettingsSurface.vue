<script setup lang="ts">
import AdaptiveSheet from "./components/AdaptiveSheet.vue";
import SettingsPanel from "./SettingsPanel.vue";
import { closeSettings, setSettingsSnap, uiState, type SheetSnap } from "./bridge";

function onSnap(snap: SheetSnap): void {
  setSettingsSnap(snap);
}
</script>

<template>
  <AdaptiveSheet
    :open="uiState.settingsOpen"
    title="设置"
    description="导航偏好、距离说明与帮助"
    :snap="uiState.settingsSnap"
    :collapsible="true"
    :show-snap-button="false"
    :collapsed-ratio="0.62"
    :expanded-ratio="0.93"
    close-label="关闭设置"
    @update:snap="onSnap"
    @close="closeSettings"
  >
    <SettingsPanel />
  </AdaptiveSheet>
</template>
