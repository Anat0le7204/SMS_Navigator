<script setup lang="ts">
import { computed } from "vue";
import { Building2, MapPin, Settings, TriangleAlert } from "@lucide/vue";
import { openSearchSheetFromUi, openSettings, setTeachingLiftFromUi, uiState } from "../bridge";

const error = computed(() => uiState.planner.routeError);

function onOpenSettings(event: MouseEvent): void {
  openSettings(event.currentTarget instanceof HTMLElement ? event.currentTarget : null);
}

function onEditStart(): void {
  openSearchSheetFromUi("start");
}

function onEditEnd(): void {
  openSearchSheetFromUi("end");
}
</script>

<template>
  <section v-if="error" class="bottom-card route-error-card" role="alert" aria-live="assertive">
    <div class="error-card-head">
      <span class="error-card-icon" :class="`is-${error.type}`" aria-hidden="true">
        <TriangleAlert :size="21" />
      </span>
      <div class="error-card-copy">
        <h2 class="error-card-title">{{ error.title }}</h2>
        <p class="error-card-desc">{{ error.message }}</p>
      </div>
    </div>

    <div class="error-card-actions">
      <template v-if="error.type === 'no-route'">
        <button type="button" class="btn btn-secondary" aria-label="打开设置调整电梯" @click="onOpenSettings">
          <Settings :size="16" aria-hidden="true" />
          设置
        </button>
        <button type="button" class="btn btn-primary btn-grow" @click="setTeachingLiftFromUi(true)">
          <Building2 :size="17" aria-hidden="true" />
          允许电梯并重新规划
        </button>
      </template>
      <template v-else>
        <button type="button" class="btn btn-secondary btn-grow" @click="onEditStart">
          <MapPin :size="16" aria-hidden="true" />
          修改起点
        </button>
        <button type="button" class="btn btn-primary btn-grow" @click="onEditEnd">
          <MapPin :size="16" aria-hidden="true" />
          修改终点
        </button>
      </template>
    </div>
  </section>
</template>
