<script setup lang="ts">
import { computed } from "vue";
import { Clock, Route as RouteIcon } from "@lucide/vue";
import { uiState } from "../bridge";

const props = defineProps<{
  tags?: string[];
}>();

const route = computed(() => uiState.planner.route);
const tags = computed(() => props.tags ?? route.value?.meta ?? []);

function tagClass(tag: string): string {
  if (tag === "长路线" || tag === "多楼层") return "is-accent";
  if (tag === "含电梯") return "is-elevator";
  if (tag === "楼梯为主") return "is-stairs";
  if (tag === "跨楼步行" || tag === "步行路线") return "is-plaza";
  return "";
}
</script>

<template>
  <div v-if="route" class="route-summary-content">
    <div class="route-summary-main">
      <div class="route-endpoints" aria-label="路线起终点">
        <div class="endpoint-row">
          <span class="endpoint-dot endpoint-dot--start" aria-hidden="true">起</span>
          <span class="endpoint-copy">
            <span class="endpoint-name">{{ route.start.label }}</span>
            <span class="endpoint-meta">
              {{ route.start.floorName }}<template v-if="route.start.building"> · {{ route.start.building }}</template>
            </span>
          </span>
        </div>
        <div class="endpoint-connector" aria-hidden="true"><span></span><span></span><span></span></div>
        <div class="endpoint-row">
          <span class="endpoint-dot endpoint-dot--end" aria-hidden="true">终</span>
          <span class="endpoint-copy">
            <span class="endpoint-name">{{ route.end.label }}</span>
            <span class="endpoint-meta">
              {{ route.end.floorName }}<template v-if="route.end.building"> · {{ route.end.building }}</template>
            </span>
          </span>
        </div>
      </div>

      <div class="route-headline" aria-label="距离与预计时长">
        <div class="headline-metric">
          <span class="metric-value"
            >{{ route.distanceNum }}<small>{{ route.distanceUnit }}</small></span
          >
          <span class="metric-label"><RouteIcon :size="12" aria-hidden="true" /> 步行距离</span>
        </div>
        <div class="headline-metric">
          <span class="metric-value">约 {{ route.minutes }} 分钟</span>
          <span class="metric-label"><Clock :size="12" aria-hidden="true" /> 预计时长</span>
        </div>
      </div>
    </div>

    <div class="route-stats" role="list" aria-label="路线统计">
      <div class="stat-cell stat-cell--wide" role="listitem">
        <span class="stat-label">楼层变化</span>
        <span class="stat-value stat-value--floors" :title="route.floorsSummary">
          <template v-for="(badge, index) in route.floorBadges" :key="badge?.id ?? `gap-${index}`">
            <span v-if="badge" class="fbadge">{{ badge.name }}</span>
            <span v-else class="arr">…</span>
            <span v-if="index < route.floorBadges.length - 1" class="arr">›</span>
          </template>
        </span>
      </div>
      <div class="stat-cell" role="listitem">
        <span class="stat-label">换层次数</span>
        <span class="stat-value">{{ route.verticals }} 次</span>
      </div>
      <div class="stat-cell" role="listitem">
        <span class="stat-label">楼梯</span>
        <span class="stat-value">{{ route.stairs }} 次</span>
      </div>
      <div class="stat-cell" role="listitem">
        <span class="stat-label">电梯</span>
        <span class="stat-value">{{ route.lifts }} 次</span>
      </div>
    </div>

    <div class="route-tags" aria-label="路线概览标签">
      <span v-for="item in tags" :key="item" class="route-tag" :class="tagClass(item)">{{ item }}</span>
    </div>
  </div>
</template>
