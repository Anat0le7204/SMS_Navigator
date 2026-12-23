<script setup lang="ts">
import { computed } from "vue";
import { ChevronUp, Clock, Crosshair, Layers, Route as RouteIcon } from "@lucide/vue";
import { focusRouteStepFromUi, setRouteDetailsSnapFromUi, uiState, type SheetSnap } from "../bridge";
import { stepIcon, stepTypeLabel } from "./routeStepVisuals";

const props = defineProps<{
  snap: SheetSnap;
}>();

const route = computed(() => uiState.planner.route);
const groups = computed(() => uiState.planner.routeGroups);
const selectedStepIndex = computed(() => uiState.planner.selectedStepIndex);
const isCollapsedPreview = computed(() => props.snap === "collapsed");

function onStepClick(index: number): void {
  focusRouteStepFromUi(index);
}

function onExpand(): void {
  setRouteDetailsSnapFromUi("expanded");
}
</script>

<template>
  <div v-if="route" class="route-details route-details--sheet" :class="{ 'is-sheet-collapsed': isCollapsedPreview }">
    <div class="route-details-summary">
      <span class="summary-chip"><RouteIcon :size="13" aria-hidden="true" /> {{ route.stepsCount }} 步</span>
      <span class="summary-chip">{{ route.distanceNum }} {{ route.distanceUnit }}</span>
      <span class="summary-chip"><Layers :size="13" aria-hidden="true" /> {{ route.floorsSummary }}</span>
      <span class="summary-chip"><Clock :size="13" aria-hidden="true" /> 约 {{ route.minutes }} 分钟</span>
    </div>

    <div class="route-groups" :class="{ 'is-clipped': isCollapsedPreview }">
      <section
        v-for="group in groups"
        :key="group.floor"
        class="route-group"
        :aria-label="`${group.floorName}，${group.steps.length} 步`"
      >
        <header class="route-group-head">
          <span class="floor-badge">{{ group.floorName }}</span>
          <div class="route-group-copy">
            <h3 class="route-group-title">{{ group.extra || group.floorName }}</h3>
            <p class="route-group-meta">
              {{ group.steps.length }} 步<template v-if="group.distanceText"> · {{ group.distanceText }}</template>
            </p>
          </div>
        </header>

        <ol class="route-step-list">
          <li v-for="step in group.steps" :key="step.index">
            <button
              type="button"
              class="route-step"
              :class="{
                'is-focused': selectedStepIndex === step.index,
                'is-transition': step.isVertical
              }"
              :aria-label="`第 ${step.index + 1} 步：${step.text}${step.distText ? '，' + step.distText : ''}，点击在地图上聚焦并收起`"
              :aria-current="selectedStepIndex === step.index ? 'step' : undefined"
              @click="onStepClick(step.index)"
            >
              <span class="step-number">{{ step.index + 1 }}</span>
              <span class="step-icon" :class="`step-${step.type}`" aria-hidden="true">
                <component :is="stepIcon(step.icon)" :size="17" />
              </span>
              <span class="step-body">
                <span class="step-title">{{ step.text }}</span>
                <span class="step-meta">
                  <span v-if="step.distText">{{ step.distText }}</span>
                  <span v-if="step.sub">{{ step.sub }}</span>
                  <span class="step-kind">{{ stepTypeLabel(step) }}</span>
                </span>
              </span>
              <span class="step-focus-hint" aria-hidden="true">
                <Crosshair :size="15" />
                <span>聚焦</span>
              </span>
            </button>
          </li>
        </ol>
      </section>
    </div>

    <div v-if="isCollapsedPreview" class="route-collapsed-footer">
      <p class="route-collapsed-hint">共 {{ groups.length }} 个楼层分组 · 向上拖动或点击展开查看全部步骤</p>
      <button type="button" class="btn btn-primary btn-block" @click="onExpand">
        <ChevronUp :size="17" aria-hidden="true" />
        展开全部路线
      </button>
    </div>
  </div>
</template>
