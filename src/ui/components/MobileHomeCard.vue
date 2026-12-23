<script setup lang="ts">
import { computed } from "vue";
import { ChevronRight } from "@lucide/vue";
import badgeUrl from "../../assets/badge.png";
import { openSearchSheetFromUi, uiState } from "../bridge";

const planner = uiState.planner;

const startAria = computed(() => (planner.start ? `起点：${planner.start.label}，点击编辑` : "起点：选择起点"));

const endAria = computed(() => (planner.end ? `终点：${planner.end.label}，点击编辑` : "终点：选择终点"));
</script>

<template>
  <section class="bottom-card mobile-home-card" aria-label="开始规划路线">
    <div class="home-card-head">
      <span class="home-card-mark">
        <img :src="badgeUrl" class="home-card-badge" alt="深圳中学校徽" width="40" height="40" decoding="async" />
      </span>
      <div class="home-card-copy">
        <h2 class="home-card-title">深圳中学导航</h2>
        <p class="home-card-desc">搜索教室、班级或校门，查看分步路线</p>
      </div>
    </div>

    <div class="home-route-box" role="group" aria-label="选择起点和终点">
      <button
        type="button"
        class="home-route-row home-route-row--start"
        :aria-label="startAria"
        @click="openSearchSheetFromUi('start')"
      >
        <span class="home-route-dot home-route-dot--start" aria-hidden="true"></span>
        <span class="home-route-label">起点</span>
        <span class="home-route-value" :class="{ 'is-placeholder': !planner.start }">
          {{ planner.start?.label ?? "选择起点" }}
        </span>
        <span v-if="planner.start" class="home-route-floor">{{ planner.start.floorName }}</span>
        <ChevronRight :size="16" class="home-route-arrow" aria-hidden="true" />
      </button>

      <div class="home-route-divider" aria-hidden="true"></div>

      <button
        type="button"
        class="home-route-row home-route-row--end"
        :aria-label="endAria"
        @click="openSearchSheetFromUi('end')"
      >
        <span class="home-route-dot home-route-dot--end" aria-hidden="true"></span>
        <span class="home-route-label">终点</span>
        <span class="home-route-value" :class="{ 'is-placeholder': !planner.end }">
          {{ planner.end?.label ?? "选择终点" }}
        </span>
        <span v-if="planner.end" class="home-route-floor">{{ planner.end.floorName }}</span>
        <ChevronRight :size="16" class="home-route-arrow" aria-hidden="true" />
      </button>
    </div>
  </section>
</template>
