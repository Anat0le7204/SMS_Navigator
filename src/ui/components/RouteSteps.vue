<script setup lang="ts">
import { computed, type Component } from "vue";
import {
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  ArrowUpDown,
  Clock,
  Flag,
  Footprints,
  Layers,
  Route as RouteIcon,
  Signpost
} from "@lucide/vue";
import { focusRouteStepFromUi, uiState } from "../bridge";

const route = computed(() => uiState.planner.route);
const groups = computed(() => uiState.planner.routeGroups);

const ICONS: Record<string, Component> = {
  straight: ArrowUp,
  left: ArrowLeft,
  right: ArrowRight,
  slightLeft: ArrowLeft,
  slightRight: ArrowRight,
  stair: Footprints,
  lift: ArrowUpDown,
  entry: Signpost,
  flag: Flag
};

function stepIcon(icon: string): Component {
  return ICONS[icon] || ArrowUp;
}

function onStepClick(index: number): void {
  focusRouteStepFromUi(index);
}
</script>

<template>
  <div v-if="route" class="route-details route-details--desktop">
    <div class="route-details-summary">
      <span class="summary-chip"><RouteIcon :size="13" aria-hidden="true" /> {{ route.stepsCount }} 步</span>
      <span class="summary-chip"><Layers :size="13" aria-hidden="true" /> {{ route.floorsSummary }}</span>
      <span class="summary-chip"><Clock :size="13" aria-hidden="true" /> 约 {{ route.minutes }} 分钟</span>
    </div>

    <div class="route-groups">
      <section
        v-for="group in groups"
        :key="group.floor"
        class="route-group"
        :aria-label="`${group.floorName}，${group.steps.length} 步`"
      >
        <header class="route-group-head">
          <span class="floor-badge">{{ group.floorName }}</span>
          <div class="route-group-copy">
            <h3 class="route-group-title">{{ group.floorName }}</h3>
            <p class="route-group-meta">
              {{ group.steps.length }} 步<template v-if="group.distanceText"> · {{ group.distanceText }}</template
              ><template v-if="group.extra"> · {{ group.extra }}</template>
            </p>
          </div>
        </header>

        <ol class="route-step-list">
          <li v-for="step in group.steps" :key="step.index">
            <button
              type="button"
              class="route-step"
              :class="{ 'is-transition': step.isVertical }"
              :aria-label="`第 ${step.index + 1} 步：${step.text}${step.distText ? '，' + step.distText : ''}`"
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
                  <span>{{ step.floorName }}</span>
                  <span v-if="step.sub">{{ step.sub }}</span>
                </span>
              </span>
            </button>
          </li>
        </ol>
      </section>
    </div>
  </div>
</template>
