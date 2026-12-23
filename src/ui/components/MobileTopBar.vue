<script setup lang="ts">
import { Settings } from "@lucide/vue";
import { openSettings } from "../bridge";

function onOpenSettings(event: MouseEvent): void {
  openSettings(event.currentTarget instanceof HTMLElement ? event.currentTarget : null);
}
</script>

<template>
  <header class="mobile-top-bar is-home-only">
    <button type="button" class="mobile-top-btn" aria-label="打开设置" title="设置" @click="onOpenSettings">
      <Settings :size="20" :stroke-width="1.9" aria-hidden="true" />
    </button>
  </header>
</template>
